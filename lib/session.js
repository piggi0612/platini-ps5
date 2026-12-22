// Accesso con nome PSN + password. Le password non vengono mai salvate in chiaro:
// si salva solo una "impronta" (scrypt con sale casuale), da cui non si può risalire alla password.
import crypto from "node:crypto";
import { promisify } from "node:util";
import { getUserTitles } from "psn-api";
import { cmd, getJSON, setJSON } from "./db.js";
import { getAuth, PsnError, LANG } from "./psn.js";

const YEAR = 60 * 60 * 24 * 365;
const scrypt = promisify(crypto.scrypt);

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password.normalize("NFKC"), salt, 64, { N: 16384, r: 8, p: 1 });
  return { salt: salt.toString("base64"), hash: hash.toString("base64"), v: 1 };
}

export async function checkPassword(password, stored) {
  if (!stored || !stored.salt || !stored.hash) return false;
  const hash = await scrypt(password.normalize("NFKC"), Buffer.from(stored.salt, "base64"), 64, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(stored.hash, "base64");
  return want.length === hash.length && crypto.timingSafeEqual(want, hash);
}

export async function createSession(accountId) {
  const token = crypto.randomBytes(32).toString("base64url");
  await cmd("SET", "sess:" + token, "p:" + accountId, "EX", YEAR);
  await cmd("SADD", "usess:" + accountId, token);
  return token;
}

/** Controlla il gettone di accesso e restituisce { accountId, user, token }. */
export async function requireUser(req) {
  const h = String(req.headers.authorization || "");
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) throw new PsnError("no_session", "Devi accedere per usare questa funzione.", 401);
  const v = String((await cmd("GET", "sess:" + token)) || "");
  if (!v.startsWith("p:")) throw new PsnError("no_session", "L'accesso è scaduto: entra di nuovo.", 401);
  const accountId = v.slice(2);
  const user = await getJSON("puser:" + accountId);
  if (!user) throw new PsnError("no_session", "L'accesso è scaduto: entra di nuovo.", 401);
  return { accountId, user, token };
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
  const owner = (await getJSON("puser:" + accountId)) || {};
  const stats = {
    accountId,
    onlineId: (profile && profile.onlineId) || prev.onlineId || "",
    avatar: (profile && profile.avatar) || prev.avatar || "",
    plat,
    gold,
    silver,
    bronze,
    total: plat + gold + silver + bronze,
    points: plat * 300 + gold * 90 + silver * 30 + bronze * 15,
    games,
    titles,
    verified: !!owner.verified,
    badges: prev.badges || [],
    links: prev.links || undefined,
    updated: Date.now(),
  };
  await setJSON("stats:" + accountId, stats);
  // in classifica solo chi ha un account sul sito
  if (await cmd("EXISTS", "pw:" + accountId)) await cmd("ZADD", "board", plat * 1e7 + stats.points, accountId);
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
    verified: !!s.verified,
    updated: s.updated,
  };
