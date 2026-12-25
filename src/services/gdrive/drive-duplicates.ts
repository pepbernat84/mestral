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
 *
 * CO-TUTORIA (cas real, octubre de 2026): la classe era compartida amb una
 * companya, i la unificació de duplicats (v1.26.1) va enviar a la paperera
 * justament la còpia COMPARTIDA perquè tenia l'identificador «gran». La
 * companya seguia desant-hi i la tutora no ho veia mai, i al revés. Ara:
 *  - entre les còpies pròpies, guanya la que està compartida amb altres docents;
 *  - una còpia compartida no s'envia mai a la paperera (només s'hi fusiona);
 *  - si el co-tutor té una còpia pròpia de la classe i també veu el fitxer que li
 *    van compartir, la seva feina s'afegeix al compartit i torna a fer servir aquest.
 *
 * La decisió és lògica pura (es pot provar sense Drive).
 */

import type { DriveFileInfo } from '../../types/sync';
import type { KeyValueStorage } from './pending-sync';

export const CLASS_FILE_PREFIX = 'Notes_';
/**
 * Còpies ja fusionades: Mestral no esborra mai cap fitxer (ni a la paperera); les
 * reanomena «Fusionada_<data>_Notes_…» i les deixa on són, per si de cas.
 */
export const MERGED_FILE_PREFIX = 'Fusionada_';

export function mergedFileName(original: string, day: string): string {
  return original.startsWith(MERGED_FILE_PREFIX) ? original : `${MERGED_FILE_PREFIX}${day}_${original}`;
}

/** Fitxer de classe de Mestral (en ús o ja fusionat). */
export function isClassFileName(name: string): boolean {
  return name.startsWith(CLASS_FILE_PREFIX) || name.startsWith(MERGED_FILE_PREFIX);
}

