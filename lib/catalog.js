// Catalogo dei trofei, uguale per tutti: si riempie da solo con i giochi degli iscritti.
//  cat:<nome>     insieme di "NPWR…|piattaforma|servizio": quali liste PlayStation ha un gioco
//  gcat:<np>      la lista dei trofei (compressa), senza i progressi di nessuno
//  catn           hash  np → numero di trofei salvati (se cambia, per esempio con un DLC, si riscrive)
//  catno:<nome>   una settimana: PlayStation non ha dato trofei per questo gioco, non si richiede
//  catst:<nome>   id Steam del gioco con lo stesso nome ("0" = non c'è), usato se nessuno ha la versione PlayStation
import { gzipSync, gunzipSync } from "node:zlib";
import { getTitleTrophies, getTitleTrophyGroups } from "psn-api";
import { cmd, pipe } from "./db.js";
import { getAuth, LANG } from "./psn.js";
import { steamList } from "./ext.js";

const EN = { "Accept-Language": "en-US" };

/** Nome uguale per tutte le versioni di un gioco: senza simboli, "PS4", "PS5" e "Trofei …". */
export const catKey = (s) =>
  String(s || "")
    .replace(/[™®©]/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\b(ps ?[45]|playstation ?[45])( edition)?\b/g, " ")
    .replace(/^(trofei|trophies)( di| per| of)? /, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

/** Ricorda i giochi di un iscritto: { np: { name, platform, svc } }. */
export async function indexTitles(list) {
  const ops = [];
  for (const t of list) {
    const k = catKey(t.name);
    if (k) ops.push(["HSETNX", "catname", k, String(t.name).trim().slice(0, 120)]); // il nome scritto bene, per le pagine pubbliche
    if (k && /PS4|PS5/.test(t.platform || "") && /^NPWR\d{5}_\d{2}$/.test(t.np)) ops.push(["SADD", "cat:" + k, `${t.np}|${/PS5/.test(t.platform) ? "PS5" : "PS4"}|${t.svc === "trophy" ? "trophy" : "trophy2"}`]);
  }
  for (let i = 0; i < ops.length; i += 200) await pipe(ops.slice(i, i + 200));
}

/** Salva la lista di un gioco, togliendo tutto ciò che riguarda chi l'ha caricata. */
export async function saveList(np, trophies, groups) {
  if (!trophies.length) return;
  const had = String((await cmd("HGET", "catn", np)) || "");
  const rates = trophies.some((t) => t.rate != null);
  const tag = trophies.length + (rates ? "r" : "");
  if (had === tag || (had === tag + "r" && !rates)) return;
  const clean = trophies.map((t) => ({ id: t.id, name: t.name, nameEn: t.nameEn, desc: t.desc, type: t.type, hidden: t.hidden, group: t.group, icon: t.icon, rate: t.rate ?? null }));
  await cmd("SET", "gcat:" + np, gzipSync(JSON.stringify({ trophies: clean, groups })).toString("base64"));
  await cmd("HSET", "catn", np, tag);
}

/** Con `min` la copia salvata vale solo se ha almeno quei trofei (altrimenti è uscito un DLC e si rilegge). */
export async function readList(np, svc, min = 0) {
  const z = await cmd("GET", "gcat:" + np);
  const kept = z ? JSON.parse(gunzipSync(Buffer.from(z, "base64")).toString("utf8")) : null;
  if (kept && kept.trophies.length >= min) return kept;
  // la lista di un gioco si può leggere dal PSN anche se chi la chiede non lo ha mai avviato
  const auth = await getAuth();
  const [it, en, gr] = await Promise.all([
    getTitleTrophies(auth, np, "all", { npServiceName: svc, ...LANG }),
    getTitleTrophies(auth, np, "all", { npServiceName: svc, headerOverrides: EN }).catch(() => null),
    getTitleTrophyGroups(auth, np, { npServiceName: svc, ...LANG }).catch(() => null),
  ]);
  const names = new Map(((en && en.trophies) || []).map((t) => [t.trophyId, t.trophyName || ""]));
  const trophies = (it.trophies || []).map((t) => ({ id: t.trophyId, name: t.trophyName || "Trofeo", nameEn: names.get(t.trophyId) || "", desc: t.trophyDetail || "", type: t.trophyType, hidden: !!t.trophyHidden, group: t.trophyGroupId || "default", icon: t.trophyIconUrl || "", rate: null }));
  const groups = ((gr && gr.trophyGroups) || []).map((g) => ({ id: g.trophyGroupId, name: g.trophyGroupName || "", icon: g.trophyGroupIconUrl || "" }));
  if (kept) return trophies.length ? { trophies, groups } : kept;
  await saveList(np, trophies, groups);
  return { trophies, groups };
}

/** Le liste PlayStation di un gioco: PS5 prima, poi la più recente. */
export const versions = async (k) => ((await cmd("SMEMBERS", "cat:" + k)) || []).map((v) => String(v).split("|")).sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : a[0] < b[0] ? 1 : -1));

