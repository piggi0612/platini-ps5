// I tuoi dati salvati online (serve l'accesso).
//  GET  /api/me                 → { games, updated }   note, priorità, mancabili, giochi a mano…
//  POST /api/me  { games }      → unisce e salva (vince la modifica più recente di ogni gioco)
//  /api/me?action=ov…           → overlay per le dirette (lib/overlay.js)
//  POST /api/me?action=sync     → ricalcola dal PSN le tue statistiche per la classifica
import { send, fail, PsnError } from "../lib/psn.js";
import { getJSON, setJSON } from "../lib/db.js";
import { requireUser, refreshStats, publicStats } from "../lib/session.js";
import { announcePlats } from "../lib/community.js";
import { overlayApi } from "../lib/overlay.js";

const MAX_BYTES = 900_000;

export default async function handler(req, res) {
  try {
    const action = String(req.query.action || "");
    if (/^ov[a-z]*$/.test(action)) return await overlayApi(req, res, action);
    const { accountId } = await requireUser(req);
    const key = "data:" + accountId;

    if (req.method === "GET") {
      const data = (await getJSON(key)) || { games: {}, updated: 0 };
      return send(res, 200, data);
    }

    if (req.method === "POST" && req.query.action === "badges") {
      // traguardi calcolati dall'app (mostrati nel profilo pubblico)
      const ok = /^[a-z0-9_]{2,20}$/;
      const badges = [...new Set((Array.isArray((req.body || {}).badges) ? req.body.badges : []).map(String).filter((b) => ok.test(b)))].slice(0, 40);
      const st = await getJSON("stats:" + accountId);
      if (st) {
        st.badges = badges;
        await setJSON("stats:" + accountId, st);
      }
      return send(res, 200, { ok: true });
    }

    if (req.method === "POST" && req.query.action === "sync") {
      const stats = await refreshStats(accountId);
      await announcePlats(accountId, stats).catch((e) => console.error("platini", accountId, e && e.message));
      return send(res, 200, { stats: publicStats(stats) });
    }

    if (req.method === "POST") {
      const incoming = req.body && typeof req.body === "object" ? req.body.games : null;
      if (!incoming || typeof incoming !== "object") throw new PsnError("bad_data", "Dati non validi.", 400);
      const data = (await getJSON(key)) || { games: {}, updated: 0 };
      for (const [id, g] of Object.entries(incoming)) {
        if (!/^(np:NPWR\d{5}_\d{2}|m:[a-z0-9]{4,30}|st:\d{1,10}|xb:\d{1,12}|ra:\d{1,10})$/.test(id)) continue;
        const cur = data.games[id];
        if (g === null) {
          // gioco tolto dalla lista
          data.games[id] = { deleted: true, updated: Date.now() };
          continue;
        }
        if (typeof g !== "object") continue;
        if (!cur || (+g.updated || 0) >= (+cur.updated || 0)) data.games[id] = g;
      }
      data.updated = Date.now();
      const size = Buffer.byteLength(JSON.stringify(data));
      if (size > MAX_BYTES) throw new PsnError("too_big", "Hai troppi dati salvati: togli qualche nota lunga.", 413);
      await setJSON(key, data);
      return send(res, 200, { ok: true, updated: data.updated });
    }

    send(res, 405, { error: "method", message: "Richiesta non valida." });
  } catch (err) {
    fail(res, err);
  }
}
