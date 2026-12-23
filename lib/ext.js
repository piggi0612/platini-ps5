// Altre piattaforme con obiettivi: Steam, Xbox (tramite OpenXBL) e RetroAchievements.
// Ogni piattaforma restituisce i dati nello stesso formato dei trofei PlayStation, così l'app li tratta allo stesso modo.
import { PsnError } from "./psn.js";
import { cmd } from "./db.js";

const UA = { "User-Agent": "PhantomTrophy/1.0 (+https://platini-ps5.vercel.app)" };
/** Ricorda com'è andata l'ultima richiesta a Xbox e quante ne restano nell'ora (pagina Admin). */
async function noteXbox(r) {
  let left = null;
  r.headers.forEach((v, k) => {
    if (/ratelimit.*remaining/i.test(k) && /^\d+$/.test(v)) left = +v;
  });
  await cmd("SET", "xblstat", JSON.stringify({ at: Date.now(), status: r.status, left }), "EX", 7 * 86400).catch(() => null);
}
async function getJSON(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { ...UA, ...(opt.headers || {}) }, signal: AbortSignal.timeout(opt.timeout || 12000) });
  if (opt.siteKey) await noteXbox(r);
  if (r.status === 401 && opt.siteKey) throw new PsnError("site_key", "La chiave Xbox del sito non è valida: avvisa chi gestisce il sito.", 503);
  if (r.status === 404 && opt.siteKey) throw new PsnError("not_found", "Xbox non trova quello che cerchi.", 404);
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
export async function steamVerify(query, returnTo) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (k.startsWith("openid.")) p.set(k, String(v));
  if (p.get("openid.op_endpoint") !== "https://steamcommunity.com/openid/login") throw new PsnError("bad", "Risposta di Steam non valida.", 400);
  // la conferma deve essere per questo sito e per questo collegamento, e Steam deve aver firmato i dati che usiamo
  const signed = (p.get("openid.signed") || "").split(",");
  if (p.get("openid.return_to") !== returnTo || !["claimed_id", "return_to", "response_nonce"].every((k) => signed.includes(k))) throw new PsnError("bad", "Risposta di Steam non valida.", 400);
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
  const [schema, mine, glob, full] = await Promise.all([
    getJSON(`${STEAM}/ISteamUserStats/GetSchemaForGame/v2/?key=${steamKey()}&appid=${appid}&l=italian`).catch(() => ({})),
    getJSON(`${STEAM}/ISteamUserStats/GetPlayerAchievements/v1/?key=${steamKey()}&steamid=${id}&appid=${appid}&l=italian`).catch((e) => {
      if (e.code === "private") return { priv: true }; // progressi privati: si mostra comunque l'elenco completo
      return {};
    }),
    getJSON(`${STEAM}/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/?gameid=${appid}`).catch(() => ({})),
    // questo elenco ha anche la descrizione degli obiettivi segreti, che lo schema lascia vuota
    getJSON(`${STEAM}/IPlayerService/GetGameAchievements/v1/?appid=${appid}&language=italian`).catch(() => ({})),
  ]);
  const all = (full.response && full.response.achievements) || [];
  const info = Object.fromEntries(all.map((a) => [a.internal_name, a]));
  const pic = (f) => (f ? `https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/${appid}/${f}` : "");
  let list = (schema.game && schema.game.availableGameStats && schema.game.availableGameStats.achievements) || [];
  if (!list.length) list = all.map((a) => ({ name: a.internal_name, displayName: a.localized_name, description: a.localized_desc, hidden: a.hidden, icon: pic(a.icon), icongray: pic(a.icon_gray) }));
  const done = Object.fromEntries(((mine.playerstats && mine.playerstats.achievements) || []).map((a) => [a.apiname, a]));
  const rates = Object.fromEntries(((glob.achievementpercentages && glob.achievementpercentages.achievements) || []).map((a) => [a.name, +a.percent]));
  const out = list.map((a, i) => {
    const d = done[a.name] || {};
    const rate = rates[a.name] != null ? Math.round(rates[a.name] * 10) / 10 : null;
    return {
      id: String(i),
      key: a.name,
      name: a.displayName || d.name || a.name,
      desc: a.description || d.description || (info[a.name] || {}).localized_desc || "",
      hidden: !!a.hidden,
      done: d.achieved === 1,
      date: d.unlocktime ? new Date(d.unlocktime * 1000).toISOString() : null,
      rate,
      type: typeFromRate(rate),
      icon: (d.achieved === 1 ? a.icon : a.icongray) || a.icon || "",
    };
  });
  if (mine.priv) out.priv = true;
  return out;
}

