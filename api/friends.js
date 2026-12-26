// Amici, richieste di amicizia, profili degli utenti e chat privata tra amici. Tutto richiede l'accesso.
//  GET  ?action=summary                → richieste ricevute e messaggi non letti (per i pallini rossi)
//  GET  ?action=list                   → amici, richieste ricevute e inviate
//  GET  ?action=user&id=ACCOUNT        → profilo pubblico di un utente registrato
//  GET  ?action=game&id=ACCOUNT&np=… → un gioco del suo profilo: trofei presi, date e ore (solo tra amici)
//  GET  ?action=search&q=NOME          → cerca un utente registrato per nome
//  GET  ?action=chat&id=ACCOUNT        → messaggi con un amico (e li segna come letti)
//  POST ?action=request|accept|decline|cancel|remove {id}
//  POST ?action=send {id,text}         → manda un messaggio a un amico
//  POST ?action=psnsync                → aggiunge gli amici di tutte le piattaforme collegate già registrati
import crypto from "node:crypto";
import { getUserTrophiesEarnedForTitle } from "psn-api";
import { send, fail, PsnError, getAuth, psnOk, LANG } from "../lib/psn.js";
import { cmd, pipe, getJSON, mgetJSON } from "../lib/db.js";
import { requireUser, publicStats, nameOnly, nameKey, psnOf } from "../lib/session.js";
import { readList, versions, catKey } from "../lib/catalog.js";
import { playOf } from "../lib/h-playtime.js";
import { notify } from "../lib/notify.js";
import { parse, cleanText, rateLimit, areFriends, makeFriends, unfriend, chatKey, friendSync } from "../lib/community.js";

const okId = (id) => /^\d{5,25}$/.test(String(id || ""));
const hashObj = (raw) => {
  const o = {};
  for (let i = 0; i < (raw || []).length; i += 2) o[raw[i]] = raw[i + 1];
  return o;
};

/** Con `open` si vedono i numeri anche dei profili privati: solo per gli amici e per sé stessi. */
async function statsList(ids, open = false) {
  const st = await mgetJSON(ids.map((id) => "stats:" + id));
  return ids.map((id, i) => (st[i] && st[i].priv && !open ? nameOnly(st[i]) : publicStats(st[i])) || { accountId: id, onlineId: "?", plat: 0, total: 0, points: 0 });
}