/** Codici PlayStation di un gioco (dalle liste ufficiali), anche se nessun iscritto lo ha mai avviato. */
let ids = null;
async function titleIds(k) {
  if (!ids) ids = new Map((await import("./ids.js")).default.trim().split("\n").map((l) => l.split("|")));
  return (ids.get(k) || "").split(",").filter(Boolean).map((c) => c + "_00");
}
/** Dal codice del gioco alla sua lista di trofei. Restituisce true se ne ha trovata una (e la ricorda in cat:<nome>). */
async function learn(k) {
  const codes = await titleIds(k);
  if (!codes.length || (await cmd("GET", "catno:" + k))) return false;
  const { accessToken } = await getAuth();
  let answered = false;
  const found = new Map();
  for (const who of ["apps", "users/me/titles"]) {
    const r = await fetch(`https://m.np.playstation.com/api/trophy/v1/${who}/trophyTitles?npTitleIds=${codes.join(",")}`, { headers: { Authorization: "Bearer " + accessToken, ...LANG.headerOverrides }, signal: AbortSignal.timeout(8000) }).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    if (!j || !Array.isArray(j.titles)) {
      console.error("codici", who, r && r.status);
      continue;
    }
    answered = true;
    for (const t of j.titles) for (const x of t.trophyTitles || []) if (/^NPWR\d{5}_\d{2}$/.test(x.npCommunicationId || "")) found.set(x.npCommunicationId, `${x.npCommunicationId}|${/^PPSA/.test(t.npTitleId || "") ? "PS5" : "PS4"}|${x.npServiceName === "trophy" ? "trophy" : "trophy2"}`);
    if (found.size) break;
  }
  if (found.size) await cmd("SADD", "cat:" + k, ...found.values());
  else if (answered) await cmd("SET", "catno:" + k, "1", "EX", 7 * 86400);
  return found.size > 0;
}

/** Cerca un gioco per nome: prima tra le liste PlayStation, poi su Steam. Restituisce null se non c'è. */
export async function findGame(name) {
  const k = catKey(name);
  if (k.length < 2) return null;
  let L = await versions(k);
  if (!L.length && (await learn(k).catch((e) => (console.error("codici", k, e && e.message), false)))) {
    L = await versions(k);
    await cmd("HSETNX", "catname", k, String(name).trim().slice(0, 120));
  }
  for (const [np, platform, svc] of L) {
    try {
      const l = await readList(np, svc);
      if (l.trophies.length) return { src: "psn", id: np, svc, platform, title: (await cmd("HGET", "catname", k).catch(() => null)) || undefined, ...l };
    } catch (e) {
      console.error("catalogo", np, e && e.message);
    }
  }
  let app = await cmd("GET", "catst:" + k);
  if (app === "0") return null;
  const r = await steamList(name, app, (n) => catKey(n) === k);
  if (!app) await cmd("SET", "catst:" + k, r ? r.appid : "0", "EX", (r ? 30 : 3) * 86400);
  return r ? { src: "steam", id: String(r.appid), platform: "Steam", trophies: r.trophies, groups: [] } : null;
}
