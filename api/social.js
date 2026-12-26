// Classifica, gruppi di amici e sfide.
//  GET  /api/social?action=board&p=all|psn|steam|xbox|ra → classifica (top 50) + la tua posizione
//  GET  /api/social?action=groups              (login) → i tuoi gruppi
//  GET  /api/social?action=group&code=XXXXXX   (login) → membri, classifica del gruppo, sfide
//  POST /api/social?action=create {name}       (login) → crea un gruppo
//  POST /api/social?action=join   {code}       (login) → entra in un gruppo
//  POST /api/social?action=leave  {code}       (login) → esci da un gruppo
//  POST /api/social?action=challenge {code,np,name,icon,days} (login) → nuova sfida
//  POST /api/social?action=endchallenge {code,id}      (login) → toglie una sfida (solo chi l'ha creata)
import crypto from "node:crypto";
import { send, fail, PsnError } from "../lib/psn.js";
import { cmd, pipe, getJSON, setJSON, mgetJSON } from "../lib/db.js";
import { requireUser, refreshStats, publicStats, ensureBoards, PLATFORMS } from "../lib/session.js";
import { notifyMany } from "../lib/notify.js";
import { listVideos, addVideo, vote, removeVideo, getVideo } from "../lib/video.js";
import { challengeRows, pubIndex, METRICS, trBase, needBase } from "../lib/community.js";

const STALE = 30 * 60 * 1000;
const EMOJIS = ["👍", "🔥", "😂", "🏆", "😮", "💪"];
const ckey = (code, id) => "ccom:" + code + ":" + id; // commenti di una sfida (hash: id commento → JSON)
const parse = (v) => {
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}; // aggiorna i membri se i dati hanno più di 30 minuti

function groupCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  for (const b of crypto.randomBytes(6)) c += abc[b % abc.length];
  return c;
}
// nome "pulito" per confrontare i titoli (senza accenti, simboli, maiuscole e sigle PS4/PS5)
const fold = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[™®©]/g, "")
    .replace(/\b(ps4|ps5)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
function findTitle(titles, c) {
  if (!titles) return null;
  if (c.np && titles[c.np]) return titles[c.np];
  const want = fold(c.name);
  if (!want) return null;
  let best = null;
  for (const t of Object.values(titles)) {
    const f = fold(t[0]);
    if (f === want) return t;
    if (!best && (f.startsWith(want + " ") || want.startsWith(f + " "))) best = t;
  }
  return best;
}
const cleanName = (s, max = 40) => String(s || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);

async function loadGroup(code, accountId) {
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new PsnError("bad_code", "Codice del gruppo non valido.", 400);
  const g = await getJSON("group:" + code);
  if (!g) throw new PsnError("not_found", "Questo gruppo non esiste.", 404);
  if (accountId && !g.members.includes(accountId)) throw new PsnError("not_member", "Non fai parte di questo gruppo.", 403);
  return g;
}

export default async function handler(req, res) {
  const action = String(req.query.action || "");
  const body = (req.body && typeof req.body === "object" ? req.body : {}) || {};
  try {
    if (action === "board") {
      await ensureBoards();
      const p = PLATFORMS.includes(req.query.p) ? req.query.p : "all";
      // chi ha il profilo privato resta negli elenchi interni (servono all'aggiornamento giornaliero), ma qui non compare e non conta
      const [all, hidden] = await pipe([["ZREVRANGE", "board:" + p, 0, -1], ["SMEMBERS", "privs"]]);
      const priv = new Set(hidden || []);
      const list = (all || []).filter((id) => !priv.has(id));
      const ids = list.slice(0, 50);
      const stats = await mgetJSON(ids.map((id) => "stats:" + id));
      let me = null;
      const h = String(req.headers.authorization || "");
      if (h.startsWith("Bearer ")) {
        try {
          const { accountId } = await requireUser(req);
          me = { rank: list.indexOf(accountId) + 1 || null, total: list.length, priv: priv.has(accountId) };
        } catch {
          /* classifica visibile anche senza accesso */
        }
      }
      return send(res, 200, { board: stats.filter((s) => s && !s.priv).map(publicStats), me });
    }

    const { accountId } = await requireUser(req);

    if (action === "groups") {
      const codes = (await cmd("SMEMBERS", "ugroups:" + accountId)) || [];
      const groups = (await mgetJSON(codes.map((c) => "group:" + c))).filter(Boolean);
      return send(res, 200, {
        groups: groups.map((g) => ({ code: g.code, name: g.name, members: g.members.length, challenges: (g.challenges || []).length, owner: g.owner === accountId, public: !!g.public })),
      });
    }

    if (action === "notes") {
      // note degli altri giocatori su un gioco e sui suoi trofei, solo quelle che posso vedere
      const np = String(req.query.np || "");
      if (!/^(NPWR\d{5}_\d{2}|st:\d{1,10}|xb:\d{1,12}|ra:\d{1,10})$/.test(np)) throw new PsnError("bad_game", "Gioco non valido.", 400);
      const raw = (await cmd("HGETALL", "gnotes:" + np)) || [];
      const ids = [],
        vals = [];
      for (let i = 0; i < raw.length; i += 2) if (raw[i] !== accountId) (ids.push(raw[i]), vals.push(raw[i + 1]));
      const videos = await listVideos(np, accountId);
      if (!ids.length) return send(res, 200, { game: [], trophies: {}, videos });
      const [fr, st] = await Promise.all([pipe(ids.map((id) => ["HEXISTS", "fr:" + accountId, id])), mgetJSON(ids.map((id) => "stats:" + id))]);
      const game = [],
        trophies = {};
      ids.forEach((id, i) => {
        let o;
        try {
          o = JSON.parse(vals[i]);
        } catch {
          return;
        }
        const ok = (n) => n && n.t && (n.v === "tutti" || (n.v === "amici" && +fr[i]));
        const who = { by: id, onlineId: (st[i] && st[i].onlineId) || "?", avatar: (st[i] && st[i].avatar) || "", verified: !!(st[i] && st[i].verified), friend: !!+fr[i] };
        if (ok(o.g)) game.push({ ...who, text: o.g.t, at: o.g.at, vis: o.g.v });
        for (const [tid, n] of Object.entries(o.tr || {})) if (ok(n)) (trophies[tid] = trophies[tid] || []).push({ ...who, text: n.t, at: n.at, vis: n.v });
      });
      game.sort((a, b) => b.friend - a.friend || b.at - a.at);
      for (const k in trophies) trophies[k].sort((a, b) => b.friend - a.friend || b.at - a.at);
      return send(res, 200, { game, trophies, videos });
    }

    if (action === "public") {
      const q = fold(String(req.query.q || "")).slice(0, 40);
      const codes = (await cmd("ZREVRANGE", "pubgroups", 0, q ? 499 : 59)) || [];
      const mine = new Set((await cmd("SMEMBERS", "ugroups:" + accountId)) || []);
      const list = (await mgetJSON(codes.map((c) => "group:" + c)))
        .filter((g) => g && g.public && (!q || fold(g.name).includes(q)))
        .slice(0, 30)
        .map((g) => ({ code: g.code, name: g.name, members: g.members.length, challenges: (g.challenges || []).length, mine: mine.has(g.code), full: g.members.length >= 50 }));
      return send(res, 200, { groups: list });
    }

    if (action === "group") {
      const g = await loadGroup(String(req.query.code || "").toUpperCase(), accountId);
      let stats = await mgetJSON(g.members.map((id) => "stats:" + id));
      // aggiorna dal PSN i membri con dati vecchi (al massimo 6 per volta)
      const old = g.members.filter((id, i) => !stats[i] || Date.now() - (stats[i].updated || 0) > STALE).slice(0, 6);
      if (old.length) {
        await Promise.all(old.map((id) => refreshStats(id).catch(() => null)));
        stats = await mgetJSON(g.members.map((id) => "stats:" + id));
      }
      const members = stats.map((s, i) => publicStats(s) || { accountId: g.members[i], onlineId: "?", plat: 0, total: 0, points: 0 });
      members.sort((a, b) => b.plat - a.plat || b.points - a.points);
      // sfide a tempo: chi entra dopo parte da zero da adesso
      let snap = false;
      for (const c of g.challenges || []) {
        if (c.type !== "tr" || (c.ends && Date.now() > c.ends)) continue;
        c.base = c.base || {};
        g.members.forEach((id, i) => {
          // solo con dati appena letti: altrimenti conterebbero anche trofei presi prima della sfida
          if (needBase(c.base[id], stats[i]) && Date.now() - (stats[i].updated || 0) <= STALE) {
            c.base[id] = trBase(stats[i]);
            snap = true;
          }
        });
      }
      if (snap) await setJSON("group:" + g.code, g);
      const challenges = (g.challenges || []).map((c) => {
        if (c.type === "tr") {
          const { base, ...rest } = c;
          return { ...rest, rows: challengeRows(g.members, stats, c) };
        }
        const rows = stats.map((s, i) => {
          const t = s ? findTitle(s.titles, c) : null;
          return {
            accountId: g.members[i],
            onlineId: (s && s.onlineId) || "?",
            avatar: (s && s.avatar) || "",
            progress: t ? t[1] : 0,
            plat: t ? !!t[2] : false,
            platDate: t && t[2] ? t[3] : null,
            started: !!t,
          };
        });
        rows.sort((a, b) => (b.plat - a.plat) || (a.plat && b.plat ? String(a.platDate).localeCompare(String(b.platDate)) : 0) || b.progress - a.progress);
        return { ...c, rows };
      });
      // idee: giochi iniziati da almeno 2 membri che nessuno ha ancora platinato (esclusi quelli già in sfida)
      const inChallenge = new Set((g.challenges || []).map((c) => c.np || fold(c.name)));
      const common = new Map();
      for (const st of stats) {
        if (!st || !st.titles) continue;
        for (const [np, t] of Object.entries(st.titles)) {
          if (inChallenge.has(np) || inChallenge.has(fold(t[0]))) continue;
          const e = common.get(np) || { np, name: t[0], icon: t[4] || "", players: 0, plat: false, avg: 0 };
          e.players++;
          e.avg += t[1] || 0;
          if (t[2]) e.plat = true;
          common.set(np, e);
        }
      }
      const ideas = [...common.values()]
        .filter((e) => e.players >= 2 && !e.plat)
        .map((e) => ({ np: e.np, name: e.name, icon: /^https:\/\//.test(e.icon) ? e.icon : "", players: e.players, avg: Math.round(e.avg / e.players) }))
        .sort((a, b) => b.players - a.players || b.avg - a.avg)
        .slice(0, 6);
      const counts = challenges.length ? await pipe(challenges.map((c) => ["HLEN", ckey(g.code, c.id)])) : [];
      challenges.forEach((c, i) => (c.comments = +counts[i] || 0));
      return send(res, 200, { code: g.code, name: g.name, owner: g.owner === accountId, public: !!g.public, members, challenges, ideas });
    }

    if (action === "comments") {
      const g = await loadGroup(String(req.query.code || "").toUpperCase(), accountId);
      const c = (g.challenges || []).find((x) => x.id === String(req.query.id || ""));
      if (!c) throw new PsnError("not_found", "Sfida non trovata.", 404);
      const raw = (await cmd("HGETALL", ckey(g.code, c.id))) || [];
      const list = [];
      for (let i = 1; i < raw.length; i += 2) {
        const x = parse(raw[i]);
        if (x) list.push(x);
      }
      list.sort((a, b) => a.at - b.at);
      const stats = await mgetJSON(g.members.map((id) => "stats:" + id));
      const who = Object.fromEntries(stats.filter(Boolean).map((s) => [s.accountId, { onlineId: s.onlineId, avatar: s.avatar }]));
      return send(res, 200, {
        challenge: { id: c.id, name: c.name, icon: c.icon, by: c.by },
        owner: g.owner === accountId,
        comments: list.map((x) => ({
          id: x.id,
          by: x.by,
          onlineId: (who[x.by] || {}).onlineId || x.onlineId || "?",
          avatar: (who[x.by] || {}).avatar || "",
          text: x.text,
          at: x.at,
          reactions: Object.fromEntries(Object.entries(x.r || {}).map(([e, ids]) => [e, { n: ids.length, me: ids.includes(accountId) }])),
          mine: x.by === accountId,
        })),
      });
    }

    if (req.method !== "POST") throw new PsnError("method", "Richiesta non valida.", 405);

    if (action === "comment") {
      const g = await loadGroup(String(body.code || "").toUpperCase(), accountId);
      const c = (g.challenges || []).find((x) => x.id === String(body.id || ""));
      if (!c) throw new PsnError("not_found", "Sfida non trovata.", 404);
      const text = String(body.text || "").replace(/\r/g, "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 1000);
      if (!text) throw new PsnError("empty", "Scrivi qualcosa.", 400);
      if ((+(await cmd("HLEN", ckey(g.code, c.id))) || 0) >= 1000) throw new PsnError("full", "Questa discussione è piena.", 400);
      const n = +(await cmd("INCR", "crate:" + accountId)) || 0;
      if (n === 1) await cmd("EXPIRE", "crate:" + accountId, 60);
      if (n > 10) throw new PsnError("too_fast", "Stai scrivendo troppo in fretta: aspetta un minuto.", 429);
      const me = (await getJSON("stats:" + accountId)) || {};
      const id = crypto.randomBytes(6).toString("hex");
      await cmd("HSET", ckey(g.code, c.id), id, JSON.stringify({ id, by: accountId, onlineId: me.onlineId || "", text, at: Date.now(), r: {} }));
      await notifyMany(g.members, accountId, "commenti", { title: `💬 ${me.onlineId || "Nuovo messaggio"} · ${c.name}`, body: text, url: "/?v=thread&code=" + g.code + "&id=" + c.id, tag: "th-" + c.id });
      return send(res, 200, { ok: true, id });
    }

    if (action === "react") {
      const g = await loadGroup(String(body.code || "").toUpperCase(), accountId);
      const c = (g.challenges || []).find((x) => x.id === String(body.id || ""));
      if (!c) throw new PsnError("not_found", "Sfida non trovata.", 404);
      const emoji = String(body.emoji || "");
      if (!EMOJIS.includes(emoji)) throw new PsnError("bad_emoji", "Reazione non valida.", 400);
      const k = ckey(g.code, c.id), cid = String(body.cid || "");
      const x = parse(await cmd("HGET", k, cid));
      if (!x) throw new PsnError("not_found", "Commento non trovato.", 404);
      x.r = x.r || {};
      const ids = x.r[emoji] || [];
      x.r[emoji] = ids.includes(accountId) ? ids.filter((i) => i !== accountId) : [...ids, accountId];
      if (!x.r[emoji].length) delete x.r[emoji];
      await cmd("HSET", k, cid, JSON.stringify(x));
      return send(res, 200, { ok: true });
    }

    if (action === "delcomment") {
      const g = await loadGroup(String(body.code || "").toUpperCase(), accountId);
      const c = (g.challenges || []).find((x) => x.id === String(body.id || ""));
      if (!c) throw new PsnError("not_found", "Sfida non trovata.", 404);
      const k = ckey(g.code, c.id), cid = String(body.cid || "");
      const x = parse(await cmd("HGET", k, cid));
      if (!x) return send(res, 200, { ok: true });
      if (x.by !== accountId && g.owner !== accountId) throw new PsnError("forbidden", "Puoi cancellare solo i tuoi commenti.", 403);
      await cmd("HDEL", k, cid);
      return send(res, 200, { ok: true });
    }

    if (action === "create") {
      const name = cleanName(body.name) || "Il mio gruppo";
      const mine = (await cmd("SCARD", "ugroups:" + accountId)) || 0;
      if (+mine >= 20) throw new PsnError("too_many", "Sei già in 20 gruppi: esci da qualcuno prima di crearne un altro.", 400);
      let code;
      for (let i = 0; i < 5; i++) {
        code = groupCode();
        if (!(await cmd("EXISTS", "group:" + code))) break;
      }
      const g = { code, name, owner: accountId, members: [accountId], challenges: [], created: Date.now(), public: !!body.public };
      await setJSON("group:" + code, g);
      await pubIndex(g);
      await cmd("SADD", "ugroups:" + accountId, code);
      return send(res, 200, { code, name });
    }

    if (action === "join") {
      const g = await loadGroup(String(body.code || "").toUpperCase().trim(), null);
      if (!g.members.includes(accountId)) {
        if (g.members.length >= 50) throw new PsnError("full", "Questo gruppo è pieno (massimo 50 persone).", 400);
        g.members.push(accountId);
        await setJSON("group:" + g.code, g);
        await pubIndex(g);
      }
      await cmd("SADD", "ugroups:" + accountId, g.code);
      return send(res, 200, { code: g.code, name: g.name });
    }

    if (action === "leave") {
      const g = await loadGroup(String(body.code || "").toUpperCase(), accountId);
      g.members = g.members.filter((m) => m !== accountId);
      await cmd("SREM", "ugroups:" + accountId, g.code);
      if (!g.members.length) await cmd("DEL", "group:" + g.code);
      else {
        if (g.owner === accountId) g.owner = g.members[0];
        await setJSON("group:" + g.code, g);
      }
      await pubIndex(g);
      return send(res, 200, { ok: true });
    }

    if (["addvideo", "votevideo", "delvideo", "reportvideo"].includes(action)) {
      // video consigliati: un link per volta, senza doppioni
      const np = String(body.np || ""), tid = String(body.tid ?? ""), vid = String(body.vid || "");
      if (action === "addvideo") return send(res, 200, { ...(await addVideo(accountId, np, tid, body.link)), videos: await listVideos(np, accountId) });
      if (action === "votevideo") return send(res, 200, await vote(accountId, np, tid, vid, body.on === true));
      const v = await getVideo(np, tid, vid);
      if (!v) throw new PsnError("gone", "Questo video non c'è più.", 404);
      if (action === "delvideo") await removeVideo(np, tid, vid, accountId);
      else {
        await cmd("LPUSH", "reports", JSON.stringify({ type: "video", np, tid, vid, author: v.by, by: accountId, at: Date.now() }));
        await cmd("LTRIM", "reports", 0, 999);
      }
      return send(res, 200, { ok: true });
    }

    if (action === "setnote") {
      // salva (o toglie) la mia nota condivisa su un gioco o su un trofeo
      const np = String(body.np || "");
      if (!/^(NPWR\d{5}_\d{2}|st:\d{1,10}|xb:\d{1,12}|ra:\d{1,10})$/.test(np)) throw new PsnError("bad_game", "Gioco non valido.", 400);
      const tid = body.tid == null || body.tid === "" ? null : String(body.tid).slice(0, 12);
      const vis = ["tutti", "amici"].includes(body.vis) ? body.vis : "io";
      const text = String(body.text || "").replace(/\r/g, "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 2000);
      const n = +(await cmd("INCR", "rl:note:" + accountId)) || 0;
      if (n === 1) await cmd("EXPIRE", "rl:note:" + accountId, 600);
      if (n > 120) throw new PsnError("too_fast", "Stai salvando troppe note: riprova tra qualche minuto.", 429);
      let o = {};
      try {
        o = JSON.parse((await cmd("HGET", "gnotes:" + np, accountId)) || "{}") || {};
      } catch {}
      o.tr = o.tr || {};
      const entry = vis !== "io" && text ? { t: text, v: vis, at: Date.now() } : null;
      if (tid) {
        if (entry) o.tr[tid] = entry;
        else delete o.tr[tid];
      } else if (entry) o.g = entry;
      else delete o.g;
      if (!o.g && !Object.keys(o.tr).length) {
        await cmd("HDEL", "gnotes:" + np, accountId);
        await cmd("SREM", "unotes:" + accountId, np);
      } else {
        await cmd("HSET", "gnotes:" + np, accountId, JSON.stringify(o));
        await cmd("SADD", "unotes:" + accountId, np);
      }
      return send(res, 200, { ok: true, shared: !!entry });
    }

    if (action === "reportnote") {
      await cmd("LPUSH", "reports", JSON.stringify({ type: "note", np: String(body.np || "").slice(0, 20), tid: body.tid ? String(body.tid).slice(0, 12) : null, author: String(body.by || "").slice(0, 25), by: accountId, at: Date.now() }));
      await cmd("LTRIM", "reports", 0, 999);
      return send(res, 200, { ok: true });
    }

    if (action === "setpublic") {
      const g = await loadGroup(String(body.code || "").toUpperCase(), accountId);
      if (g.owner !== accountId) throw new PsnError("forbidden", "Solo chi ha creato il gruppo può cambiarlo.", 403);
      g.public = !!body.public;
      await setJSON("group:" + g.code, g);
      await pubIndex(g);
      return send(res, 200, { ok: true, public: g.public });
    }

    if (action === "challenge") {
      const g = await loadGroup(String(body.code || "").toUpperCase(), accountId);
      g.challenges = g.challenges || [];
      if (g.challenges.length >= 20) throw new PsnError("too_many", "Ci sono già 20 sfide in questo gruppo.", 400);
      if (body.type === "tr") {
        // sfida a tempo: chi fa più trofei/punti in N giorni
        const metric = METRICS[body.metric] ? body.metric : "points";
        const tdays = Math.min(60, Math.max(1, Math.round(+body.days || 7)));
        let stats = await mgetJSON(g.members.map((id) => "stats:" + id));
        const old = g.members.filter((id, i) => !stats[i] || Date.now() - (stats[i].updated || 0) > STALE).slice(0, 15);
        if (old.length) {
          await Promise.all(old.map((id) => refreshStats(id).catch(() => null)));
          stats = await mgetJSON(g.members.map((id) => "stats:" + id));
        }
        const base = {};
        g.members.forEach((id, i) => {
          const b = trBase(stats[i]);
          if (b && Date.now() - (stats[i].updated || 0) <= STALE) base[id] = b;
        });
        const label = { points: "Più punti trofeo", gold: "Più trofei d'oro", total: "Più trofei" }[metric];
        g.challenges.unshift({ id: crypto.randomBytes(5).toString("hex"), type: "tr", metric, name: `${label} in ${tdays} giorn${tdays === 1 ? "o" : "i"}`, icon: "", by: accountId, created: Date.now(), ends: Date.now() + tdays * 86400000, base });
        await setJSON("group:" + g.code, g);
        const who = (await getJSON("stats:" + accountId)) || {};
        await notifyMany(g.members, accountId, "sfide", { title: "⏱️ Sfida a tempo in " + g.name, body: `${who.onlineId || "Qualcuno"} vi sfida: ${label.toLowerCase()} in ${tdays} giorni. Si parte adesso!`, url: "/?v=group&code=" + g.code, tag: "group-" + g.code });
        return send(res, 200, { ok: true });
      }
      const np = /^NPWR\d{5}_\d{2}$/.test(String(body.np || "")) ? String(body.np) : null;
      const gname = cleanName(body.name, 80);
      if (!np && !gname) throw new PsnError("bad_game", "Scrivi il nome del gioco.", 400);
      const days = Math.min(365, Math.max(0, Math.round(+body.days || 0)));
      g.challenges.unshift({
        id: crypto.randomBytes(5).toString("hex"),
        np,
        name: gname || "Sfida",
        icon: /^https:\/\//.test(String(body.icon || "")) ? String(body.icon) : "",
        by: accountId,
        created: Date.now(),
        ends: days ? Date.now() + days * 86400000 : null,
      });
      await setJSON("group:" + g.code, g);
      const who = (await getJSON("stats:" + accountId)) || {};
      await notifyMany(g.members, accountId, "sfide", { title: "⚔️ Nuova sfida in " + g.name, body: `${who.onlineId || "Qualcuno"} vi sfida: chi platina prima ${gname || "il gioco"}?`, url: "/?v=group&code=" + g.code, tag: "group-" + g.code });
      return send(res, 200, { ok: true });
    }

    if (action === "endchallenge") {
      const g = await loadGroup(String(body.code || "").toUpperCase(), accountId);
      const c = (g.challenges || []).find((x) => x.id === String(body.id || ""));
      if (!c) throw new PsnError("not_found", "Sfida non trovata.", 404);
      if (c.by !== accountId && g.owner !== accountId) throw new PsnError("forbidden", "Solo chi ha creato la sfida può toglierla.", 403);
      g.challenges = g.challenges.filter((x) => x !== c);
      await setJSON("group:" + g.code, g);
      await cmd("DEL", ckey(g.code, c.id));
      return send(res, 200, { ok: true });
    }

    send(res, 400, { error: "bad_action", message: "Richiesta non valida." });
  } catch (err) {
    fail(res, err);
  }
}
