// Accesso con nome utente + password. Il PSN è un account collegato, come Steam e Xbox. Le password non vengono mai salvate in chiaro:
// si salva solo una "impronta" (scrypt con sale casuale), da cui non si può risalire alla password.
import crypto from "node:crypto";
import { promisify } from "node:util";
import { getUserTitles } from "psn-api";
import { cmd, pipe, getJSON, setJSON, mgetJSON } from "./db.js";
import { getAuth, PsnError, LANG, psnOk } from "./psn.js";
import { indexTitles } from "./catalog.js";

const YEAR = 60 * 60 * 24 * 365;
const scrypt = promisify(crypto.scrypt);

// Chi gestisce il sito: qui c'è solo l'impronta del suo account, non l'identificativo. Vale l'account, non il nome (che può cambiare).
const ADMIN = "a8acdffb6ccb7b56303f5fbcdc3aa12e42cdd7017ab7df51ee957c61a80cb02f";
export const isAdmin = (accountId) => !!accountId && crypto.createHash("sha256").update("phantom-admin:" + accountId).digest("hex") === (process.env.ADMIN_HASH || ADMIN);

/** Piattaforme che contano in classifica. */
export const PLATFORMS = ["psn", "steam", "xbox", "ra"];
/** Forma del nome utente usata per cercarlo: maiuscole e spazi doppi non contano. */
export const nameKey = (n) => "name:" + String(n || "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
/**
 * Account PSN collegato: { id, name, avatar, verified } oppure null.
 * Chi si è registrato quando si entrava con il nome PSN non ha il campo "psn": il suo account del sito È quello PSN.
 */
export function psnOf(user) {
  if (!user) return null;
  if (user.psn !== undefined) return user.psn;
  return { id: user.accountId, name: user.onlineId, avatar: user.avatar || "", verified: !!user.verified };
}
/** Ha almeno un account collegato e verificato? (Steam, Xbox e RetroAchievements si collegano solo verificandoli) */
export async function isVerified(accountId, user) {
  const p = psnOf(user);
  return !!(p && p.verified) || +(await cmd("HLEN", "links:" + accountId)) > 0;
}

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
  if (!user || user.ban) throw new PsnError("no_session", "L'accesso è scaduto: entra di nuovo.", 401);
  return { accountId, user, token, psn: psnOf(user) };
}

/** Platini per piattaforma: su Steam, Xbox e Retro contano i giochi completati al 100%. */
export function countPlats(s) {
  const l = s.links || {};
  const px = { psn: +s.plat || 0 };
  for (const p of ["steam", "xbox", "ra"]) if (l[p]) px[p] = +l[p].completed || 0;
  return px;
}
/** Aggiorna le classifiche: una generale e una per piattaforma. */
export async function rankUser(s) {
  const px = countPlats(s);
  const all = Object.values(px).reduce((a, n) => a + n, 0);
  const ops = [["ZADD", "board:all", all * 1e7 + (+s.points || 0), s.accountId]];
  for (const p of PLATFORMS) {
    const on = p === "psn" ? s.games > 0 : px[p] != null;
    ops.push(on ? ["ZADD", "board:" + p, px[p] * 1e7 + (p === "psn" ? +s.points || 0 : Math.min(9999999, +s.links[p].earned || 0)), s.accountId] : ["ZREM", "board:" + p, s.accountId]);
  }
  await pipe(ops);
}
/** La prima volta crea le nuove classifiche da quella vecchia, che contava solo il PSN. */
export async function ensureBoards() {
  if (await cmd("EXISTS", "board:ready")) return;
  const ids = (await cmd("ZREVRANGE", "board", 0, -1)) || [];
  for (let i = 0; i < ids.length; i += 25) {
    const st = await mgetJSON(ids.slice(i, i + 25).map((id) => "stats:" + id));
    for (const s of st) if (s && s.accountId) await rankUser(s);
  }
  await cmd("SET", "board:ready", "1");
}

