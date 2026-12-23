// Collegamento al PSN: usa il codice NPSSO salvato su Vercel (variabile PSN_NPSSO).
// Il codice resta sul server e non arriva mai al telefono di chi usa il sito.
import {
  exchangeNpssoForAccessCode,
  exchangeAccessCodeForAuthTokens,
  exchangeRefreshTokenForAuthTokens,
} from "psn-api";

let auth = null; // { accessToken }
let accessExp = 0;
let refreshToken = null;
let refreshExp = 0;

function save(t) {
  const now = Date.now();
  auth = { accessToken: t.accessToken };
  accessExp = now + (t.expiresIn || 3600) * 1000;
  refreshToken = t.refreshToken || null;
  refreshExp = now + (t.refreshTokenExpiresIn || 0) * 1000;
}

export async function getAuth() {
  const now = Date.now();
  if (auth && now < accessExp - 60_000) return auth;
  if (refreshToken && now < refreshExp - 60_000) {
    try {
      save(await exchangeRefreshTokenForAuthTokens(refreshToken));
      return auth;
    } catch {
      /* si riprova con il codice NPSSO */
    }
  }
  const npsso = (process.env.PSN_NPSSO || "").trim();
  if (!npsso) throw new PsnError("no_npsso", "Il sito non ha ancora il codice PSN (variabile PSN_NPSSO su Vercel).", 500);
  try {
    const code = await exchangeNpssoForAccessCode(npsso);
    save(await exchangeAccessCodeForAuthTokens(code));
    return auth;
  } catch {
    auth = null;
    throw new PsnError("npsso_expired", "Il codice PSN del sito è scaduto o non è valido: va rinnovato su Vercel.", 500);
  }
}

export class PsnError extends Error {
  constructor(code, message, status = 502) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const PRIVATE = "I trofei di questo profilo PlayStation sono nascosti. Sulla PS5 vai in Impostazioni › Utenti e account › Privacy e metti \"Trofei\" su \"Chiunque\", poi tocca Aggiorna.";
/**
 * Per l'elenco dei giochi e dei trofei la libreria non segnala gli errori del PSN: li restituisce come una risposta normale.
 * Senza questo controllo un profilo nascosto, o un guasto di un minuto, sembrerebbe un profilo con zero giochi.
 */
export function psnOk(r) {
  const e = !r || typeof r !== "object" ? { message: "risposta vuota" } : r.error;
  if (!e) return r;
  if (+e.code === 2240526 || /access control|private|privacy|forbidden/i.test(String(e.message || ""))) throw new PsnError("private", PRIVATE, 403);
  console.error("psn", e.code, e.message);
  throw new PsnError("psn", "Il PSN non ha risposto. Riprova tra poco.", 502);
}

export const LANG = { headerOverrides: { "Accept-Language": "it-IT" } };

export function send(res, status, body, cacheSeconds = 0) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader(
    "Cache-Control",
    cacheSeconds ? `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 2}` : "no-store"
  );
  res.status(status).send(JSON.stringify(body));
}

export function fail(res, err) {
  if (err instanceof PsnError) return send(res, err.status, { error: err.code, message: err.message });
  const msg = String((err && err.message) || "");
  if (/private|privacy|access control|2240526|forbidden|403/i.test(msg))
    return send(res, 403, {
      error: "private",
      message: PRIVATE,
    });
  if (/not\s*found|404|2105356|2240525/i.test(msg))
    return send(res, 404, { error: "not_found", message: "Non trovato sul PSN." });
  console.error(err);
  return send(res, 502, { error: "psn", message: "Il PSN non ha risposto. Riprova tra poco." });
}
