// Accesso con nome PSN + password.
//  POST /api/auth?action=register { user, password, privacy:true } → { token, user, stats }
//  POST /api/auth?action=login    { user, password }               → { token, user, stats }
//  GET  /api/auth?action=me                (login)                  → { user, stats }
//  POST /api/auth?action=logout            (login)
//  POST /api/auth?action=delete   { password } (login)              → cancella account e tutti i dati
//  POST /api/auth?action=report   { user, message }                → segnala un profilo registrato da altri
//  POST /api/auth?action=vstart           (login)                  → { code } da mettere nella descrizione PSN
//  POST /api/auth?action=vcheck           (login)                  → { verified }
import { deleteCommunity } from "../lib/community.js";
import { getProfileFromUserName } from "psn-api";
import crypto from "node:crypto";
import { getAuth, send, fail, PsnError } from "../lib/psn.js";
import { cmd, getJSON, setJSON, mgetJSON } from "../lib/db.js";
import { createSession, requireUser, refreshStats, publicStats, hashPassword, checkPassword } from "../lib/session.js";

const pickAvatar = (p) => {
  const a = p.avatarUrls || [];
  return ((a.find((x) => x.size === "l") || a[a.length - 1] || {}).avatarUrl || "").replace(/^http:\/\//, "https://");
};
const publicUser = (u) => ({ accountId: u.accountId, onlineId: u.onlineId, avatar: u.avatar || "", since: u.since, verified: !!u.verified });

function makeCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  for (const b of crypto.randomBytes(6)) c += abc[b % abc.length];
  return "PLAT-" + c;
}

