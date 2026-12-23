// Funzioni condivise da amici, chat, forum e aggiornamento giornaliero.
import { getUserFriendsAccountIds } from "psn-api";
import { cmd, pipe, getJSON, mgetJSON, delMatching } from "./db.js";
import { getAuth, PsnError } from "./psn.js";
import { notify, notifyMany } from "./notify.js";
import { psnOf } from "./session.js";
import * as X from "./ext.js";

export const parse = (v) => {
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

/** Testo pulito: niente caratteri di controllo, spazi ai bordi tolti, lunghezza massima. */
export const cleanText = (s, max) =>
  String(s || "")
    .replace(/\r/g, "")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim()
    .slice(0, max);

/** Limite di velocità: al massimo `max` azioni ogni `secs` secondi. */
export async function rateLimit(key, max, secs, message) {
  const n = +(await cmd("INCR", "rl:" + key)) || 0;
  if (n === 1) await cmd("EXPIRE", "rl:" + key, secs);
  if (n > max) throw new PsnError("too_fast", message || "Stai andando troppo veloce: aspetta un attimo.", 429);
}

/* ---------- sfide ---------- */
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
export const METRICS = { points: "punti trofeo", gold: "trofei d'oro", total: "trofei" };
/** Indice dei gruppi pubblici: punteggio = numero di membri. */
export async function pubIndex(g) {
  if (g && g.public && g.members && g.members.length) await cmd("ZADD", "pubgroups", g.members.length, g.code);
  else if (g) await cmd("ZREM", "pubgroups", g.code);
}
/** Punto di partenza di una sfida a tempo: solo per chi ha il PSN collegato, così i trofei vecchi non contano. */
export const trBase = (s) => (s && s.games > 0 ? { points: s.points || 0, gold: s.gold || 0, total: s.total || 0, p: s.psnId } : null);
/** Manca il punto di partenza, oppure era stato preso senza PSN o con un altro profilo PSN. */
export const needBase = (b, s) => !!(s && s.games > 0) && (!b || (b.p ? !!s.psnId && b.p !== s.psnId : !(+b.total > 0)));
/** Sfida a tempo: quanti trofei/punti ha fatto ognuno da quando è iniziata. */
function trRows(members, stats, c) {
  const m = METRICS[c.metric] ? c.metric : "points";
  const rows = stats.map((s, i) => {
    const b = (c.base || {})[members[i]];
    const cur = s ? +s[m] || 0 : 0;
    return { accountId: members[i], onlineId: (s && s.onlineId) || "?", avatar: (s && s.avatar) || "", value: b && !needBase(b, s) ? Math.max(0, cur - (+b[m] || 0)) : 0, started: !!b, progress: 0, plat: false };
  });
  rows.sort((a, b) => b.value - a.value);
  return rows;
}
/** Classifica di una sfida: chi ha platinato prima, poi la percentuale. */
export function challengeRows(members, stats, c) {
  if (c.type === "tr") return trRows(members, stats, c);
  const rows = stats.map((s, i) => {
    const t = s ? findTitle(s.titles, c) : null;
    return { accountId: members[i], onlineId: (s && s.onlineId) || "?", progress: t ? t[1] : 0, plat: t ? !!t[2] : false, platDate: t && t[2] ? t[3] : null };
  });
  rows.sort((a, b) => b.plat - a.plat || (a.plat && b.plat ? String(a.platDate).localeCompare(String(b.platDate)) : 0) || b.progress - a.progress);
  return rows;
}

/* ---------- avviso "nuovo platino" ---------- */
// platann:<id>  insieme  platini già annunciati agli amici, più "psn:<id PSN>" per sapere a quale profilo si riferiscono
export async function announcePlats(id, st) {
  if (!st || !st.psnId) return 0;
  const key = "platann:" + id,
    mark = "psn:" + st.psnId;
  const known = new Set((await cmd("SMEMBERS", key)) || []);
  const all = Object.keys(st.titles || {}).filter((np) => st.titles[np][2]);
  const fresh = all.filter((np) => !known.has(np));
  // la prima volta, o con un profilo PSN appena collegato, i platini già presi si segnano senza avvisare
  if (!known.has(mark)) {
    await cmd("SADD", key, mark, ...all);
    return 0;
  }
  if (!fresh.length) return 0;
  // SADD dice se era nuovo: se due aggiornamenti arrivano insieme, l'avviso parte una volta sola
  const won = await pipe(fresh.map((np) => ["SADD", key, np]));
  const news = fresh.filter((_, i) => +won[i] === 1);
  if (!news.length) return 0;
  const raw = (await cmd("HGETALL", "fr:" + id)) || [];
  const friends = raw.filter((_, i) => i % 2 === 0);
  const names = news.map((np) => st.titles[np][0]).slice(0, 3).join(", ");
  await notifyMany(friends, id, "amici", { title: news.length > 1 ? "🏆 Nuovi platini!" : "🏆 Nuovo platino!", body: `${st.onlineId} ha platinato ${names}`, url: "/?v=user&id=" + id, tag: "plat-" + id });
  return news.length;
}

/* ---------- amici ---------- */
// fr:<id>     hash  amico → JSON {since, psn}
// freq:<id>   hash  chi ha chiesto l'amicizia → data   (richieste ricevute)
// nofr:<id>   hash  amicizie tolte a mano: la sincronizzazione non le rimette
// fout:<id>   hash  a chi ho chiesto l'amicizia → data (richieste inviate)
export async function areFriends(a, b) {
  return !!(await cmd("HGET", "fr:" + a, b));
}

export async function makeFriends(a, b, via = "") {
  const now = Date.now();
  await pipe([
    ["HSET", "fr:" + a, b, JSON.stringify({ since: now, via })],
    ["HSET", "fr:" + b, a, JSON.stringify({ since: now, via })],
    ["HDEL", "freq:" + a, b],
    ["HDEL", "freq:" + b, a],
    ["HDEL", "fout:" + a, b],
    ["HDEL", "fout:" + b, a],
    ["HDEL", "nofr:" + a, b],
    ["HDEL", "nofr:" + b, a],
  ]);
}

export async function unfriend(a, b) {
  const now = Date.now();
  await pipe([
    ["HSET", "nofr:" + a, b, now],
    ["HSET", "nofr:" + b, a, now],
    ["HDEL", "fr:" + a, b],
    ["HDEL", "fr:" + b, a],
    ["HDEL", "unread:" + a, b],
    ["HDEL", "unread:" + b, a],
  ]);
}

export const chatKey = (a, b) => "chat:" + [a, b].sort().join("_");

const VIA = { psn: "PlayStation", steam: "Steam", xbox: "Xbox" };
async function psnFriendIds(psnId) {
  const auth = await getAuth();
  const ids = [];
  let offset = 0;
  for (let page = 0; page < 5; page++) {
    const r = await getUserFriendsAccountIds(auth, psnId, { limit: 1000, offset });
    ids.push(...(r.friends || []).map(String));
    if (r.nextOffset == null || r.nextOffset <= offset || !(r.friends || []).length) break;
    offset = r.nextOffset;
  }
  return ids;
}
/** Dagli id di una piattaforma agli account del sito: { idPiattaforma: account }. */
async function findOwners(p, ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    const own = await cmd("MGET", ...part.map((id) => `extuser:${p}:${id}`));
    part.forEach((id, k) => own[k] && (out[id] = String(own[k])));
    if (p !== "psn") continue;
    // registrati quando si entrava con il nome PSN: il loro account ha lo stesso id del PSN
    const rest = part.filter((id) => !out[id]);
    const us = await mgetJSON(rest.map((id) => "puser:" + id));
    rest.forEach((id, k) => {
      const q = psnOf(us[k]);
      if (q && String(q.id) === id) out[id] = id;
    });
  }
  return out;
}
/**
 * Legge gli amici da tutte le piattaforme collegate e rende amici sul sito quelli già registrati.
 * Restituisce { added: [{ name, via }], hidden: [piattaforme con lista privata], failed: [...], checked: [...] }.
 */
