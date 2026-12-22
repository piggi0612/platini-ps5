// Traduce in italiano i testi brevi presi dalle guide in inglese.
// Prima prova con regole fisse (ore, sì/no, numeri…); se resta inglese usa il servizio gratuito MyMemory.
// Le traduzioni vengono salvate nel database, così ogni frase si traduce una volta sola.
import crypto from "node:crypto";
import { cmd, hasDb } from "./db.js";

const RULES = [
  [/\bsingle playthrough\b/gi, "una sola partita"],
  [/^\s*yes\b/i, "Sì"],
  [/^\s*no,/i, "No,"],
  [/\bhours?\b/gi, (m) => (/s$/i.test(m) ? "ore" : "ora")],
  [/\bhrs?\b/gi, "ore"],
  [/\bminutes?\b/gi, "minuti"],
  [/\bdays?\b/gi, "giorni"],
  [/\bweeks?\b/gi, "settimane"],
  [/\bplaythroughs?\b/gi, "partite"],
  [/\bplatinum\b/gi, "platino"],
  [/\bgold\b/gi, "oro"],
  [/\bsilver\b/gi, "argento"],
  [/\bbronze\b/gi, "bronzo"],
  [/\btrophies\b/gi, "trofei"],
  [/\btrophy\b/gi, "trofeo"],
  [/\bnone\b/gi, "nessuno"],
  [/\bapprox(?:imately)?\.?\b/gi, "circa"],
  [/^\s*yes\s*$/i, "Sì"],
  [/^\s*no\s*$/i, "No"],
  [/\bor\b/gi, "o"],
  [/\band\b/gi, "e"],
];
// parole inglesi comuni: se ne restano, la frase va tradotta davvero
const ENGLISH = /\b(the|you|your|need|needs|to|on|with|game|any|can|will|must|after|before|during|missable|story|chapter|only|all|every|this|that|of|in|it|is|are|be|if|for|from|difficulty|hard|easy|normal|mode|online|offline|glitched|cheat|codes?|disable|unlock|select|clear|finish|complete|beat)\b/i;

function byRules(t) {
  let s = String(t || "").trim();
  for (const [re, rep] of RULES) s = s.replace(re, rep);
  return s.replace(/(\d)\s*-\s*(\d)/g, "$1-$2");
}

async function viaService(text) {
  const key = "tr:" + crypto.createHash("sha1").update(text).digest("hex").slice(0, 20);
  if (hasDb()) {
    const hit = await cmd("GET", key).catch(() => null);
    if (hit) return hit;
  }
  try {
    const r = await fetch("https://api.mymemory.translated.net/get?langpair=en|it&q=" + encodeURIComponent(text.slice(0, 480)), {
      signal: AbortSignal.timeout(6000),
    });
    const j = await r.json();
    const out = j && j.responseStatus == 200 && j.responseData && j.responseData.translatedText;
    if (!out || /MYMEMORY WARNING|QUERY LENGTH/i.test(out)) return null;
    if (hasDb()) await cmd("SET", key, out, "EX", 90 * 86400).catch(() => null);
    return out;
  } catch {
    return null;
  }
}

/** Traduce un testo breve; se il servizio non risponde restituisce la versione con le sole regole. */
export async function toItalian(text) {
  if (!text) return text;
  const ruled = byRules(text);
  if (!ENGLISH.test(ruled)) return ruled;
  return (await viaService(String(text).trim())) || ruled;
}

/** Traduce più campi di un oggetto in parallelo. */
export async function fieldsToItalian(obj, keys) {
  await Promise.all(
    keys.map(async (k) => {
      if (obj[k]) obj[k] = await toItalian(obj[k]);
    })
  );
  return obj;
}
