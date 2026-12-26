// Pagina di chi gestisce il sito. Risponde solo al suo account (vedi isAdmin in lib/session.js):
// a chiunque altro dice che la pagina non esiste.
//  GET  ?action=home                → segnalazioni, iscritti, numeri, stato del sito
//  POST ?action=done   { id }       → segnalazione vista: sparisce dall'elenco
//  POST ?action=remove { id }       → cancella il contenuto segnalato (post, risposta o nota condivisa)
//  POST ?action=suspend { account, reason } → sospende un account; restore { account } lo riattiva
//  POST ?action=erase  { account, name }    → cancella un account per sempre (il nome serve a essere sicuri che sia quello giusto)
// Non legge mai chat private né note personali.
import crypto from "node:crypto";
import { getAuth, send, fail, PsnError } from "../lib/psn.js";
import { cmd, pipe, getJSON, mgetJSON } from "../lib/db.js";
import { requireUser, isAdmin, psnOf, publicStats } from "../lib/session.js";
import { parse, deletePost, cleanText } from "../lib/community.js";
import { deleteAccount, suspendAccount, restoreAccount } from "../lib/account.js";
import * as X from "../lib/ext.js";
import { getVideo, removeVideo } from "../lib/video.js";

const rid = (raw) => crypto.createHash("sha256").update(String(raw)).digest("hex").slice(0, 16);
const pairs = (raw) => {
  const o = {};
  for (let i = 0; i < (raw || []).length; i += 2) o[raw[i]] = raw[i + 1];
  return o;
};
const okPid = (id) => /^[a-f0-9]{12}$/.test(String(id || ""));
const okNp = (np) => /^(NPWR\d{5}_\d{2}|st:\d{1,10}|xb:\d{1,12}|ra:\d{1,10})$/.test(String(np || ""));
const okId = (id) => /^\d{5,25}$/.test(String(id || ""));
const loadReports = async () => ((await cmd("LRANGE", "reports", 0, 199)) || []).map((raw) => ({ raw, id: rid(raw), r: parse(raw) })).filter((x) => x.r);
/** Dove punta una segnalazione: due segnalazioni con lo stesso bersaglio parlano dello stesso contenuto. */
const target = (r) => (r.type === "forum" ? `f:${r.post}:${r.comment || ""}` : r.type === "note" ? `n:${r.np}:${r.tid || ""}:${r.author}` : r.type === "video" ? `v:${r.np}:${r.tid}:${r.vid}` : "");

/** Il contenuto segnalato com'è adesso; null se non c'è più. */
async function content(r) {
  if (r.type === "forum" && okPid(r.post)) {
    const p = await getJSON("fpost:" + r.post);
    if (!p) return null;
    if (!r.comment) return { by: p.by, title: p.title, text: p.text, hidden: !!p.hidden };
    const c = parse(await cmd("HGET", "fpc:" + p.id, r.comment));
    return c && { by: c.by, title: p.title, text: c.text, hidden: !!c.hidden };
  }
  if (r.type === "video") {
    const v = await getVideo(r.np, r.tid, r.vid);
    return v && { by: v.by, title: "Video consigliato", text: `${v.t || "Senza titolo"} · ${v.c || ""}\nhttps://youtu.be/${r.vid}`, hidden: false };
  }
  if (r.type === "note" && okNp(r.np) && okId(r.author)) {
    const o = parse(await cmd("HGET", "gnotes:" + r.np, r.author)); // qui ci sono solo le note condivise
    const n = o && (r.tid ? Object.hasOwn(o.tr || {}, r.tid) && o.tr[r.tid] : o.g);
    return n ? { by: r.author, title: "Nota condivisa", text: n.t, hidden: false } : null;
  }
  return null;
}
async function names(ids) {
  const u = [...new Set(ids.filter(okId))];
  const st = await mgetJSON(u.map((id) => "puser:" + id));
  return Object.fromEntries(u.map((id, i) => [id, (st[i] && st[i].onlineId) || "account cancellato"]));
}
/** Prova un servizio senza far fallire la pagina. */
async function check(name, fn) {
  try {
    return { name, ok: true, ...((await fn()) || {}) };
  } catch (e) {
    return { name, ok: false, text: e instanceof PsnError ? e.message : "Non risponde." };
  }
}
async function groupsCount() {
  let cursor = "0",
    n = 0;
  for (let i = 0; i < 20; i++) {
    const [next, keys] = await cmd("SCAN", cursor, "MATCH", "group:*", "COUNT", 1000);
    n += (keys || []).length;
    cursor = String(next);
    if (cursor === "0") break;
  }
  return n;
}

