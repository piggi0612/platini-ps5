// Giochi di PlayStation Plus, dalla lista ufficiale di playstation.com. La risposta resta in memoria un giorno (vedi api/titles.js), così Sony riceve pochissime richieste.
// Ogni gioco: [nome, livello (e = Extra, p = Premium, m = gioco del mese), console ("4", "5", "45"), generi, copertina]
import { catKey } from "./catalog.js";

const LISTS = { "plus-games-list": "e", "ubisoft-classics-list": "e", "plus-classics-list": "p", "plus-monthly-games-list": "m" };
const nice = (s) =>
  String(s || "")
    .replace(/[™®©]/g, "")
    .replace(/’/g, "'")
    .replace(/\s*[-–:([]?\s*\bPS4\b\s*(&|e|and|\/|\+)\s*\bPS5\b[)\]]?\s*$/i, "")
    .replace(/\s*\(?\b(for|per)?\s*PS[45]\)?\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

async function one(list) {
  const r = await fetch("https://www.playstation.com/bin/imagic/gameslist?locale=it-it&categoryList=" + list, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(list + " " + r.status);
  return (await r.json()).flatMap((x) => x.games || []);
}

export async function plusGames() {
  const T = new Map();
  const all = await Promise.all(Object.keys(LISTS).map(one));
  Object.values(LISTS).forEach((t, i) => {
    for (const g of all[i]) {
      const n = nice(g.name), k = catKey(n);
      if (!k) continue;
      if (!T.has(k)) T.set(k, [n, "", [...new Set((g.device || []).filter((d) => /^PS[45]$/.test(d)).map((d) => d[2]))].sort().join(""), [...new Set(g.genre || [])].slice(0, 3), /^https:\/\/image\.api\.playstation\.com\//.test(g.imageUrl || "") ? g.imageUrl : ""]);
      const x = T.get(k);
      if (!x[1].includes(t)) x[1] += t;
    }
  });
  // una lista a metà farebbe sparire dei giochi: meglio la copia di riserva
  if (all[0].length < 200 || all[2].length < 80) throw new Error("lista Plus incompleta");
  return { at: new Date().toISOString().slice(0, 10), games: [...T.values()].sort((a, b) => a[0].localeCompare(b[0], "it")) };
}
