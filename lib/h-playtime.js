// /api/playtime  →  { games: [...] }  ore di gioco dei giochi del profilo di chi ha fatto l'accesso
import { getUserPlayedGames } from "psn-api";
import { getAuth, send, fail, PsnError } from "./psn.js";
import { requireUser } from "./session.js";

/** "PT228H56M33S" o "P1DT2H" → secondi */
function secs(d) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(d || ""));
  if (!m) return 0;
  return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + Math.round(+m[4] || 0);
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
