// Accesso con Google + collegamento del profilo PSN.
//  GET  /api/auth?action=config                  → { googleClientId }
//  POST /api/auth?action=google  { credential }   → { token, user }      (credential = gettone di "Accedi con Google")
//  POST /api/auth?action=link    { user } (login) → { user, stats }      collega il nome PSN all'account Google
//  GET  /api/auth?action=me              (login) → { user, stats }
//  POST /api/auth?action=logout          (login)
import { getProfileFromUserName } from "psn-api";
import { getAuth, send, fail, PsnError } from "../lib/psn.js";
import { cmd, getJSON, setJSON } from "../lib/db.js";
import { createSession, requireLogin, refreshStats, publicStats } from "../lib/session.js";

const CLIENT_ID = () => (process.env.GOOGLE_CLIENT_ID || "").trim();

const pickAvatar = (p) => {
  const a = p.avatarUrls || [];
  return ((a.find((x) => x.size === "l") || a[a.length - 1] || {}).avatarUrl || "").replace(/^http:\/\//, "https://");
};

/** Verifica con Google che il gettone sia autentico e fatto per questo sito. */
async function verifyGoogle(credential) {
  if (!CLIENT_ID()) throw new PsnError("no_google", "L'accesso con Google non è ancora configurato sul sito.", 503);
  if (typeof credential !== "string" || credential.length < 100 || credential.length > 5000) throw new PsnError("bad_token", "Accesso non valido: riprova.", 400);
  const base = process.env.GOOGLE_TOKENINFO_URL || "https://oauth2.googleapis.com/tokeninfo"; // sostituibile solo nei test
  const r = await fetch(base + "?id_token=" + encodeURIComponent(credential));
  const t = await r.json().catch(() => ({}));
  const okIss = t.iss === "accounts.google.com" || t.iss === "https://accounts.google.com";
  if (!r.ok || t.aud !== CLIENT_ID() || !okIss || !t.sub || +t.exp * 1000 < Date.now())
    throw new PsnError("bad_token", "Google non ha confermato l'accesso: riprova.", 401);
  return { sub: String(t.sub), email: String(t.email || ""), name: String(t.name || ""), picture: String(t.picture || "") };
}

const publicUser = (u) => ({
  name: u.name,
  email: u.email,
  picture: u.picture,
  accountId: u.accountId || null,
  onlineId: u.onlineId || null,
  avatar: u.avatar || u.picture || "",
});

export default async function handler(req, res) {
  const action = String(req.query.action || "");
  const body = (req.body && typeof req.body === "object" ? req.body : {}) || {};
  try {
    if (action === "config") return send(res, 200, { googleClientId: CLIENT_ID() || null }, 300);

    if (action === "google" && req.method === "POST") {
      const g = await verifyGoogle(body.credential);
      const old = (await getJSON("guser:" + g.sub)) || {};
      const user = { ...old, ...g, since: old.since || Date.now() };
      await setJSON("guser:" + g.sub, user);
      const token = await createSession(g.sub);
      const stats = user.accountId ? publicStats(await getJSON("stats:" + user.accountId)) : null;
      return send(res, 200, { token, user: publicUser(user), stats });
    }

    if (action === "link" && req.method === "POST") {
      const { sub, user } = await requireLogin(req);
      const name = String(body.user || "").trim();
      if (!/^[A-Za-z0-9_-]{3,16}$/.test(name)) throw new PsnError("bad_user", "Il nome PSN deve avere da 3 a 16 caratteri: lettere, numeri, - e _.", 400);
      const auth = await getAuth();
      let profile;
      try {
        ({ profile } = await getProfileFromUserName(auth, name));
      } catch {
        throw new PsnError("not_found", `Nessun utente PSN si chiama "${name}". Controlla come è scritto.`, 404);
      }
      const accountId = String(profile.accountId);
      // un profilo PSN può essere collegato a un solo account Google
      const owner = await cmd("GET", "psnowner:" + accountId);
      if (owner && owner !== sub) throw new PsnError("taken", `Il profilo PSN "${profile.onlineId}" è già collegato a un altro account. Se è tuo, scrivi a chi gestisce il sito.`, 409);
      if (user.accountId && user.accountId !== accountId) await cmd("DEL", "psnowner:" + user.accountId);
      await cmd("SET", "psnowner:" + accountId, sub);
      const updated = { ...user, accountId, onlineId: profile.onlineId, avatar: pickAvatar(profile) };
      await setJSON("guser:" + sub, updated);
      let stats = null;
      try {
        stats = publicStats(await refreshStats(accountId, updated));
      } catch {
        /* le statistiche arriveranno al prossimo aggiornamento */
      }
      return send(res, 200, { user: publicUser(updated), stats });
    }

    if (action === "me") {
      const { user } = await requireLogin(req);
      const stats = user.accountId ? publicStats(await getJSON("stats:" + user.accountId)) : null;
      return send(res, 200, { user: publicUser(user), stats });
    }

    if (action === "logout" && req.method === "POST") {
      const { token } = await requireLogin(req);
      await cmd("DEL", "sess:" + token);
      return send(res, 200, { ok: true });
    }

    send(res, 400, { error: "bad_action", message: "Richiesta non valida." });
  } catch (err) {
    fail(res, err);
  }
}
