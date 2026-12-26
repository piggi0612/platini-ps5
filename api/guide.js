// /api/guide?np=NPWR12345_00&svc=trophy2
//   →  { url, title, missableCount, missable: [trophyId, ...], difficulty, hours }
// Trova la guida ai trofei di PowerPyx del gioco e legge quali trofei sono mancabili.
import { toItalian, fieldsToItalian } from "../lib/translate.js";
import { getTitleTrophies, getTitleTrophyGroups } from "psn-api";
import { getAuth, send, fail, psnOk } from "../lib/psn.js";
import { whenWhere, belongs } from "../lib/roadguide.js";

const EN = { headerOverrides: { "Accept-Language": "en-US" } };
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const slugify = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[™®©]/g, "")
    .replace(/&/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const cleanTitle = (s) =>
  s
    .replace(/[™®©]/g, "")
    .replace(/\s*\((PS4|PS5)[^)]*\)\s*$/i, "")
    .replace(/\s+(PS4|PS5)$/i, "")
    .trim();

async function get(url, trail) {
  const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.8" }, redirect: "follow" });
  const html = r.ok ? await r.text() : "";
  trail.push({ url, status: r.status, len: html.length, guide: isGuide(html) });
  if (!r.ok) return null;
  return { url: r.url, html };
}

const isGuide = (html) => /Estimated trophy difficulty|Number of missable trophies|Trophy\s+Roadmap|Time to (platinum|100%)\s*:/i.test(toText(html));

