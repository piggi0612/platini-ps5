// Overlay per le dirette: una pagina trasparente da aggiungere in OBS con un link segreto.
//  ov:<account>    impostazioni dell'overlay (gioco, colore, cosa mostrare) + "k", la chiave del link
//  ovk:<impronta>  → account. La chiave in chiaro serve solo a chi possiede l'overlay, per ricopiare il link
//  GET  /api/me?action=ov        (login)          → le mie impostazioni
//  POST /api/me?action=ov        (login) {…}      → salva (la prima volta crea il link)
//  POST /api/me?action=ovnew     (login)          → link nuovo, quello vecchio smette di funzionare
//  POST /api/me?action=ovoff     (login)          → spegne l'overlay e cancella tutto
//  POST /api/me?action=ovtest    (login) {t}      → avviso di prova: "trofeo" o "platino"
//  POST /api/me?action=ovread    {k, v}           → quello che legge OBS: solo il gioco scelto, mai altro
import crypto from "node:crypto";
import { getUserTrophiesEarnedForTitle } from "psn-api";
import { send, PsnError, getAuth, psnOk, LANG } from "./psn.js";
import { cmd, pipe, getJSON, setJSON } from "./db.js";
import { requireUser, psnOf } from "./session.js";
import { readList } from "./catalog.js";
import "../js/traduzioni.js"; // gli stessi testi in italiano dell'app
import { rateLimit } from "./community.js";

const COL = ["verde", "oro", "viola", "azzurro", "rosso", "rosa"],
  STY = ["completo", "barra", "avvisi"],
  CAM = ["sx", "dx"];
const pick = (v, l, d) => (l.includes(v) ? v : d);
const kKey = (k) => "ovk:" + crypto.createHash("sha256").update("overlay:" + k).digest("hex");
const okKey = (k) => /^[A-Za-z0-9_-]{24,64}$/.test(k);
const mine = (o) => o && { k: o.k, np: o.np, title: o.title, name: o.name, color: o.color, style: o.style, cam: o.cam, sound: !!o.sound, secret: !!o.secret };

/** Toglie link e impostazioni (anche quando si scollega il PSN o si cancella l'account). */
export async function dropOverlay(accountId) {
  const o = await getJSON("ov:" + accountId);
  if (o) await cmd("DEL", kKey(o.k), "ov:" + accountId);
}

// OBS chiede spesso: la stessa risposta vale per qualche secondo
const fresh = new Map();
const KEEP = 12_000;

async function earned(psnId, np, svc) {
  const id = psnId + np;
  const hit = fresh.get(id);
  if (hit && Date.now() - hit.at < KEEP) return hit.p;
  if (fresh.size > 300) fresh.clear();
  const p = getAuth()
    .then((a) => getUserTrophiesEarnedForTitle(a, psnId, np, "all", { npServiceName: svc, ...LANG }))
    .then((r) => psnOk(r).trophies || []);
  fresh.set(id, { at: Date.now(), p });
  p.catch(() => fresh.delete(id));
  return p;
}

export async function overlayApi(req, res, action) {
  const body = (req.body && typeof req.body === "object" ? req.body : {}) || {};

  if (action === "ovread") {
    if (req.method !== "POST") throw new PsnError("method", "Richiesta non valida.", 405);
    const k = String(body.k || "");
    const gone = () => new PsnError("gone", "Questo link non è più valido.", 404);
    if (!okKey(k)) throw gone();
    const kk = kKey(k);
    const id = String((await cmd("GET", kk)) || "");
    if (!id) throw gone();
    await rateLimit(kk, 40, 60);
    const [ov, owner] = (await pipe([["GET", "ov:" + id], ["GET", "puser:" + id]])).map((x) => (x ? JSON.parse(x) : null));
    const psn = psnOf(owner);
    if (!ov || ov.k !== k || !owner || owner.ban || !psn || !psn.verified) throw gone();
    const got = (await earned(psn.id, ov.np, ov.svc)).filter((t) => t.earned).map((t) => String(t.trophyId));
    const out = { v: ov.at, got, test: ov.test && Date.now() - ov.test.at < 120_000 ? ov.test : null };
    // l'elenco completo solo la prima volta e quando cambiano le impostazioni
    if (+body.v !== ov.at) {
      const l = await readList(ov.np, ov.svc, got.length);
      globalThis.Traduzioni.trofei(ov.np, l.trophies);
      const { k: _k, ...set } = mine(ov);
      out.set = set;
      out.queue = ov.queue || [];
      // i trofei segreti restano coperti, a meno che lo streamer scelga di mostrarli
      out.list = l.trophies.map((t) => {
        const cover = t.hidden && !ov.secret;
        return { id: String(t.id), type: t.type, dlc: t.group !== "default" ? 1 : undefined, name: cover ? "" : t.name, desc: cover ? "" : t.desc, rate: t.rate };
      });
    }
    return send(res, 200, out);
  }

  const { accountId, user, psn } = await requireUser(req);
  const key = "ov:" + accountId;
  const old = await getJSON(key);
  if (req.method === "GET") return send(res, 200, { ov: mine(old) || null });
  if (req.method !== "POST") throw new PsnError("method", "Richiesta non valida.", 405);
  await rateLimit("ov:" + accountId, 60, 600, "Stai cambiando troppe cose in fretta: aspetta un minuto.");

  if (action === "ovoff") {
    await dropOverlay(accountId);
    return send(res, 200, { ov: null });
  }
  if (action === "ovtest") {
    if (!old) throw new PsnError("no_overlay", "Prima crea il tuo overlay.", 400);
    await setJSON(key, { ...old, test: { at: Date.now(), t: body.t === "platino" ? "platino" : "trofeo" } });
    return send(res, 200, { ok: true });
  }
  const newKey = async () => {
    const k = crypto.randomBytes(24).toString("base64url");
    await cmd("SET", kKey(k), accountId);
    return k;
  };
  if (action === "ovnew") {
    if (!old) throw new PsnError("no_overlay", "Prima crea il tuo overlay.", 400);
    const o = { ...old, k: await newKey() };
    await setJSON(key, o);
    await cmd("DEL", kKey(old.k));
    return send(res, 200, { ov: mine(o) });
  }
  if (action !== "ov") throw new PsnError("bad_action", "Azione non valida.", 400);

  if (!psn || !psn.verified) throw new PsnError("no_psn", "Per usare l'overlay collega e verifica il tuo account PlayStation.", 400);
  const np = String(body.np || "");
  const st = await getJSON("stats:" + accountId);
  const t = /^NPWR\d{5}_\d{2}$/.test(np) && st && Object.hasOwn(st.titles || {}, np) ? st.titles[np] : null;
  if (!t) throw new PsnError("bad_game", "Scegli un gioco PlayStation che hai già avviato.", 400);
  const o = {
    k: old ? old.k : await newKey(),
    np,
    svc: body.svc === "trophy" ? "trophy" : "trophy2",
    title: String(t[0]).slice(0, 120),
    name: String(body.name || "").normalize("NFKC").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 24) || user.onlineId,
    color: pick(body.color, COL, "verde"),
    style: pick(body.style, STY, "completo"),
    cam: pick(body.cam, CAM, "sx"),
    sound: body.sound ? 1 : 0,
    secret: body.secret ? 1 : 0,
    queue: (Array.isArray(body.queue) ? body.queue : []).map(String).filter((x) => /^\d{1,4}$/.test(x)).slice(0, 300),
    at: Date.now(),
  };
  await setJSON(key, o);
  return send(res, 200, { ov: mine(o) });
}
