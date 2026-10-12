/**
 * src/services/backup/auto-backup-store.ts
 *
 * On es guarda la configuració de les còpies automàtiques en aquest navegador:
 * una base IndexedDB petita i separada de la del quadern (així no cal canviar
 * l'esquema de la principal i esborrar-la no toca les dades).
 *
 * Hi va el que no cap a localStorage: la clau de xifratge (CryptoKey no
 * exportable) i l'accés a la carpeta (FileSystemDirectoryHandle).
 */

import type { BackupKey } from '../crypto/backup-crypto';
import type { AutoBackupFrequency, AutoBackupMode } from './auto-backup-plan';

const DB_NAME = 'Mestral_AutoBackup';
const STORE = 'kv';
const CONFIG_KEY = 'config';

export interface AutoBackupConfig {
  enabled: boolean;
  mode: AutoBackupMode;
  frequency: AutoBackupFrequency;
  keep: number;
  backupKey: BackupKey;
  /** Només FOLDER: carpeta triada (es desa l'objecte, no un camí). */
  folder?: unknown;
  /** Nom de la carpeta, per mostrar-lo. */
  folderName?: string;
  lastBackupAt?: string;
  lastHash?: string;
  lastCheckedAt?: string;
  lastFileName?: string;
  lastError?: string;
  createdAt: string;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadAutoBackupConfig(): Promise<AutoBackupConfig | null> {
  try {
    return ((await run<AutoBackupConfig>('readonly', s => s.get(CONFIG_KEY))) as AutoBackupConfig | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveAutoBackupConfig(config: AutoBackupConfig): Promise<void> {
  await run('readwrite', s => s.put(config, CONFIG_KEY));
}

export async function updateAutoBackupConfig(patch: Partial<AutoBackupConfig>): Promise<AutoBackupConfig | null> {
  const current = await loadAutoBackupConfig();
  if (!current) return null;
  const next = { ...current, ...patch };
  await saveAutoBackupConfig(next);
  return next;
}

export async function clearAutoBackupConfig(): Promise<void> {
  try {
    await run('readwrite', s => s.delete(CONFIG_KEY));
  } catch { /* sense IndexedDB: res a esborrar */ }
}
