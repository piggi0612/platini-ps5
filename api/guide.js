// /api/guide?np=NPWR12345_00&svc=trophy2
//   →  { url, title, missableCount, missable: [trophyId, ...], difficulty, hours }
// Trova la guida ai trofei di PowerPyx del gioco e legge quali trofei sono mancabili.
import { toItalian, fieldsToItalian } from "../lib/translate.js";
import { getTitleTrophies, getTitleTrophyGroups } from "psn-api";
import { getAuth, send, fail } from "../lib/psn.js";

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

const isGuide = (html) => /Estimated trophy difficulty|Number of missable trophies|Trophy\s+Roadmap/i.test(toText(html));

async function findGuide(title, trail) {
  const base = slugify(cleanTitle(title));
  const tries = [base, base.replace(/-(remastered|remake|directors-cut|deluxe-edition|complete-edition)$/, "")];
  for (const s of [...new Set(tries)]) {
    const p = await get(`https://www.powerpyx.com/${s}-trophy-guide-roadmap/`, trail);
    if (p && isGuide(p.html)) return p;
  }
  // ricerca sul sito
  const q = encodeURIComponent(cleanTitle(title) + " trophy guide");
  const sr = await get(`https://www.powerpyx.com/?s=${q}`, trail);
  if (!sr) return null;
  const links = [...sr.html.matchAll(/href="(https:\/\/www\.powerpyx\.com\/[a-z0-9-]+-trophy-guide-roadmap\/)"/g)].map((m) => m[1]);
  const stop = new Set(["the", "and", "of", "edition", "deluxe", "remastered", "ps4", "ps5"]);
  const want = base.split("-").filter((w) => w && !stop.has(w));
  const score = (l) => {
    const slug = l.replace("https://www.powerpyx.com/", "").replace("-trophy-guide-roadmap/", "").split("-");
    const hit = want.filter((w) => slug.includes(w)).length;
    return hit / want.length - slug.length * 0.01;
  };
  const best = [...new Set(links)].filter((l) => !/dlc/.test(l)).map((l) => [score(l), l]).filter(([sc]) => sc >= 0.6).sort((a, b) => b[0] - a[0])[0]?.[1] || null;
  if (!best) return null;
  const p = await get(best, trail);
  return p && isGuide(p.html) ? p : null;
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

const norm = (s) => s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
const NOT_MISSABLE = /(cannot|can'?t|can ?not|won'?t|impossible to) be missed|not missable|nothing (is )?missable|no missables?|isn'?t missable|non-missable/gi;

export default async function handler(req, res) {
  const np = String(req.query.np || "");
  const svc = req.query.svc === "trophy" ? "trophy" : "trophy2";
  const byName = String(req.query.name || "").trim().slice(0, 100);
  if (!/^NPWR\d{5}_\d{2}$/.test(np) && byName.length >= 2) {
    // lista desideri: solo difficoltà e ore stimate, cercando la guida per nome
    try {
      const page = await findGuide(byName, []);
      if (!page) return send(res, 200, { found: false, title: byName }, 86400);
      const text = toText(page.html);
      const grab = (re) => {
        const m = text.match(re);
        return m ? m[1].trim() : null;
      };
      const diffStr = grab(/Estimated trophy difficulty\s*:\s*([\d.]+)\s*\/\s*10/i);
      const hoursStr = grab(/Approximate amount of time to (?:platinum|100%)\s*:\s*([^\n]+)/i);
      const short = (v) => (v ? v.replace(/\s+/g, " ").trim().slice(0, 140) : null);
      const info = {
        found: true,
        title: byName,
        url: page.url,
        difficulty: diffStr ? Number(diffStr) : null,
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
      return send(res, 200, info, 86400);
    } catch (err) {
      return fail(res, err);
    }
  }
  if (!/^NPWR\d{5}_\d{2}$/.test(np)) return send(res, 400, { error: "bad_game", message: "Gioco non valido." });
  try {
    const auth = await getAuth();
    const [groups, list] = await Promise.all([
      getTitleTrophyGroups(auth, np, { npServiceName: svc, ...EN }),
      getTitleTrophies(auth, np, "all", { npServiceName: svc, ...EN }),
    ]);
    const trail = [];
    const debug = req.query.debug === "1";
    const title = groups.trophyTitleName || "";
    const page = await findGuide(title, trail);
    if (!page) return send(res, 200, { found: false, title, ...(debug ? { trail } : {}) }, debug ? 0 : 86400);

    const text = toText(page.html);
    const low = norm(text);
    const grab = (re) => {
      const m = text.match(re);
      return m ? m[1].trim() : null;
    };
    const diffStr = grab(/Estimated trophy difficulty\s*:\s*([\d.]+)\s*\/\s*10/i);
    const hoursStr = grab(/Approximate amount of time to (?:platinum|100%)\s*:\s*([^\n]+)/i);
    const missStr = grab(/Number of missable trophies\s*:\s*([^\n]+)/i) || "";
    const missableCount = /^\s*(0|none|no)\b/i.test(missStr) ? 0 : parseInt(missStr, 10);

    // Divide la guida in pezzi, uno per trofeo, e cerca la parola "missable" in ciascuno.
    const start = Math.max(0, low.indexOf("trophy guide", low.indexOf("number of missable")));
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
      const rs = low.indexOf("number of missable");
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
    send(
      res,
      200,
      {
        found: true,
        title,
        url: page.url,
        missableCount: Number.isFinite(missableCount) ? missableCount : null,
        missableNote: await toItalian(missStr.slice(0, 200)),
        missable: finalIds,
        difficulty: diffStr ? Number(diffStr) : null,
        hours: hoursStr ? await toItalian(hoursStr.slice(0, 60)) : null,
        ...(debug ? { trail, sample: text.slice(text.search(/Trophy Roadmap/i), text.search(/Trophy Roadmap/i) + 600) } : {}),
      },
      debug ? 0 : 86400
    );
  } catch (err) {
    fail(res, err);
  }
}
