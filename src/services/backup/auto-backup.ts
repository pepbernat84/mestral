/**
 * src/services/backup/auto-backup.ts
 *
 * Còpies de seguretat automàtiques i xifrades (vegeu auto-backup-plan.ts per
 * les regles i els tres modes).
 *
 * Pensat sobretot per a qui fa servir Mestral en mode local (el centre no
 * l'autoritza amb Google): si es desen a una carpeta sincronitzada (OneDrive,
 * iCloud Drive, Google Drive per a ordinador), un ordinador espatllat o un
 * navegador esborrat ja no vol dir perdre el curs.
 *
 * El xifratge és el de sempre (AES-256-GCM, PBKDF2): el docent tria una
 * contrasenya en activar-les; se'n deriva una clau no exportable que es desa
 * en aquest navegador, i la contrasenya no es guarda enlloc. Es restauren com
 * qualsevol còpia: Configuració → «Restaurar còpia» i la contrasenya.
 */

import { collectBackupPayload } from './backup-service';
import {
  AutoBackupFrequency,
  AutoBackupMode,
  DEFAULT_KEEP,
  autoBackupFileName,
  filesToPrune,
  fingerprintSource,
  timeDue,
} from './auto-backup-plan';
import { AutoBackupConfig, clearAutoBackupConfig, loadAutoBackupConfig, saveAutoBackupConfig, updateAutoBackupConfig } from './auto-backup-store';
import { deriveBackupKey, encryptBackupWithKey } from '../crypto/backup-crypto';
import { isNativeApp, saveTextFile } from '../native/platform';

/** Carpeta dins «Fitxers → Al meu iPhone → Mestral» a l'app d'iOS. */
const NATIVE_DIR = 'Copies de seguretat';

export type AutoBackupResult =
  | { status: 'DONE'; fileName: string }
  | { status: 'DISABLED' | 'NOT_YET' | 'UNCHANGED' }
  /** No hi ha cap classe: no es fa còpia (no volem que còpies buides vagin substituint les bones). */
  | { status: 'EMPTY' }
  /** La carpeta necessita tornar a donar permís (cal un clic del docent). */
  | { status: 'NEEDS_PERMISSION' }
  /** Mode DOWNLOAD: toca fer-ne una i cal un clic per descarregar-la. */
  | { status: 'NEEDS_DOWNLOAD' }
  | { status: 'ERROR'; message: string };

