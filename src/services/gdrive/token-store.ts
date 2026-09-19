/**
 * src/services/gdrive/token-store.ts
 *
 * Emmagatzematge del testimoni d'accés de Google i de les dades del compte.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 * La versió anterior guardava el testimoni a `sessionStorage` però només el
 * llegia si ja n'hi havia una còpia en memòria — cosa que després d'una recàrrega
 * mai és certa. A sobre, un listener de `beforeunload` buidava `sessionStorage`
 * a cada sortida de la pàgina. El resultat era que l'escriptura a sessionStorage
 * no servia de res i el docent tornava a la pantalla d'inici de sessió cada cop
 * que premia F5, enmig de posar notes.
 *
 * MODEL DE SEGURETAT (ordinadors compartits de centre):
 *  - El testimoni viu a `localStorage` perquè tancar la pestanya (o l'app
 *    instal·lada a l'iPhone, que el sistema mata sovint) no obligui a tornar a
 *    iniciar sessió. Abans era `sessionStorage`: cada reobertura demanava un clic.
 *  - La protecció real és la caducitat: un testimoni de Google dura una hora
 *    i es comprova sempre en llegir-lo. En un ordinador compartit, qui vingui
 *    després pot com a molt sincronitzar durant els minuts que quedin, i les
 *    dades locals ja les veia igualment: per això hi ha el botó de purga.
 *  - Un testimoni caducat no es retorna mai i s'esborra del magatzem en detectar-ho,
 *    en lloc de quedar-s'hi.
 */

export interface GoogleUserInfo {
  email: string;
  name: string;
  picture?: string;
  sub: string;
}

export interface GoogleTokenInfo {
  access_token: string;
  expires_in: number;
  expiresAt: number; // epoch ms
}

const SESSION_KEY_TOKEN = 'nc_gapi_token';
const SESSION_KEY_USER = 'nc_gapi_user';

/** Marge de seguretat: un testimoni a punt de caducar es tracta com a caducat. */
export const TOKEN_EXPIRY_MARGIN_MS = 60_000;

// Memòria del procés: evita anar a localStorage a cada crida a l'API.
let memToken: GoogleTokenInfo | null = null;
let memUser: GoogleUserInfo | null = null;

/**
 * Accés defensiu a localStorage. Comprovam l'objecte i no `window`, perquè
 * en mode privat o amb la quota exhaurida pot llançar en accedir-hi.
 */
function session(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function isUsable(token: GoogleTokenInfo | null): token is GoogleTokenInfo {
  return (
    !!token &&
    typeof token.access_token === 'string' &&
    token.access_token.length > 0 &&
    typeof token.expiresAt === 'number' &&
    token.expiresAt > Date.now() + TOKEN_EXPIRY_MARGIN_MS
  );
}

export function storeToken(token: GoogleTokenInfo): void {
  memToken = token;
  try {
    session()?.setItem(SESSION_KEY_TOKEN, JSON.stringify(token));
  } catch {
    // localStorage no disponible: seguim només amb la còpia en memòria.
  }
}

/**
 * Retorna el testimoni vigent, rehidratant-lo de localStorage si cal.
 * Retorna null (i neteja el magatzem) si ha caducat o està malmès.
 */
/**
 * Quan caduca el testimoni actual (epoch ms), o null si no n'hi ha. No aplica
 * el marge de seguretat: serveix per avisar ABANS que caduqui, no per usar-lo.
 */
export function peekTokenExpiry(): number | null {
  const t = memToken ?? (() => {
    try {
      const raw = session()?.getItem(SESSION_KEY_TOKEN);
      return raw ? (JSON.parse(raw) as GoogleTokenInfo) : null;
    } catch {
      return null;
    }
  })();
  return t && typeof t.expiresAt === 'number' ? t.expiresAt : null;
}

export function loadToken(): GoogleTokenInfo | null {
  if (isUsable(memToken)) return memToken;

  const raw = (() => {
    try {
      return session()?.getItem(SESSION_KEY_TOKEN) ?? null;
    } catch {
      return null;
    }
  })();

  if (!raw) {
    memToken = null;
    return null;
  }

  let parsed: GoogleTokenInfo | null = null;
  try {
    parsed = JSON.parse(raw) as GoogleTokenInfo;
  } catch {
    parsed = null;
  }

  if (!isUsable(parsed)) {
    // Caducat o il·legible: no el deixam romandre en un equip compartit.
    //
    // La identitat del docent sí que es manté: no és un credencial, permet que la
    // interfície segueixi essent coherent i deixa que Google renovi l'autorització
    // en silenci a la propera crida. Qui té accés real a Drive ho decideix la sessió
    // del navegador amb Google, no aquesta còpia local del nom i el correu.
    clearTokenOnly();
    return null;
  }

  memToken = parsed;
  return parsed;
}

/** Esborra el testimoni però conserva la identitat del docent. */
export function clearTokenOnly(): void {
  memToken = null;
  try {
    session()?.removeItem(SESSION_KEY_TOKEN);
  } catch {
    /* noop */
  }
}

/** Tancament de sessió complet: testimoni i identitat. */
export function clearToken(): void {
  clearTokenOnly();
  memUser = null;
  try {
    session()?.removeItem(SESSION_KEY_USER);
  } catch {
    /* noop */
  }
}

export function storeUser(user: GoogleUserInfo): void {
  memUser = user;
  try {
    session()?.setItem(SESSION_KEY_USER, JSON.stringify(user));
  } catch {
    /* noop */
  }
}

export function loadUser(): GoogleUserInfo | null {
  if (memUser) return memUser;

  const raw = (() => {
    try {
      return session()?.getItem(SESSION_KEY_USER) ?? null;
    } catch {
      return null;
    }
  })();
  if (!raw) return null;

  try {
    memUser = JSON.parse(raw) as GoogleUserInfo;
    return memUser;
  } catch {
    return null;
  }
}

/** true si hi ha un testimoni encara utilitzable (no només present). */
export function hasUsableToken(): boolean {
  return loadToken() !== null;
}

/** Només per a proves: buida la memòria del procés sense tocar el magatzem. */
export function __resetMemoryCacheForTests(): void {
  memToken = null;
  memUser = null;
}