function checkName(name) {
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
      const name = String(body.user || "").trim();
      checkName(name);
      checkPw(body.password);
      if (body.privacy !== true) throw new PsnError("privacy", "Per registrarti devi accettare l'informativa privacy.", 400);
      if (body.age14 !== true) throw new PsnError("age", "Per registrarti devi avere almeno 14 anni.", 400);
      const profile = await findProfile(name);
      const accountId = String(profile.accountId);
      if (await cmd("EXISTS", "pw:" + accountId))
        throw new PsnError("taken", `Il profilo "${profile.onlineId}" ha già un account: usa "Entra". Se non sei stato tu a registrarlo, usa "Segnala" nella pagina Profilo.`, 409);
      await setJSON("pw:" + accountId, await hashPassword(body.password));
      await cmd("SET", "name:" + profile.onlineId.toLowerCase(), accountId);
      const user = { accountId, onlineId: profile.onlineId, avatar: pickAvatar(profile), since: Date.now() };
      await setJSON("puser:" + accountId, user);
      const token = await createSession(accountId);
      let stats = null;
      try {
        stats = publicStats(await refreshStats(accountId, user));
      } catch {
        /* arriveranno al prossimo aggiornamento */
      }
      return send(res, 200, { token, user: publicUser(user), stats });
    }

    if (action === "login" && req.method === "POST") {
      const name = String(body.user || "").trim();
      checkName(name);
      if (typeof body.password !== "string" || !body.password) throw new PsnError("bad_password", "Scrivi la password.", 400);
      let accountId = await cmd("GET", "name:" + name.toLowerCase());
      if (!accountId) accountId = String((await findProfile(name)).accountId);
      // massimo 10 tentativi sbagliati ogni 15 minuti
      const fails = +(await cmd("GET", "fail:" + accountId)) || 0;
      if (fails >= 10) throw new PsnError("too_many", "Troppi tentativi sbagliati: riprova tra 15 minuti.", 429);
      const stored = await getJSON("pw:" + accountId);
      if (!stored) throw new PsnError("no_account", `Il profilo "${name}" non ha ancora un account: tocca "Registrati".`, 404);
      if (!(await checkPassword(body.password, stored))) {
        await cmd("INCR", "fail:" + accountId);
        await cmd("EXPIRE", "fail:" + accountId, 900);
        throw new PsnError("wrong_password", "Password sbagliata.", 401);
      }
      await cmd("DEL", "fail:" + accountId);
      const user = (await getJSON("puser:" + accountId)) || { accountId, onlineId: name };
      const token = await createSession(accountId);
      const stats = publicStats(await getJSON("stats:" + accountId));
      return send(res, 200, { token, user: publicUser(user), stats });
    }

    if (action === "me") {
      const { accountId, user } = await requireUser(req);
      return send(res, 200, { user: publicUser(user), stats: publicStats(await getJSON("stats:" + accountId)) });
    }

    if (action === "logout" && req.method === "POST") {
      const { accountId, token } = await requireUser(req);
      await cmd("DEL", "sess:" + token);
      await cmd("SREM", "usess:" + accountId, token);
      return send(res, 200, { ok: true });
    }

    if (action === "delete" && req.method === "POST") {
      const { accountId, user } = await requireUser(req);
      if (!(await checkPassword(String(body.password || ""), await getJSON("pw:" + accountId))))
        throw new PsnError("wrong_password", "Password sbagliata: l'account non è stato cancellato.", 403);
      // esce da tutti i gruppi (e cancella i gruppi rimasti vuoti)
      const codes = (await cmd("SMEMBERS", "ugroups:" + accountId)) || [];
      const groups = await mgetJSON(codes.map((c) => "group:" + c));
      for (const g of groups) {
        if (!g) continue;
        for (const c of g.challenges || []) {
          const k = "ccom:" + g.code + ":" + c.id;
          const raw = (await cmd("HGETALL", k)) || [];
          for (let i = 1; i < raw.length; i += 2) {
            try {
              if (JSON.parse(raw[i]).by === accountId) await cmd("HDEL", k, raw[i - 1]);
            } catch {}
          }
        }
        g.members = g.members.filter((m) => m !== accountId);
        for (const c of (g.challenges || []).filter((c) => c.by === accountId || !g.members.length)) await cmd("DEL", "ccom:" + g.code + ":" + c.id);
        g.challenges = (g.challenges || []).filter((c) => c.by !== accountId);
        if (!g.members.length) await cmd("ZREM", "pubgroups", g.code);
        else if (g.public) await cmd("ZADD", "pubgroups", g.members.length, g.code);
        if (!g.members.length) await cmd("DEL", "group:" + g.code);
        else {
          if (g.owner === accountId) g.owner = g.members[0];
          await setJSON("group:" + g.code, g);
        }
      }
      await deleteCommunity(accountId);
      const sessions = (await cmd("SMEMBERS", "usess:" + accountId)) || [];
      for (const t of sessions) await cmd("DEL", "sess:" + t);
      await cmd("DEL", "pw:" + accountId, "puser:" + accountId, "vpend:" + accountId, "data:" + accountId, "stats:" + accountId, "ugroups:" + accountId, "usess:" + accountId, "fail:" + accountId);
      if (user.onlineId) await cmd("DEL", "name:" + String(user.onlineId).toLowerCase());
      await cmd("ZREM", "board", accountId);
      return send(res, 200, { ok: true });
    }

    if (action === "vstart" && req.method === "POST") {
      // verifica: genera un codice casuale da mettere nella descrizione ("Informazioni") del profilo PSN
      const { accountId, user } = await requireUser(req);
      if (user.verified) return send(res, 200, { verified: true });
      const code = makeCode();
      await setJSON("vpend:" + accountId, { code, tries: 0 }, 1800);
      return send(res, 200, { code });
    }

    if (action === "vcheck" && req.method === "POST") {
      const { accountId, user } = await requireUser(req);
      const pend = await getJSON("vpend:" + accountId);
      if (!pend) throw new PsnError("expired", "Il codice è scaduto: generane uno nuovo.", 410);
      if (pend.tries >= 15) throw new PsnError("too_many", "Troppi tentativi: generane un codice nuovo tra un po'.", 429);
      pend.tries++;
      await setJSON("vpend:" + accountId, pend, 1800);
      const profile = await findProfile(user.onlineId);
      if (String(profile.accountId) !== accountId) throw new PsnError("mismatch", "Il profilo PSN non corrisponde a questo account.", 409);
      if (!String(profile.aboutMe || "").toUpperCase().includes(pend.code))
        return send(res, 200, { verified: false, message: `Non vedo ancora il codice ${pend.code} nella descrizione del tuo profilo PSN. Se l'hai appena salvato, aspetta qualche secondo e riprova.` });
      await cmd("DEL", "vpend:" + accountId);
      const updated = { ...user, verified: true, verifiedAt: Date.now() };
      await setJSON("puser:" + accountId, updated);
      const st = await getJSON("stats:" + accountId);
      if (st) await setJSON("stats:" + accountId, { ...st, verified: true });
      return send(res, 200, { verified: true, user: publicUser(updated) });
    }

    if (action === "report" && req.method === "POST") {
      // segnalazione: qualcuno ha registrato il mio profilo PSN (la legge chi gestisce il sito, dal database)
      const name = String(body.user || "").trim();
      checkName(name);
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
