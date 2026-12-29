// Account del sito: nome utente libero + password. Il PSN si collega dopo, con un codice.
//  POST ?action=register { user, password, privacy, age14 } → { token, user, stats }
//  POST ?action=login    { user, password }                 → { token, user, stats }
//  GET  ?action=me                (login)                   → { user, stats }
//  POST ?action=resume             (cookie)                 → { token, user, stats }  accesso ripreso dall'app sulla schermata Home
//  POST ?action=logout            (login)
//  POST ?action=delete   { password } (login)               → cancella account e tutti i dati
//  POST ?action=rename   { user }     (login)               → cambia nome utente
//  POST ?action=profile  { v }        (login)               → profilo "pubblico" oppure "privato" (lo vedono solo gli amici)
//  POST ?action=hours    { v }        (login)               → ore di gioco visibili agli amici: "amici" oppure "io"
//  POST ?action=color    { color }    (login)               → stile dell'app: verde (Xbox), blu (Play), steam o retro
//  POST ?action=avatar   { data }     (login)               → cambia la foto (data vuoto: la toglie)
//  GET  ?action=pic&id=                                     → la foto di un utente
//  POST ?action=report   { user, message }                  → segnala un profilo
//  POST ?action=vstart   { user? }    (login)               → { code } da mettere nella descrizione PSN
//  POST ?action=vcheck                (login)               → { verified }
//  POST ?action=psnunlink             (login)               → scollega il PSN
import { rateLimit } from "../lib/community.js";
import { deleteAccount } from "../lib/account.js";
import { dropOverlay } from "../lib/overlay.js";
import { getProfileFromUserName } from "psn-api";
import crypto from "node:crypto";
import { getAuth, send, fail, PsnError } from "../lib/psn.js";
import { cmd, pipe, getJSON, setJSON } from "../lib/db.js";
import { createSession, requireUser, refreshStats, publicStats, hashPassword, checkPassword, nameKey, psnOf, isVerified, isAdmin } from "../lib/session.js";

const pickAvatar = (p) => {
  const a = p.avatarUrls || [];
  return ((a.find((x) => x.size === "l") || a[a.length - 1] || {}).avatarUrl || "").replace(/^http:\/\//, "https://");
};
const SITE = "https://platini-ps5.vercel.app";
/** Cookie tecnico con l'accesso: serve a chi aggiunge il sito alla schermata Home, che altrimenti dovrebbe rientrare. JavaScript vede solo "pt_in", non il codice. */
const YEAR = 60 * 60 * 24 * 365;
const keepLogin = (res, token) =>
  res.setHeader("Set-Cookie", [`pt_s=${token || ""}; Path=/api/auth; Max-Age=${token ? YEAR : 0}; HttpOnly; Secure; SameSite=Strict`, `pt_in=${token ? 1 : ""}; Path=/; Max-Age=${token ? YEAR : 0}; Secure; SameSite=Lax`]);
const cookieToken = (req) => (/(?:^|;\s*)pt_s=([A-Za-z0-9_-]{20,100})(?:;|$)/.exec(String(req.headers.cookie || "")) || [])[1] || "";
const COLORS = ["verde", "blu", "steam", "retro"];
const publicUser = async (u) => ({ color: u.color || undefined, hrs: u.hrs || undefined, priv: u.priv ? 1 : undefined, admin: isAdmin(u.accountId) || undefined, accountId: u.accountId, onlineId: u.onlineId, avatar: u.avatar || "", pic: !!u.pic, since: u.since, psn: psnOf(u), verified: await isVerified(u.accountId, u) });

/** Id nuovi: 20 cifre che iniziano per 77. Quelli del PSN ne hanno al massimo 19, quindi non si confondono. */
function newId() {
  let c = "77";
  for (const b of crypto.randomBytes(18)) c += b % 10;
  return c;
}
/** A chi appartiene un profilo PSN: id dell'account del sito, oppure null. */
async function psnOwner(psnId) {
  const o = await cmd("GET", "extuser:psn:" + psnId);
  if (o) return String(o);
  const p = psnOf(await getJSON("puser:" + psnId)); // registrati quando si entrava con il nome PSN
  return p && String(p.id) === String(psnId) ? String(psnId) : null;
}
const clientIp = (req) => crypto.createHash("sha256").update(String(req.headers["x-forwarded-for"] || "").split(",")[0].trim()).digest("hex").slice(0, 16);

/** Conta un tentativo PRIMA di provare la password: così il limite vale anche con tante richieste insieme. */
async function countTry(key, max) {
  const [, n] = await pipe([
    ["SET", key, 0, "EX", 900, "NX"],
    ["INCR", key],
  ]);
  if (+n > max) throw new PsnError("too_many", "Troppi tentativi sbagliati: riprova tra 15 minuti.", 429);
}
/** Controlla la password: 10 errori ogni 15 minuti da una connessione, 50 in tutto per account. */
async function guardedCheck(req, accountId, password, stored) {
  const mine = `fail:${accountId}:${clientIp(req)}`,
    all = "fail:" + accountId;
  await countTry(mine, 10);
  await countTry(all, 50);
  if (!(await checkPassword(password, stored))) return false;
  await cmd("DEL", mine, all);
  return true;
}

function makeCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  for (const b of crypto.randomBytes(6)) c += abc[b % abc.length];
  return "PLAT-" + c;
}

