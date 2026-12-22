// Altre piattaforme con obiettivi: Steam, Xbox (tramite OpenXBL) e RetroAchievements.
// Ogni piattaforma restituisce i dati nello stesso formato dei trofei PlayStation, così l'app li tratta allo stesso modo.
import { PsnError } from "./psn.js";

const UA = { "User-Agent": "PlatiniPS5/1.0 (+https://platini-ps5.vercel.app)" };
async function getJSON(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { ...UA, ...(opt.headers || {}) }, signal: AbortSignal.timeout(opt.timeout || 12000) });
  if (r.status === 401 || r.status === 403) throw new PsnError("private", "Profilo privato o accesso non permesso.", 403);
  if (r.status === 429) throw new PsnError("too_many", "Troppe richieste alla piattaforma: riprova tra qualche minuto.", 429);
  if (!r.ok) throw new PsnError("ext_error", "La piattaforma non risponde (" + r.status + ").", 502);
  return r.json();
}
/** Tipo di trofeo dalla rarità (le altre piattaforme non hanno oro/argento/bronzo). */
export const typeFromRate = (rate) => (rate == null ? "bronzo" : rate < 5 ? "oro" : rate < 25 ? "argento" : "bronzo");

/* ======================= STEAM ======================= */
const STEAM = "https://api.steampowered.com";
const steamKey = () => process.env.STEAM_API_KEY || "";
export const steamReady = () => !!steamKey();

