// Forum della community: aperto a chi è registrato e ha almeno un account collegato e verificato (PlayStation, Steam, Xbox…).
//  GET  ?action=list&cat=&offset=      → post (dal più attivo)
//  GET  ?action=post&id=               → un post con i commenti
//  POST ?action=create {title,cat,text}
//  POST ?action=comment {id,text}
//  POST ?action=react {id,cid?,emoji}
//  POST ?action=delete {id} | delcomment {id,cid}
//  POST ?action=report {id,cid?,reason}
import crypto from "node:crypto";
import { send, fail, PsnError } from "../lib/psn.js";
import { cmd, pipe, getJSON, setJSON, mgetJSON } from "../lib/db.js";
import { requireUser, isVerified } from "../lib/session.js";
import { notify } from "../lib/notify.js";
import { parse, cleanText, rateLimit, deletePost } from "../lib/community.js";

const CATS = { generale: "Generale", amici: "Cerco amici", aiuto: "Aiuto trofei", sfide: "Sfide e platini", offtopic: "Off-topic" };
const EMOJIS = ["👍", "🔥", "😂", "🏆", "😮", "💪"];
const HIDE_AT = 3; // segnalazioni da utenti diversi per nascondere un contenuto
const okPid = (id) => /^[a-f0-9]{12}$/.test(String(id || ""));

function react(obj, emoji, me) {
  obj.r = obj.r || {};
  const ids = obj.r[emoji] || [];
  obj.r[emoji] = ids.includes(me) ? ids.filter((i) => i !== me) : [...ids, me];
  if (!obj.r[emoji].length) delete obj.r[emoji];
}
const rsum = (r, me) => Object.fromEntries(Object.entries(r || {}).map(([e, ids]) => [e, { n: ids.length, me: ids.includes(me) }]));

async function authors(ids) {
  const u = [...new Set(ids)];
  const st = await mgetJSON(u.map((id) => "stats:" + id));
  return Object.fromEntries(u.map((id, i) => [id, { onlineId: (st[i] && st[i].onlineId) || "?", avatar: (st[i] && st[i].avatar) || "", verified: !!(st[i] && st[i].verified), ban: !!(st[i] && st[i].ban) }]));
}

async function loadPost(id) {
  if (!okPid(id)) throw new PsnError("bad", "Post non valido.", 400);
  const p = await getJSON("fpost:" + id);
  if (!p) throw new PsnError("not_found", "Questo post non esiste più.", 404);
  return p;
}

