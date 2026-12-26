// /api/playtime  →  { games: [...] }  ore di gioco dei giochi del profilo di chi ha fatto l'accesso
import { getUserPlayedGames } from "psn-api";
import { getAuth, send, fail, PsnError, psnOk } from "./psn.js";
import { catKey } from "./catalog.js";
import { requireUser } from "./session.js";

/** "PT228H56M33S" o "P1DT2H" → secondi */
function secs(d) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(d || ""));
  if (!m) return 0;
  return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + Math.round(+m[4] || 0);
}

/**
 * Ore di gioco di un solo gioco: { secs, first, last } oppure null se il PSN non le mostra.
 * Il nome deve essere lo stesso: con uno solo simile si darebbero le ore di un altro capitolo della serie.
 */
export async function playOf(auth, accountId, name, platform) {
  const k = catKey(name);
  let offset = 0,
    best = null;
  for (let page = 0; k && page < 6; page++) {
    const r = psnOk(await getUserPlayedGames(auth, accountId, { limit: 200, offset }));
    for (const t of r.titles || []) {
      if (![t.name, t.localizedName, t.concept && t.concept.name].some((n) => catKey(n) === k)) continue;
      const x = { secs: secs(t.playDuration), first: t.firstPlayedDateTime || null, last: t.lastPlayedDateTime || null, own: String(t.category || "").startsWith(String(platform).toLowerCase()) };
      if (x.secs && (!best || (x.own !== best.own ? x.own : x.secs > best.secs))) best = x;
    }
    if (r.nextOffset == null || r.nextOffset <= offset || !(r.titles || []).length) break;
    offset = r.nextOffset;
  }
  return best && { secs: best.secs, first: best.first, last: best.last };
}

export default async function handler(req, res) {
  try {
    const { psn } = await requireUser(req);
    if (!psn) throw new PsnError("not_linked", "Account PlayStation non collegato.", 400);
    const accountId = psn.id;
    const auth = await getAuth();
    const games = [];
    let offset = 0;
    for (let page = 0; page < 6; page++) {
      let r;
      try {
        r = await getUserPlayedGames(auth, accountId, { limit: 200, offset });
      } catch (e) {
        if (/forbid|private|denied|2240526|not allowed/i.test(String(e && e.message)))
          throw new PsnError("private", "Le ore di gioco sono nascoste: sulla PS5 vai in Impostazioni › Utenti e account › Privacy e rendi visibili a tutti i giochi giocati.", 403);
        throw e;
      }
      for (const t of r.titles || []) {
        games.push({
          name: t.name,
          lname: t.localizedName,
          concept: t.concept && t.concept.name,
          secs: secs(t.playDuration),
          plays: t.playCount || 0,
          first: t.firstPlayedDateTime,
          last: t.lastPlayedDateTime,
          cat: t.category,
        });
      }
      if (r.nextOffset == null || r.nextOffset <= offset || !(r.titles || []).length) break;
      offset = r.nextOffset;
    }
    send(res, 200, { games }, 0);
  } catch (err) {
    fail(res, err);
  }
}
