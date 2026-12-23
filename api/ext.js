// Account collegati: Steam, Xbox, RetroAchievements. Ogni collegamento è verificato.
//  GET  ?action=status                    (login) → piattaforme attive e account collegati
//  POST ?action=start {p:"steam"}         (login) → indirizzo dell'accesso ufficiale
//  GET  ?action=return&p=steam            ← ritorno dall'accesso (il browser ci arriva da solo)
//  POST ?action=rastart {p,user}          (login) → codice da mettere nel profilo (motto di RetroAchievements o biografia di Xbox)
//  POST ?action=racheck                   (login) → controlla il codice e collega
//  POST ?action=unlink {p}                (login)
//  GET  ?action=titles&p=…                (login) → giochi con obiettivi
//  GET  ?action=game&p=…&id=…             (login) → obiettivi di un gioco
import crypto from "node:crypto";
import { send, fail, PsnError } from "../lib/psn.js";
import { cmd, getJSON, setJSON, delMatching } from "../lib/db.js";
import { requireUser, rankUser, isVerified } from "../lib/session.js";
import * as X from "../lib/ext.js";

const P = ["steam", "xbox", "ra"];
const NAMES = { steam: "Steam", xbox: "Xbox", ra: "RetroAchievements" };
const origin = (req) => "https://" + (req.headers["x-forwarded-host"] || req.headers.host || "platini-ps5.vercel.app");