/** Quin mode pot fer servir aquest navegador o app. */
export function autoBackupSupport(): AutoBackupMode {
  if (isNativeApp()) return 'NATIVE';
  if (typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function') return 'FOLDER';
  return 'DOWNLOAD';
}

/** Obre el selector de carpetes (Chrome/Edge). Cal cridar-ho des d'un clic. Null si es cancel·la. */
export async function chooseBackupFolder(): Promise<{ folder: unknown; folderName: string } | null> {
  try {
    const handle = await (window as any).showDirectoryPicker({ id: 'mestral-copies', mode: 'readwrite', startIn: 'documents' });
    return { folder: handle, folderName: handle.name as string };
  } catch (err: any) {
    if (err?.name === 'AbortError') return null;
    throw new Error(
      err?.name === 'SecurityError' || err?.name === 'NotAllowedError'
        ? 'El navegador no deixa fer servir aquesta carpeta (per exemple, una carpeta del sistema). Tria\'n una altra, com ara Documents.'
        : err?.message ?? 'No s\'ha pogut obrir la carpeta.'
    );
  }
}

/** Activa les còpies automàtiques i en fa la primera. */
export async function enableAutoBackup(options: {
  mode: AutoBackupMode;
  password: string;
  frequency: AutoBackupFrequency;
  keep?: number;
  folder?: unknown;
  folderName?: string;
}): Promise<AutoBackupResult> {
  const backupKey = await deriveBackupKey(options.password);
  const config: AutoBackupConfig = {
    enabled: true,
    mode: options.mode,
    frequency: options.frequency,
    keep: options.keep ?? DEFAULT_KEEP,
    backupKey,
    folder: options.folder,
    folderName: options.folderName,
    createdAt: new Date().toISOString(),
  };
  await saveAutoBackupConfig(config);
  return runAutoBackup({ force: true, userGesture: true });
}

export async function disableAutoBackup(): Promise<void> {
  pendingDownload = null;
  await clearAutoBackupConfig();
}

/** Canvia la carpeta (la contrasenya i la clau es mantenen) i hi fa una còpia. */
export async function changeAutoBackupFolder(folder: unknown, folderName: string): Promise<AutoBackupResult> {
  await updateAutoBackupConfig({ folder, folderName, lastHash: undefined, lastError: undefined });
  return runAutoBackup({ force: true, userGesture: true });
}

export async function setAutoBackupFrequency(frequency: AutoBackupFrequency): Promise<void> {
  await updateAutoBackupConfig({ frequency });
}

export { loadAutoBackupConfig };

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

async function folderPermission(folder: any, userGesture: boolean): Promise<boolean> {
  if (!folder?.queryPermission) return false;
  const opts = { mode: 'readwrite' };
  if ((await folder.queryPermission(opts)) === 'granted') return true;
  if (!userGesture) return false;
  return (await folder.requestPermission(opts)) === 'granted';
}

async function writeToFolder(folder: any, fileName: string, content: string, keep: number): Promise<void> {
  const file = await folder.getFileHandle(fileName, { create: true });
  const writable = await file.createWritable();
  await writable.write(content);
  await writable.close();
  const names: string[] = [];
  for await (const name of folder.keys()) names.push(name);
  for (const old of filesToPrune(names, keep)) {
    await folder.removeEntry(old).catch(() => { /* ja no hi és o està bloquejat: es provarà la propera vegada */ });
  }
}

async function writeNative(fileName: string, content: string, keep: number): Promise<void> {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
  await Filesystem.mkdir({ path: NATIVE_DIR, directory: Directory.Documents, recursive: true }).catch(() => { /* ja existeix */ });
  await Filesystem.writeFile({ path: `${NATIVE_DIR}/${fileName}`, data: content, directory: Directory.Documents, encoding: Encoding.UTF8 });
  const { files } = await Filesystem.readdir({ path: NATIVE_DIR, directory: Directory.Documents });
  for (const old of filesToPrune(files.map(f => f.name), keep)) {
    await Filesystem.deleteFile({ path: `${NATIVE_DIR}/${old}`, directory: Directory.Documents }).catch(() => {});
  }
}

let running: Promise<AutoBackupResult> | null = null;

/**
 * Mode DOWNLOAD: la còpia ja preparada (llegida i xifrada) quan surt l'avís,
 * perquè el clic de «Descarregar» la desi a l'instant (els navegadors només
 * deixen descarregar just després d'un clic).
 */
let pendingDownload: { fileName: string; content: string; hash: string; at: string } | null = null;

/**
 * Fa la còpia si toca (o sempre, amb `force`). `userGesture`: la crida ve d'un
 * clic, i per tant es pot demanar permís de carpeta o descarregar un fitxer.
 *
 * Una revisió en segon pla que ja estigui en marxa es comparteix; però un clic
 * (o `force`) n'espera el final i en fa una de seva: si no, rebria la resposta
 * de la revisió («encara no toca») i el clic no faria res.
 */
export async function runAutoBackup(options: { force?: boolean; userGesture?: boolean } = {}): Promise<AutoBackupResult> {
  const wantsOwnRun = !!(options.force || options.userGesture);
  while (running) {
    if (!wantsOwnRun) return running;
    await running.catch(() => undefined);
  }
  const run = doRun(options).finally(() => {
    if (running === run) running = null;
  });
  running = run;
  return run;
}

async function doRun({ force = false, userGesture = false }: { force?: boolean; userGesture?: boolean }): Promise<AutoBackupResult> {
  const config = await loadAutoBackupConfig();
  if (!config?.enabled) return { status: 'DISABLED' };

  try {
    const now = new Date();

    // 1. Amb un clic, primer el que necessita el clic (el navegador només el
    //    considera «recent» uns segons; llegir i xifrar el quadern pot trigar)
    if (userGesture && config.mode === 'FOLDER' && !(await folderPermission(config.folder, true))) {
      return { status: 'NEEDS_PERMISSION' };
    }
    if (userGesture && config.mode === 'DOWNLOAD' && pendingDownload && !force) {
      const ready = pendingDownload;
      pendingDownload = null;
      await saveTextFile(ready.content, ready.fileName, 'application/json');
      await updateAutoBackupConfig({ lastBackupAt: ready.at, lastHash: ready.hash, lastFileName: ready.fileName, lastError: undefined });
      return { status: 'DONE', fileName: ready.fileName };
    }

    // 2. Barat: si encara no toca per temps, ni es llegeixen les dades
    if (!force && !timeDue(config, now)) return { status: 'NOT_YET' };

    const payload = await collectBackupPayload();
    if (!payload.data.groups.some(g => !g.isDeleted)) return { status: 'EMPTY' };
    const hash = await sha256(fingerprintSource(payload));
    if (!force && config.lastHash === hash) {
      await updateAutoBackupConfig({ lastCheckedAt: now.toISOString() });
      return { status: 'UNCHANGED' };
    }

    if (config.mode === 'FOLDER' && !userGesture && !(await folderPermission(config.folder, false))) {
      return { status: 'NEEDS_PERMISSION' };
    }

    const envelope = await encryptBackupWithKey(JSON.stringify(payload), config.backupKey);
    const content = JSON.stringify(envelope);
    const fileName = autoBackupFileName(now);

    if (config.mode === 'DOWNLOAD' && !userGesture) {
      pendingDownload = { fileName, content, hash, at: now.toISOString() };
      return { status: 'NEEDS_DOWNLOAD' };
    }
    if (config.mode === 'FOLDER') await writeToFolder(config.folder, fileName, content, config.keep);
    else if (config.mode === 'NATIVE') await writeNative(fileName, content, config.keep);
    else await saveTextFile(content, fileName, 'application/json');

    pendingDownload = null;
    await updateAutoBackupConfig({ lastBackupAt: now.toISOString(), lastHash: hash, lastFileName: fileName, lastError: undefined });
    return { status: 'DONE', fileName };
  } catch (err: any) {
    const message =
      err?.name === 'NotFoundError'
        ? 'La carpeta de les còpies ja no existeix (s\'ha mogut o esborrat). Tria\'n una altra a Configuració.'
        : err?.name === 'QuotaExceededError'
          ? 'No hi ha prou espai al disc per desar la còpia.'
          : err?.message ?? String(err);
    await updateAutoBackupConfig({ lastError: message }).catch(() => {});
    return { status: 'ERROR', message };
  }
}
