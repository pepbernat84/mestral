/**
 * src/services/gdrive/device-presence.ts
 *
 * «Senyal de vida» de cada dispositiu dins el fitxer de Drive d'una classe: qui hi
 * ha desat, des de quin dispositiu i quan.
 *
 * PER QUÈ: cas real (octubre de 2026), la co-tutora d'una classe desava en un altre
 * fitxer durant setmanes i ningú no ho va saber; totes dues veien «Tot desat». Si
 * el fitxer diu qui hi desa, Mestral pot avisar quan un docent amb accés fa dies que
 * no hi apareix, i el panell d'estat ho pot mostrar.
 *
 * Les funcions de càlcul són pures (es proven sense Drive).
 */

import type { KeyValueStorage } from './pending-sync';

export interface DevicePresence {
  email: string;
  name?: string;
  /** «Web · Chrome · Mac», «App instal·lada · Windows»… */
  label: string;
  lastSyncedAt: string;
  appVersion?: string;
}

export type DeviceMap = Record<string, DevicePresence>;

/** Dispositius que fa més d'aquests dies que no desen: es treuen del fitxer. */
export const PRESENCE_FORGET_DAYS = 180;
const MAX_DEVICES = 40;
const DAY = 24 * 60 * 60_000;

/** Ajunta els registres de diverses còpies (el més recent de cada dispositiu) i hi posa aquest. */
export function mergePresence(maps: (DeviceMap | undefined)[], deviceId: string, me: DevicePresence, now: Date): DeviceMap {
  const out: DeviceMap = {};
  for (const map of maps) {
    for (const [id, p] of Object.entries(map ?? {})) {
      if (!out[id] || out[id].lastSyncedAt < p.lastSyncedAt) out[id] = p;
    }
  }
  out[deviceId] = me;
  const limit = new Date(now.getTime() - PRESENCE_FORGET_DAYS * DAY).toISOString();
  const kept = Object.entries(out)
    .filter(([, p]) => p.lastSyncedAt >= limit)
    .sort((a, b) => b[1].lastSyncedAt.localeCompare(a[1].lastSyncedAt))
    .slice(0, MAX_DEVICES);
  return Object.fromEntries(kept);
}

/** Darrer desat de cada docent (per correu, en minúscules). */
export function lastSeenByEmail(map: DeviceMap | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of Object.values(map ?? {})) {
    const e = p.email.toLowerCase();
    if (!out.has(e) || out.get(e)! < p.lastSyncedAt) out.set(e, p.lastSyncedAt);
  }
  return out;
}

export interface SilentCotutor {
  email: string;
  name?: string;
  /** Darrer desat (undefined: no hi ha desat mai des que el fitxer ho registra). */
  lastSeen?: string;
}

/** Dies sense desar a partir dels quals s'avisa. */
export const SILENT_DAYS = 10;

/**
 * Docents amb permís d'escriptura que fa dies que no desen en aquest fitxer.
 * `presenceSince`: des de quan el fitxer registra qui hi desa (abans d'aquests dies
 * no es pot saber res, i no s'avisa).
 */
export function silentCotutors(
  permissions: { emailAddress?: string; displayName?: string; role: string }[],
  presence: DeviceMap | undefined,
  presenceSince: string | undefined,
  myEmail: string,
  now: Date,
  days = SILENT_DAYS
): SilentCotutor[] {
  const limit = new Date(now.getTime() - days * DAY).toISOString();
  if (!presenceSince || presenceSince > limit) return [];
  const seen = lastSeenByEmail(presence);
  const out: SilentCotutor[] = [];
  for (const p of permissions) {
    const email = p.emailAddress?.toLowerCase();
    if (!email || email === myEmail.toLowerCase()) continue;
    if (p.role !== 'writer' && p.role !== 'owner') continue;
    const last = seen.get(email);
    if (!last || last < limit) out.push({ email: p.emailAddress!, name: p.displayName, lastSeen: last });
  }
  return out;
}

// ---------------------------------------------------------------- aquest dispositiu

const DEVICE_KEY = 'mestral_device_id_v1';

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Identificador estable d'aquest navegador o app (no identifica la persona). */
export function getDeviceId(storage: KeyValueStorage | null = defaultStorage()): string {
  try {
    const existing = storage?.getItem(DEVICE_KEY);
    if (existing) return existing;
    const id = 'dev_' + (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)).slice(0, 12);
    storage?.setItem(DEVICE_KEY, id);
    return id;
  } catch {
    return 'dev_desconegut';
  }
}

/** Clau del registre: dispositiu i compte (dues sessions al mateix ordinador, dues entrades). */
export function presenceKey(deviceId: string, email: string): string {
  return `${deviceId}:${email.toLowerCase()}`.slice(0, 64);
}

/** Descripció llegible d'aquest dispositiu, a partir del navegador. */
export function describeDevice(userAgent: string, installed: boolean): string {
  const os =
    /iPhone|iPad|iPod/.test(userAgent) ? 'iPhone/iPad'
    : /Android/.test(userAgent) ? 'Android'
    : /Mac OS X|Macintosh/.test(userAgent) ? 'Mac'
    : /Windows/.test(userAgent) ? 'Windows'
    : /CrOS/.test(userAgent) ? 'Chromebook'
    : /Linux/.test(userAgent) ? 'Linux'
    : 'ordinador';
  const browser =
    /Edg\//.test(userAgent) ? 'Edge'
    : /Firefox\//.test(userAgent) ? 'Firefox'
    : /Chrome\//.test(userAgent) ? 'Chrome'
    : /Safari\//.test(userAgent) ? 'Safari'
    : '';
  return installed ? `App instal·lada · ${os}` : ['Web', browser, os].filter(Boolean).join(' · ');
}

export function thisDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Dispositiu';
  let installed = false;
  try {
    installed = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  } catch { /* sense matchMedia */ }
  return describeDevice(navigator.userAgent, installed);
}
