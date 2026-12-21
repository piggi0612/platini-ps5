// /api/titles?accountId=123  →  { titles: [...] }  tutti i giochi con trofei del profilo
import { getUserTitles } from "psn-api";
import { getAuth, send, fail, LANG, PsnError } from "../lib/psn.js";
import { requireUser } from "../lib/session.js";

export default async function handler(req, res) {
  const accountId = String(req.query.accountId || "");
  if (!/^\d{5,25}$/.test(accountId)) return send(res, 400, { error: "bad_account", message: "Account non valido." });
  try {
    const me = await requireUser(req);
    if (me.accountId !== accountId) throw new PsnError("forbidden", "Puoi vedere solo i giochi del tuo profilo.", 403);
  } catch (e) {
    return fail(res, e);
  }
  try {
    const auth = await getAuth();
    const titles = [];
    let offset = 0;
    for (let page = 0; page < 8; page++) {
      const r = await getUserTitles(auth, accountId, { limit: 800, offset, ...LANG });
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
