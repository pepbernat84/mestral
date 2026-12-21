/**
 * src/services/gdrive/sync-base.ts
 *
 * La «referència» de cada classe: com eren les seves dades la darrera vegada que
 * aquest dispositiu i el fitxer de Drive van quedar d'acord.
 *
 * PER QUÈ: sense això, la fusió només pot comparar dates. Amb la referència sap
 * QUI ha canviat cada cosa mirant el contingut (class-merge.ts, merge-entities.ts):
 *  - dos docents que canvien camps diferents del mateix alumne conserven tots dos canvis;
 *  - un ordinador amb l'hora mal posada ja no perd (ni imposa) els seus canvis;
 *  - la feina feta sense connexió, que abans es podia perdre en silenci quan un
 *    altre dispositiu havia tocat el mateix element més tard, ara es fusiona o
 *    queda al registre de conflictes.
 *
 * És una dada auxiliar: si no hi és (dispositiu nou, navegador que no deixa desar),
 * la sincronització funciona com abans, només amb les dates. Viu en una base de
 * dades a part perquè una fallada aquí no pugui tocar les dades del quadern.
 * No surt mai del dispositiu.
 */

import type { ClassState } from './class-merge';
import { eraseFromClass } from '../safety/erase-student';

export const SYNC_BASE_DB_NAME = 'Mestral_SyncBase';
const STORE = 'bases';

export interface SyncBase {
  groupId: string;
  /**
   * El `lastSyncedAt` de la classe quan es va desar la referència. Només es fa
   * servir si coincideix amb el de la classe: així una referència que no és
   * d'aquesta mateixa sincronització (còpia restaurada, dades netejades) no compta.
   */
  stamp: string;
  state: ClassState;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Sense IndexedDB'));
      return;
    }
    const req = indexedDB.open(SYNC_BASE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'groupId' });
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

/** La referència de la classe, si n'hi ha i és de la sincronització `stamp`. Mai llança. */
export async function loadSyncBase(groupId: string, stamp: string | undefined): Promise<ClassState | null> {
  try {
    const db = await openDb();
    const record = await new Promise<SyncBase | undefined>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(groupId);
      req.onsuccess = () => resolve(req.result as SyncBase | undefined);
      req.onerror = () => reject(req.error);
    });
    return record && record.stamp === (stamp ?? '') ? record.state : null;
  } catch {
    return null;
  }
}

/** Desa la referència. Mai llança (si falla, la propera fusió es farà només amb les dates). */
export async function saveSyncBase(groupId: string, stamp: string | undefined, state: ClassState): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ groupId, stamp: stamp ?? '', state } satisfies SyncBase);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('Transacció avortada'));
    });
  } catch (err) {
    console.warn('[SyncBase] No s\'ha pogut desar la referència de la classe:', (err as Error)?.message);
  }
}

/** Alumnes esborrats definitivament: fora també de la referència. */
export async function eraseFromSyncBase(groupId: string, ids: ReadonlySet<string>): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.get(groupId);
    req.onsuccess = () => {
      const record = req.result as SyncBase | undefined;
      if (record) store.put({ ...record, state: eraseFromClass(record.state, ids) });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transacció avortada'));
  });
}

/**
 * La referència que queda després d'una sincronització (lògica pura).
 *
 * @param agreed  l'estat en què local i Drive coincideixen (el que s'ha pujat, o el
 *                que s'ha llegit de Drive si la pujada ha fallat)
 * @param previous la referència anterior
 * @param keptIds elements que el docent ha canviat MENTRE durava la sincronització:
 *                en local no són els d'`agreed` sinó una versió que ve de la
 *                referència anterior, i és aquella la que cal conservar per a ells
 *                (si no, la propera fusió desfaria els canvis que venien de Drive)
 */
export function nextSyncBase(agreed: ClassState, previous: ClassState | null, keptIds: ReadonlySet<string>): ClassState {
  if (keptIds.size === 0) return agreed;
  const carry = <T extends { id: string }>(now: T[], before: T[] | undefined): T[] => {
    const old = new Map((before ?? []).map(x => [x.id, x]));
    const out: T[] = [];
    for (const item of now) {
      if (!keptIds.has(item.id)) out.push(item);
      else if (old.has(item.id)) out.push(old.get(item.id)!);
      // (sense versió anterior: es deixa fora, i la propera fusió ho tractarà com a conflicte anotat)
    }
    return out;
  };
  return {
    group: keptIds.has(agreed.group.id) && previous ? previous.group : agreed.group,
    students: carry(agreed.students, previous?.students),
    activities: carry(agreed.activities, previous?.activities),
    grades: carry(agreed.grades, previous?.grades),
  };
}