export default async function handler(req, res) {
  const action = String(req.query.action || "");
  const body = (req.body && typeof req.body === "object" ? req.body : {}) || {};
  try {
    const { accountId: me } = await requireUser(req);

    if (action === "summary") {
      const [nreq, unread] = await pipe([
        ["HLEN", "freq:" + me],
        ["HGETALL", "unread:" + me],
      ]);
      const u = hashObj(unread);
      return send(res, 200, { requests: +nreq || 0, unread: Object.values(u).reduce((a, n) => a + (+n || 0), 0) });
    }

    if (action === "list") {
      const [fr, rin, rout, unread, lastSync] = await pipe([
        ["HGETALL", "fr:" + me],
        ["HGETALL", "freq:" + me],
        ["HGETALL", "fout:" + me],
        ["HGETALL", "unread:" + me],
        ["GET", "psnfsync:" + me],
      ]);
      const F = hashObj(fr),
        I = hashObj(rin),
        O = hashObj(rout),
        U = hashObj(unread);
      const fids = Object.keys(F);
      const lasts = fids.length ? await pipe(fids.map((id) => ["LRANGE", chatKey(me, id), -1, -1])) : [];
      const friends = (await statsList(fids, true)).map((s, i) => {
        const meta = parse(F[fids[i]]) || {};
        const last = parse((lasts[i] || [])[0]);
        return { ...s, since: meta.since, via: meta.via || (meta.psn ? "psn" : ""), unread: +U[fids[i]] || 0, last: last ? { text: last.text.slice(0, 80), at: last.at, mine: last.by === me } : null };
      });
      friends.sort((a, b) => (b.last ? b.last.at : 0) - (a.last ? a.last.at : 0) || b.plat - a.plat);
      return send(res, 200, {
        friends,
        incoming: await statsList(Object.keys(I)),
        outgoing: await statsList(Object.keys(O)),
        psnSync: lastSync ? +lastSync : null,
      });
    }

    if (action === "feed" || action === "board") {
      const raw = (await cmd("HGETALL", "fr:" + me)) || [];
      const fids = raw.filter((_, i) => i % 2 === 0);
      if (action === "board") {
        const st = await mgetJSON([me, ...fids].map((id) => "stats:" + id));
        const list = st.filter((s) => s && !s.ban).map(publicStats).sort((a, b) => b.plat - a.plat || b.points - a.points);
        return send(res, 200, { board: list });
      }
      const st = await mgetJSON(fids.map((id) => "stats:" + id));
      const now = Date.now(),
        items = [];
      st.forEach((s) => {
        if (!s || !s.titles || s.ban) return;
        for (const [np, t] of Object.entries(s.titles)) {
          const at = Date.parse(t[3] || "");
          if (!at) continue;
          const icon = /^https:\/\//.test(t[4] || "") ? t[4] : "";
          if (t[2] && now - at < 90 * 86400000) items.push({ type: "plat", who: s.accountId, onlineId: s.onlineId, avatar: s.avatar || "", verified: !!s.verified, name: t[0], icon, at });
          else if (!t[2] && t[1] > 0 && now - at < 14 * 86400000) items.push({ type: "play", who: s.accountId, onlineId: s.onlineId, avatar: s.avatar || "", verified: !!s.verified, name: t[0], icon, progress: t[1], at });
        }
      });
      items.sort((a, b) => b.at - a.at);
      return send(res, 200, { items: items.slice(0, 60) });
    }

    if (action === "user") {
      const id = String(req.query.id || "");
      if (!okId(id)) throw new PsnError("bad", "Utente non valido.", 400);
      const [st, pw, fr, rin, rout] = await Promise.all([getJSON("stats:" + id), cmd("EXISTS", "pw:" + id), cmd("HGET", "fr:" + me, id), cmd("HGET", "freq:" + me, id), cmd("HGET", "fout:" + me, id)]);
      if (!st || !+pw || st.ban) throw new PsnError("not_found", "Questo utente non è registrato sul sito.", 404);
      const rel = id === me ? "me" : fr ? "friend" : rin ? "in" : rout ? "out" : "none";
      // profilo privato: chi non è suo amico vede solo nome e foto
      if (st.priv && rel !== "me" && rel !== "friend") return send(res, 200, { user: nameOnly(st), priv: true, links: {}, badges: [], plats: [], platCount: 0, inProgress: [], friends: null, rel });
      const plats = Object.entries(st.titles || {})
        .filter(([, t]) => t[2])
        .map(([np, t]) => ({ np, name: t[0], date: t[3], icon: /^https:\/\//.test(t[4] || "") ? t[4] : "" }))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const inProgress = Object.entries(st.titles || {})
        .map(([np, t]) => [...t.slice(0, 5), np])
        .filter((t) => !t[2] && t[1] > 0)
        .sort((a, b) => String(b[3]).localeCompare(String(a[3])))
        .slice(0, 6)
        .map((t) => ({ np: t[5], name: t[0], progress: t[1], icon: /^https:\/\//.test(t[4] || "") ? t[4] : "" }));
      const nfr = await cmd("HLEN", "fr:" + id);
      return send(res, 200, { user: publicStats(st), links: st.links || {}, badges: st.badges || [], priv: !!st.priv, plats: plats.slice(0, 60), platCount: plats.length, inProgress, friends: +nfr || 0, rel });
    }

    if (action === "game") {
      const id = String(req.query.id || ""),
        np = String(req.query.np || "");
      if (!okId(id) || !/^NPWR\d{5}_\d{2}$/.test(np)) throw new PsnError("bad", "Gioco non valido.", 400);
      await rateLimit("fgame:" + me, 120, 3600, "Hai aperto troppi giochi: riprova tra un po'.");
      const [st, pw, owner, friend] = await Promise.all([getJSON("stats:" + id), cmd("EXISTS", "pw:" + id), getJSON("puser:" + id), id === me ? true : areFriends(me, id)]);
      if (st && st.priv && !friend) throw new PsnError("private_profile", "Questo profilo è privato: i giochi li vedono solo i suoi amici.", 403);
      const t = st && !st.ban && +pw && Object.hasOwn(st.titles || {}, np) ? st.titles[np] : null;
      if (!t) throw new PsnError("not_found", "Questo gioco non è più nel suo profilo.", 404);
      const ver = (await versions(catKey(t[0]))).find((v) => v[0] === np);
      const platform = ver ? ver[1] : "",
        svcs = ver ? [ver[2]] : ["trophy2", "trophy"];
      const psn = psnOf(owner);
      // senza amicizia si vede il gioco, non quando e come lo ha giocato
      const open = !!friend && !!psn && String(psn.id) === String(st.psnId);
      let mine = null,
        hid = "",
        svc = svcs[0];
      if (!friend) hid = "friend";
      else if (!open) hid = "psn";
      else {
        const auth = await getAuth();
        for (const s of svcs) {
          try {
            mine = psnOk(await getUserTrophiesEarnedForTitle(auth, psn.id, np, "all", { npServiceName: s, ...LANG }));
            svc = s;
            break;
          } catch (e) {
            if (e.code === "private") {
              hid = "psn";
              break;
            }
            if (s === svcs[svcs.length - 1]) throw e;
          }
        }
      }
      const got = new Map(((mine && mine.trophies) || []).map((x) => [String(x.trophyId), x]));
      // le ore si mostrano solo se il proprietario ha detto di sì, e solo di un profilo PlayStation verificato
      const askHours = !!mine && (id === me || (owner.hrs === "amici" && !!psn.verified));
      const [list, play] = await Promise.all([readList(np, svc, got.size), askHours ? getAuth().then((a) => playOf(a, psn.id, t[0], platform)).catch(() => null) : null]);
      return send(res, 200, {
        game: { np, name: t[0], icon: /^https:\/\//.test(t[4] || "") ? t[4] : "", platform, progress: t[1], plat: !!t[2] },
        groups: list.groups,
        trophies: list.trophies.map((x) => {
          const e = got.get(String(x.id)) || {};
          return { ...x, rate: e.trophyEarnedRate != null ? Number(e.trophyEarnedRate) : x.rate, done: !!e.earned, date: (e.earned && e.earnedDateTime) || null };
        }),
        hid,
        hours: !!askHours,
        play,
      });
    }

    if (action === "search") {
      const q = String(req.query.q || "").trim().slice(0, 40);
      if (q.length < 3) return send(res, 200, { results: [] });
      const id = String((await cmd("GET", nameKey(q))) || "");
      if (!okId(id) || !+(await cmd("EXISTS", "pw:" + id))) return send(res, 200, { results: [] });
      return send(res, 200, { results: await statsList([id], id === me || (await areFriends(me, id))) });
    }

    if (action === "chat") {
      const id = String(req.query.id || "");
      if (!okId(id) || !(await areFriends(me, id))) throw new PsnError("not_friend", "Potete scrivervi solo se siete amici.", 403);
      const raw = (await cmd("LRANGE", chatKey(me, id), -150, -1)) || [];
      await cmd("HDEL", "unread:" + me, id);
      const [other] = await statsList([id], true);
      return send(res, 200, {
        friend: other,
        messages: raw.map(parse).filter(Boolean).map((m) => ({ id: m.id, text: m.text, at: m.at, mine: m.by === me })),
      });
    }

    if (req.method !== "POST") throw new PsnError("method", "Richiesta non valida.", 405);
    const id = String(body.id || "");

    if (action === "psnsync") {
      const last = +(await cmd("GET", "psnfsync:" + me)) || 0;
      if (Date.now() - last < 5 * 60 * 1000 && !body.force) return send(res, 200, { added: [], hidden: [], failed: [], checked: [], skipped: true });
      return send(res, 200, await friendSync(me));
    }

    if (!okId(id) || id === me) throw new PsnError("bad", "Utente non valido.", 400);

    if (action === "request") {
      if (!+(await cmd("EXISTS", "pw:" + id))) throw new PsnError("not_found", "Questo utente non è registrato sul sito.", 404);
      if (await areFriends(me, id)) return send(res, 200, { ok: true, rel: "friend" });
      // se mi aveva già chiesto l'amicizia, diventiamo amici subito
      if (await cmd("HGET", "freq:" + me, id)) {
        await makeFriends(me, id);
        const st = (await getJSON("stats:" + me)) || {};
        await notify(id, "amici", { title: "Amicizia accettata 🤝", body: `${st.onlineId || "Un utente"} ha accettato la tua richiesta.`, url: "/?v=amici", tag: "amici" });
        return send(res, 200, { ok: true, rel: "friend" });
      }
      await rateLimit("freq:" + me, 30, 3600, "Hai mandato troppe richieste: riprova tra un'ora.");
      if ((+(await cmd("HLEN", "fout:" + me)) || 0) >= 100) throw new PsnError("too_many", "Hai troppe richieste in attesa: annullane qualcuna.", 400);
      const now = String(Date.now());
      await pipe([
        ["HSET", "freq:" + id, me, now],
        ["HSET", "fout:" + me, id, now],
      ]);
      const st = (await getJSON("stats:" + me)) || {};
      await notify(id, "amici", { title: "Richiesta di amicizia 👋", body: `${st.onlineId || "Un utente"} vuole essere tuo amico su Phantom Trophy.`, url: "/?v=amici", tag: "amici" });
      return send(res, 200, { ok: true, rel: "out" });
    }

    if (action === "accept") {
      if (!(await cmd("HGET", "freq:" + me, id))) throw new PsnError("not_found", "Questa richiesta non c'è più.", 404);
      await makeFriends(me, id);
      const st = (await getJSON("stats:" + me)) || {};
      await notify(id, "amici", { title: "Amicizia accettata 🤝", body: `${st.onlineId || "Un utente"} ha accettato la tua richiesta.`, url: "/?v=amici", tag: "amici" });
      return send(res, 200, { ok: true, rel: "friend" });
    }

    if (action === "decline") {
      await pipe([
        ["HDEL", "freq:" + me, id],
        ["HDEL", "fout:" + id, me],
      ]);
      return send(res, 200, { ok: true, rel: "none" });
    }

    if (action === "cancel") {
      await pipe([
        ["HDEL", "fout:" + me, id],
        ["HDEL", "freq:" + id, me],
      ]);
      return send(res, 200, { ok: true, rel: "none" });
    }

    if (action === "remove") {
      if (await areFriends(me, id)) await unfriend(me, id);
      return send(res, 200, { ok: true, rel: "none" });
    }

    if (action === "send") {
      if (!(await areFriends(me, id))) throw new PsnError("not_friend", "Potete scrivervi solo se siete amici.", 403);
      const text = cleanText(body.text, 1000);
      if (!text) throw new PsnError("empty", "Scrivi qualcosa.", 400);
      await rateLimit("chat:" + me, 30, 60, "Stai scrivendo troppo in fretta: aspetta un minuto.");
      const msg = { id: crypto.randomBytes(6).toString("hex"), by: me, text, at: Date.now() };
      const k = chatKey(me, id);
      await pipe([
        ["RPUSH", k, JSON.stringify(msg)],
        ["LTRIM", k, -500, -1],
        ["HINCRBY", "unread:" + id, me, 1],
      ]);
      const st = (await getJSON("stats:" + me)) || {};
      await notify(id, "chat", { title: `💬 ${st.onlineId || "Nuovo messaggio"}`, body: text, url: "/?v=chat&id=" + me, tag: "chat-" + me });
      return send(res, 200, { ok: true, message: { id: msg.id, text, at: msg.at, mine: true } });
    }

    throw new PsnError("bad_action", "Azione non valida.", 400);
  } catch (err) {
    fail(res, err);
  }
}
