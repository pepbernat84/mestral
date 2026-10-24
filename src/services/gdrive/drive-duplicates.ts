/**
 * src/services/gdrive/drive-duplicates.ts
 *
 * Fitxers de Drive duplicats d'una mateixa classe.
 *
 * PER QUÈ: si un ordinador no podia llegir el fitxer d'una classe (esborrat o mogut
 * a Drive, un error puntual de Google), en creava un de nou. A partir d'aquí cada
 * ordinador sincronitzava amb «el seu» fitxer i tots dos deien «Tot desat», però
 * no es veien mai: les activitats fetes en un no arribaven a l'altre (cas real,
 * octubre de 2026: la mateixa classe en dos fitxers, amb feina diferent a cadascun).
 *
 * Ara, a cada sincronització:
 *  - es miren els fitxers de classe propis de la carpeta de Mestral i quina classe
 *    hi ha dins de cadascun (`groupId`, es llegeix una sola vegada i es recorda);
 *  - si n'hi ha més d'un de la mateixa classe, es tria el canònic de manera
 *    DETERMINISTA (el mateix a tots els ordinadors), s'hi fusionen els altres i
 *    aquests van a la paperera de Drive (recuperables 30 dies);
 *  - si el fitxer conegut ja no existeix, s'adopta el que hi hagi per a la classe
 *    abans de crear-ne un de nou.
 * Els fitxers compartits per un altre docent (co-tutoria) no es toquen mai.
 *
 * La decisió és lògica pura (es pot provar sense Drive).
 */

import type { DriveFileInfo } from '../../types/sync';
import type { KeyValueStorage } from './pending-sync';

export const CLASS_FILE_PREFIX = 'Notes_';

export interface DuplicatePlan {
  /** Fitxer amb què s'ha de sincronitzar (undefined: no n'hi ha cap; se'n crearà un). */
  canonicalId: string | undefined;
  /** Altres fitxers propis de la mateixa classe: es fusionen i van a la paperera. */
  extraIds: string[];
  /** No es fa res (fitxer compartit per un altre docent, o sense llistat). */
  skip: boolean;
}

/**
 * @param currentId fitxer que la classe té apuntat (pot no existir ja)
 * @param files llistat de Drive (propis i compartits amb mi)
 * @param groupIdOf classe de cada fitxer propi (els que no s'han pogut llegir, absents)
 */
export function planDuplicates(
  groupId: string,
  currentId: string | undefined,
  files: DriveFileInfo[],
  groupIdOf: Map<string, string>
): DuplicatePlan {
  // Classe compartida per un altre docent: el fitxer bo és el seu, no es toca res
  if (currentId && files.some(f => f.id === currentId && f.sharedWithMe)) {
    return { canonicalId: currentId, extraIds: [], skip: true };
  }
  // El fitxer apuntat és nostre però encara no sabem de quina classe és (no s'ha
  // pogut llegir): de moment no es canvia res, per no deixar-lo enrere sense fusionar
  if (currentId && files.some(f => f.id === currentId && !f.sharedWithMe) && !groupIdOf.has(currentId)) {
    return { canonicalId: currentId, extraIds: [], skip: true };
  }
  const mine = files
    .filter(f => !f.sharedWithMe && f.name.startsWith(CLASS_FILE_PREFIX) && groupIdOf.get(f.id) === groupId)
    .map(f => f.id)
    .sort();
  if (mine.length === 0) return { canonicalId: currentId, extraIds: [], skip: false };
  // El primer per ordre d'identificador: tots els ordinadors trien el mateix
  const canonicalId = mine[0];
  return { canonicalId, extraIds: mine.slice(1), skip: false };
}

// ---------------------------------------------------------------- quina classe hi ha a cada fitxer

const CACHE_KEY = 'mestral_drive_file_groups_v1';

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readFileGroups(storage: KeyValueStorage | null = defaultStorage()): Record<string, string> {
  try {
    const map = JSON.parse(storage?.getItem(CACHE_KEY) || '{}');
    return map && typeof map === 'object' ? map : {};
  } catch {
    return {};
  }
}

export function writeFileGroups(map: Record<string, string>, storage: KeyValueStorage | null = defaultStorage()): void {
  try {
    storage?.setItem(CACHE_KEY, JSON.stringify(map));
  } catch { /* sense emmagatzematge: es tornarà a llegir la propera vegada */ }
}

/** El `groupId` d'un fitxer de classe (sense validar la resta: només per saber de qui és). */
export function groupIdOfPayload(raw: unknown): string | null {
  const g = (raw as { groupId?: unknown } | null)?.groupId;
  return typeof g === 'string' && g ? g : null;
}
