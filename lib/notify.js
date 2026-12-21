// Notifiche push (anche su iPhone, se il sito è aggiunto alla schermata Home).
// Le chiavi VAPID vengono create la prima volta e salvate nel database: non servono impostazioni su Vercel.
import webpush from "web-push";
import { cmd, getJSON } from "./db.js";

let keys = null;

export async function vapid() {
  if (keys) return keys;
  let k = await getJSON("vapid");
  if (!k) {
    const g = webpush.generateVAPIDKeys();
    // NX: se due richieste partono insieme, vince la prima e l'altra rilegge
    await cmd("SET", "vapid", JSON.stringify({ publicKey: g.publicKey, privateKey: g.privateKey }), "NX");
    k = await getJSON("vapid");
  }
  keys = k;
  return k;
}

export const CATS = ["sfide", "commenti", "amici", "chat", "forum"];

/**
 * Manda una notifica a un utente.
 * cat: una di CATS (l'utente può spegnerle una per una)
 * msg: { title, body, url, tag }
 */
export async function notify(accountId, cat, msg) {
  try {
    const pref = (await getJSON("npref:" + accountId)) || {};
    if (pref[cat] === false) return;
    const raw = (await cmd("HGETALL", "push:" + accountId)) || [];
    if (!raw.length) return;
    const k = await vapid();
    webpush.setVapidDetails("mailto:piggi.lombardi@gmail.com", k.publicKey, k.privateKey);
    const payload = JSON.stringify({ title: msg.title, body: String(msg.body || "").slice(0, 180), url: msg.url || "/", tag: msg.tag || cat });
    for (let i = 0; i < raw.length; i += 2) {
      let sub;
      try {
        sub = JSON.parse(raw[i + 1]);
      } catch {
        continue;
      }
      try {
        await webpush.sendNotification(sub, payload, { TTL: 60 * 60 * 24 });
      } catch (e) {
        // abbonamento scaduto o revocato: lo togliamo
        if (e && (e.statusCode === 404 || e.statusCode === 410)) await cmd("HDEL", "push:" + accountId, raw[i]);
      }
    }
  } catch (e) {
    console.error("notify", e && e.message);
  }
}

/** Manda la stessa notifica a più utenti, tranne a chi l'ha causata. */
export async function notifyMany(ids, except, cat, msg) {
  await Promise.all([...new Set(ids)].filter((id) => id && id !== except).map((id) => notify(id, cat, msg)));
}