export interface DuplicatePlan {
  /** Fitxer amb què s'ha de sincronitzar (undefined: no n'hi ha cap; se'n crearà un). */
  canonicalId: string | undefined;
  /** Altres fitxers propis de la mateixa classe: es fusionen i es marquen com a fusionats. */
  extraIds: string[];
  /** Fitxers propis compartits amb altres docents: es fusionen però no s'esborren mai. */
  mergeOnlyIds: string[];
  /** No es fa res (sense llistat, o fitxer que encara no s'ha pogut llegir). */
  skip: boolean;
}

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * @param currentId fitxer que la classe té apuntat (pot no existir ja)
 * @param files llistat de Drive (propis i compartits amb mi)
 * @param groupIdOf classe de cada fitxer (els que no s'han pogut llegir, absents)
 */
export function planDuplicates(
  groupId: string,
  currentId: string | undefined,
  files: DriveFileInfo[],
  groupIdOf: Map<string, string>
): DuplicatePlan {
  const plan = planCore(groupId, currentId, files, groupIdOf);
  // Aquest dispositiu encara apunta a una còpia que un altre ja va fusionar: torna
  // al fitxer bo, i el que hi hagi desat mentrestant s'hi afegeix
  const current = currentId ? files.find(f => f.id === currentId) : undefined;
  if (
    !plan.skip && current && !current.sharedWithMe && current.name.startsWith(MERGED_FILE_PREFIX)
    && groupIdOf.get(current.id) === groupId && plan.canonicalId && plan.canonicalId !== current.id
    && !plan.extraIds.includes(current.id)
  ) {
    return { ...plan, extraIds: [...plan.extraIds, current.id] };
  }
  return plan;
}

function planCore(
  groupId: string,
  currentId: string | undefined,
  files: DriveFileInfo[],
  groupIdOf: Map<string, string>
): DuplicatePlan {
  const ofClass = (f: DriveFileInfo) => f.name.startsWith(CLASS_FILE_PREFIX) && groupIdOf.get(f.id) === groupId;
  const mineFiles = files.filter(f => !f.sharedWithMe && ofClass(f));
  const mine = mineFiles.map(f => f.id).sort(byId);

  // Classe compartida per un altre docent: el fitxer bo és el seu. Si aquest
  // dispositiu n'havia fet una còpia pròpia, la seva feina s'hi afegeix.
  const current = currentId ? files.find(f => f.id === currentId) : undefined;
  if (current?.sharedWithMe) {
    return { canonicalId: currentId, extraIds: mine, mergeOnlyIds: [], skip: false };
  }
  // El fitxer apuntat és nostre però encara no sabem de quina classe és (no s'ha
  // pogut llegir): de moment no es canvia res, per no deixar-lo enrere sense fusionar
  if (current && !groupIdOf.has(current.id)) {
    return { canonicalId: currentId, extraIds: [], mergeOnlyIds: [], skip: true };
  }
  // Aquest dispositiu desava en una còpia pròpia però veu el fitxer que li van
  // compartir: hi torna (abans cadascú treballava en el seu sense saber-ho)
  const sharedToMe = files.filter(f => f.sharedWithMe && ofClass(f)).map(f => f.id).sort(byId);
  if (sharedToMe.length > 0) {
    return { canonicalId: sharedToMe[0], extraIds: mine, mergeOnlyIds: [], skip: false };
  }
  if (mine.length === 0) return { canonicalId: currentId, extraIds: [], mergeOnlyIds: [], skip: false };
  // Guanya la còpia compartida amb altres docents (és la que ells veuen); si no
  // n'hi ha cap, la primera per ordre d'identificador: tots els ordinadors trien el mateix
  const sharedMine = mineFiles.filter(f => f.shared).map(f => f.id).sort(byId);
  const canonicalId = sharedMine[0] ?? mine[0];
  return {
    canonicalId,
    extraIds: mine.filter(id => id !== canonicalId && !sharedMine.includes(id)),
    mergeOnlyIds: sharedMine.filter(id => id !== canonicalId),
    skip: false,
  };
}

/**
 * Còpies pròpies de la classe a la paperera que cal recuperar: les compartides amb
 * altres docents (una versió anterior de Mestral les hi va enviar en unificar
 * duplicats, i els co-tutors hi continuen desant). Totes, encara que n'hi hagi una
 * altra de compartida fora de la paperera: cas real, la tutora havia compartit la
 * classe des de dos dispositius i cadascun tenia la seva còpia.
 */
export function trashedSharedToRestore(
  groupId: string,
  trashed: DriveFileInfo[],
  groupIdOf: Map<string, string>
): string[] {
  return trashed
    .filter(f => !f.sharedWithMe && f.shared && f.name.startsWith(CLASS_FILE_PREFIX) && groupIdOf.get(f.id) === groupId)
    .map(f => f.id)
    .sort(byId);
}

// ---------------------------------------------------------------- fitxers compartits amb mi

const SHARED_KEY = 'mestral_shared_class_files_v1';

/** Fitxers de classe que un altre docent ha compartit amb aquest (es recorden sempre). */
export function readSharedFileIds(storage: KeyValueStorage | null = defaultStorage()): Set<string> {
  try {
    const list = JSON.parse(storage?.getItem(SHARED_KEY) || '[]');
    return new Set(Array.isArray(list) ? list.filter((x: unknown) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function rememberSharedFile(fileId: string, storage: KeyValueStorage | null = defaultStorage()): void {
  const ids = readSharedFileIds(storage);
  if (ids.has(fileId)) return;
  ids.add(fileId);
  try {
    storage?.setItem(SHARED_KEY, JSON.stringify([...ids]));
  } catch { /* sense emmagatzematge */ }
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

/** Marca d'un fitxer que s'ha llegit i no és cap classe (notes d'àrea, estructures, rúbriques): no cal tornar-lo a llegir. */
export const NOT_A_CLASS = '-';

/** Altres fitxers de Mestral que no són classes (`kind`: AREA_GRADES, CLASS_STRUCTURE, RUBRIC…). */
export function isOtherMestralFile(raw: unknown): boolean {
  const o = raw as { kind?: unknown; groupId?: unknown } | null;
  return typeof o?.kind === 'string' && o.kind !== '' && !groupIdOfPayload(raw);
}

/** El `groupId` d'un fitxer de classe (sense validar la resta: només per saber de qui és). */
export function groupIdOfPayload(raw: unknown): string | null {
  const g = (raw as { groupId?: unknown } | null)?.groupId;
  return typeof g === 'string' && g ? g : null;
}
