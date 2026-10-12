/**
 * src/services/backup/auto-backup-plan.ts
 *
 * Còpies de seguretat automàtiques: les decisions, sense navegador ni fitxers
 * (perquè es puguin provar). L'execució és a auto-backup.ts.
 *
 *  - Quan toca: si ha passat l'interval triat (cada dia / cada setmana) des de
 *    l'última còpia i les dades han canviat. Si no ha canviat res, no se'n fa
 *    cap de nova (la carpeta no s'omple de còpies iguals).
 *  - Noms: Mestral_Auto_2026-10-11_0853.encrypted.json (s'ordenen per data).
 *  - Quantes es guarden: les N més recents; les més velles s'esborren. Només
 *    es toquen fitxers amb aquest prefix (mai les còpies manuals del docent).
 */

export const AUTO_BACKUP_PREFIX = 'Mestral_Auto_';
export const AUTO_BACKUP_SUFFIX = '.encrypted.json';

export type AutoBackupFrequency = 'DAILY' | 'WEEKLY';

/**
 * On es desen:
 *  - FOLDER: una carpeta de l'ordinador triada pel docent (Chrome i Edge),
 *    p. ex. dins OneDrive, iCloud Drive o Google Drive per a ordinador;
 *  - NATIVE: a l'app d'iPhone/iPad, a la carpeta de Mestral de l'app Fitxers;
 *  - DOWNLOAD: navegadors sense accés a carpetes (Safari, Firefox): quan toca,
 *    un avís amb un botó que la descarrega sense demanar la contrasenya.
 */
export type AutoBackupMode = 'FOLDER' | 'NATIVE' | 'DOWNLOAD';

export const FREQUENCY_MS: Record<AutoBackupFrequency, number> = {
  DAILY: 20 * 60 * 60 * 1000, // 20 h: si s'obre cada dia a hores diferents, també en fa una cada dia
  WEEKLY: 6.5 * 24 * 60 * 60 * 1000,
};

export const DEFAULT_KEEP = 10;

export interface AutoBackupState {
  frequency: AutoBackupFrequency;
  /** Última còpia feta (ISO). */
  lastBackupAt?: string;
  /** Empremta de les dades de l'última còpia. */
  lastHash?: string;
  /** Última vegada que es va mirar i no havia canviat res (ISO). */
  lastCheckedAt?: string;
}

export type DueDecision = 'DUE' | 'NOT_YET' | 'UNCHANGED';

/**
 * Ha passat prou temps des de l'última còpia? És barat (no llegeix les dades):
 * es mira primer, i només si toca es llegeix tot el quadern.
 */
export function timeDue(state: AutoBackupState, now: Date): boolean {
  if (!state.lastBackupAt) return true;
  // Si l'última vegada no havia canviat res, es compta des d'aquella comprovació
  const checked = state.lastCheckedAt && state.lastCheckedAt > state.lastBackupAt ? state.lastCheckedAt : state.lastBackupAt;
  const last = Date.parse(checked);
  if (Number.isNaN(last) || last > now.getTime()) return true;
  return now.getTime() - last >= FREQUENCY_MS[state.frequency];
}

/** Toca fer còpia ara? `dataHash` és l'empremta de les dades actuals. */
export function backupDecision(state: AutoBackupState, now: Date, dataHash: string): DueDecision {
  if (!timeDue(state, now)) return 'NOT_YET';
  if (state.lastHash && state.lastHash === dataHash) return 'UNCHANGED';
  return 'DUE';
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Nom del fitxer d'una còpia automàtica (hora local, ordenable). */
export function autoBackupFileName(date: Date): string {
  return `${AUTO_BACKUP_PREFIX}${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}${AUTO_BACKUP_SUFFIX}`;
}

const AUTO_NAME = /^Mestral_Auto_\d{4}-\d{2}-\d{2}_\d{4}(?:-\d+)?\.encrypted\.json$/;

export function isAutoBackupFile(name: string): boolean {
  return AUTO_NAME.test(name);
}

/** Fitxers de còpia automàtica que sobren (els més vells), deixant-ne `keep`. */
export function filesToPrune(names: string[], keep: number): string[] {
  const auto = names.filter(isAutoBackupFile).sort();
  const n = Math.max(1, Math.floor(keep));
  return auto.length > n ? auto.slice(0, auto.length - n) : [];
}

/**
 * Text de les dades que defineix l'empremta: tot menys la data d'exportació
 * (si no, cada còpia semblaria diferent).
 */
export function fingerprintSource(payload: { data: unknown }): string {
  return JSON.stringify(payload.data);
}
