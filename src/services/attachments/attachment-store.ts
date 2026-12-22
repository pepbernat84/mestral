/**
 * src/services/attachments/attachment-store.ts
 *
 * El contingut dels adjunts en aquest navegador. Base de dades a part: una foto
 * no ha d'alentir la lectura de les notes ni entrar a les còpies de la classe.
 */

import type { StoredFile } from './attachments';

export const ATTACHMENTS_DB_NAME = 'Mestral_Adjunts';
const STORE = 'files';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('Sense IndexedDB')); return; }
    const req = indexedDB.open(ATTACHMENTS_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: 'id' }).createIndex('groupId', 'groupId', { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('No s\'ha pogut desar el fitxer'));
  });
}

export const getFile = (id: string) => run<StoredFile | undefined>('readonly', s => s.get(id));
export const putFile = (file: StoredFile) => run('readwrite', s => s.put(file));
export const removeFile = (id: string) => run('readwrite', s => s.delete(id));
export const filesOfGroup = (groupId: string) => run<StoredFile[]>('readonly', s => s.index('groupId').getAll(groupId));
export const allFiles = () => run<StoredFile[]>('readonly', s => s.getAll());

/** Canvia un fitxer si encara hi és (llegir i escriure en una sola transacció). */
export async function patchFile(id: string, change: Partial<StoredFile>): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.get(id);
    req.onsuccess = () => { if (req.result) store.put({ ...req.result, ...change }); };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('No s\'ha pogut desar el fitxer'));
  });
}
