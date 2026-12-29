// Cancellare, sospendere e riattivare un account.
import { cmd, pipe, getJSON, setJSON, mgetJSON } from "./db.js";
import { deleteCommunity } from "./community.js";
import { forgetVideos } from "./video.js";
import { dropOverlay } from "./overlay.js";
import { nameKey, psnOf, rankUser, PLATFORMS } from "./session.js";

const BOARDS = ["board", "board:all", ...PLATFORMS.map((p) => "board:" + p)];
async function closeSessions(accountId) {
  const sessions = (await cmd("SMEMBERS", "usess:" + accountId)) || [];
  await pipe([...sessions.map((t) => ["DEL", "sess:" + t]), ["DEL", "usess:" + accountId]]);
}

/** Cancella per sempre l'account e tutto quello che lo riguarda. */
export async function deleteAccount(accountId, user) {
  // esce da tutti i gruppi (e cancella i gruppi rimasti vuoti)
  const codes = (await cmd("SMEMBERS", "ugroups:" + accountId)) || [];
  const groups = await mgetJSON(codes.map((c) => "group:" + c));
  for (const g of groups) {
    if (!g) continue;
    for (const c of g.challenges || []) {
      const k = "ccom:" + g.code + ":" + c.id;
      const raw = (await cmd("HGETALL", k)) || [];
      for (let i = 1; i < raw.length; i += 2) {
        try {
          if (JSON.parse(raw[i]).by === accountId) await cmd("HDEL", k, raw[i - 1]);
        } catch {}
      }
    }
    g.members = g.members.filter((m) => m !== accountId);
    for (const c of (g.challenges || []).filter((c) => c.by === accountId || !g.members.length)) await cmd("DEL", "ccom:" + g.code + ":" + c.id);
    g.challenges = (g.challenges || []).filter((c) => c.by !== accountId);
    if (!g.members.length) await cmd("ZREM", "pubgroups", g.code);
    else if (g.public) await cmd("ZADD", "pubgroups", g.members.length, g.code);
    if (!g.members.length) await cmd("DEL", "group:" + g.code);
    else {
      if (g.owner === accountId) g.owner = g.members[0];
      await setJSON("group:" + g.code, g);
    }
  }
  await deleteCommunity(accountId);
  await forgetVideos(accountId);
  await dropOverlay(accountId);
  const sessions = (await cmd("SMEMBERS", "usess:" + accountId)) || [];
  for (const t of sessions) await cmd("DEL", "sess:" + t);
  await cmd("DEL", "pw:" + accountId, "puser:" + accountId, "vpend:" + accountId, "data:" + accountId, "stats:" + accountId, "ugroups:" + accountId, "usess:" + accountId, "fail:" + accountId);
  const psn = psnOf(user);
  if (psn && (await cmd("GET", "extuser:psn:" + psn.id)) === accountId) await cmd("DEL", "extuser:psn:" + psn.id);
  await cmd("DEL", "pic:" + accountId);
  await cmd("HDEL", "catseen", accountId);
  if (user.onlineId && (await cmd("GET", nameKey(user.onlineId))) === accountId) await cmd("DEL", nameKey(user.onlineId));
  for (const b of ["board", "board:all", ...PLATFORMS.map((p) => "board:" + p)]) await cmd("ZREM", b, accountId);
  await cmd("SREM", "banned", accountId);
  await cmd("SREM", "privs", accountId);
}

/** Sospende: esce da tutti i dispositivi, non può rientrare, sparisce da classifica e forum. I dati restano. */
export async function suspendAccount(accountId, user, reason) {
  await setJSON("puser:" + accountId, { ...user, ban: { at: Date.now(), reason } });
  const st = await getJSON("stats:" + accountId);
  if (st) await setJSON("stats:" + accountId, { ...st, ban: 1 });
  await pipe([["SADD", "banned", accountId], ["DEL", "push:" + accountId], ...BOARDS.map((b) => ["ZREM", b, accountId])]);
  await closeSessions(accountId);
}
export async function restoreAccount(accountId, user) {
  const { ban, ...rest } = user;
  await setJSON("puser:" + accountId, rest);
  await cmd("SREM", "banned", accountId);
  const st = await getJSON("stats:" + accountId);
  if (st) {
    delete st.ban;
    await setJSON("stats:" + accountId, st);
    await rankUser(st);
  }
}
