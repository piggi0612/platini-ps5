// Database online (Upstash Redis, creato da Vercel › Storage).
// Vercel aggiunge da solo le variabili KV_REST_API_URL / KV_REST_API_TOKEN
// (oppure UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).
import { PsnError } from "./psn.js";

const URL_ = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const TOKEN = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

export const hasDb = () => !!(URL_() && TOKEN());

async function call(path, body) {
  if (!hasDb()) throw new PsnError("no_db", "Il database del sito non è ancora collegato.", 503);
  const r = await fetch(URL_() + path, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new PsnError("db", "Il database non ha risposto. Riprova tra poco.", 503);
  return j;
}

/** Un comando: cmd("SET", "chiave", "valore") */
export async function cmd(...args) {
  return (await call("", args.map(String))).result;
}

/** Più comandi insieme: pipe([["GET","a"],["GET","b"]]) → [risultato a, risultato b] */
export async function pipe(cmds) {
  if (!cmds.length) return [];
  const out = await call("/pipeline", cmds.map((c) => c.map(String)));
  return out.map((x) => x.result);
}

export async function getJSON(key) {
  const v = await cmd("GET", key);
  try {
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}

export async function setJSON(key, value, exSeconds) {
  const args = ["SET", key, JSON.stringify(value)];
  if (exSeconds) args.push("EX", exSeconds);
  return cmd(...args);
}

export async function mgetJSON(keys) {
  if (!keys.length) return [];
  const vals = await cmd("MGET", ...keys);
  return (vals || []).map((v) => {
    try {
      return v ? JSON.parse(v) : null;
    } catch {
      return null;
    }
  });
}

/** Cancella tutte le chiavi che corrispondono ai modelli, es. delMatching("chat:123_*"). */
export async function delMatching(...patterns) {
  for (const pattern of patterns) {
    let cursor = "0";
    const found = new Set();
    do {
      const [next, keys] = await cmd("SCAN", cursor, "MATCH", pattern, "COUNT", 1000);
      for (const k of keys || []) found.add(k);
      cursor = String(next);
    } while (cursor !== "0");
    const all = [...found];
    for (let i = 0; i < all.length; i += 200) await cmd("DEL", ...all.slice(i, i + 200));
  }
}
