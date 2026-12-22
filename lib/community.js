// Funzioni condivise da amici, chat, forum e aggiornamento giornaliero.
import { getUserFriendsAccountIds } from "psn-api";
import { cmd, pipe, getJSON, mgetJSON, delMatching } from "./db.js";
import { getAuth, PsnError } from "./psn.js";
import { notify } from "./notify.js";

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
/** Sfida a tempo: quanti trofei/punti ha fatto ognuno da quando è iniziata. */
function trRows(members, stats, c) {
  const m = METRICS[c.metric] ? c.metric : "points";
  const rows = stats.map((s, i) => {
    const b = (c.base || {})[members[i]];
    const cur = s ? +s[m] || 0 : 0;
    return { accountId: members[i], onlineId: (s && s.onlineId) || "?", avatar: (s && s.avatar) || "", value: b ? Math.max(0, cur - (+b[m] || 0)) : 0, started: !!b, progress: 0, plat: false };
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

/* ---------- amici ---------- */
// fr:<id>     hash  amico → JSON {since, psn}
// freq:<id>   hash  chi ha chiesto l'amicizia → data   (richieste ricevute)
// fout:<id>   hash  a chi ho chiesto l'amicizia → data (richieste inviate)
export async function areFriends(a, b) {
  return !!(await cmd("HGET", "fr:" + a, b));
}

export async function makeFriends(a, b, psn = false) {
  const now = Date.now();
  await pipe([
    ["HSET", "fr:" + a, b, JSON.stringify({ since: now, psn })],
    ["HSET", "fr:" + b, a, JSON.stringify({ since: now, psn })],
    ["HDEL", "freq:" + a, b],
    ["HDEL", "freq:" + b, a],
    ["HDEL", "fout:" + a, b],
    ["HDEL", "fout:" + b, a],
  ]);
}

export async function unfriend(a, b) {
  await pipe([
    ["HDEL", "fr:" + a, b],
    ["HDEL", "fr:" + b, a],
    ["HDEL", "unread:" + a, b],
    ["HDEL", "unread:" + b, a],
  ]);
}

export const chatKey = (a, b) => "chat:" + [a, b].sort().join("_");

/**
 * Amici PSN: legge la lista amici PSN dell'utente (se è visibile a tutti)
 * e rende amici sul sito quelli che sono già registrati.
 * Restituisce { added: [nomi], hidden: true se la lista è nascosta }.
 */
export async function psnFriendSync(accountId) {
  const auth = await getAuth();
  const ids = [];
  try {
    let offset = 0;
    for (let page = 0; page < 5; page++) {
      const r = await getUserFriendsAccountIds(auth, accountId, { limit: 1000, offset });
      ids.push(...(r.friends || []));
      if (r.nextOffset == null || r.nextOffset <= offset || !(r.friends || []).length) break;
      offset = r.nextOffset;
    }
  } catch (e) {
    return { added: [], hidden: true };
  }
  await cmd("SET", "psnfsync:" + accountId, String(Date.now()));
  if (!ids.length) return { added: [], hidden: false };
  const regs = await pipe(ids.map((id) => ["EXISTS", "pw:" + id]));
  const reg = ids.filter((id, i) => +regs[i] && id !== accountId);
  if (!reg.length) return { added: [], hidden: false };
  const already = await pipe(reg.map((id) => ["HGET", "fr:" + accountId, id]));
  const fresh = reg.filter((id, i) => !already[i]);
  const added = [];
  const me = (await getJSON("stats:" + accountId)) || {};
  const others = await mgetJSON(fresh.map((id) => "stats:" + id));
  for (let i = 0; i < fresh.length; i++) {
    await makeFriends(accountId, fresh[i], true);
    added.push((others[i] && others[i].onlineId) || "?");
    await notify(fresh[i], "amici", {
      title: "Nuovo amico 🎮",
      body: `${me.onlineId || "Un tuo amico PSN"} è su Platini PS5: ora siete amici anche qui.`,
      url: "/?v=amici",
      tag: "amici",
    });
  }
  return { added, hidden: false };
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
  const [fr, rin, rout, posts, coms] = await Promise.all([all("fr:" + id), all("freq:" + id), all("fout:" + id), all("ufp:" + id), all("ufc:" + id)]);
  const ops = [];
  for (const f of fr) ops.push(["HDEL", "fr:" + f, id], ["HDEL", "unread:" + f, id], ["DEL", chatKey(id, f)]);
  for (const f of rin) ops.push(["HDEL", "fout:" + f, id]);
  for (const f of rout) ops.push(["HDEL", "freq:" + f, id]);
  ops.push(["DEL", "fr:" + id], ["DEL", "freq:" + id], ["DEL", "fout:" + id], ["DEL", "unread:" + id], ["DEL", "push:" + id], ["DEL", "npref:" + id], ["DEL", "psnfsync:" + id]);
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
  ops2.push(["DEL", "links:" + id], ["DEL", "xblkey:" + id], ["DEL", "rapend:" + id]);
  await pipe(ops2);
  // chat con chi non è più tra gli amici, e copie temporanee dei dati Xbox
  await delMatching(`chat:${id}_*`, `chat:*_${id}`, `xb[tg]:${id}:*`);
}
