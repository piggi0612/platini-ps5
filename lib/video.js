// Video consigliati dai giocatori per ogni trofeo. Solo YouTube, e ogni video una volta sola per trofeo.
//  gvid:<gioco>   hash "idTrofeo:idVideo" → { t titolo, c canale, s secondo di partenza, by, at, up: [account] }
//  uvid:<account> insieme di "gioco|idTrofeo:idVideo": quelli pubblicati e quelli con il suo "mi è servito" (per cancellarli con l'account)
import { cmd, pipe, mgetJSON } from "./db.js";
import { PsnError } from "./psn.js";
import { rateLimit } from "./community.js";

const parse = (v) => {
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};
export const okGame = (np) => /^(NPWR\d{5}_\d{2}|st:\d{1,10}|xb:\d{1,12}|ra:\d{1,10})$/.test(String(np || ""));
export const okVid = (v) => /^[A-Za-z0-9_-]{11}$/.test(String(v || ""));
const okTid = (t) => /^[^|:\u0000-\u001f]{1,80}$/.test(String(t ?? ""));
const field = (tid, vid) => `${tid}:${vid}`;

/** Da un link di YouTube (anche corto, Shorts o con il minuto) → { id, s } oppure null. */
export function readLink(raw) {
  let u;
  try {
    const s = String(raw || "").trim();
    u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s);
  } catch {
    return null;
  }
  const h = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let id = "";
  if (h === "youtu.be") id = u.pathname.split("/")[1];
  else if (h === "youtube.com" || h === "youtube-nocookie.com") id = u.searchParams.get("v") || (/^\/(shorts|live|embed|v)\/([^/]+)/.exec(u.pathname) || [])[2];
  if (!okVid(id)) return null;
  const t = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(u.searchParams.get("t") || u.searchParams.get("start") || "");
  const s = t ? (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0) : 0;
  return { id, s: Math.min(s, 86400) };
}

/** Titolo e canale, chiesti al servizio ufficiale di YouTube: così si sa anche che il video esiste. */
async function info(id) {
  let r;
  try {
    r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`, { signal: AbortSignal.timeout(7000) });
  } catch {
    throw new PsnError("youtube", "YouTube non risponde: riprova tra poco.", 502);
  }
  if (r.status === 401 || r.status === 403) return { t: "", c: "" }; // esiste, ma chi l'ha caricato non lascia leggere il titolo
  if (r.status >= 500 || r.status === 429) throw new PsnError("youtube", "YouTube non risponde: riprova tra poco.", 502);
  if (!r.ok) throw new PsnError("no_video", "Questo video non esiste o è privato: controlla il link.", 400);
  const j = await r.json().catch(() => ({}));
  return { t: String(j.title || "").slice(0, 150), c: String(j.author_name || "").slice(0, 80) };
}

/** Tutti i video di un gioco: { idTrofeo: [video] }, prima quelli serviti a più persone. */
export async function listVideos(np, me) {
  const raw = (await cmd("HGETALL", "gvid:" + np)) || [];
  const L = [];
  for (let i = 0; i < raw.length; i += 2) {
    const v = parse(raw[i + 1]), k = raw[i].lastIndexOf(":");
    if (v) L.push({ tid: raw[i].slice(0, k), id: raw[i].slice(k + 1), v });
  }
  const ids = [...new Set(L.map((x) => String(x.v.by)))];
  const st = ids.length ? await mgetJSON(ids.map((id) => "stats:" + id)) : [];
  const who = Object.fromEntries(ids.map((id, i) => [id, st[i]]));
  const out = {};
  for (const { tid, id, v } of L) {
    const s = who[v.by];
    if (s && s.ban) continue; // chi è sospeso non si vede
    const up = v.up || [];
    (out[tid] = out[tid] || []).push({ id, title: v.t || "", channel: v.c || "", s: v.s || 0, by: (s && s.onlineId) || "", at: v.at, up: up.length, liked: up.includes(me) || undefined, mine: v.by === me || undefined });
  }
  for (const k in out) out[k].sort((a, b) => b.up - a.up || a.at - b.at);
  return out;
}

export async function addVideo(me, np, tid, link) {
  if (!okGame(np) || !okTid(tid)) throw new PsnError("bad", "Trofeo non valido.", 400);
  const L = readLink(link);
  if (!L) throw new PsnError("bad_link", "Serve il link di un video di YouTube: aprilo, tocca Condividi e copia il link.", 400);
  await rateLimit("vid:" + me, 30, 3600, "Hai consigliato molti video: riprova tra un'ora.");
  const key = "gvid:" + np, f = field(tid, L.id);
  const had = parse(await cmd("HGET", key, f));
  if (had) {
    // c'è già: niente doppione, ma il consiglio conta come "mi è servito"
    const first = had.by !== me && !(had.up || []).includes(me);
    if (first) await vote(me, np, tid, L.id, true);
    return { dup: true, mine: had.by === me || undefined };
  }
  const n = ((await cmd("HKEYS", key)) || []).filter((k) => k.startsWith(tid + ":")).length;
  if (n >= 10) throw new PsnError("full", "Per questo trofeo ci sono già 10 video: vota quello che ti è servito di più.", 400);
  const v = { ...(await info(L.id)), s: L.s, by: me, at: Date.now(), up: [me] };
  // NX: se due persone lo mandano insieme, resta il primo
  if (!+(await cmd("HSETNX", key, f, JSON.stringify(v)))) return { dup: true };
  await cmd("SADD", "uvid:" + me, np + "|" + f);
  return { ok: true };
}

export async function vote(me, np, tid, vid, on) {
  if (!okGame(np) || !okTid(tid) || !okVid(vid)) throw new PsnError("bad", "Video non valido.", 400);
  const key = "gvid:" + np, f = field(tid, vid), v = parse(await cmd("HGET", key, f));
  if (!v) throw new PsnError("gone", "Questo video non c'è più.", 404);
  const up = new Set(v.up || []);
  on ? up.add(me) : up.delete(me);
  v.up = [...up].slice(-1000);
  await cmd("HSET", key, f, JSON.stringify(v));
  if (on) await cmd("SADD", "uvid:" + me, np + "|" + f);
  else if (v.by !== me) await cmd("SREM", "uvid:" + me, np + "|" + f);
  return { up: v.up.length };
}

export async function removeVideo(np, tid, vid, me) {
  const key = "gvid:" + np, f = field(tid, vid), v = parse(await cmd("HGET", key, f));
  if (!v) return;
  if (me && v.by !== me) throw new PsnError("forbidden", "Puoi togliere solo i video che hai consigliato tu.", 403);
  await pipe([["HDEL", key, f], ...[...new Set([v.by, ...(v.up || [])])].map((a) => ["SREM", "uvid:" + a, np + "|" + f])]);
}
export const getVideo = async (np, tid, vid) => (okGame(np) && okTid(tid) && okVid(vid) ? parse(await cmd("HGET", "gvid:" + np, field(tid, vid))) : null);

/** Con l'account spariscono i video consigliati e i "mi è servito". */
export async function forgetVideos(me) {
  for (const x of (await cmd("SMEMBERS", "uvid:" + me)) || []) {
    const [np, f] = String(x).split("|"), v = parse(await cmd("HGET", "gvid:" + np, f));
    if (!v) continue;
    if (v.by === me) await cmd("HDEL", "gvid:" + np, f);
    else await cmd("HSET", "gvid:" + np, f, JSON.stringify({ ...v, up: (v.up || []).filter((a) => a !== me) }));
  }
  await cmd("DEL", "uvid:" + me);
}