/** Rilegge i dati del profilo e, se il PSN è collegato, i suoi giochi (usati da classifica e sfide). */
export async function refreshStats(accountId) {
  const prev = (await getJSON("stats:" + accountId)) || {};
  const owner = await getJSON("puser:" + accountId);
  const psn = psnOf(owner);
  const auth = psn ? await getAuth() : null;
  let titles = {},
    hid = false; // trofei nascosti dalle impostazioni privacy del PSN
  const index = [];
  let plat = 0,
    gold = 0,
    silver = 0,
    bronze = 0,
    games = 0;
  let offset = 0;
  for (let page = 0; psn && page < 8; page++) {
    let r;
    try {
      r = psnOk(await getUserTitles(auth, psn.id, { limit: 800, offset, ...LANG }));
    } catch (e) {
      if (e.code !== "private") throw e; // guasto passeggero: restano i dati di prima
      hid = true;
      break;
    }
    for (const t of r.trophyTitles || []) {
      const e = t.earnedTrophies || {};
      plat += +e.platinum || 0;
      gold += +e.gold || 0;
      silver += +e.silver || 0;
      bronze += +e.bronze || 0;
      games++;
      index.push({ np: t.npCommunicationId, name: t.trophyTitleName, platform: t.trophyTitlePlatform, svc: t.npServiceName });
      titles[t.npCommunicationId] = [t.trophyTitleName, t.progress || 0, +e.platinum ? 1 : 0, t.lastUpdatedDateTime || "", t.trophyTitleIconUrl || ""];
    }
    if (r.nextOffset == null || r.nextOffset <= offset) break;
    offset = r.nextOffset;
  }
  // profilo diventato nascosto: restano gli ultimi numeri letti, se sono dello stesso profilo
  if (hid && String(prev.psnId || "") === String(psn.id)) ({ plat = 0, gold = 0, silver = 0, bronze = 0, games = 0, titles = {} } = prev);
  // nel frattempo può essere cambiato qualcosa (nome, foto, piattaforme): si rilegge prima di salvare
  const now = (await getJSON("stats:" + accountId)) || prev;
  const me = (await getJSON("puser:" + accountId)) || owner;
  const stats = {
    accountId,
    onlineId: (me && me.onlineId) || now.onlineId || "",
    avatar: (me && me.avatar) || (me ? "" : now.avatar) || "",
    plat,
    gold,
    silver,
    bronze,
    total: plat + gold + silver + bronze,
    points: plat * 300 + gold * 90 + silver * 30 + bronze * 15,
    games,
    psnId: psn ? String(psn.id) : undefined,
    titles,
    hid: hid ? 1 : undefined,
    verified: me ? await isVerified(accountId, me) : !!now.verified,
    badges: now.badges || [],
    links: now.links || undefined,
    ban: me && me.ban ? 1 : undefined,
    priv: me && me.priv ? 1 : undefined,
    updated: Date.now(),
  };
  await setJSON("stats:" + accountId, stats);
  // i giochi nuovi entrano nel catalogo dei trofei (la prima volta tutti)
  try {
    const first = psn && !hid && !(await cmd("HEXISTS", "catseen", accountId));
    await indexTitles(first ? index : index.filter((t) => !(prev.titles || {})[t.np]));
    if (first) await cmd("HSET", "catseen", accountId, "1");
  } catch (e) {
    console.error("catalogo", accountId, e && e.message);
  }
  // in classifica solo chi ha un account sul sito e non è sospeso
  if (!stats.ban && (await cmd("EXISTS", "pw:" + accountId))) await rankUser(stats);
  return stats;
}

/** Profilo privato visto da chi non è suo amico: solo nome e foto. */
export const nameOnly = (s) => ({ accountId: s.accountId, onlineId: s.onlineId, avatar: s.avatar, verified: !!s.verified, priv: true });

/** Riassunto visibile agli altri. "plat" somma tutte le piattaforme, "px" le divide. */
export const publicStats = (s) =>
  s && {
    accountId: s.accountId,
    onlineId: s.onlineId,
    avatar: s.avatar,
    plat: Object.values(countPlats(s)).reduce((a, n) => a + n, 0),
    px: countPlats(s),
    gold: s.gold,
    silver: s.silver,
    bronze: s.bronze,
    total: (+s.total || 0) + Object.values(s.links || {}).reduce((a, l) => a + (+l.earned || 0), 0),
    points: s.points,
    games: s.games,
    verified: !!s.verified,
    updated: s.updated,
  };