async function home() {
  const [reps, ids, banned] = await Promise.all([loadReports(), cmd("ZREVRANGE", "board:all", 0, 199), cmd("SMEMBERS", "banned")]);
  const list = [...new Set([...(banned || []), ...(ids || [])])]; // prima chi è sospeso
  const [cont, users, stats, links, counts, groups, services] = await Promise.all([
    Promise.all(reps.map((x) => content(x.r).catch(() => null))),
    mgetJSON(list.map((id) => "puser:" + id)),
    mgetJSON(list.map((id) => "stats:" + id)),
    pipe(list.map((id) => ["HKEYS", "links:" + id])),
    pipe([["ZCARD", "board:all"], ["ZCARD", "fposts"], ["HLEN", "catn"], ["GET", "cronlast"], ["GET", "xblstat"]]),
    groupsCount(),
    Promise.all([
      check("PlayStation", async () => void (await getAuth())),
      check("Steam", async () => {
        if (!X.steamReady()) throw new PsnError("not_ready", "Manca la chiave di Steam.", 503);
        await X.steamProfile("76561197960435530");
      }),
    ]),
  ]);
  const who = await names(reps.flatMap((x, i) => [x.r.by, cont[i] && cont[i].by]).filter(Boolean).map(String));
  const xb = parse(counts[4]);
  services.push(
    !X.xboxReady()
      ? { name: "Xbox", ok: false, text: "Manca la chiave di OpenXBL." }
      : !xb
        ? { name: "Xbox", ok: null, text: "Ancora nessuna richiesta registrata." }
        : { name: "Xbox", ok: xb.status < 400 || xb.status === 404, at: xb.at, left: xb.left, text: xb.status === 429 ? "Richieste dell'ora finite." : xb.status >= 400 && xb.status !== 404 ? `Errore ${xb.status}.` : "" },
  );
  return {
    reports: reps.map(({ id, r }, i) => ({
      id,
      type: r.type || "profilo",
      at: typeof r.at === "string" ? Date.parse(r.at) : r.at,
      by: r.by ? who[r.by] || "?" : "",
      reason: r.reason || r.message || "",
      about: r.user || "",
      author: cont[i] ? who[cont[i].by] || "?" : "",
      content: cont[i] && { title: cont[i].title, text: String(cont[i].text || "").slice(0, 600), hidden: cont[i].hidden },
    })),
    users: list
      .map((id, i) => {
        const u = users[i],
          s = publicStats(stats[i]);
        if (!u) return null;
        const psn = psnOf(u);
        return { accountId: id, onlineId: u.onlineId, avatar: u.avatar || "", since: u.since || null, plat: s ? s.plat : 0, total: s ? s.total : 0, psnv: !psn || !s ? undefined : stats[i].hid ? "hid" : stats[i].games ? undefined : "zero", updated: s ? s.updated : null, links: [...(psn ? ["psn"] : []), ...(links[i] || [])], me: isAdmin(id) || undefined, ban: u.ban || undefined };
      })
      .filter(Boolean),
    numbers: { users: (+counts[0] || 0) + (banned || []).length, posts: +counts[1] || 0, groups, catalog: +counts[2] || 0 },
    services,
    cron: parse(counts[3]),
  };
}

export default async function handler(req, res) {
  try {
    const { accountId } = await requireUser(req).catch(() => ({}));
    if (!isAdmin(accountId)) throw new PsnError("not_found", "Questa pagina non esiste.", 404);
    const action = String(req.query.action || "home");
    if (req.method === "GET" && action === "home") return send(res, 200, await home());
    if (req.method === "POST" && ["suspend", "restore", "erase"].includes(action)) {
      const b = req.body || {};
      const target = String(b.account || "");
      if (!okId(target)) throw new PsnError("bad", "Account non valido.", 400);
      if (isAdmin(target)) throw new PsnError("self", "Questo è il tuo account: da qui non si può toccare.", 400);
      const user = await getJSON("puser:" + target);
      if (!user) throw new PsnError("gone", "Questo account non esiste più.", 404);
      if (action === "suspend") await suspendAccount(target, user, cleanText(b.reason, 200).replace(/\n/g, " "));
      else if (action === "restore") await restoreAccount(target, user);
      else {
        if (cleanText(b.name, 40) !== String(user.onlineId)) throw new PsnError("name", "Il nome scritto non corrisponde: l'account non è stato cancellato.", 400);
        await deleteAccount(target, user);
      }
      return send(res, 200, { ok: true });
    }
    if (req.method !== "POST" || !["done", "remove"].includes(action)) throw new PsnError("bad_action", "Azione non valida.", 400);

    const id = String((req.body || {}).id || "");
    const all = await loadReports();
    const rep = all.find((x) => x.id === id);
    if (!rep) return send(res, 200, { ok: true });
    const r = rep.r,
      t = target(r);
    if (action === "remove") {
      if (r.type === "forum" && okPid(r.post)) {
        const p = await getJSON("fpost:" + r.post);
        if (p && !r.comment) await deletePost(p);
        else if (p) {
          const c = parse(await cmd("HGET", "fpc:" + p.id, r.comment));
          if (c) await pipe([["HDEL", "fpc:" + p.id, r.comment], ["HDEL", "ufc:" + c.by, p.id + ":" + r.comment], ["DEL", `frep:${p.id}:${r.comment}`]]);
        }
      } else if (r.type === "note" && okNp(r.np) && okId(r.author)) {
        const o = parse(await cmd("HGET", "gnotes:" + r.np, r.author));
        if (o) {
          if (r.tid) delete (o.tr || {})[r.tid];
          else delete o.g;
          if (!o.g && !Object.keys(o.tr || {}).length) await pipe([["HDEL", "gnotes:" + r.np, r.author], ["SREM", "unotes:" + r.author, r.np]]);
          else await cmd("HSET", "gnotes:" + r.np, r.author, JSON.stringify(o));
        }
      } else if (r.type === "video") await removeVideo(r.np, r.tid, r.vid);
      else throw new PsnError("bad", "Qui non c'è un contenuto da cancellare.", 400);
    }
    // tolto il contenuto, spariscono tutte le segnalazioni che ne parlavano
    const gone = action === "remove" ? all.filter((x) => t && target(x.r) === t) : [rep];
    await pipe(gone.map((x) => ["LREM", "reports", 0, x.raw]));
    return send(res, 200, { ok: true });
  } catch (err) {
    fail(res, err);
  }
}
