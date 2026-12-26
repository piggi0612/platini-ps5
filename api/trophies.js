// /api/trophies?accountId=123&np=NPWR12345_00&svc=trophy2
//   →  { trophies: [...] }  lista completa dei trofei del gioco, con quelli già ottenuti
import { getTitleTrophies, getUserTrophiesEarnedForTitle, getTitleTrophyGroups } from "psn-api";
import { getAuth, send, fail, LANG, PsnError, psnOk } from "../lib/psn.js";
import { requireUser } from "../lib/session.js";
import { saveList, indexTitles } from "../lib/catalog.js";

export default async function handler(req, res) {
  const accountId = String(req.query.accountId || "");
  const np = String(req.query.np || "");
  const svc = req.query.svc === "trophy" ? "trophy" : "trophy2";
  if (!/^\d{5,25}$/.test(accountId)) return send(res, 400, { error: "bad_account", message: "Account non valido." });
  if (!/^NPWR\d{5}_\d{2}$/.test(np)) return send(res, 400, { error: "bad_game", message: "Gioco non valido." });
  try {
    const me = await requireUser(req);
    if (!me.psn || String(me.psn.id) !== accountId) throw new PsnError("forbidden", "Puoi vedere solo i giochi del tuo profilo.", 403);
  } catch (e) {
    return fail(res, e);
  }
  try {
    const auth = await getAuth();
    const opts = { npServiceName: svc, ...LANG };
    const [list, mine, groupsRes, listEn] = await Promise.all([
      getTitleTrophies(auth, np, "all", opts).then(psnOk),
      getUserTrophiesEarnedForTitle(auth, accountId, np, "all", opts).then(psnOk), // senza controllo un errore sembrerebbe "nessun trofeo preso"
      getTitleTrophyGroups(auth, np, opts).catch(() => null),
      getTitleTrophies(auth, np, "all", { npServiceName: svc, headerOverrides: { "Accept-Language": "en-US" } }).catch(() => null),
    ]);
    const en = new Map(((listEn && listEn.trophies) || []).map((t) => [t.trophyId, t.trophyName || ""]));
    const groups = ((groupsRes && groupsRes.trophyGroups) || []).map((g) => ({
      id: g.trophyGroupId,
      name: g.trophyGroupName || "",
      icon: g.trophyGroupIconUrl || "",
    }));
    const earned = new Map((mine.trophies || []).map((t) => [t.trophyId, t]));
    const trophies = (list.trophies || []).map((t) => {
      const e = earned.get(t.trophyId) || {};
      return {
        id: t.trophyId,
        name: t.trophyName || "Trofeo",
        nameEn: en.get(t.trophyId) || "",
        desc: t.trophyDetail || "",
        type: t.trophyType,
        hidden: !!t.trophyHidden,
        group: t.trophyGroupId || "default",
        icon: t.trophyIconUrl || "",
        done: !!e.earned,
        date: e.earnedDateTime || null,
        rate: e.trophyEarnedRate != null ? Number(e.trophyEarnedRate) : null,
      };
    });
    // la lista (senza i progressi) resta nel catalogo per tutti; se il salvataggio non riesce, i trofei arrivano lo stesso
    try {
      await saveList(np, trophies, groups);
      if (groupsRes && groupsRes.trophyTitleName) await indexTitles([{ np, svc, name: groupsRes.trophyTitleName, platform: groupsRes.trophyTitlePlatform }]);
    } catch (e) {
      console.error("catalogo", np, e && e.message);
    }
    send(res, 200, { trophies, groups, updated: mine.lastUpdatedDateTime || null });
  } catch (err) {
    fail(res, err);
  }
}