export async function friendSync(accountId) {
  const raw = (await cmd("HGETALL", "links:" + accountId)) || [];
  const src = {};
  for (let i = 0; i < raw.length; i += 2) if (VIA[raw[i]]) src[raw[i]] = (parse(raw[i + 1]) || {}).id;
  const psn = psnOf(await getJSON("puser:" + accountId));
  if (psn) src.psn = String(psn.id);
  const read = { psn: psnFriendIds, steam: X.steamFriends, xbox: X.xboxFriends };
  const found = new Map(),
    hidden = [],
    failed = [],
    checked = [];
  await Promise.all(
    Object.keys(src).map(async (p) => {
      try {
        const own = await findOwners(p, await read[p](src[p]));
        for (const [ext, acc] of Object.entries(own)) {
          if (acc === accountId || found.has(acc)) continue;
          // su Xbox basta seguire qualcuno per averlo in lista: si diventa amici solo se è reciproco
          if (p === "xbox" && !(await X.xboxFriends(ext).catch(() => [])).includes(String(src.xbox))) continue;
          found.set(acc, p);
        }
        checked.push(p);
      } catch (e) {
        (p === "psn" ? !/^(no_npsso|npsso_expired|db|no_db)$/.test(e.code || "") : e.code === "private") ? hidden.push(p) : failed.push(p);
      }
    }),
  );
  await cmd("SET", "psnfsync:" + accountId, String(Date.now()));
  const ids = [...found.keys()];
  if (!ids.length) return { added: [], hidden, failed, checked };
  const [already, regs, removed] = await Promise.all([pipe(ids.map((id) => ["HGET", "fr:" + accountId, id])), pipe(ids.map((id) => ["EXISTS", "pw:" + id])), pipe(ids.map((id) => ["HGET", "nofr:" + accountId, id]))]);
  const fresh = ids.filter((id, i) => !already[i] && +regs[i] && !removed[i]);
  const added = [];
  const me = (await getJSON("stats:" + accountId)) || {};
  const others = await mgetJSON(fresh.map((id) => "stats:" + id));
  for (let i = 0; i < fresh.length; i++) {
    const via = found.get(fresh[i]);
    await makeFriends(accountId, fresh[i], via);
    added.push({ name: (others[i] && others[i].onlineId) || "?", via });
    await notify(fresh[i], "amici", { title: "Nuovo amico 🎮", body: `${me.onlineId || "Un tuo amico"}, tuo amico su ${VIA[via]}, è su Phantom Trophy: ora siete amici anche qui.`, url: "/?v=amici", tag: "amici" });
  }
  return { added, hidden, failed, checked };
}

