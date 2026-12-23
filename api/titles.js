// /api/titles?accountId=123  →  { titles: [...] }  tutti i giochi con trofei del profilo
import { getUserTitles } from "psn-api";
import { getAuth, send, fail, LANG, PsnError, psnOk } from "../lib/psn.js";
import { requireUser } from "../lib/session.js";
import playtime from "../lib/h-playtime.js";
import profile from "../lib/h-profile.js";
import { findGame } from "../lib/catalog.js";
import { rateLimit } from "../lib/community.js";

export default async function handler(req, res) {
  // più funzioni nello stesso indirizzo (Vercel gratuito ne permette al massimo 12)
  if (req.query.action === "playtime") return playtime(req, res);
  if (req.query.action === "profile") return profile(req, res);
  if (req.query.action === "catalog") {
    // ?action=catalog&name=…  →  i trofei di un gioco, anche se non lo hai mai avviato
    try {
      const { accountId } = await requireUser(req);
      await rateLimit("cat:" + accountId, 120, 3600, "Hai cercato troppi giochi: riprova tra un'ora.");
      const g = await findGame(String(req.query.name || "").slice(0, 120));
      return send(res, 200, g ? { found: true, ...g } : { found: false });
    } catch (e) {
      return fail(res, e);
    }
  }
  const accountId = String(req.query.accountId || "");
  if (!/^\d{5,25}$/.test(accountId)) return send(res, 400, { error: "bad_account", message: "Account non valido." });
  try {
    const me = await requireUser(req);
    if (!me.psn || String(me.psn.id) !== accountId) throw new PsnError("forbidden", "Puoi vedere solo i giochi del tuo profilo.", 403);
  } catch (e) {
    return fail(res, e);
  }
  try {
    const auth = await getAuth();
    const titles = [];
    let offset = 0;
    for (let page = 0; page < 8; page++) {
      const r = psnOk(await getUserTitles(auth, accountId, { limit: 800, offset, ...LANG }));
      for (const t of r.trophyTitles || []) {
        titles.push({
          np: t.npCommunicationId,
          svc: t.npServiceName,
          name: t.trophyTitleName,
          icon: t.trophyTitleIconUrl,
          platform: t.trophyTitlePlatform,
          progress: t.progress ?? 0,
          defined: t.definedTrophies,
          earned: t.earnedTrophies,
          updated: t.lastUpdatedDateTime,
        });
      }
      if (r.nextOffset == null || r.nextOffset <= offset) break;
      offset = r.nextOffset;
    }
    send(res, 200, { titles });
  } catch (err) {
    fail(res, err);
  }
}