async function getLink(acc, p) {
  const v = await cmd("HGET", "links:" + acc, p);
  try {
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}
async function saveLink(acc, p, info) {
  const owner = await cmd("GET", `extuser:${p}:${info.id}`);
  if (owner && owner !== acc) throw new PsnError("taken", `Questo account ${NAMES[p]} è già collegato a un altro utente del sito.`, 409);
  const old = await getLink(acc, p);
  if (old && old.id !== info.id) await cmd("DEL", `extuser:${p}:${old.id}`);
  await cmd("SET", `extuser:${p}:${info.id}`, acc);
  await cmd("HSET", "links:" + acc, p, JSON.stringify({ ...info, at: Date.now() }));
  await markVerified(acc);
}
/** Riepilogo pubblico per il profilo (lo vedono gli altri utenti registrati). */
async function saveSummary(acc, p, link, titles) {
  const st = await getJSON("stats:" + acc);
  if (!st) return;
  // progressi letti gioco per gioco: Steam non li dà nella lista, Xbox non sempre
  const raw = (await cmd("HGETALL", `xprog:${acc}:${p}`)) || [];
  const seen = {};
  for (let i = 0; i < raw.length; i += 2) seen[raw[i]] = String(raw[i + 1]).split("/").map(Number);
  let done = 0,
    earned = 0;
  for (const t of titles) {
    const s = seen[String(t.id).split(":")[1]];
    const e = Math.max(t.earned || 0, s ? s[0] : 0);
    earned += e;
    if (t.mastered || (s && s[1] ? s[0] >= s[1] : t.total ? t.earned >= t.total : t.progress >= 100)) done++;
  }
  st.links = st.links || {};
  st.links[p] = {
    name: link.name,
    avatar: link.avatar || "",
    games: titles.length,
    completed: done,
    earned,
    gs: p === "xbox" ? titles.reduce((a, t) => a + (t.gs || 0), 0) : undefined,
    at: Date.now(),
  };
  await setJSON("stats:" + acc, st);
  await rankUser(st);
}
/** Segna nel profilo se c'è almeno un account collegato e verificato. */
async function markVerified(acc) {
  const st = await getJSON("stats:" + acc);
  if (st) await setJSON("stats:" + acc, { ...st, verified: await isVerified(acc, await getJSON("puser:" + acc)) });
}
/** Il ritorno da Steam vale solo nel browser da cui si è partiti: lo prova questo cookie. */
const LCOOKIE = "steamlink";
const setLinkCookie = (res, v, secs) => res.setHeader("Set-Cookie", `${LCOOKIE}=${v}; Path=/api/ext; Max-Age=${secs}; HttpOnly; Secure; SameSite=Lax`);
function linkCookie(req) {
  const m = new RegExp("(?:^|;\\s*)" + LCOOKIE + "=([a-f0-9]{32})(?:;|$)").exec(String(req.headers.cookie || ""));
  return m ? m[1] : "";
}
const steamReturn = (req, st) => `${origin(req)}/api/ext?action=return&p=steam&st=${st}`;
function redirect(res, url) {
  res.statusCode = 302;
  res.setHeader("Location", url);
  res.setHeader("Cache-Control", "no-store");
  res.end();
}

export default async function handler(req, res) {
  const action = String(req.query.action || "");
  const body = (req.body && typeof req.body === "object" ? req.body : {}) || {};
  const p = String(req.query.p || body.p || "");
  try {
    /* ---------- ritorno dall'accesso ufficiale (senza intestazione di login: si usa lo "stato") ---------- */
    if (action === "return") {
      const back = (q) => redirect(res, "/?v=link&" + q);
      try {
        if (p === "steam") {
          const st = String(req.query.st || "");
          const pend = await getJSON("lstate:" + st);
          if (!pend || !pend.acc) return back("err=" + encodeURIComponent("Il collegamento è scaduto: riprova dal Profilo."));
          if (!pend.nonce || linkCookie(req) !== pend.nonce) return back("err=" + encodeURIComponent("Il collegamento è partito da un altro browser o dispositivo: riprova dal tuo Profilo."));
          await cmd("DEL", "lstate:" + st);
          setLinkCookie(res, "", 0);
          const id = await X.steamVerify(req.query, steamReturn(req, st));
          const acc = pend.acc;
          const prof = await X.steamProfile(id);
          await saveLink(acc, "steam", { id, name: prof.name, avatar: prof.avatar });
          return back("ok=steam");
        }
        return back("err=" + encodeURIComponent("Piattaforma sconosciuta."));
      } catch (e) {
        return back("err=" + encodeURIComponent(e.message || "Collegamento non riuscito."));
      }
    }

    const { accountId: me } = await requireUser(req);

    if (action === "status") {
      const raw = (await cmd("HGETALL", "links:" + me)) || [];
      const links = {};
      for (let i = 0; i < raw.length; i += 2) {
        try {
          links[raw[i]] = JSON.parse(raw[i + 1]);
        } catch {}
      }
      return send(res, 200, {
        providers: {
          steam: { ready: X.steamReady(), linked: links.steam || null },
          xbox: { ready: X.xboxReady(), linked: links.xbox || null },
          ra: { ready: X.raReady(), linked: links.ra || null },
        },
      });
    }

    if (action === "titles" || action === "game") {
      if (!P.includes(p)) throw new PsnError("bad", "Piattaforma non valida.", 400);
      const link = await getLink(me, p);
      if (!link) throw new PsnError("not_linked", `Account ${NAMES[p]} non collegato.`, 400);
      if (action === "titles") {
        let titles;
        if (p === "steam") titles = await X.steamTitles(link.id);
        else if (p === "xbox") {
          // Xbox ha un limite di richieste all'ora: la lista si rilegge al massimo ogni 30 minuti
          const tk = `xbt:${me}:${link.id}`; // con l'id Xbox: cambiando account non restano i giochi del precedente
          titles = await getJSON(tk);
          if (!titles || req.query.force === "1") {
            titles = await X.xboxTitles(link.id);
            // lista vuota = quasi sempre privacy: meglio dirlo che far sparire i giochi già caricati
            if (!titles.length) throw new PsnError("private", "Xbox non mostra i tuoi giochi: nelle impostazioni di privacy Xbox permetti a tutti di vedere giochi e obiettivi, poi riprova.", 403);
            await setJSON(tk, titles, 30 * 60);
          }
        }
        else titles = await X.raTitles(link.name);
        await saveSummary(me, p, link, titles);
        return send(res, 200, { titles });
      }
      const id = String(req.query.id || "");
      if (!/^\d{1,12}$/.test(id)) throw new PsnError("bad", "Gioco non valido.", 400);
      let trophies;
      if (p === "steam") trophies = await X.steamGame(link.id, id);
      else if (p === "xbox") {
        // gli obiettivi di un gioco si rileggono solo se nel frattempo ne hai sbloccati di nuovi
        const ck = `xbg:${me}:${link.id}:${id}:${String(req.query.e || "")}`;
        trophies = await getJSON(ck);
        if (!trophies) {
          trophies = await X.xboxGame(link.id, id);
          if (trophies.length) await setJSON(ck, trophies, 30 * 86400);
        }
      }
      else trophies = await X.raGame(link.name, id);
      if (trophies.length && !trophies.priv) await cmd("HSET", `xprog:${me}:${p}`, id, trophies.filter((t) => t.done).length + "/" + trophies.length);
      return send(res, 200, { trophies, priv: !!trophies.priv });
    }

    if (req.method !== "POST") throw new PsnError("method", "Richiesta non valida.", 405);

    if (action === "start") {
      if (p === "steam" && !X.steamReady()) throw new PsnError("not_ready", "Steam non è ancora attivo sul sito.", 503);
      if (p === "xbox") throw new PsnError("reload", "Il collegamento Xbox è cambiato: ricarica la pagina e riprova.", 400);
      if (p !== "steam") throw new PsnError("bad", "Piattaforma non valida.", 400);
      const st = crypto.randomBytes(16).toString("hex");
      const nonce = crypto.randomBytes(16).toString("hex");
      await setJSON("lstate:" + st, { acc: me, nonce }, 600);
      setLinkCookie(res, nonce, 600);
      return send(res, 200, { url: X.steamLoginUrl(steamReturn(req, st)) });
    }

    /* ---------- RetroAchievements e Xbox: si dimostra che il profilo è proprio con un codice ---------- */
    const cp = p === "xbox" ? "xbox" : "ra";
    const codeProfile = async (user) => {
      if (cp === "ra") {
        const f = await X.raProfile(user);
        return { ...f, text: f.motto };
      }
      const f = await X.xboxProfile(user);
      return { ...f, text: f.bio };
    };

    if (action === "rastart") {
      const user = String(body.user || "").replace(cp === "xbox" ? /#/g : /$^/, "").replace(/\s+/g, " ").trim();
      const good = cp === "xbox" ? /^[\p{L}\p{M}\p{N} ]{1,20}$/u : /^[A-Za-z0-9_]{2,30}$/;
      if (!good.test(user)) throw new PsnError("bad", cp === "xbox" ? "Gamertag Xbox non valido." : "Nome utente RetroAchievements non valido.", 400);
      const n = +(await cmd("INCR", "rl:rastart:" + me)) || 0;
      if (n === 1) await cmd("EXPIRE", "rl:rastart:" + me, 1800);
      if (n > 10) throw new PsnError("too_many", "Troppi tentativi: riprova tra mezz'ora.", 429);
      const prof = await codeProfile(user);
      const owner = await cmd("GET", `extuser:${cp}:${prof.id}`);
      if (owner && owner !== me) throw new PsnError("taken", `Questo account ${NAMES[cp]} è già collegato a un altro utente del sito.`, 409);
      const code = "PLAT-" + crypto.randomBytes(3).toString("hex").toUpperCase();
      await cmd("SET", "rapend:" + me, JSON.stringify({ p: cp, id: prof.id, user: prof.name, code }), "EX", 1800);
      return send(res, 200, { code, user: prof.name });
    }

    if (action === "racheck") {
      const pend = await getJSON("rapend:" + me);
      if (!pend || (pend.p || "ra") !== cp) throw new PsnError("expired", "Il codice è scaduto: ricomincia.", 400);
      const n = +(await cmd("INCR", "rl:racheck:" + me)) || 0;
      if (n === 1) await cmd("EXPIRE", "rl:racheck:" + me, 1800);
      if (n > 15) throw new PsnError("too_many", "Troppi tentativi: riprova tra mezz'ora.", 429);
      const prof = await codeProfile(pend.user);
      if ((pend.id && prof.id !== pend.id) || !prof.text.toUpperCase().includes(pend.code)) throw new PsnError("not_found", `Non trovo il codice ${pend.code} ${cp === "xbox" ? "nella biografia Xbox" : "nel motto del profilo"}. Salvalo e riprova (a volte serve un minuto).`, 400);
      await saveLink(me, cp, { id: prof.id, name: prof.name, avatar: prof.avatar });
      await cmd("DEL", "rapend:" + me);
      return send(res, 200, { ok: true, name: prof.name });
    }

    if (action === "unlink") {
      if (!P.includes(p)) throw new PsnError("bad", "Piattaforma non valida.", 400);
      const link = await getLink(me, p);
      if (link) await cmd("DEL", `extuser:${p}:${link.id}`);
      await cmd("HDEL", "links:" + me, p);
      if (p === "xbox") {
        await cmd("DEL", "xblkey:" + me);
        await delMatching(`xb[tg]:${me}:*`);
      }
      await cmd("DEL", `xprog:${me}:${p}`);
      const st = await getJSON("stats:" + me);
      if (st && st.links) {
        delete st.links[p];
        await setJSON("stats:" + me, st);
        await rankUser(st);
      }
      await markVerified(me);
      return send(res, 200, { ok: true });
    }

    throw new PsnError("bad_action", "Azione non valida.", 400);
  } catch (err) {
    fail(res, err);
  }
}