/** Verifica il ritorno dall'accesso ufficiale di Steam (OpenID 2.0) e restituisce lo SteamID64. */
export async function steamVerify(query) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (k.startsWith("openid.")) p.set(k, String(v));
  if (p.get("openid.op_endpoint") !== "https://steamcommunity.com/openid/login") throw new PsnError("bad", "Risposta di Steam non valida.", 400);
  p.set("openid.mode", "check_authentication");
  const r = await fetch("https://steamcommunity.com/openid/login", { method: "POST", body: p, headers: { ...UA, "Content-Type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(10000) });
  const text = await r.text();
  if (!/is_valid\s*:\s*true/.test(text)) throw new PsnError("bad", "Steam non ha confermato l'accesso. Riprova.", 400);
  const m = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/.exec(p.get("openid.claimed_id") || "");
  if (!m) throw new PsnError("bad", "Account Steam non riconosciuto.", 400);
  return m[1];
}
export function steamLoginUrl(returnTo) {
  const realm = new URL(returnTo).origin;
  const q = new URLSearchParams({
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.mode": "checkid_setup",
    "openid.return_to": returnTo,
    "openid.realm": realm,
    "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
    "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
  });
  return "https://steamcommunity.com/openid/login?" + q;
}
export async function steamProfile(id) {
  if (!steamReady()) return { id, name: "Steam " + id.slice(-4), avatar: "" };
  const j = await getJSON(`${STEAM}/ISteamUser/GetPlayerSummaries/v2/?key=${steamKey()}&steamids=${id}`);
  const p = (j.response && j.response.players && j.response.players[0]) || {};
  return { id, name: p.personaname || "Steam", avatar: p.avatarfull || "", visible: p.communityvisibilitystate === 3 };
}
export async function steamTitles(id) {
  if (!steamReady()) throw new PsnError("not_ready", "Steam non è ancora attivo sul sito.", 503);
  const j = await getJSON(`${STEAM}/IPlayerService/GetOwnedGames/v1/?key=${steamKey()}&steamid=${id}&include_appinfo=1&include_played_free_games=1&skip_unvetted_apps=0&format=json`);
  const games = (j.response && j.response.games) || [];
  if (!j.response || j.response.game_count == null) throw new PsnError("private", "La libreria Steam è privata: su Steam vai in Profilo › Modifica profilo › Privacy e metti \"Dettagli dei giochi\" su Pubblico.", 403);
  return games
    .filter((g) => g.playtime_forever > 0 || g.has_community_visible_stats)
    .map((g) => ({
      id: "st:" + g.appid,
      appid: g.appid,
      name: g.name,
      icon: g.img_icon_url ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${g.appid}/header.jpg` : "",
      secs: (g.playtime_forever || 0) * 60,
      last: g.rtime_last_played ? new Date(g.rtime_last_played * 1000).toISOString() : null,
      stats: !!g.has_community_visible_stats,
    }));
}
export async function steamGame(id, appid) {
  if (!steamReady()) throw new PsnError("not_ready", "Steam non è ancora attivo sul sito.", 503);
  const [schema, mine, glob] = await Promise.all([
    getJSON(`${STEAM}/ISteamUserStats/GetSchemaForGame/v2/?key=${steamKey()}&appid=${appid}&l=italian`).catch(() => ({})),
    getJSON(`${STEAM}/ISteamUserStats/GetPlayerAchievements/v1/?key=${steamKey()}&steamid=${id}&appid=${appid}&l=italian`).catch((e) => {
      if (e.code === "private") throw e;
      return {};
    }),
    getJSON(`${STEAM}/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/?gameid=${appid}`).catch(() => ({})),
  ]);
  const list = (schema.game && schema.game.availableGameStats && schema.game.availableGameStats.achievements) || [];
  const done = Object.fromEntries(((mine.playerstats && mine.playerstats.achievements) || []).map((a) => [a.apiname, a]));
  const rates = Object.fromEntries(((glob.achievementpercentages && glob.achievementpercentages.achievements) || []).map((a) => [a.name, +a.percent]));
  return list.map((a, i) => {
    const d = done[a.name] || {};
    const rate = rates[a.name] != null ? Math.round(rates[a.name] * 10) / 10 : null;
    return {
      id: String(i),
      key: a.name,
      name: a.displayName || d.name || a.name,
      desc: a.description || d.description || "",
      hidden: !!a.hidden,
      done: d.achieved === 1,
      date: d.unlocktime ? new Date(d.unlocktime * 1000).toISOString() : null,
      rate,
      type: typeFromRate(rate),
      icon: (d.achieved === 1 ? a.icon : a.icongray) || a.icon || "",
    };
  });
}

/* ======================= XBOX (OpenXBL) ======================= */
const XBL = "https://api.xbl.io";
export const xboxReady = () => !!process.env.OPENXBL_PUBLIC_KEY;
export const xboxLoginUrl = () => `${XBL}/app/auth/${process.env.OPENXBL_PUBLIC_KEY}`;
/** Dopo l'accesso con Microsoft, OpenXBL ci rimanda un codice da scambiare con la chiave personale dell'utente. */
export async function xboxClaim(code) {
  const j = await getJSON(`${XBL}/app/claim`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ code, app_key: process.env.OPENXBL_PUBLIC_KEY }) });
  const key = j.app_key || j.appKey;
  if (!key || !j.xuid) throw new PsnError("bad", "Xbox non ha confermato l'accesso. Riprova.", 400);
  return { key, xuid: String(j.xuid), gamertag: j.gamertag || "Xbox", avatar: j.avatar || "" };
}
const xh = (key) => ({ "X-Authorization": key, Accept: "application/json", "Accept-Language": "it-IT" });
/** Le risposte di OpenXBL sono dentro "content": { content: {...}, code: 200 }. */
async function xblGet(key, path) {
  if (!key) throw new PsnError("not_linked", "Collega di nuovo l'account Xbox dal Profilo.", 400);
  const j = await getJSON(XBL + path, { headers: xh(key) });
  if (j && +j.code >= 400) throw new PsnError("ext_error", "Xbox non risponde (" + j.code + ").", 502);
  return (j && j.content) || j || {};
}
export async function xboxTitles(key) {
  const j = await xblGet(key, "/v2/achievements");
  return (j.titles || [])
    .map((t) => {
      const a = t.achievement || {};
      const list = Array.isArray(t.achievements) ? t.achievements : [];
      return {
        id: "xb:" + t.titleId,
        titleId: String(t.titleId),
        name: t.name,
        icon: t.displayImage || "",
        earned: a.currentAchievements || list.filter((x) => x.isUnlocked).length,
        total: a.totalAchievements || list.length, // 0 = Xbox non lo dice: si sa aprendo il gioco
        progress: Math.round(a.progressPercentage || 0),
        gs: a.currentGamerscore || t.currentGamerscore || 0,
        gsTotal: a.totalGamerscore || t.maxGamerscore || 0,
        last: (t.titleHistory && t.titleHistory.lastTimePlayed) || null,
      };
    })
    .filter((t) => t.total > 0 || t.gsTotal > 0);
}
const realDate = (d) => (d && !/^(0001|175[23])/.test(d) ? d : null);
export async function xboxGame(key, xuid, titleId) {
  // se manca un pezzo si va avanti, ma il limite di richieste va segnalato
  const soft = (path) =>
    xblGet(key, path).catch((e) => {
      if (e.code === "too_many") throw e;
      return {};
    });
  let list = (await xblGet(key, `/v2/achievements/player/${xuid}/${titleId}`)).achievements || [];
  if (!list.length) {
    // giochi Xbox 360: elenco completo e obiettivi sbloccati arrivano da due indirizzi diversi
    const [all, mine] = await Promise.all([soft(`/v2/achievements/player/${xuid}/title/${titleId}`), soft(`/v2/achievements/x360/${xuid}/title/${titleId}`)]);
    const got = new Map((mine.achievements || []).map((a) => [String(a.id), a]));
    list = (all.achievements || []).map((a) => ({ ...a, ...(got.get(String(a.id)) || {}) }));
    if (!list.length) list = [...got.values()];
  }
  return list.map((a) => {
    const pct = a.rarity && a.rarity.currentPercentage;
    const rate = pct != null ? Math.round(pct * 10) / 10 : null;
    const gs = ((a.rewards || []).find((r) => r.type === "Gamerscore") || {}).value || a.gamerscore;
    const done = a.progressState === "Achieved" || a.unlocked === true || a.isUnlocked === true;
    return {
      id: String(a.id),
      name: a.name,
      desc: done ? a.description || a.lockedDescription || "" : a.lockedDescription || a.description || "",
      hidden: !!a.isSecret,
      done,
      date: done ? realDate((a.progression && a.progression.timeUnlocked) || a.timeUnlocked) : null,
      rate,
      type: typeFromRate(rate),
      gs: gs ? +gs : 0,
      icon: ((a.mediaAssets || []).find((m) => m.type === "Icon") || (a.mediaAssets || [])[0] || {}).url || "",
    };
  });
}

/* ======================= RETROACHIEVEMENTS ======================= */
const RA = "https://retroachievements.org/API";
const raAuth = () => `y=${encodeURIComponent(process.env.RA_API_KEY || "")}`;
export const raReady = () => !!process.env.RA_API_KEY;
export async function raProfile(user) {
  if (!raReady()) throw new PsnError("not_ready", "RetroAchievements non è ancora attivo sul sito.", 503);
  const j = await getJSON(`${RA}/API_GetUserProfile.php?u=${encodeURIComponent(user)}&${raAuth()}`);
  if (!j || !j.User) throw new PsnError("not_found", "Utente RetroAchievements non trovato.", 404);
  return { id: String(j.ULID || j.User), name: j.User, motto: j.Motto || "", avatar: j.UserPic ? "https://media.retroachievements.org" + j.UserPic : "", points: j.TotalPoints || 0 };
}
export async function raTitles(user) {
  if (!raReady()) throw new PsnError("not_ready", "RetroAchievements non è ancora attivo sul sito.", 503);
  const j = await getJSON(`${RA}/API_GetUserCompletionProgress.php?u=${encodeURIComponent(user)}&c=500&${raAuth()}`);
  return (j.Results || [])
    .filter((g) => g.MaxPossible > 0)
    .map((g) => ({
      id: "ra:" + g.GameID,
      gameId: String(g.GameID),
      name: g.Title + (g.ConsoleName ? ` (${g.ConsoleName})` : ""),
      icon: g.ImageIcon ? "https://media.retroachievements.org" + g.ImageIcon : "",
      earned: g.NumAwardedHardcore || g.NumAwarded || 0,
      total: g.MaxPossible,
      progress: Math.round(((g.NumAwardedHardcore || g.NumAwarded || 0) / g.MaxPossible) * 100),
      last: g.MostRecentAwardedDate || null,
      mastered: /mastered|completed/i.test(g.HighestAwardKind || ""),
    }));
}
export async function raGame(user, gameId) {
  if (!raReady()) throw new PsnError("not_ready", "RetroAchievements non è ancora attivo sul sito.", 503);
  const j = await getJSON(`${RA}/API_GetGameInfoAndUserProgress.php?g=${encodeURIComponent(gameId)}&u=${encodeURIComponent(user)}&${raAuth()}`);
  const players = j.NumDistinctPlayers || j.NumDistinctPlayersCasual || 0;
  return Object.values(j.Achievements || {})
    .sort((a, b) => (a.DisplayOrder || 0) - (b.DisplayOrder || 0) || a.ID - b.ID)
    .map((a) => {
      const rate = players ? Math.round(((a.NumAwarded || 0) / players) * 1000) / 10 : null;
      const date = a.DateEarnedHardcore || a.DateEarned || null;
      return {
        id: String(a.ID),
        name: a.Title,
        desc: a.Description || "",
        hidden: false,
        done: !!date,
        date: date ? new Date(date.replace(" ", "T") + "Z").toISOString() : null,
        rate,
        type: typeFromRate(rate),
        pts: a.Points || 0,
        icon: a.BadgeName ? `https://media.retroachievements.org/Badge/${a.BadgeName}${date ? "" : "_lock"}.png` : "",
      };
    });
}