/* ---------- forum ---------- */
/** Cancella un post con tutti i suoi commenti. */
export async function deletePost(p) {
  const raw = (await cmd("HGETALL", "fpc:" + p.id)) || [];
  const ops = [
    ["DEL", "fpost:" + p.id],
    ["DEL", "fpc:" + p.id],
    ["DEL", "frep:" + p.id],
    ["ZREM", "fposts", p.id],
    ["ZREM", "fposts:" + p.cat, p.id],
    ["HDEL", "ufp:" + p.by, p.id],
  ];
  for (let i = 0; i < raw.length; i += 2) {
    const c = parse(raw[i + 1]);
    if (c) ops.push(["HDEL", "ufc:" + c.by, p.id + ":" + c.id]);
  }
  await pipe(ops);
}

/**
 * Quando un utente cancella l'account: toglie amicizie, richieste, chat,
 * notifiche, post e commenti del forum.
 */
export async function deleteCommunity(id) {
  const all = async (k) => {
    const raw = (await cmd("HGETALL", k)) || [];
    const o = [];
    for (let i = 0; i < raw.length; i += 2) o.push(raw[i]);
    return o;
  };
  const [fr, rin, rout, posts, coms, gone] = await Promise.all([all("fr:" + id), all("freq:" + id), all("fout:" + id), all("ufp:" + id), all("ufc:" + id), all("nofr:" + id)]);
  const ops = [];
  for (const f of fr) ops.push(["HDEL", "fr:" + f, id], ["HDEL", "unread:" + f, id], ["DEL", chatKey(id, f)]);
  for (const f of rin) ops.push(["HDEL", "fout:" + f, id]);
  for (const f of rout) ops.push(["HDEL", "freq:" + f, id]);
  for (const f of gone) ops.push(["HDEL", "nofr:" + f, id]);
  ops.push(["DEL", "nofr:" + id], ["DEL", "fr:" + id], ["DEL", "freq:" + id], ["DEL", "fout:" + id], ["DEL", "unread:" + id], ["DEL", "push:" + id], ["DEL", "npref:" + id], ["DEL", "psnfsync:" + id], ["DEL", "platann:" + id]);
  await pipe(ops);
  for (const pid of posts) {
    const p = await getJSON("fpost:" + pid);
    if (p) await deletePost(p);
  }
  const ops2 = [];
  for (const k of coms) {
    const [pid, cid] = k.split(":");
    ops2.push(["HDEL", "fpc:" + pid, cid]);
  }
  ops2.push(["DEL", "ufp:" + id], ["DEL", "ufc:" + id]);
  // note condivise sui giochi
  for (const np of (await cmd("SMEMBERS", "unotes:" + id)) || []) ops2.push(["HDEL", "gnotes:" + np, id]);
  ops2.push(["DEL", "unotes:" + id]);
  // account collegati (Steam, Xbox, RetroAchievements)
  const lraw = (await cmd("HGETALL", "links:" + id)) || [];
  for (let i = 0; i < lraw.length; i += 2) {
    try {
      ops2.push(["DEL", `extuser:${lraw[i]}:${JSON.parse(lraw[i + 1]).id}`]);
    } catch {}
  }
  ops2.push(["DEL", `xprog:${id}:steam`], ["DEL", `xprog:${id}:xbox`], ["DEL", `xprog:${id}:ra`], ["DEL", "links:" + id], ["DEL", "xblkey:" + id], ["DEL", "rapend:" + id]);
  await pipe(ops2);
  // chat con chi non è più tra gli amici, e copie temporanee dei dati Xbox
  await delMatching(`chat:${id}_*`, `chat:*_${id}`, `xb[tg]:${id}:*`);
}
