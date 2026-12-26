// Legge da una guida PowerPyx già trasformata in testo quando e dove si può fare ogni trofeo.
// Sono solo dati brevi (capitolo, missione, zona): il testo della guida non viene copiato.
const norm = (s) => String(s || "").toLowerCase().replace(/[’‘']/g, "'").replace(/[“”"]/g, "").replace(/\s+/g, " ").trim();
const bare = (s) => norm(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const START = 260; // le prime righe di un trofeo dicono quando si sblocca

/** Il pezzo di guida di ogni trofeo: la riga con il suo nome, fino al nome successivo. */
export function sections(text, list) {
  const lines = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const at = new Map();
  lines.forEach((l, i) => l.length < 90 && (at.get(bare(l)) || at.set(bare(l), []).get(bare(l))).push(i));
  const hit = [];
  for (const t of list) {
    const L = at.get(bare(t.trophyName)) || [];
    if (!bare(t.trophyName) || !L.length) continue;
    const d = bare(t.trophyDetail).slice(0, 14);
    // il nome può comparire anche in un elenco: quello buono ha sotto la descrizione
    const i = L.find((i) => d && bare(lines[i + 1]).startsWith(d));
    hit.push({ id: t.trophyId, i: i ?? L[L.length - 1], sure: i != null });
  }
  hit.sort((a, b) => a.i - b.i);
  const out = {};
  hit.forEach((h, k) => {
    const end = k + 1 < hit.length ? hit[k + 1].i : lines.findIndex((l, j) => j > h.i && /^(\d+ )?(comments?|responses?|leave a (reply|comment))\b/i.test(l));
    out[h.id] = lines.slice(h.i + 1, Math.min(end > h.i ? end : h.i + 40, h.i + 60)).join("\n").slice(0, 5000);
  });
  return out;
}

// I nomi propri restano come nel gioco; si traducono solo le parole comuni: "Kelly County" → "Contea di Kelly", "Flat Iron Lake" → "Lago Flat Iron"
const WHOLE = { "Financial District": "Distretto finanziario", "Forbidden Forest": "Foresta proibita", "Royal Capital": "Capitale reale", "Main Hub": "Base principale" };
const TAIL = { County: "Contea di", Lake: "Lago", Island: "Isola", Islands: "Isole", Bay: "Baia", Airport: "Aeroporto", Forest: "Foresta", Valley: "Valle", Castle: "Castello", River: "Fiume", Mountain: "Monte", Mountains: "Monti", Desert: "Deserto", Temple: "Tempio", Village: "Villaggio", District: "Quartiere", Harbor: "Porto", Harbour: "Porto", Swamp: "Palude", Cave: "Grotta", Caves: "Grotte", Tower: "Torre", Bridge: "Ponte", Ruins: "Rovine di", Prison: "Prigione" };
const HEAD = { Lake: "Lago", Mount: "Monte", Castle: "Castello", Port: "Port", Fort: "Forte", Isle: "Isola", Island: "Isola" };
export function zoneIt(z) {
  if (WHOLE[z]) return WHOLE[z];
  const w = z.split(" ");
  if (w.length < 2) return z;
  const of = /^(\S+) of (?:the )?(.+)$/.exec(z);
  if (of && TAIL[of[1]]) return `${TAIL[of[1]].replace(/ di$/, "")} di ${of[2]}`;
  const last = w[w.length - 1], rest = w.slice(0, -1).join(" ");
  if (TAIL[last]) return `${TAIL[last]} ${rest}`;
  return HEAD[w[0]] ? `${HEAD[w[0]]} ${w.slice(1).join(" ")}` : z;
}

/** Quanti trofei del gioco sono davvero in questa guida (da 0 a 1): con pochi, è la guida di un altro gioco. */
export function belongs(text, list) {
  const T = (list || []).filter((t) => (t.trophyGroupId || "default") === "default" && bare(t.trophyName).length > 3);
  if (T.length < 4) return 1;
  const all = new Set(text.split("\n").map(bare)), flat = " " + bare(text) + " ";
  return T.filter((t) => all.has(bare(t.trophyName)) || (bare(t.trophyName).length > 9 && flat.includes(" " + bare(t.trophyName) + " "))).length / T.length;
}

const NUM = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, one: 1, two: 2, three: 3 };
const STORY = /^[^\n]{0,120}\n?[^\n]{0,30}\b(automatic(ally)?[^.\n]{0,25}\bstory\b|story[- ](related )?trophy|story[- ]related)/i;
const CHAP = /\b(?:chapter|act|part|episode)\s*#?\s*(\d{1,2}|[ivx]{1,4})\b/i;
const MISS = /\bmain (?:quest|mission|story mission)\s*#?\s*(\d{1,2})\b/i;
const toNum = (s) => (/^\d/.test(s) ? +s : NUM[s.toLowerCase()] || 0);
const NOPLACE = /^(The|A|An|You|Your|If|This|It|Its|When|After|Then|There|Go|Do|All|See|Use|For|To|In|On|At|As|Once|Just|No|Not|PS[345]|PS|PSN|Playstation|Xbox|Steam|Patch|Step|Chapter|Act|Part|Main|Side|Optional|Story|Quest|Mission|Missions|New Game|NG|GTA|San Andreas|Leonida|Golf|Tennis|Darts|Yoga|Crimes?|Game|Trophy|Trophies|Photo Mode|Easy|Normal|Hard|Story Mode|Free|Map|Menu|Settings|Progress|Region|Level|Locations?|English|YouTube|Free Roam|Free-Roam)\b/;

