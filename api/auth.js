// Accesso con il codice nella bio PSN ("Su di me").
//  POST /api/auth?action=start   { user }       → { accountId, onlineId, avatar, code }
//  POST /api/auth?action=verify  { accountId }  → { token, user }
//  GET  /api/auth?action=me      (Bearer)       → { user, stats }
//  POST /api/auth?action=logout  (Bearer)
import crypto from "node:crypto";
import { getProfileFromUserName } from "psn-api";
import { getAuth, send, fail, PsnError } from "../lib/psn.js";
import { cmd, getJSON, setJSON } from "../lib/db.js";
import { createSession, requireUser, refreshStats, publicStats } from "../lib/session.js";

const pickAvatar = (p) => {
  const a = p.avatarUrls || [];
  return ((a.find((x) => x.size === "l") || a[a.length - 1] || {}).avatarUrl || "").replace(/^http:\/\//, "https://");
};

function makeCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  for (const b of crypto.randomBytes(6)) c += abc[b % abc.length];
  return "PLAT-" + c;
}

export default async function handler(req, res) {
  const action = String(req.query.action || "");
  const body = (req.body && typeof req.body === "object" ? req.body : {}) || {};
  try {
    if (action === "start" && req.method === "POST") {
      const user = String(body.user || "").trim();
      if (!/^[A-Za-z0-9_-]{3,16}$/.test(user)) throw new PsnError("bad_user", "Il nome PSN deve avere da 3 a 16 caratteri: lettere, numeri, - e _.", 400);
      const auth = await getAuth();
      let profile;
      try {
        ({ profile } = await getProfileFromUserName(auth, user));
      } catch {
        throw new PsnError("not_found", `Nessun utente PSN si chiama "${user}". Controlla come è scritto.`, 404);
      }
      const code = makeCode();
      const pending = { code, onlineId: profile.onlineId, avatar: pickAvatar(profile), tries: 0 };
      await setJSON("pending:" + profile.accountId, pending, 1800);
      return send(res, 200, { accountId: profile.accountId, onlineId: profile.onlineId, avatar: pending.avatar, code });
    }

    if (action === "verify" && req.method === "POST") {
      const accountId = String(body.accountId || "");
      if (!/^\d{5,25}$/.test(accountId)) throw new PsnError("bad_account", "Account non valido.", 400);
      const pending = await getJSON("pending:" + accountId);
      if (!pending) throw new PsnError("expired", "Il codice è scaduto: ricomincia l'accesso.", 410);
      if (pending.tries >= 15) throw new PsnError("too_many", "Troppi tentativi: ricomincia l'accesso.", 429);
      pending.tries++;
      await setJSON("pending:" + accountId, pending, 1800);
      const auth = await getAuth();
      const { profile } = await getProfileFromUserName(auth, pending.onlineId);
      if (String(profile.accountId) !== accountId) throw new PsnError("mismatch", "Il profilo non corrisponde: ricomincia l'accesso.", 409);
      const about = String(profile.aboutMe || "").toUpperCase();
      if (!about.includes(pending.code)) {
        return send(res, 200, { ok: false, message: `Non vedo ancora il codice ${pending.code} nel "Su di me" del tuo profilo PSN. Se l'hai appena salvato, aspetta qualche secondo e riprova.` });
      }
      await cmd("DEL", "pending:" + accountId);
      const user = { accountId, onlineId: profile.onlineId, avatar: pickAvatar(profile), since: Date.now() };
      const old = await getJSON("user:" + accountId);
      if (old && old.since) user.since = old.since;
      await setJSON("user:" + accountId, user);
      const token = await createSession(accountId);
      let stats = null;
      try {
        stats = publicStats(await refreshStats(accountId, user));
      } catch {
        /* le statistiche arriveranno al prossimo aggiornamento */
      }
      return send(res, 200, { ok: true, token, user, stats });
    }

    if (action === "me") {
      const { accountId } = await requireUser(req);
      const [user, stats] = await Promise.all([getJSON("user:" + accountId), getJSON("stats:" + accountId)]);
      return send(res, 200, { user, stats: publicStats(stats) });
    }

    if (action === "logout" && req.method === "POST") {
      const { token } = await requireUser(req);
      await cmd("DEL", "sess:" + token);
      return send(res, 200, { ok: true });
    }

    send(res, 400, { error: "bad_action", message: "Richiesta non valida." });
  } catch (err) {
    fail(res, err);
  }
}
