// Accesso: chi ha dimostrato di essere il proprietario di un profilo PSN riceve un "gettone" segreto.
import crypto from "node:crypto";
import { getUserTitles } from "psn-api";
import { cmd, getJSON, setJSON } from "./db.js";
import { getAuth, PsnError, LANG } from "./psn.js";

const YEAR = 60 * 60 * 24 * 365;

export function newToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export async function createSession(accountId) {
  const token = newToken();
  await cmd("SET", "sess:" + token, accountId, "EX", YEAR);
  return token;
}

/** Legge il gettone dall'intestazione Authorization: Bearer … e restituisce l'accountId, o errore. */
export async function requireUser(req) {
  const h = String(req.headers.authorization || "");
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) throw new PsnError("no_session", "Devi accedere per usare questa funzione.", 401);
  const accountId = await cmd("GET", "sess:" + token);
  if (!accountId) throw new PsnError("no_session", "L'accesso è scaduto: entra di nuovo.", 401);
  return { accountId: String(accountId), token };
}

/** Legge dal PSN i giochi di un profilo e salva le sue statistiche (usate da classifica e sfide). */
export async function refreshStats(accountId, profile) {
  const auth = await getAuth();
  const titles = {};
  let plat = 0,
    gold = 0,
    silver = 0,
    bronze = 0,
    games = 0;
  let offset = 0;
  for (let page = 0; page < 8; page++) {
    const r = await getUserTitles(auth, accountId, { limit: 800, offset, ...LANG });
    for (const t of r.trophyTitles || []) {
      const e = t.earnedTrophies || {};
      plat += +e.platinum || 0;
      gold += +e.gold || 0;
      silver += +e.silver || 0;
      bronze += +e.bronze || 0;
      games++;
      titles[t.npCommunicationId] = [t.trophyTitleName, t.progress || 0, +e.platinum ? 1 : 0, t.lastUpdatedDateTime || "", t.trophyTitleIconUrl || ""];
    }
    if (r.nextOffset == null || r.nextOffset <= offset) break;
    offset = r.nextOffset;
  }
  const prev = (await getJSON("stats:" + accountId)) || {};
  const user = (await getJSON("user:" + accountId)) || {};
  const stats = {
    accountId,
    onlineId: (profile && profile.onlineId) || user.onlineId || prev.onlineId || "",
    avatar: (profile && profile.avatar) || user.avatar || prev.avatar || "",
    plat,
    gold,
    silver,
    bronze,
    total: plat + gold + silver + bronze,
    points: plat * 300 + gold * 90 + silver * 30 + bronze * 15,
    games,
    titles,
    updated: Date.now(),
  };
  await setJSON("stats:" + accountId, stats);
  // classifica generale: prima i platini, poi i punti trofeo
  await cmd("ZADD", "board", plat * 1e7 + stats.points, accountId);
  return stats;
}

export const publicStats = (s) =>
  s && {
    accountId: s.accountId,
    onlineId: s.onlineId,
    avatar: s.avatar,
    plat: s.plat,
    gold: s.gold,
    silver: s.silver,
    bronze: s.bronze,
    total: s.total,
    points: s.points,
    games: s.games,
    updated: s.updated,
  };
