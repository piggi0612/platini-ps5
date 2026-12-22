// Account collegati: Steam, Xbox, RetroAchievements. Ogni collegamento è verificato.
//  GET  ?action=status                    (login) → piattaforme attive e account collegati
//  POST ?action=start {p:"steam"|"xbox"}  (login) → indirizzo dell'accesso ufficiale
//  GET  ?action=return&p=steam|xbox       ← ritorno dall'accesso (il browser ci arriva da solo)
//  POST ?action=rastart {user}            (login) → codice da mettere nel motto di RetroAchievements
//  POST ?action=racheck                   (login) → controlla il codice e collega
//  POST ?action=unlink {p}                (login)
//  GET  ?action=titles&p=…                (login) → giochi con obiettivi
//  GET  ?action=game&p=…&id=…             (login) → obiettivi di un gioco
import crypto from "node:crypto";
import { send, fail, PsnError } from "../lib/psn.js";
import { cmd, getJSON, setJSON, delMatching } from "../lib/db.js";
import { requireUser } from "../lib/session.js";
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
}
/** Riepilogo pubblico per il profilo (lo vedono gli altri utenti registrati). */
async function saveSummary(acc, p, link, titles) {
  const st = await getJSON("stats:" + acc);
  if (!st) return;
  const done = titles.filter((t) => (t.total ? t.earned >= t.total : t.progress >= 100) || t.mastered).length;
  st.links = st.links || {};
  st.links[p] = {
    name: link.name,
    avatar: link.avatar || "",
    games: titles.length,
    completed: done,
    earned: titles.reduce((a, t) => a + (t.earned || 0), 0),
    gs: p === "xbox" ? titles.reduce((a, t) => a + (t.gs || 0), 0) : undefined,
    at: Date.now(),
  };
  await setJSON("stats:" + acc, st);
}
function redirect(res, url) {
  res.statusCode = 302;
  res.setHeader("Location", url);
  res.setHeader("Cache-Control", "no-store");
  res.end();
}

export default async function handler(req, res) {
  const action = String(req.query.action || "");
  const body = (req.body && typeof req.body === "object" ? req.body : {}) || {};
  let p = String(req.query.p || body.p || "");
  // se OpenXBL aggiunge "?code=" a un indirizzo che ha già dei parametri, il codice finisce dentro p
  const glued = /^xbox\?code=(.+)$/.exec(p);
  if (glued) p = "xbox";
  try {
    /* ---------- ritorno dall'accesso ufficiale (senza intestazione di login: si usa lo "stato") ---------- */
    if (action === "return") {
      const back = (q) => redirect(res, "/?v=link&" + q);
      try {
        if (p === "steam") {
          const acc = await cmd("GET", "lstate:" + String(req.query.st || ""));
          if (!acc) return back("err=" + encodeURIComponent("Il collegamento è scaduto: riprova dal Profilo."));
          await cmd("DEL", "lstate:" + req.query.st);
          const id = await X.steamVerify(req.query);
          const prof = await X.steamProfile(id);
          await saveLink(acc, "steam", { id, name: prof.name, avatar: prof.avatar });
          return back("ok=steam");
        }
        if (p === "xbox") {
          const cookie = /(?:^|;\s*)pl_state=([a-f0-9]{32})/.exec(req.headers.cookie || "");
          const acc = cookie && (await cmd("GET", "lstate:" + cookie[1]));
          if (!acc) return back("err=" + encodeURIComponent("Il collegamento è scaduto: riprova dal Profilo."));
          await cmd("DEL", "lstate:" + cookie[1]);
          res.setHeader("Set-Cookie", "pl_state=; Path=/api/ext; Max-Age=0; HttpOnly; Secure; SameSite=Lax");
          const c = await X.xboxClaim(String(req.query.code || (glued && glued[1]) || ""));
          await saveLink(acc, "xbox", { id: c.xuid, name: c.gamertag, avatar: c.avatar });
          await cmd("SET", "xblkey:" + acc, c.key);
          return back("ok=xbox");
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
          // Xbox ha un limite di richieste all'ora: la lista si rilegge al massimo ogni 15 minuti
          const tk = `xbt:${me}:${link.id}`; // con l'id Xbox: cambiando account non restano i giochi del precedente
          titles = await getJSON(tk);
          if (!titles || req.query.force === "1") {
            titles = await X.xboxTitles(await cmd("GET", "xblkey:" + me));
            if (titles.length) await setJSON(tk, titles, 15 * 60);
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
          trophies = await X.xboxGame(await cmd("GET", "xblkey:" + me), link.id, id);
          if (trophies.length) await setJSON(ck, trophies, 30 * 86400);
        }
      }
      else trophies = await X.raGame(link.name, id);
      return send(res, 200, { trophies });
    }

    if (req.method !== "POST") throw new PsnError("method", "Richiesta non valida.", 405);

    if (action === "start") {
      if (p === "steam" && !X.steamReady()) throw new PsnError("not_ready", "Steam non è ancora attivo sul sito.", 503);
      if (p === "xbox" && !X.xboxReady()) throw new PsnError("not_ready", "Xbox non è ancora attivo sul sito.", 503);
      if (p !== "steam" && p !== "xbox") throw new PsnError("bad", "Piattaforma non valida.", 400);
      const st = crypto.randomBytes(16).toString("hex");
      await cmd("SET", "lstate:" + st, me, "EX", 600);
      if (p === "steam") return send(res, 200, { url: X.steamLoginUrl(`${origin(req)}/api/ext?action=return&p=steam&st=${st}`) });
      res.setHeader("Set-Cookie", `pl_state=${st}; Path=/api/ext; Max-Age=600; HttpOnly; Secure; SameSite=Lax`);
      return send(res, 200, { url: X.xboxLoginUrl() });
    }

    if (action === "rastart") {
      const user = String(body.user || "").trim();
      if (!/^[A-Za-z0-9_]{2,30}$/.test(user)) throw new PsnError("bad", "Nome utente RetroAchievements non valido.", 400);
      const prof = await X.raProfile(user);
      const owner = await cmd("GET", `extuser:ra:${prof.id}`);
      if (owner && owner !== me) throw new PsnError("taken", "Questo account RetroAchievements è già collegato a un altro utente del sito.", 409);
      const code = "PLAT-" + crypto.randomBytes(3).toString("hex").toUpperCase();
      await cmd("SET", "rapend:" + me, JSON.stringify({ user: prof.name, code }), "EX", 1800);
      return send(res, 200, { code, user: prof.name });
    }

    if (action === "racheck") {
      const pend = await getJSON("rapend:" + me);
      if (!pend) throw new PsnError("expired", "Il codice è scaduto: ricomincia.", 400);
      const n = +(await cmd("INCR", "rl:racheck:" + me)) || 0;
      if (n === 1) await cmd("EXPIRE", "rl:racheck:" + me, 1800);
      if (n > 15) throw new PsnError("too_many", "Troppi tentativi: riprova tra mezz'ora.", 429);
      const prof = await X.raProfile(pend.user);
      if (!prof.motto.includes(pend.code)) throw new PsnError("not_found", `Non trovo il codice ${pend.code} nel motto del profilo. Salvalo e riprova (a volte serve un minuto).`, 400);
      await saveLink(me, "ra", { id: prof.id, name: prof.name, avatar: prof.avatar });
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
      const st = await getJSON("stats:" + me);
      if (st && st.links) {
        delete st.links[p];
        await setJSON("stats:" + me, st);
      }
      return send(res, 200, { ok: true });
    }

    throw new PsnError("bad_action", "Azione non valida.", 400);
  } catch (err) {
    fail(res, err);
  }
}