/** L'elenco di tutte le guide di PowerPyx e di knoef.info (seconda fonte, forte sui giochi piccoli), preso dalle loro mappe del sito una volta a settimana. */
let idxRun = null; // più richieste insieme aspettano la stessa lettura
function guideIndex() {
  return (idxRun = idxRun || readIndex().finally(() => (idxRun = null)));
}
async function readIndex() {
  return cached("gidx2", 7 * 86400, async () => {
    const xml = async (u) => {
      try {
        const r = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(7000) });
        return r.ok ? await r.text() : "";
      } catch {
        return "";
      }
    };
    const maps = [...new Set((await xml("https://www.powerpyx.com/sitemap_index.xml")).match(/https:\/\/www\.powerpyx\.com\/post-sitemap\d*\.xml/g) || [])].slice(0, 25);
    const [px, kn] = await Promise.all([Promise.all(maps.map(xml)), Promise.all(["", "2", "3"].map((n) => xml(`https://knoef.info/page-sitemap${n}.xml`)))]);
    const p = [...new Set(px.join(" ").match(/https:\/\/www\.powerpyx\.com\/[a-z0-9-]+-trophy-guide-roadmap\//g) || [])];
    const k = [...new Set(kn.join(" ").match(/https:\/\/knoef\.info\/trophy-guides\/(?:ps5|ps4-guides|psvr2?(?:-guides)?)\/[a-z0-9-]+\//g) || [])];
    return p.length + k.length > 50 ? { p, k } : undefined; // elenco non arrivato: si riprova la prossima volta
  });
}
const wordsOf = (url) => url.split("/").filter(Boolean).pop().replace(/-trophy-guide(-roadmap)?$/, "").split("-");

// i numeri del titolo devono essere quelli: la guida di GTA VI non vale per GTA V, quella di Ragnarök non vale per God of War
const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };
const numbers = (words) => [...new Set(words.map((w) => (/^\d{1,3}$/.test(w) ? +w : ROMAN[w] || 0)).filter((n) => n > 1))].sort().join();

/** Cerca la guida. Con l'elenco dei trofei inglesi controlla che ci siano davvero: altrimenti è di un altro gioco. */
async function findGuide(title, trail, list) {
  const ours = (p) => p && isGuide(p.html) && (!list || belongs(toText(p.html), list) >= 0.4);
  const base = slugify(cleanTitle(title).replace(/^(Trofei|Trophies)( di| per| of)?\s+/i, "")).replace(/^grand-theft-auto-/, "gta-");
  const tries = [base, base.replace(/-(remastered|remake|directors-cut|deluxe-edition|complete-edition)$/, "")];
  for (const s of [...new Set(tries)]) {
    const p = await get(`https://www.powerpyx.com/${s}-trophy-guide-roadmap/`, trail);
    if (ours(p)) return p;
  }
  // poi negli elenchi delle guide: contano le parole in comune, e l'elenco dei trofei dice se è quella giusta
  const idx = await guideIndex().catch(() => null);
  if (idx) {
    const small = new Set(["the", "and", "of", "a", "marvels", "remastered", "edition", "ps4", "ps5"]);
    const mine = base.split("-").filter((w) => w && !small.has(w)), num = numbers(mine);
    const rank = (urls, cut) =>
      urls
        .filter((u) => !/dlc|revealed/.test(u))
        .map((u) => {
          const w = wordsOf(u).filter((x, i, A) => (!small.has(x) && !/^((19|20)\d\d|remake|gta|grand|theft|auto)$/.test(x) && !(/^\d+$/.test(x) && A.some((y) => ROMAN[y] === +x))) || mine.includes(x));
          const both = mine.filter((x) => w.includes(x)).length;
          return [numbers(w) === num || list ? both / Math.max(mine.length, 1) - 0.08 * Math.max(0, w.length - both) : 0, u];
        })
        .filter(([s]) => s >= cut)
        .sort((a, b) => b[0] - a[0])
        .slice(0, list ? 2 : 1);
    for (const [, u] of [...rank(idx.p, list ? 0.6 : 0.95), ...rank(idx.k, list ? 0.75 : 0.95)]) {
      const p = await get(u, trail).catch(() => null);
      if (ours(p)) return p;
    }
    return null;
  }
  // elenchi non disponibili: ricerca sul sito
  const q = encodeURIComponent(cleanTitle(title) + " trophy guide");
  const sr = await get(`https://www.powerpyx.com/?s=${q}`, trail);
  if (!sr) return null;
  const links = [...sr.html.matchAll(/href="(https:\/\/www\.powerpyx\.com\/[a-z0-9-]+-trophy-guide-roadmap\/)"/g)].map((m) => m[1]);
  const stop = new Set(["the", "and", "of", "edition", "deluxe", "remastered", "ps4", "ps5", "marvels", "trofei", "di", "trophies"]);
  const want = base.split("-").filter((w) => w && !stop.has(w));
  const score = (l) => {
    const slug = l.replace("https://www.powerpyx.com/", "").replace("-trophy-guide-roadmap/", "").split("-");
    // senza l'elenco dei trofei il nome deve corrispondere: niente numeri diversi né parole in più ("God of War" non è "God of War Ragnarök")
    const extra = (w) => !want.includes(w) && !stop.has(w) && !/^\d+$/.test(w) && !/^(remake|game|gta|ps[345]|xbox|directors|cut|complete|collection|roadmap)$/.test(w) && !ROMAN[w];
    if (!list && (numbers(want) !== numbers(slug) || slug.some(extra))) return 0;
    const hit = want.filter((w) => slug.includes(w) || (ROMAN[w] && slug.includes(String(ROMAN[w])))).length;
    return hit / want.length - slug.length * 0.01;
  };
  const best = [...new Set(links)].filter((l) => !/dlc/.test(l)).map((l) => [score(l), l]).filter(([sc]) => sc >= (list ? 0.5 : 0.7)).sort((a, b) => b[0] - a[0]).slice(0, list ? 3 : 1);
  for (const [, l] of best) {
    const p = await get(l, trail);
    if (ours(p)) return p;
  }
  return null;
}

const toText = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/?(strong|b|em|i|a|span|u|mark|sup|sub)(\s[^>]*)?>/gi, "")
    .replace(/<(br|\/p|\/li|\/h\d|\/tr|\/td|\/div)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#8217;|&rsquo;/g, "’")
    .replace(/&#8216;|&lsquo;/g, "‘")
    .replace(/&#8220;|&#8221;|&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&#8211;|&#8212;/g, "–")
    .replace(/&#\d+;/g, " ")
    .replace(/[ \t]+/g, " ");

/** "Estimated trophy difficulty: 6-7/10" → 6.5 */
function readDiff(text) {
  const m = /(?:Estimated trophy )?difficulty\s*:\s*([\d.]+)(?:\s*(?:-|–|to)\s*([\d.]+))?\s*\/\s*10/i.exec(text);
  if (!m) return null;
  const v = m[2] ? (+m[1] + +m[2]) / 2 : +m[1];
  return v > 0 && v <= 10 ? v : null;
}
const norm = (s) => s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
const NOT_MISSABLE = /(cannot|can'?t|can ?not|won'?t|impossible to) be missed|not missable|nothing (is )?missable|no missables?|isn'?t missable|non-missable/gi;

/** Le guide lette restano nel database per qualche giorno: valgono per tutti. Senza guida si riprova il giorno dopo. */
async function readGuide(key) {
  const hit = dbReady() ? await dbcmd("GET", key).catch(() => null) : null;
  try {
    return hit ? JSON.parse(hit) : null;
  } catch {
    return null;
  }
}
async function keepGuide(res, key, info) {
  if (dbReady()) await dbcmd("SET", key, JSON.stringify(info), "EX", (info.found ? 5 : 1) * 86400).catch(() => null);
  return send(res, 200, info, 86400);
}

/** La guida di un gioco, per chi la chiede dal server (pagine pubbliche e catalogo). null se il PSN o PowerPyx non rispondono. */
export function guideFor(np, svc) {
  return new Promise((ok) => {
    const res = {
      setHeader() {},
      status(s) {
        this.s = s;
        return this;
      },
      send(b) {
        ok(this.s === 200 ? JSON.parse(b) : null);
      },
    };
    handler({ query: { np, svc }, headers: {}, method: "GET" }, res).catch(() => ok(null));
  });
}

export default async function handler(req, res) {
  const np = String(req.query.np || "");
  const svc = req.query.svc === "trophy" ? "trophy" : "trophy2";
  if (req.query.action === "prices") return prices(req, res);
  const byName = String(req.query.name || "").trim().slice(0, 100);
  if (!/^NPWR\d{5}_\d{2}$/.test(np) && byName.length >= 2) {
    // lista desideri: solo difficoltà e ore stimate, cercando la guida per nome
    const key = "guiden5:" + foldName(byName).slice(0, 80);
    try {
      const hit = await readGuide(key);
      if (hit) return send(res, 200, { ...hit, title: byName }, 86400);
      const page = await findGuide(byName, []);
      if (!page) return keepGuide(res, key, { found: false, title: byName });
      const text = toText(page.html);
      const grab = (re) => {
        const m = text.match(re);
        return m ? m[1].trim() : null;
      };
      const diffStr = readDiff(text);
      const hoursStr = grab(/(?:Approximate amount of )?time to (?:platinum|100%)\s*:\s*([^\n]+)/i);
      const short = (v) => (v ? v.replace(/\s+/g, " ").trim().slice(0, 140) : null);
      const info = {
        found: true,
        title: byName,
        url: page.url,
        difficulty: diffStr,
        hours: hoursStr ? hoursStr.slice(0, 60) : null,
        // informazioni in più per la scheda del gioco
        offline: short(grab(/Offline trophies?\s*:\s*([^\n]+)/i)),
        online: short(grab(/Online trophies?\s*:\s*([^\n]+)/i)),
        playthroughs: short(grab(/Minimum number of playthroughs\s*:\s*([^\n]+)/i)),
        missable: short(grab(/Number of missable trophies\s*:\s*([^\n]+)/i)),
        glitched: short(grab(/Glitched trophies\s*:\s*([^\n]+)/i)),
        diffTrophies: short(grab(/Does difficulty affect trophies\?\s*:?\s*([^\n]+)/i)),
        cheats: short(grab(/Do cheat codes disable trophies\?\s*:?\s*([^\n]+)/i)),
      };
      // tutto in italiano
      await fieldsToItalian(info, ["hours", "offline", "online", "playthroughs", "missable", "glitched", "diffTrophies", "cheats"]);
      return keepGuide(res, key, info);
    } catch (err) {
      return fail(res, err);
    }
  }
  if (!/^NPWR\d{5}_\d{2}$/.test(np)) return send(res, 400, { error: "bad_game", message: "Gioco non valido." });
  const debug = req.query.debug === "1";
  const key = "guide7:" + np;
  try {
    const hit = debug ? null : await readGuide(key);
    if (hit) return send(res, 200, hit, 86400);
    const auth = await getAuth();
    const [groups, list] = await Promise.all([
      getTitleTrophyGroups(auth, np, { npServiceName: svc, ...EN }).then(psnOk),
      getTitleTrophies(auth, np, "all", { npServiceName: svc, ...EN }).then(psnOk),
    ]);
    const trail = [];
    const title = groups.trophyTitleName || "";
    const page = await findGuide(title, trail, list.trophies || []);
    if (!page) return debug ? send(res, 200, { found: false, title, trail }, 0) : keepGuide(res, key, { found: false, title });

    const text = toText(page.html);
    const low = norm(text);
    const grab = (re) => {
      const m = text.match(re);
      return m ? m[1].trim() : null;
    };
    const diffStr = readDiff(text);
    const hoursStr = grab(/(?:Approximate amount of )?time to (?:platinum|100%)\s*:\s*([^\n]+)/i);
    const missStr = grab(/(?:Number of )?missable trophies\s*:\s*([^\n]+)/i) || "";
    const missableCount = /^\s*(0|none|no)\b/i.test(missStr) ? 0 : parseInt(missStr, 10);

    // Divide la guida in pezzi, uno per trofeo, e cerca la parola "missable" in ciascuno.
    const start = Math.max(0, low.indexOf("trophy guide", low.indexOf("missable trophies")));
    const found = [];
    for (const t of list.trophies || []) {
      const name = norm(t.trophyName || "");
      if (name.length < 2) continue;
      const pos = low.indexOf(name, start);
      if (pos >= 0) found.push({ id: t.trophyId, pos, len: name.length });
    }
    found.sort((a, b) => a.pos - b.pos);
    const missable = [];
    if (missableCount !== 0) {
      // 1) trofei nominati nella roadmap vicino a "missable" (es. "Number of missable trophies: 1 – Half Past Twilight")
      const rs = low.indexOf("missable trophies");
      const roadmapEnd = start > rs ? start : rs + 6000;
      if (rs >= 0) {
        const region = low.slice(rs, roadmapEnd);
        const lines = region.split("\n");
        const hot = [];
        lines.forEach((ln, i) => {
          if (/missable|can be missed|point of no return/.test(ln.replace(NOT_MISSABLE, " "))) {
            hot.push(ln);
            if (/:\s*$/.test(ln.trim())) hot.push(...lines.slice(i + 1, i + 25));
          }
        });
        const hotText = hot.join("\n");
        for (const t of list.trophies || []) {
          const name = norm(t.trophyName || "");
          if (name.length >= 4 && hotText.includes(name) && !missable.includes(t.trophyId)) missable.push(t.trophyId);
        }
      }
      for (let i = 0; i < found.length; i++) {
        const seg = low
          .slice(found[i].pos + found[i].len, i + 1 < found.length ? found[i + 1].pos : found[i].pos + 2500)
          .replace(NOT_MISSABLE, " ");
        if (/\bmissable\b|\bcan be missed\b|\bpoint of no return\b/.test(seg) && !missable.includes(found[i].id)) missable.push(found[i].id);
      }
    }
    // Se la riga "Number of missable trophies" nomina già abbastanza trofei, usa solo quelli (più affidabili).
    const has = (hay, name) => new RegExp("(^|[^a-z0-9])" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-z0-9])").test(hay);
    const missLow = norm(missStr);
    const strong = (list.trophies || []).filter((t) => {
      const n = norm(t.trophyName || "");
      return n.length >= 4 && has(missLow, n);
    }).map((t) => t.trophyId);
    let finalIds = missable;
    if (missableCount > 0 && strong.length >= missableCount) finalIds = strong;
    else if (missableCount > 0 && missable.length > missableCount) finalIds = [...new Set([...strong, ...missable])].slice(0, Math.max(missableCount, strong.length));
    const info = {
        found: true,
        title,
        url: page.url,
        missableCount: Number.isFinite(missableCount) ? missableCount : null,
        missableNote: await toItalian(missStr.slice(0, 200)),
        missable: finalIds,
        when: whenWhere(text, list.trophies || [], title), // quando e dove si può fare ogni trofeo: serve alla roadmap
        difficulty: diffStr,
        hours: hoursStr ? await toItalian(hoursStr.slice(0, 60)) : null,
        ...(debug ? { trail, sample: text.slice(text.search(/Trophy Roadmap/i), text.search(/Trophy Roadmap/i) + 600) } : {}),
    };
    return debug ? send(res, 200, info, 0) : keepGuide(res, key, info);
  } catch (err) {
    fail(res, err);
  }
}

/* ---------- prezzi: Steam e miglior prezzo trovato da gg.deals (negozi ufficiali e keyshop) ---------- */
import { cmd as dbcmd, hasDb as dbReady } from "../lib/db.js";
const foldName = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[™®©]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
async function cached(key, secs, fn) {
  if (dbReady()) {
    const hit = await dbcmd("GET", key).catch(() => null);
    if (hit) return JSON.parse(hit);
  }
  const v = await fn();
  if (dbReady() && v !== undefined) await dbcmd("SET", key, JSON.stringify(v), "EX", secs).catch(() => null);
  return v;
}
async function steamFind(name) {
  return cached("pfind:" + foldName(name).slice(0, 80), 7 * 86400, async () => {
    const r = await fetch(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(name)}&l=italian&cc=IT`, { signal: AbortSignal.timeout(8000) });
    const j = await r.json().catch(() => ({}));
    const want = foldName(name).replace(/ (ps4|ps5|remastered|edition)\b/g, "");
    const items = (j.items || []).filter((i) => i.type === "app" || !i.type);
    const best = items.find((i) => foldName(i.name) === want) || items.find((i) => foldName(i.name).startsWith(want) || want.startsWith(foldName(i.name)));
    return best ? { appid: best.id, name: best.name } : null;
  });
}
async function prices(req, res) {
  try {
    let appid = /^\d{1,10}$/.test(String(req.query.appid || "")) ? +req.query.appid : null;
    let name = String(req.query.name || "").trim().slice(0, 100);
    if (!appid && name.length >= 2) {
      const f = await steamFind(name);
      if (f) (appid = f.appid), (name = f.name);
    }
    if (!appid) return send(res, 200, { found: false }, 3600);
    const steam = await cached("psteam:" + appid, 6 * 3600, async () => {
      const r = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appid}&cc=it&l=italian&filters=price_overview,basic`, { signal: AbortSignal.timeout(8000) });
      const j = await r.json().catch(() => ({}));
      const d = j[appid] && j[appid].success ? j[appid].data : null;
      if (!d) return null;
      const po = d.price_overview;
      return { appid, name: d.name || name, free: !!d.is_free, final: po ? po.final / 100 : d.is_free ? 0 : null, initial: po ? po.initial / 100 : null, discount: po ? po.discount_percent : 0, url: `https://store.steampowered.com/app/${appid}/` };
    });
    let best = null;
    if (process.env.GGDEALS_API_KEY) {
      best = await cached("pgg:" + appid, 6 * 3600, async () => {
        const r = await fetch(`https://api.gg.deals/v1/prices/by-steam-app-id/?ids=${appid}&key=${encodeURIComponent(process.env.GGDEALS_API_KEY)}&region=it`, { signal: AbortSignal.timeout(8000) });
        const j = await r.json().catch(() => ({}));
        const d = j && j.success && j.data && j.data[appid];
        if (!d || !d.prices) return null;
        const n = (v) => (v == null || v === "" ? null : +v);
        return { url: d.url, retail: n(d.prices.currentRetail), keyshops: n(d.prices.currentKeyshops), histRetail: n(d.prices.historicalRetail), histKeyshops: n(d.prices.historicalKeyshops), currency: d.prices.currency || "EUR" };
      });
    }
    return send(res, 200, { found: true, appid, name, steam, best, compare: !!process.env.GGDEALS_API_KEY }, 3600);
  } catch (err) {
    return fail(res, err);
  }
}
