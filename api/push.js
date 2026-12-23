// Notifiche push e aggiornamento automatico giornaliero.
//  GET  ?action=key                    → chiave pubblica per attivare le notifiche
//  GET  ?action=prefs          (login) → quali notifiche sono attive
//  POST ?action=subscribe {sub}        (login) → attiva le notifiche su questo dispositivo
//  POST ?action=unsubscribe {endpoint} (login)
//  POST ?action=prefs {prefs}          (login) → accende/spegne i tipi di notifica
//  POST ?action=test                   (login) → notifica di prova
//  GET  ?action=cron                   → lo chiama Vercel una volta al giorno (vercel.json)
import crypto from "node:crypto";
import { send, fail, PsnError } from "../lib/psn.js";
import { cmd, pipe, getJSON, setJSON, mgetJSON } from "../lib/db.js";
import { requireUser, refreshStats, ensureBoards } from "../lib/session.js";
import { vapid, notify, notifyMany, CATS } from "../lib/notify.js";
import { challengeRows, friendSync } from "../lib/community.js";


const hash = (s) => crypto.createHash("sha256").update(String(s)).digest("hex").slice(0, 32);

export default async function handler(req, res) {
  const action = String(req.query.action || "");
  const body = (req.body && typeof req.body === "object" ? req.body : {}) || {};
  try {
    if (action === "key") return send(res, 200, { publicKey: (await vapid()).publicKey });
    if (action === "cron") return send(res, 200, await cron(req));

    const { accountId: me } = await requireUser(req);

    if (action === "prefs" && req.method !== "POST") {
      const [pref, n] = await Promise.all([getJSON("npref:" + me), cmd("HLEN", "push:" + me)]);
      return send(res, 200, { prefs: Object.fromEntries(CATS.map((c) => [c, !pref || pref[c] !== false])), devices: +n || 0 });
    }
    if (req.method !== "POST") throw new PsnError("method", "Richiesta non valida.", 405);

    if (action === "subscribe") {
      const sub = body.sub || {};
      if (!/^https:\/\//.test(String(sub.endpoint || "")) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth)
        throw new PsnError("bad", "Abbonamento alle notifiche non valido.", 400);
      if ((+(await cmd("HLEN", "push:" + me)) || 0) >= 10) {
        // troppi dispositivi: tiene il nuovo e toglie tutto il resto
        await cmd("DEL", "push:" + me);
      }
      const clean = { endpoint: String(sub.endpoint).slice(0, 1000), keys: { p256dh: String(sub.keys.p256dh).slice(0, 200), auth: String(sub.keys.auth).slice(0, 100) } };
      await cmd("HSET", "push:" + me, hash(clean.endpoint), JSON.stringify(clean));
      return send(res, 200, { ok: true });
    }
    if (action === "unsubscribe") {
      await cmd("HDEL", "push:" + me, hash(body.endpoint || ""));
      return send(res, 200, { ok: true });
    }
    if (action === "prefs") {
      const p = body.prefs || {};
      await setJSON("npref:" + me, Object.fromEntries(CATS.map((c) => [c, p[c] !== false])));
      return send(res, 200, { ok: true });
    }
    if (action === "test") {
      await notify(me, "_test", { title: "Phantom Trophy 🏆", body: "Le notifiche funzionano!", url: "/", tag: "test" });
      return send(res, 200, { ok: true });
    }
    throw new PsnError("bad_action", "Azione non valida.", 400);
  } catch (err) {
    fail(res, err);
  }
}

/* ---------- lavoro giornaliero ---------- */
async function cron(req) {
  const secret = process.env.CRON_SECRET;
  if (secret && String(req.headers.authorization || "") !== "Bearer " + secret) throw new PsnError("forbidden", "No.", 403);
  // al massimo una volta ogni 3 ore, anche se qualcuno chiama l'indirizzo a mano
  if (!(await cmd("SET", "cronlock", String(Date.now()), "NX", "EX", 3 * 3600))) return { skipped: true };

  const start = Date.now();
  await ensureBoards();
  const ids = (await cmd("ZREVRANGE", "board:all", 0, -1)) || [];
  const n = ids.length;
  let cur = +(await cmd("GET", "croncur")) || 0;
  let done = 0;
  const groups = new Set();
  while (done < n && Date.now() - start < 200000) {
    const id = ids[(cur + done) % n];
    done++;
    try {
      const prev = await getJSON("stats:" + id);
      const st = await refreshStats(id);
      // nuovi platini: lo diciamo agli amici
      if (prev && prev.titles) {
        const fresh = Object.entries(st.titles).filter(([np, t]) => t[2] && !(prev.titles[np] && prev.titles[np][2]));
        if (fresh.length) {
          const raw = (await cmd("HGETALL", "fr:" + id)) || [];
          const friends = raw.filter((_, i) => i % 2 === 0);
          const names = fresh.map(([, t]) => t[0]).slice(0, 3).join(", ");
          await notifyMany(friends, id, "amici", { title: "🏆 Nuovo platino!", body: `${st.onlineId} ha platinato ${names}`, url: "/?v=user&id=" + id, tag: "plat-" + id });
        }
      }
      const last = +(await cmd("GET", "psnfsync:" + id)) || 0;
      if (Date.now() - last > 20 * 3600 * 1000) await friendSync(id).catch(() => null);
      for (const c of (await cmd("SMEMBERS", "ugroups:" + id)) || []) groups.add(c);
    } catch (e) {
      console.error("cron user", id, e && e.message);
    }
  }
  await cmd("SET", "croncur", String(n ? (cur + done) % n : 0));

  // sfide: sorpassi, primo platino, scadenza vicina
  let notes = 0;
  for (const code of groups) {
    if (Date.now() - start > 270000) break;
    const g = await getJSON("group:" + code);
    if (!g || !(g.challenges || []).length) continue;
    const stats = await mgetJSON(g.members.map((m) => "stats:" + m));
    let changed = false;
    for (const c of g.challenges) {
      const now = Date.now();
      const rows = challengeRows(g.members, stats, c);
      const top = rows[0];
      const url = "/?v=group&code=" + g.code;
      if (c.type === "tr") {
        const unit = { points: "punti", gold: "ori", total: "trofei" }[c.metric] || "punti";
        if (c.ends && now > c.ends) {
          if (!c.crowned) {
            c.crowned = true;
            changed = true;
            notes++;
            await notifyMany(g.members, null, "sfide", { title: "🏁 Sfida finita!", body: top && top.value > 0 ? `${top.onlineId} vince "${c.name}" con ${top.value} ${unit}` : `"${c.name}" è finita senza vincitori`, url, tag: "ch-" + c.id });
          }
          continue;
        }
        if (top && top.value > 0) {
          if (c.lead && c.lead !== top.accountId) {
            notes++;
            await notify(c.lead, "sfide", { title: "Sei stato superato! 😱", body: `${top.onlineId} ti ha superato in "${c.name}" (${top.value} ${unit})`, url, tag: "ch-" + c.id });
          }
          if (c.lead !== top.accountId) {
            c.lead = top.accountId;
            changed = true;
          }
        }
        if (!c.warned && c.ends - now < 36 * 3600 * 1000) {
          c.warned = true;
          changed = true;
          notes++;
          await notifyMany(g.members, null, "sfide", { title: "⏰ La sfida sta per finire", body: `${c.name}: manca poco alla scadenza. In testa c'è ${top && top.value ? top.onlineId : "nessuno"}.`, url, tag: "ch-" + c.id });
        }
        continue;
      }
      if (c.ends && now > c.ends) continue;
      if (top && (top.plat || top.progress > 0)) {
        if (top.plat && !c.crowned) {
          c.crowned = true;
          changed = true;
          notes++;
          await notifyMany(g.members, null, "sfide", { title: "👑 Sfida vinta!", body: `${top.onlineId} ha platinato per primo ${c.name}`, url, tag: "ch-" + c.id });
        } else if (c.lead && c.lead !== top.accountId) {
          notes++;
          await notify(c.lead, "sfide", { title: "Sei stato superato! 😱", body: `${top.onlineId} ti ha superato nella sfida ${c.name} (${top.plat ? "platinato" : top.progress + "%"})`, url, tag: "ch-" + c.id });
        }
        if (c.lead !== top.accountId) {
          c.lead = top.accountId;
          changed = true;
        }
      }
      if (c.ends && !c.warned && c.ends - now < 36 * 3600 * 1000) {
        c.warned = true;
        changed = true;
        notes++;
        await notifyMany(g.members, null, "sfide", { title: "⏰ La sfida sta per finire", body: `${c.name}: manca poco alla scadenza. In testa c'è ${top ? top.onlineId : "nessuno"}.`, url, tag: "ch-" + c.id });
      }
    }
    if (changed) await setJSON("group:" + g.code, g);
  }
  return { users: done, of: n, groups: groups.size, notifications: notes, ms: Date.now() - start };
}
