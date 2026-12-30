// Pagine pubbliche dei giochi (/gioco/<nome>): chi cerca su Google "come platinare …" trova metà roadmap; quella intera è nell'app, dopo la registrazione.
// La metà nascosta non viene proprio mandata: nella pagina ci sono solo i titoli delle tappe che mancano.
import "../js/strada.js"; // lo stesso ordine che si vede nell'app
import "../js/traduzioni.js"; // e gli stessi testi in italiano
import { cmd } from "./db.js";
import { catKey, readList, versions } from "./catalog.js";
import { guideFor } from "../api/guide.js";

const SITE = "https://platini-ps5.vercel.app";
const { buildRoadmap, stepInfo, diffOf, wishHours } = globalThis.Strada;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const okSlug = (s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length <= 120;
const slugOf = (k) => k.replace(/ /g, "-");
const TYPES = { platinum: "platino", gold: "oro", silver: "argento", bronze: "bronzo" };
const ROMAN = { II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9 };

const cleanName = (s) => String(s || "").replace(/[™®©]/g, "").replace(/^(Trofei|Trophies)( di| per| of)?\s+/i, "").replace(/\s+(Trophies|Trophy Set)$/i, "").replace(/\s+/g, " ").trim();
/** Come lo si cerca davvero: "Grand Theft Auto VI" → "GTA 6". */
const shortName = (s) => s.replace(/^Grand Theft Auto\b/i, "GTA").replace(/\s(II|III|IV|V|VI|VII|VIII|IX)$/, (m, r) => " " + ROMAN[r]);
/** Nome dalla chiave del catalogo, per i giochi salvati prima che si tenesse quello vero. */
const fromKey = (k) => k.split(" ").map((w) => (/^(ii|iii|iv|vi|vii|viii|ix|gta|fc|ea|nba|wwe|ufc|f1)$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" ");

const CSS = `@font-face{font-family:Saira;font-weight:700;font-display:swap;src:url(/fonts/saira-condensed-latin-700-normal.woff2)}@font-face{font-family:Figtree;font-weight:400;font-display:swap;src:url(/fonts/figtree-latin-400-normal.woff2)}@font-face{font-family:Figtree;font-weight:700;font-display:swap;src:url(/fonts/figtree-latin-700-normal.woff2)}
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#050706;color:#f0f5f2;font:16px/1.5 Figtree,system-ui,sans-serif}main{max-width:680px;margin:0 auto;padding:16px 16px 60px;display:grid;gap:14px}
a{color:#35c46b}h1,h2,h3{font-family:Saira,sans-serif;line-height:1.1;margin:0;text-wrap:balance}h1{font-size:40px}h2{font-size:27px;margin-top:12px}h3{font-size:21px}p{margin:0;color:#c3cfc8;text-wrap:pretty}
.top{display:flex;align-items:center;gap:10px;font:700 21px Saira,sans-serif;color:#f0f5f2;text-decoration:none}.top img{border-radius:50%}
.kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}.kp div{background:#111613;border-radius:16px;padding:12px 14px}.kp b{display:block;font:700 25px/1.1 Saira,sans-serif}.kp span{color:#98a69e;font-size:14px}
.st{background:#111613;border-radius:18px;padding:16px;display:grid;gap:4px}.st>p{font-size:14px;color:#98a69e}.st ol{list-style:none;margin:8px 0 0;padding:0}.st li{border-top:1px solid #ffffff12;padding:10px 0;display:flex;gap:12px;justify-content:space-between}.st li b{display:block}.st li span{color:#98a69e;font-size:14px}.st li em{font-style:normal;color:#98a69e;font-size:13px;white-space:nowrap}
.t{display:inline-block;font-size:12px;font-weight:700;border-radius:6px;padding:1px 7px;margin-left:6px;background:#26302a;color:#d9e4de}.t.platino{background:#dfe9ff;color:#0b1220}.t.oro{background:#ffc940;color:#1c1400}.t.m{background:#3a1018;color:#ff8f9a}
.lock{border:1px dashed #35c46b77;background:#0c1a12;border-radius:20px;padding:20px 18px;display:grid;gap:12px}.lock ul{margin:0;padding:0;list-style:none;display:grid;gap:6px}.lock li{display:flex;justify-content:space-between;gap:12px;color:#d3ddd7}.lock li span{color:#98a69e;font-size:14px;white-space:nowrap}
.btn{display:block;text-align:center;background:#17803f;color:#fff;font-weight:700;text-decoration:none;border-radius:999px;padding:14px 20px}.fine{font-size:13px;color:#98a69e}.gl{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;margin:0;padding:0;list-style:none}.gl a{display:block;background:#111613;border-radius:14px;padding:12px 14px;color:#f0f5f2;text-decoration:none;font-weight:700}`;

const shell = ({ title, desc, path, index, body }) => `<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#050706">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${index ? `<link rel="canonical" href="${SITE}${path}">` : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="article"><meta property="og:site_name" content="Phantom Trophy"><meta property="og:locale" content="it_IT"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${SITE}/icon-512.png"><meta name="twitter:card" content="summary">
<link rel="icon" type="image/png" href="/logo-mark.png"><style>${CSS}</style></head><body><main><a class="top" href="/"><img src="/logo-top.png" width="40" height="40" alt="">Phantom Trophy</a>
${body}
<p class="fine">Sito amatoriale e gratuito, non collegato a Sony, Valve o Microsoft. I nomi dei giochi e dei trofei sono dei rispettivi proprietari. <a href="/giochi">Tutti i giochi</a> · <a href="/privacy.html">Privacy</a></p></main></body></html>`;

const missing = () => ({
  status: 404,
  html: shell({ title: "Gioco non trovato · Phantom Trophy", desc: "Questo gioco non è ancora nel catalogo.", path: "/giochi", body: '<h1>Questo gioco non c\'è ancora</h1><p>Il catalogo si riempie da solo con i giochi degli iscritti.</p><a class="btn" href="/giochi">Vedi tutti i giochi</a>' }),
});

/** Le pagine già preparate: { slug: { n: nome, g: ha la guida } }. */
async function known() {
  const raw = (await cmd("HGETALL", "pggames")) || [], out = {};
  for (let i = 0; i < raw.length; i += 2) {
    try {
      out[raw[i]] = JSON.parse(raw[i + 1]);
    } catch {
      /* voce rovinata: si ignora */
    }
  }
  return out;
}

export async function gamePage(slug) {
  if (!okSlug(slug)) return missing();
  const k = slug.replace(/-/g, " ");
  if (catKey(k) !== k) return missing();
  let list = null, np = "", svc = "";
  for (const [id, , s] of await versions(k)) {
    const l = await readList(id, s);
    if (l.trophies.some((t) => t.type === "platinum")) {
      [list, np, svc] = [l, id, s];
      break;
    }
  }
  if (!list) return missing();
  const G = await guideFor(np, svc);
  if (!G) throw new Error("guida non disponibile"); // guasto passeggero: Google riproverà, meglio che salvare una pagina a metà
  G.hours = globalThis.Traduzioni.ore(G.hours);
  const name = cleanName(G.title) || cleanName(await cmd("HGET", "catname", k)) || fromKey(k), short = shortName(name);

  const miss = new Set((G.missable || []).map(String));
  const T = globalThis.Traduzioni.trofei(np, list.trophies).map((t) => ({ id: String(t.id), name: t.name, nameEn: t.nameEn, desc: t.desc || "", type: TYPES[t.type] || "bronzo", rate: t.rate, group: t.group || "default", hidden: !!t.hidden, miss: miss.has(String(t.id)), done: false }));
  const base = T.filter((t) => t.group === "default"), n = (type) => base.filter((t) => t.type === type).length;
  const steps = buildRoadmap({ trophies: T, guide: { when: G.when || {} } }, { style: "story", miss: "first", online: "first", dlc: false });

  // metà dei trofei: le prime tappe, e se serve l'ultima a metà
  let left = Math.ceil(base.length / 2);
  const shown = [], locked = [];
  for (const st of steps) {
    const items = left > 0 && st.key !== "plat" ? st.items.slice(0, left) : [];
    left -= items.length;
    if (items.length) shown.push({ ...st, items });
    if (items.length < st.items.length) locked.push({ st, n: st.items.length - items.length, part: items.length > 0 });
  }
  const row = (x) => `<li><div><b>${esc(x.name)}<i class="t ${x.type}" style="font-style:normal">${x.type}</i>${x.miss ? '<i class="t m" style="font-style:normal">mancabile</i>' : ""}</b><span>${x.hidden ? "Trofeo segreto: la descrizione è nell'app, per non rovinarti la storia." : esc(x.desc)}</span></div>${x.rate != null ? `<em>${String(x.rate).replace(".", ",")}%</em>` : ""}</li>`;
  const hidden = locked.reduce((a, l) => a + l.n, 0), open = `/?gioco=${slug}`;
  const missText = G.missableCount === 0 ? "nessuno" : G.missableCount > 0 ? String(G.missableCount) : miss.size ? String(miss.size) : "";
  const facts = [G.difficulty != null && [`${String(diffOf(G.difficulty, wishHours(G.hours), T)).replace(".", ",")}/10`, "difficoltà del platino"], G.hours && [G.hours, "per il platino"], [base.length, `trofei: ${n("oro")} oro, ${n("argento")} argento, ${n("bronzo")} bronzo`], missText && [missText, "trofei mancabili"]].filter(Boolean);
  const title = `Come platinare ${short}: roadmap dei trofei in italiano`;
  const desc = `La roadmap per il platino di ${name}: in che ordine fare i ${base.length} trofei${G.hours ? `, quante ore servono (${G.hours})` : ""}${missText ? ` e quali sono mancabili` : ""}.`.slice(0, 200);
  const index = !!G.found && Object.keys(G.when || {}).length >= 5;
  await cmd("HSET", "pggames", slug, JSON.stringify({ n: name, g: index ? 1 : 0, at: Date.now() })).catch(() => null);

  const body = `<h1>Come platinare ${esc(short)}</h1>${short !== name ? `<p>${esc(name)}</p>` : ""}
<p>Qui trovi in che ordine conviene fare i trofei di ${esc(name)}, partendo dalla storia e mettendo vicino quello che si può fare nello stesso momento.</p>
<div class="kp">${facts.map(([b, s]) => `<div><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join("")}</div>
<h2>La roadmap</h2>
${shown.map((st, i) => `<section class="st"><h3>${i + 1}. ${esc(stepInfo(st)[0])}</h3><p>${esc(stepInfo(st)[1])}</p><ol>${st.items.map(row).join("")}</ol></section>`).join("\n")}
<section class="lock"><h2 style="margin:0">Mancano ancora ${hidden} trofei</h2><p>La seconda metà della roadmap è nell'app. Registrarsi è gratis e poi puoi collegare PlayStation: i trofei che hai già si segnano da soli.</p>
<ul>${locked.map((l) => `<li><b>${esc(stepInfo(l.st)[0])}${l.part ? " (continua)" : ""}</b><span>${l.n} trofe${l.n === 1 ? "o" : "i"}</span></li>`).join("")}</ul>
<a class="btn" href="${open}">Registrati e vedi tutta la roadmap</a></section>
<p class="fine">La percentuale dice quanti giocatori hanno il trofeo.${G.url ? ` Difficoltà, ore e capitoli vengono dalla <a href="${esc(G.url)}" rel="noopener" target="_blank">guida di PowerPyx</a> (in inglese).` : " Per questo gioco non c'è una guida: l'ordine viene dalle descrizioni dei trofei."}</p>`;
  return { status: 200, html: shell({ title, desc, path: "/gioco/" + slug, index, body }) };
}

export async function gamesPage() {
  const L = Object.entries(await known()).filter(([, v]) => v.g).sort((a, b) => a[1].n.localeCompare(b[1].n, "it"));
  return {
    status: 200,
    keep: 3600,
    html: shell({
      title: "Come platinare: roadmap dei trofei gioco per gioco · Phantom Trophy",
      desc: "Le roadmap per il platino in italiano: in che ordine fare i trofei, quante ore servono e quali sono mancabili.",
      path: "/giochi",
      index: true,
      body: `<h1>Come platinare, gioco per gioco</h1><p>Scegli un gioco: trovi l'ordine dei trofei, le ore e i mancabili.</p><ul class="gl">${L.map(([s, v]) => `<li><a href="/gioco/${esc(s)}">${esc(shortName(v.n))}</a></li>`).join("")}</ul>${L.length ? "" : "<p>Le pagine stanno arrivando: torna domani.</p>"}<a class="btn" href="/">Apri Phantom Trophy</a>`,
    }),
  };
}