/** Elenco degli obiettivi di un gioco Steam cercato per nome, senza i progressi di nessuno. Non serve la chiave. */
export async function steamList(name, appid, same) {
  if (!appid) {
    const j = await getJSON(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(name)}&l=english&cc=IT`);
    const apps = (j.items || []).filter((x) => x.type === "app");
    // prima il nome identico, poi lo stesso gioco in un'edizione diversa ("… Remastered", "… Definitive Edition")
    const plain = (n) => n.replace(/[\s:–—-]+(remastered|(definitive|complete|enhanced|deluxe|ultimate|gold|standard|game of the year|goty)( edition)?)\s*$/i, "");
    const hit = apps.find((x) => same(x.name)) || apps.find((x) => same(plain(x.name)));
    if (!hit) return null;
    appid = hit.id;
  }
  const j = await getJSON(`${STEAM}/IPlayerService/GetGameAchievements/v1/?appid=${appid}&language=italian`);
  const list = ((j.response && j.response.achievements) || []).filter((a) => !a.archived);
  if (!list.length) return null;
  return {
    appid: String(appid),
    trophies: list.map((a, i) => {
      const rate = a.player_percent_unlocked != null ? Math.round(+a.player_percent_unlocked * 10) / 10 : null;
      return { id: String(i), name: a.localized_name || a.internal_name, nameEn: "", desc: a.localized_desc || "", type: { oro: "gold", argento: "silver", bronzo: "bronze" }[typeFromRate(rate)], hidden: !!a.hidden, group: "default", icon: a.icon ? `https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/${appid}/${a.icon}` : "", rate };
    }),
  };
}
/** Amici Steam (SteamID64). Se la lista è privata Steam risponde 401. */
export async function steamFriends(id) {
  if (!steamReady()) return [];
  const j = await getJSON(`${STEAM}/ISteamUser/GetFriendList/v1/?key=${steamKey()}&steamid=${id}&relationship=friend`);
  return ((j.friendslist && j.friendslist.friends) || []).map((f) => String(f.steamid));
}

/* ======================= XBOX (OpenXBL) ======================= */
const XBL = "https://api.xbl.io";
// chiave personale OpenXBL (segreta); su Vercel puo' avere ancora il vecchio nome OPENXBL_PUBLIC_KEY
const xboxKey = () => (process.env.OPENXBL_API_KEY || process.env.OPENXBL_PUBLIC_KEY || "").trim();
export const xboxReady = () => !!xboxKey();
/** Le risposte di OpenXBL sono dentro "content": { content: {...}, code: 200 }. La chiave è del sito e resta sul server. */
async function xblGet(path) {
  if (!xboxReady()) throw new PsnError("not_ready", "Xbox non è ancora attivo sul sito.", 503);
  const j = await getJSON(XBL + path, { siteKey: true, headers: { "X-Authorization": xboxKey(), Accept: "application/json", "Accept-Language": "it-IT" } });
  const code = +(j && j.code) || 200;
  if (code === 404) throw new PsnError("not_found", "Xbox non trova quello che cerchi.", 404);
  if (code === 403) throw new PsnError("private", "Profilo privato o accesso non permesso.", 403);
  if (code === 429) throw new PsnError("too_many", "Troppe richieste alla piattaforma: riprova tra qualche minuto.", 429);
  if (code >= 400) throw new PsnError("ext_error", "Xbox non risponde (" + code + ").", 502);
  return (j && j.content) || j || {};
}
/** Profilo pubblico dal gamertag: serve a trovare il codice di verifica nella biografia. */
export async function xboxProfile(gamertag) {
  const missing = () => new PsnError("not_found", "Gamertag Xbox non trovato: controlla di averlo scritto giusto.", 404);
  const j = await xblGet("/v2/friends/search/" + encodeURIComponent(gamertag)).catch((e) => {
    throw e.code === "not_found" ? missing() : e;
  });
  const u = (j.profileUsers || [])[0];
  if (!u || !/^\d+$/.test(String(u.id || ""))) throw missing();
  const set = Object.fromEntries((u.settings || []).map((x) => [x.id, x.value]));
  return { id: String(u.id), name: set.Gamertag || gamertag, bio: String(set.Bio || ""), avatar: set.GameDisplayPicRaw || "" };
}
/** Amici Xbox (XUID): su Xbox sono le persone che si seguono, quindi va controllato anche il contrario. */
export async function xboxFriends(xuid) {
  const j = await xblGet("/v2/friends/" + xuid);
  return (j.people || []).map((p) => String(p.xuid));
}
export async function xboxTitles(xuid) {
  const j = await xblGet("/v2/achievements/player/" + xuid);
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
export async function xboxGame(xuid, titleId) {
  // se manca un pezzo si va avanti, ma il limite di richieste va segnalato
  const soft = (path) =>
    xblGet(path).catch((e) => {
      if (e.code === "too_many") throw e;
      return {};
    });
  let list = (await xblGet(`/v2/achievements/player/${xuid}/${titleId}`)).achievements || [];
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
