/**
 * src/services/gdrive/pending-sync.ts
 *
 * Registre de les classes amb canvis que encara no són a Google Drive.
 *
 * PER QUÈ: abans només se sabia «en memòria» que hi havia canvis per pujar.
 * Si el docent tancava Mestral abans que acabés la pujada (o canviava de classe
 * durant els segons d'espera), aquells canvis quedaven només en aquell
 * ordinador i ningú no ho sabia: a l'altre ordinador semblava feina perduda.
 *
 * Ara cada canvi del docent marca la seva classe aquí (localStorage: sobreviu a
 * tancar el navegador). La marca només s'esborra quan aquella classe s'ha desat
 * a Drive, i només si no hi ha hagut cap canvi nou mentre es pujava (`seq`).
 */

export interface PendingEntry {
  /** Primer canvi pendent (ISO). */
  since: string;
  /** Últim canvi (ISO). */
  lastChangeAt: string;
  /** Comptador de canvis: si puja durant una pujada, la marca es manté. */
  seq: number;
}

export type PendingMap = Record<string, PendingEntry>;

/** El mínim de localStorage que fa falta (així es pot provar amb una imitació). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY = 'mestral_sync_pending_v1';

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

// Si no hi ha localStorage (mode privat estricte) o no s'hi pot escriure (ple),
// almenys en memòria: mentre l'última escriptura hagi fallat, mana la memòria.
let memoryFallback: PendingMap = {};
let storageWriteFailed = false;

export function readPending(storage: KeyValueStorage | null | undefined = defaultStorage()): PendingMap {
  if (!storage || storageWriteFailed) return { ...memoryFallback };
  try {
    const raw = storage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as PendingMap) : {};
  } catch {
    return {};
  }
}

function writePending(map: PendingMap, storage: KeyValueStorage | null | undefined): void {
  memoryFallback = { ...map };
  try {
    storage?.setItem(KEY, JSON.stringify(map));
    storageWriteFailed = false;
  } catch {
    storageWriteFailed = true; // quota exhaurida: queda en memòria (i es llegeix d'allà)
  }
}

/** Marca canvis pendents en aquestes classes. */
export function markPending(groupIds: string[], now: Date = new Date(), storage: KeyValueStorage | null | undefined = defaultStorage()): void {
  if (groupIds.length === 0) return;
  const map = readPending(storage);
  const at = now.toISOString();
  for (const id of groupIds) {
    const prev = map[id];
    map[id] = { since: prev?.since ?? at, lastChangeAt: at, seq: (prev?.seq ?? 0) + 1 };
  }
  writePending(map, storage);
}

/** Comptador actual d'una classe (per comparar abans i després de pujar-la). */
export function pendingSeq(groupId: string, storage: KeyValueStorage | null | undefined = defaultStorage()): number {
  return readPending(storage)[groupId]?.seq ?? 0;
}

/**
 * La classe s'ha desat a Drive: esborra la marca, però només si no hi ha hagut
 * cap canvi des que va començar la pujada (`seqAtStart`). Retorna si l'ha esborrada.
 */
export function clearPendingIfUnchanged(groupId: string, seqAtStart: number, storage: KeyValueStorage | null | undefined = defaultStorage()): boolean {
  const map = readPending(storage);
  const entry = map[groupId];
  if (!entry) return true;
  if (entry.seq !== seqAtStart) return false;
  delete map[groupId];
  writePending(map, storage);
  return true;
}

/** Oblida una classe (esborrada, o sense còpia a Drive). */
export function forgetPending(groupId: string, storage: KeyValueStorage | null | undefined = defaultStorage()): void {
  const map = readPending(storage);
  if (!map[groupId]) return;
  delete map[groupId];
  writePending(map, storage);
}

export function pendingGroupIds(storage: KeyValueStorage | null | undefined = defaultStorage()): string[] {
  return Object.keys(readPending(storage));
}

// ---------------------------------------------------------------------------
// Amb quin compte de Google es desa cada classe
// ---------------------------------------------------------------------------
//
// En un ordinador compartit (sala de professors), si la docent A tanca la
// sessió amb canvis pendents i hi entra la docent B, les classes d'A no s'han
// de pujar al Drive de B (dades de l'alumnat al compte d'una altra persona).
// Cada classe recorda el compte amb què es va sincronitzar per última vegada
// en aquest ordinador; amb un altre compte, no es toca.

const ACCOUNTS_KEY = 'mestral_sync_accounts_v1';

export function syncAccountOf(groupId: string, storage: KeyValueStorage | null | undefined = defaultStorage()): string | null {
  const accounts = syncAccountsOf(groupId, storage);
  return accounts.length > 0 ? accounts[accounts.length - 1] : null;
}

/**
 * Tots els comptes que han sincronitzat la classe en aquest ordinador.
 *
 * Abans se'n recordava només l'últim: dues co-tutores que feien servir el mateix
 * ordinador, cadascuna amb la seva sessió, es bloquejaven l'una a l'altra amb
 * «es desa al Drive d'un altre compte» (cas real, novembre de 2026).
 */
export function syncAccountsOf(groupId: string, storage: KeyValueStorage | null | undefined = defaultStorage()): string[] {
  try {
    const value = JSON.parse(storage?.getItem(ACCOUNTS_KEY) || '{}')[groupId];
    if (typeof value === 'string') return [value];
    return Array.isArray(value) ? value.filter((x: unknown): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const MAX_ACCOUNTS_PER_CLASS = 6;

export function setSyncAccount(groupId: string, email: string, storage: KeyValueStorage | null | undefined = defaultStorage()): void {
  try {
    const map = JSON.parse(storage?.getItem(ACCOUNTS_KEY) || '{}');
    const before = syncAccountsOf(groupId, storage);
    if (before[before.length - 1] === email) return;
    map[groupId] = [...before.filter(a => a !== email), email].slice(-MAX_ACCOUNTS_PER_CLASS);
    storage?.setItem(ACCOUNTS_KEY, JSON.stringify(map));
  } catch { /* sense emmagatzematge */ }
}

/** «Canviar de compte»: les classes passen al compte nou (vegeu App.handleSwitchAccount). */
export function forgetSyncAccounts(storage: KeyValueStorage | null | undefined = defaultStorage()): void {
  try { storage?.setItem(ACCOUNTS_KEY, '{}'); } catch { /* sense emmagatzematge */ }
}
