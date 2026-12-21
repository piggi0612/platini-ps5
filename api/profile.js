// /api/profile?user=NomePSN  →  { accountId, onlineId, avatar }
import { getProfileFromUserName } from "psn-api";
import { getAuth, send, fail } from "../lib/psn.js";
import { requireUser } from "../lib/session.js";

export default async function handler(req, res) {
  const user = String(req.query.user || "").trim();
  if (!/^[A-Za-z0-9_-]{3,16}$/.test(user))
    return send(res, 400, { error: "bad_user", message: "Il nome PSN deve avere da 3 a 16 caratteri: lettere, numeri, - e _." });
  try {
    await requireUser(req);
    const auth = await getAuth();
    const { profile } = await getProfileFromUserName(auth, user);
    const avatars = profile.avatarUrls || [];
    const avatar = (avatars.find((a) => a.size === "l") || avatars[avatars.length - 1] || {}).avatarUrl || "";
    send(res, 200, { accountId: profile.accountId, onlineId: profile.onlineId, avatar: avatar.replace(/^http:\/\//, "https://") });
  } catch (err) {
    const m = String((err && err.message) || "");
    if (/not\s*found|404|2105356/i.test(m))
      return send(res, 404, { error: "not_found", message: `Nessun utente PSN si chiama "${user}". Controlla come è scritto.` });
    fail(res, err);
  }
}