export async function sitemap() {
  const L = Object.entries(await known()).filter(([, v]) => v.g);
  return { status: 200, keep: 3600, type: "application/xml; charset=utf-8", html: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${L.map(([s]) => `  <url><loc>${SITE}/gioco/${esc(s)}</loc></url>`).join("\n")}\n</urlset>\n` };
}

/** Ogni notte prepara le pagine dei giochi nuovi, poche alla volta. I giochi senza guida si riprovano dopo un mese. */
export async function warmPages(until, max = 40) {
  const done = await known(), todo = [];
  let cursor = "0";
  do {
    const [next, keys] = await cmd("SCAN", cursor, "MATCH", "cat:*", "COUNT", 1000);
    for (const key of keys || []) {
      const s = slugOf(key.slice(4)), d = done[s];
      if (okSlug(s) && (!d || (!d.g && Date.now() - d.at > 30 * 86400000))) todo.push(s);
    }
    cursor = String(next);
  } while (cursor !== "0");
  let n = 0;
  for (let i = 0; i < Math.min(todo.length, max) && Date.now() < until; i += 3)
    await Promise.all(
      todo.slice(i, i + 3).map(async (s) => {
        try {
          const p = await gamePage(s);
          if (p.status === 200) n++;
          else await cmd("HSET", "pggames", s, JSON.stringify({ n: s, g: 0, at: Date.now() })); // senza platino: niente pagina
        } catch (e) {
          console.error("pagina", s, e && e.message);
        }
      }),
    );
  return n;
}