/** { idTrofeo: { a: arriva con la storia, c: capitolo, m: missione, o: ordine nella storia, z: zona, f: dopo la storia, n: arriva facendo il resto } } */
export function whenWhere(text, list, title = "") {
  const S = sections(text, list), out = {}, zones = new Map(), names = new Set(list.map((t) => bare(t.trophyName)));
  // non è un posto se lo stesso nome si trova anche in minuscolo, se è una persona ("as Jason") o se è il titolo del gioco
  const memo = new Map(), T = bare(title), all = Object.values(S).join("\n");
  const notPlace = (z) => {
    if (!memo.has(z)) {
      const q = z.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      memo.set(z, (T && (" " + T + " ").includes(" " + bare(z) + " ")) || new RegExp("\\b" + q.toLowerCase() + "\\b").test(all) || new RegExp("\\b(as|meet) " + q + "\\b").test(all) || /\b(Club|Menu|Mode|Store|Shop|Online|Edition|Guide|DLC|Cafe|Gunsmith|Saloon|Bank|Operations|Stores|Shops|Races?|Match(es)?|Missions?|Heists?|Jobs?)$/.test(z));
    }
    return memo.get(z);
  };
  for (const t of list) {
    const s = S[t.trophyId];
    if (s == null) continue;
    const e = {}, head = s.slice(0, START), d = String(t.trophyDetail || "");
    if (STORY.test(head) && !/not (a )?(story|automatic)|\bside (quest|mission)/i.test(head)) e.a = 1;
    // nella descrizione il capitolo è quello giusto; nella guida vale il primo nominato come condizione
    const own = CHAP.exec(d);
    const cond = own || CHAP.exec(e.a ? head : (/[^.\n]*\b(after|during|finish\w*|complet\w*|unlock\w*|earliest|until|reach\w*|before|marked|in)\b[^.\n]{0,70}?\b(?:chapter|act|part|episode)\s*#?\s*(?:\d{1,2}|[ivx]{1,4})\b/i.exec(s) || [""])[0]);
    if (cond && toNum(cond[1])) e.c = toNum(cond[1]);
    const ms = MISS.exec(e.a ? head : s);
    if (ms) e.m = +ms[1];
    if (e.a && !own && /\b(final|last) (main )?(mission|quest|boss|chapter)|after (beating|finishing|completing) the (story|game)|end of the (story|game)|end ?boss|\bcredits\b|epilogue/i.test(head + " " + d)) e.e = 1;
    if (!e.a && /\b(unlocks?|unlocked|available|possible|accessible)\b[^.\n]{0,25}\bafter (finishing |completing |beating )?the (main )?story\b/i.test(s.replace(/[^.\n]*\b(still|also|too|can already|even)\b[^.\n]*/gi, " "))) e.f = 1;
    if (!e.a && /\b(naturally|automatically|without (even )?trying)\b[^.\n]{0,40}\balong the way\b|\bnaturally (while|as you|through)\b|one of (your|the) last troph|\bcomes? naturally\b/i.test(s)) e.n = 1;
    // possibili zone: nomi propri dopo "in", "at", "near"…
    if (!e.a) for (const m of s.matchAll(/\b(?:in|at|near|inside|around)\s+(?:the\s+)?((?:[A-Z][\w'’]+)(?:\s(?:of the |of |del |de |la )?[A-Z][\w'’]+){0,3})(?![\w-])/g)) {
      const z = m[1].replace(/['’]s$/, "");
      if (z.length > 3 && !NOPLACE.test(z) && !names.has(bare(z)) && !notPlace(z)) zones.set(z, 0);
    }
    out[t.trophyId] = e;
  }
  // ora si conta dove è nominata ogni zona; chi ne nomina tante si fa in giro per la mappa e non sta in nessuna
  const seen = {};
  for (const id of Object.keys(out)) {
    if (out[id].a) continue;
    seen[id] = [...zones.keys()].map((z) => [z, S[id].split(z).length - 1, S[id].indexOf(z)]).filter(([, n]) => n);
    for (const [z] of seen[id]) zones.set(z, zones.get(z) + 1);
  }
  // un posto vero compare quasi sempre dopo "in", "at", "near", "north of"…; "Tennis" o "Survival" no
  const placed = (z) => {
    const q = z.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), n = all.split(z).length - 1;
    return (all.match(new RegExp(`\\b(in|at|near|inside|around|over|to|from|(north|south|east|west|left|right|corner|middle|center|top|bottom|part|area|side) of)\\s+(the\\s+)?(\\w+\\s+of\\s+(the\\s+)?)?${q}\\b`, "g")) || []).length >= n * 0.4;
  };
  const REAL = /\b(County|Island|Islands|Lake|City|Town|Village|District|Bay|Beach|Airport|Forest|Valley|Castle|Key|Mountains?|Temple|Harbou?r|Station|Park|Desert|Ruins|River)\b/;
  for (const [id, L] of Object.entries(seen)) {
    // vale se la nominano almeno due trofei, oppure se il nome dice che è un luogo
    const ok = L.filter(([z]) => (zones.get(z) > 1 && zones.get(z) <= Math.max(3, Object.keys(out).length * 0.35)) || (zones.get(z) === 1 && REAL.test(z))).filter(([z]) => REAL.test(z) || placed(z));
    if (!ok.length || ok.length > 3) continue;
    out[id].z = ok.sort((a, b) => b[1] - a[1] || a[2] - b[2])[0][0];
    out[id].z = zoneIt(out[id].z).slice(0, 40);
  }
  for (const [k, e] of Object.entries(out)) if (!Object.keys(e).length) delete out[k];
  return out;
}