function cleanName(v) {
  const n = String(v || "").normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{1,18}[\p{L}\p{M}\p{N}._-]$/u.test(n)) throw new PsnError("bad_user", "Il nome utente deve avere da 3 a 20 caratteri: lettere, numeri, spazi, punto, - e _.", 400);
  return n;
}
function checkPsnName(name) {
  if (!/^[A-Za-z0-9_-]{3,16}$/.test(name)) throw new PsnError("bad_user", "Il nome PSN deve avere da 3 a 16 caratteri: lettere, numeri, - e _.", 400);
}
function checkPw(pw) {
  if (typeof pw !== "string" || pw.length < 8) throw new PsnError("bad_password", "La password deve avere almeno 8 caratteri.", 400);
  if (pw.length > 200) throw new PsnError("bad_password", "La password è troppo lunga.", 400);
}

async function findProfile(name) {
  const auth = await getAuth();
  try {
    const { profile } = await getProfileFromUserName(auth, name);
    return profile;
  } catch {
    throw new PsnError("not_found", `Nessun utente PSN si chiama "${name}". Controlla come è scritto.`, 404);
  }
}

export default async function handler(req, res) {
  const action = String(req.query.action || "");
  const body = (req.body && typeof req.body === "object" ? req.body : {}) || {};
  try {
    if (action === "register" && req.method === "POST") {
      const name = cleanName(body.user);
      checkPw(body.password);
      if (body.privacy !== true) throw new PsnError("privacy", "Per registrarti devi accettare l'informativa privacy.", 400);
      if (body.age14 !== true) throw new PsnError("age", "Per registrarti devi avere almeno 14 anni.", 400);
      await rateLimit("reg:" + clientIp(req), 5, 3600, "Troppi account creati da qui: riprova tra un'ora.");
      const accountId = newId();
      // NX: se due persone scelgono lo stesso nome insieme, vince la prima
      if (!(await cmd("SET", nameKey(name), accountId, "NX"))) throw new PsnError("taken", `Il nome "${name}" è già usato: scegline un altro. Se è tuo, usa "Entra".`, 409);
      const user = { accountId, onlineId: name, avatar: "", since: Date.now(), psn: null, color: COLORS.includes(body.color) ? body.color : "verde" };
      await setJSON("puser:" + accountId, user);
      await setJSON("pw:" + accountId, await hashPassword(body.password));
      const stats = publicStats(await refreshStats(accountId));
      const token = await createSession(accountId);
      keepLogin(res, token);
      return send(res, 200, { token, user: await publicUser(user), stats });
    }

    if (action === "login" && req.method === "POST") {
      const name = String(body.user || "").normalize("NFKC").trim().slice(0, 40);
      if (!name) throw new PsnError("bad_user", "Scrivi il nome utente.", 400);
      if (typeof body.password !== "string" || !body.password) throw new PsnError("bad_password", "Scrivi la password.", 400);
      // e al massimo 60 accessi ogni 15 minuti dalla stessa connessione, qualunque sia il nome
      await countTry("logip:" + clientIp(req), 60);
      let accountId = await cmd("GET", nameKey(name));
      if (accountId && String(accountId).startsWith("held:")) accountId = null;
      // vecchi account: chi ha cambiato nome sul PSN entra anche con quello nuovo
      if (!accountId && /^[A-Za-z0-9_-]{3,16}$/.test(name)) accountId = await findProfile(name).then((p) => psnOwner(p.accountId)).catch(() => null);
      if (!accountId) throw new PsnError("no_account", `Nessun account si chiama "${name}": controlla il nome o tocca "Registrati".`, 404);
      const stored = await getJSON("pw:" + accountId);
      if (!stored) throw new PsnError("no_account", `Nessun account si chiama "${name}": controlla il nome o tocca "Registrati".`, 404);
      if (!(await guardedCheck(req, accountId, body.password, stored))) throw new PsnError("wrong_password", "Password sbagliata.", 401);
      const user = (await getJSON("puser:" + accountId)) || { accountId, onlineId: name };
      if (user.ban) throw new PsnError("banned", `Questo account è stato sospeso${user.ban.reason ? `: ${user.ban.reason}` : ""}. Per chiarimenti usa l'indirizzo nella pagina privacy.`, 403);
      const token = await createSession(accountId);
      keepLogin(res, token);
      const stats = publicStats(await getJSON("stats:" + accountId));
      return send(res, 200, { token, user: await publicUser(user), stats });
    }

    if (action === "resume" && req.method === "POST") {
      // l'accesso arriva dal cookie: si dà un codice nuovo, così uscire da una parte non fa uscire dall'altra
      const old = cookieToken(req);
      const who = old ? await requireUser({ headers: { authorization: "Bearer " + old } }).catch(() => null) : null;
      if (!who) {
        keepLogin(res, "");
        return send(res, 200, { token: null });
      }
      const token = await createSession(who.accountId);
      keepLogin(res, token);
      return send(res, 200, { token, user: await publicUser(who.user), stats: publicStats(await getJSON("stats:" + who.accountId)) });
    }

    if (action === "me") {
      const { accountId, user, token } = await requireUser(req);
      if (cookieToken(req) !== token) keepLogin(res, token); // chi era già entrato prima che esistesse il cookie
      return send(res, 200, { user: await publicUser(user), stats: publicStats(await getJSON("stats:" + accountId)) });
    }

    if (action === "pic") {
      const id = String(req.query.id || "");
      const b64 = /^\d{5,25}$/.test(id) ? await cmd("GET", "pic:" + id) : null;
      if (!b64) throw new PsnError("not_found", "Foto non trovata.", 404);
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
      return res.status(200).send(Buffer.from(b64, "base64"));
    }

    if (action === "rename" && req.method === "POST") {
      const { accountId, user } = await requireUser(req);
      const name = cleanName(body.user);
      const from = nameKey(user.onlineId),
        to = nameKey(name);
      if (from !== to) {
        await rateLimit("rename:" + accountId, 3, 86400, "Puoi cambiare nome al massimo 3 volte al giorno.");
        const held = await cmd("GET", to);
        if (held === "held:" + accountId) await cmd("SET", to, accountId); // un mio vecchio nome
        else if (held || !(await cmd("SET", to, accountId, "NX"))) throw new PsnError("taken", `Il nome "${name}" è già usato: scegline un altro.`, 409);
        // il vecchio nome resta bloccato 30 giorni, così nessuno può spacciarsi per te
        await cmd("SET", from, "held:" + accountId, "EX", 30 * 86400);
      }
      const updated = { ...user, onlineId: name, psn: psnOf(user) };
      await setJSON("puser:" + accountId, updated);
      const st = await getJSON("stats:" + accountId);
      if (st) await setJSON("stats:" + accountId, { ...st, onlineId: name });
      return send(res, 200, { user: await publicUser(updated) });
    }

    if (action === "profile" && req.method === "POST") {
      const { accountId, user } = await requireUser(req);
      if (!["pubblico", "privato"].includes(body.v)) throw new PsnError("bad", "Scelta non valida.", 400);
      await rateLimit("profile:" + accountId, 60, 3600);
      const priv = body.v === "privato" ? 1 : undefined;
      await setJSON("puser:" + accountId, { ...user, priv });
      await cmd(priv ? "SADD" : "SREM", "privs", accountId);
      const st = await getJSON("stats:" + accountId);
      if (st) await setJSON("stats:" + accountId, { ...st, priv });
      return send(res, 200, { ok: true });
    }

    if (action === "hours" && req.method === "POST") {
      const { accountId, user } = await requireUser(req);
      if (!["amici", "io"].includes(body.v)) throw new PsnError("bad", "Scelta non valida.", 400);
      await rateLimit("hours:" + accountId, 60, 3600);
      await setJSON("puser:" + accountId, { ...user, hrs: body.v });
      return send(res, 200, { ok: true });
    }

    if (action === "color" && req.method === "POST") {
      const { accountId, user } = await requireUser(req);
      if (!COLORS.includes(body.color)) throw new PsnError("bad_color", "Stile non valido.", 400);
      await rateLimit("color:" + accountId, 60, 3600);
      await setJSON("puser:" + accountId, { ...user, color: body.color });
      return send(res, 200, { ok: true });
    }

    if (action === "avatar" && req.method === "POST") {
      const { accountId, user } = await requireUser(req);
      await rateLimit("avatar:" + accountId, 20, 3600, "Hai cambiato foto troppe volte: riprova tra un'ora.");
      const psn = psnOf(user);
      let updated;
      if (!body.data) {
        await cmd("DEL", "pic:" + accountId);
        updated = { ...user, psn, pic: 0, avatar: (psn && psn.avatar) || "" };
      } else {
        // la pagina la rimpicciolisce e la salva sempre in JPEG: qui si accetta solo quello
        const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(body.data));
        const buf = m && m[1].length < 120000 ? Buffer.from(m[1], "base64") : null;
        if (!buf || buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) throw new PsnError("bad_image", "Questa immagine non va bene: prova con un'altra foto.", 400);
        await cmd("SET", "pic:" + accountId, m[1]);
        const v = Date.now();
        updated = { ...user, psn, pic: v, avatar: `${SITE}/api/auth?action=pic&id=${accountId}&v=${v}` };
      }
      await setJSON("puser:" + accountId, updated);
      const st = await getJSON("stats:" + accountId);
      if (st) await setJSON("stats:" + accountId, { ...st, avatar: updated.avatar });
      return send(res, 200, { user: await publicUser(updated) });
    }

    if (action === "psnunlink" && req.method === "POST") {
      const { accountId, user, psn } = await requireUser(req);
      if (psn && (await cmd("GET", "extuser:psn:" + psn.id)) === accountId) await cmd("DEL", "extuser:psn:" + psn.id);
      await dropOverlay(accountId);
      const updated = { ...user, psn: null, verified: false, avatar: user.pic ? user.avatar : "" };
      await setJSON("puser:" + accountId, updated);
      return send(res, 200, { user: await publicUser(updated), stats: publicStats(await refreshStats(accountId)) });
    }

    if (action === "logout" && req.method === "POST") {
      const { accountId, token } = await requireUser(req);
      await cmd("DEL", "sess:" + token);
      await cmd("SREM", "usess:" + accountId, token);
      keepLogin(res, "");
      return send(res, 200, { ok: true });
    }

    if (action === "delete" && req.method === "POST") {
      const { accountId, user } = await requireUser(req);
      if (!(await guardedCheck(req, accountId, String(body.password || ""), await getJSON("pw:" + accountId))))
        throw new PsnError("wrong_password", "Password sbagliata: l'account non è stato cancellato.", 403);
      await deleteAccount(accountId, user);
      keepLogin(res, "");
      return send(res, 200, { ok: true });
    }

    if (action === "vstart" && req.method === "POST") {
      // collega o verifica il PSN: un codice casuale da mettere nella descrizione ("Informazioni") del profilo
      const { accountId, user, psn } = await requireUser(req);
      if (psn && psn.verified) return send(res, 200, { verified: true, user: await publicUser(user) });
      const name = psn ? psn.name : String(body.user || "").trim();
      checkPsnName(name);
      await rateLimit("vstart:" + accountId, 10, 1800, "Troppi tentativi: riprova tra mezz'ora.");
      const profile = await findProfile(name);
      const id = String(profile.accountId);
      if (psn && id !== String(psn.id)) throw new PsnError("mismatch", "Il profilo PSN non corrisponde a questo account.", 409);
      const owner = await psnOwner(id);
      if (owner && owner !== accountId) {
        const p = psnOf(await getJSON("puser:" + owner));
        if (p && p.verified) throw new PsnError("taken", `Il profilo PSN "${profile.onlineId}" è già collegato e verificato da un altro account del sito.`, 409);
      }
      const code = makeCode();
      await setJSON("vpend:" + accountId, { code, tries: 0, id, name: profile.onlineId }, 1800);
      return send(res, 200, { code, name: profile.onlineId });
    }

    if (action === "vcheck" && req.method === "POST") {
      const { accountId, user } = await requireUser(req);
      const pend = await getJSON("vpend:" + accountId);
      if (!pend || !pend.id) throw new PsnError("expired", "Il codice è scaduto: generane uno nuovo.", 410);
      if (pend.tries >= 15) throw new PsnError("too_many", "Troppi tentativi: generane un codice nuovo tra un po'.", 429);
      pend.tries++;
      await setJSON("vpend:" + accountId, pend, 1800);
      const profile = await findProfile(pend.name);
      if (String(profile.accountId) !== pend.id) throw new PsnError("mismatch", "Il profilo PSN non corrisponde a questo account.", 409);
      if (!String(profile.aboutMe || "").toUpperCase().includes(pend.code))
        return send(res, 200, { verified: false, message: `Non vedo ancora il codice ${pend.code} nella descrizione del tuo profilo PSN. Se l'hai appena salvato, aspetta qualche secondo e riprova.` });
      // se un altro account lo usava senza averlo mai verificato, lo perde: il profilo è di chi ha messo il codice
      const owner = await psnOwner(pend.id);
      if (owner && owner !== accountId) {
        const o = await getJSON("puser:" + owner);
        const p = psnOf(o);
        if (p && p.verified) throw new PsnError("taken", "Questo profilo PSN è già collegato a un altro account del sito.", 409);
        if (o) {
          await setJSON("puser:" + owner, { ...o, psn: null, verified: false, avatar: o.pic ? o.avatar : "" });
          await refreshStats(owner).catch(() => null);
        }
      }
      await cmd("SET", "extuser:psn:" + pend.id, accountId);
      await cmd("DEL", "vpend:" + accountId);
      await cmd("HDEL", "catseen", accountId);
      const avatar = pickAvatar(profile);
      const updated = { ...user, psn: { id: pend.id, name: profile.onlineId, avatar, verified: true }, verified: true, verifiedAt: Date.now(), avatar: user.pic ? user.avatar : avatar };
      await setJSON("puser:" + accountId, updated);
      let stats = null;
      try {
        stats = publicStats(await refreshStats(accountId));
      } catch {
        /* arriveranno al prossimo aggiornamento */
      }
      return send(res, 200, { verified: true, user: await publicUser(updated), stats });
    }

    if (action === "report" && req.method === "POST") {
      // segnalazione: qualcuno ha registrato il mio profilo PSN (la legge chi gestisce il sito, nella pagina Admin)
      const name = cleanName(body.user);
      const msg = String(body.message || "").replace(/[\u0000-\u001f]/g, " ").slice(0, 500);
      const n = +(await cmd("INCR", "reportrate")) || 0;
      if (n === 1) await cmd("EXPIRE", "reportrate", 3600);
      if (n > 50) throw new PsnError("too_many", "Troppe segnalazioni: riprova più tardi.", 429);
      await cmd("LPUSH", "reports", JSON.stringify({ user: name, message: msg, at: new Date().toISOString() }));
      await cmd("LTRIM", "reports", 0, 499);
      return send(res, 200, { ok: true });
    }

    send(res, 400, { error: "bad_action", message: "Richiesta non valida." });
  } catch (err) {
    fail(res, err);
  }
}
