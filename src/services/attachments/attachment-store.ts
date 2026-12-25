/**
 * src/services/attachments/attachment-store.ts
 *
 * El contingut dels adjunts en aquest navegador. Base de dades a part: una foto
 * no ha d'alentir la lectura de les notes ni entrar a les còpies de la classe.
 */

import type { StoredFile } from './attachments';
import { DbConnection } from '../../db/open-db';

export const ATTACHMENTS_DB_NAME = 'Mestral_Adjunts';
const STORE = 'files';

const connection = new DbConnection(ATTACHMENTS_DB_NAME, 1, db => {
  if (!db.objectStoreNames.contains(STORE)) {
    db.createObjectStore(STORE, { keyPath: 'id' }).createIndex('groupId', 'groupId', { unique: false });
  }
});

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return connection.run(STORE, mode, tx => {
    const req = work(tx.objectStore(STORE));
    return () => req.result;
  });
}

export const getFile = (id: string) => run<StoredFile | undefined>('readonly', s => s.get(id));
export const putFile = (file: StoredFile) => run('readwrite', s => s.put(file));
export const removeFile = (id: string) => run('readwrite', s => s.delete(id));

/** La fitxa d'un adjunt, sense el contingut. */
export type FileInfo = Omit<StoredFile, 'data'> & { hasData: boolean };

/**
 * Les fitxes dels adjunts (d'una classe o de totes), llegides d'una en una. Abans es
 * carregaven tots els fitxers de cop —i a cada sincronització—: amb unes quantes fotos,
 * centenars de MB a la memòria d'un mòbil només per saber si calia pujar-ne cap.
 */
export function fileInfos(groupId?: string): Promise<FileInfo[]> {
  return connection.run(STORE, 'readonly', (tx, guard) => {
    const store = tx.objectStore(STORE);
    const out: FileInfo[] = [];
    const req = groupId === undefined ? store.openCursor() : store.index('groupId').openCursor(groupId);
    req.onsuccess = guard(() => {
      const cursor = req.result;
      if (!cursor) return;
      const { data, ...info } = cursor.value as StoredFile;
      out.push({ ...info, hasData: !!data });
      cursor.continue();
    });
    return () => out;
  });
}

/** Canvia un fitxer si encara hi és (llegir i escriure en una sola transacció). */
export function patchFile(id: string, change: Partial<StoredFile>): Promise<void> {
  return connection.run(STORE, 'readwrite', (tx, guard) => {
    const store = tx.objectStore(STORE);
    const req = store.get(id);
    req.onsuccess = guard(() => { if (req.result) store.put({ ...req.result, ...change }); });
    return () => undefined;
  });
}