export default async function handler(req, res) {
  const action = String(req.query.action || "");
  const body = (req.body && typeof req.body === "object" ? req.body : {}) || {};
  try {
    const { accountId: me, user } = await requireUser(req);
    if (!(await isVerified(me, user))) throw new PsnError("not_verified", "Per usare il forum collega e verifica almeno un account (PlayStation, Steam o Xbox) dal Profilo.", 403);

    if (action === "list") {
      const cat = CATS[req.query.cat] ? String(req.query.cat) : "";
      const off = Math.max(0, Math.min(2000, +req.query.offset || 0));
      const ids = (await cmd("ZREVRANGE", cat ? "fposts:" + cat : "fposts", off, off + 29)) || [];
      const found = (await mgetJSON(ids.map((id) => "fpost:" + id))).filter(Boolean).filter((p) => !p.hidden || p.by === me);
      const who = await authors(found.map((p) => p.by));
      const posts = found.filter((p) => !who[p.by].ban);
      const counts = posts.length ? await pipe(posts.map((p) => ["HLEN", "fpc:" + p.id])) : [];
      return send(res, 200, {
        cats: CATS,
        more: ids.length === 30,
        posts: posts.map((p, i) => ({
          id: p.id,
          title: p.title,
          cat: p.cat,
          excerpt: p.text.slice(0, 140),
          by: p.by,
          ...who[p.by],
          at: p.at,
          active: p.active || p.at,
          comments: +counts[i] || 0,
          reactions: rsum(p.r, me),
          hidden: !!p.hidden,
        })),
      });
    }

    if (action === "post") {
      const p = await loadPost(String(req.query.id || ""));
      if (p.hidden && p.by !== me) throw new PsnError("hidden", "Questo post è stato nascosto dopo alcune segnalazioni.", 404);
      const raw = (await cmd("HGETALL", "fpc:" + p.id)) || [];
      const list = [];
      for (let i = 1; i < raw.length; i += 2) {
        const c = parse(raw[i]);
        if (c && (!c.hidden || c.by === me)) list.push(c);
      }
      list.sort((a, b) => a.at - b.at);
      const who = await authors([p.by, ...list.map((c) => c.by)]);
      if (who[p.by].ban) throw new PsnError("not_found", "Questo post non esiste più.", 404);
      return send(res, 200, {
        post: { id: p.id, title: p.title, cat: p.cat, text: p.text, by: p.by, ...who[p.by], at: p.at, reactions: rsum(p.r, me), mine: p.by === me, hidden: !!p.hidden },
        comments: list.filter((c) => !who[c.by].ban).map((c) => ({ id: c.id, text: c.text, by: c.by, ...who[c.by], at: c.at, reactions: rsum(c.r, me), mine: c.by === me, canDelete: c.by === me || p.by === me })),
      });
    }

    if (req.method !== "POST") throw new PsnError("method", "Richiesta non valida.", 405);

    if (action === "create") {
      const title = cleanText(body.title, 100).replace(/\n/g, " ");
      const text = cleanText(body.text, 3000);
      const cat = CATS[body.cat] ? body.cat : "generale";
      if (title.length < 3) throw new PsnError("short", "Scrivi un titolo di almeno 3 caratteri.", 400);
      if (!text) throw new PsnError("empty", "Scrivi il testo del post.", 400);
      await rateLimit("fpost:" + me, 5, 3600, "Hai pubblicato troppi post: riprova tra un'ora.");
      const id = crypto.randomBytes(6).toString("hex");
      const now = Date.now();
      await setJSON("fpost:" + id, { id, title, cat, text, by: me, at: now, active: now, r: {} });
      await pipe([
        ["ZADD", "fposts", now, id],
        ["ZADD", "fposts:" + cat, now, id],
        ["HSET", "ufp:" + me, id, "1"],
      ]);
      return send(res, 200, { ok: true, id });
    }

    const p = await loadPost(String(body.id || ""));
    const cid = String(body.cid || "");

    if (action === "comment") {
      if (p.hidden) throw new PsnError("hidden", "Questo post è stato nascosto.", 400);
      const text = cleanText(body.text, 1500);
      if (!text) throw new PsnError("empty", "Scrivi qualcosa.", 400);
      await rateLimit("fcom:" + me, 10, 60, "Stai scrivendo troppo in fretta: aspetta un minuto.");
      if ((+(await cmd("HLEN", "fpc:" + p.id)) || 0) >= 2000) throw new PsnError("full", "Questa discussione è piena.", 400);
      const c = { id: crypto.randomBytes(6).toString("hex"), by: me, text, at: Date.now(), r: {} };
      p.active = c.at;
      await pipe([
        ["HSET", "fpc:" + p.id, c.id, JSON.stringify(c)],
        ["SET", "fpost:" + p.id, JSON.stringify(p)],
        ["ZADD", "fposts", c.at, p.id],
        ["ZADD", "fposts:" + p.cat, c.at, p.id],
        ["HSET", "ufc:" + me, p.id + ":" + c.id, "1"],
      ]);
      if (p.by !== me) {
        const st = (await getJSON("stats:" + me)) || {};
        await notify(p.by, "forum", { title: `💬 Risposta al tuo post`, body: `${st.onlineId || "Qualcuno"}: ${text}`, url: "/?v=forum&id=" + p.id, tag: "forum-" + p.id });
      }
      return send(res, 200, { ok: true, id: c.id });
    }

    if (action === "react") {
      const emoji = String(body.emoji || "");
      if (!EMOJIS.includes(emoji)) throw new PsnError("bad_emoji", "Reazione non valida.", 400);
      if (cid) {
        const c = parse(await cmd("HGET", "fpc:" + p.id, cid));
        if (!c) throw new PsnError("not_found", "Commento non trovato.", 404);
        react(c, emoji, me);
        await cmd("HSET", "fpc:" + p.id, cid, JSON.stringify(c));
      } else {
        react(p, emoji, me);
        await setJSON("fpost:" + p.id, p);
      }
      return send(res, 200, { ok: true });
    }

    if (action === "delete") {
      if (p.by !== me) throw new PsnError("forbidden", "Puoi cancellare solo i tuoi post.", 403);
      await deletePost(p);
      return send(res, 200, { ok: true });
    }

    if (action === "delcomment") {
      const c = parse(await cmd("HGET", "fpc:" + p.id, cid));
      if (!c) return send(res, 200, { ok: true });
      if (c.by !== me && p.by !== me) throw new PsnError("forbidden", "Puoi cancellare solo i tuoi commenti o quelli sotto i tuoi post.", 403);
      await pipe([
        ["HDEL", "fpc:" + p.id, cid],
        ["HDEL", "ufc:" + c.by, p.id + ":" + cid],
      ]);
      return send(res, 200, { ok: true });
    }

    if (action === "report") {
      const key = "frep:" + p.id + (cid ? ":" + cid : "");
      await rateLimit("frep:" + me, 20, 3600, "Hai fatto troppe segnalazioni: riprova più tardi.");
      await cmd("HSET", key, me, String(Date.now()));
      await cmd("LPUSH", "reports", JSON.stringify({ type: "forum", post: p.id, comment: cid || null, by: me, reason: cleanText(body.reason, 300), at: Date.now() }));
      await cmd("LTRIM", "reports", 0, 999);
      if ((+(await cmd("HLEN", key)) || 0) >= HIDE_AT) {
        if (cid) {
          const c = parse(await cmd("HGET", "fpc:" + p.id, cid));
          if (c) {
            c.hidden = true;
            await cmd("HSET", "fpc:" + p.id, cid, JSON.stringify(c));
          }
        } else {
          p.hidden = true;
          await setJSON("fpost:" + p.id, p);
        }
      }
      return send(res, 200, { ok: true });
    }

    throw new PsnError("bad_action", "Azione non valida.", 400);
  } catch (err) {
    fail(res, err);
  }
}
