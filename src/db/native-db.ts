import React from 'react';
/**
 * src/db/native-db.ts
 * Zero-dependency native IndexedDB database wrapper with reactive custom event subscriptions and Rubric Templates store
 */

import { useState, useEffect } from 'react';
import { Grade } from '../types/models';
import { stableStringify } from '../services/gdrive/stable-json';

/** Qui fa una escriptura: el docent (cal pujar-la a Drive) o la sincronització. */
export type WriteOrigin = 'user' | 'sync';
export interface WriteOptions {
  origin?: WriteOrigin;
}

/** Escriptures de la mateixa sincronització: no s'han de tornar a pujar a Drive. */
export const SYNC_WRITE: WriteOptions = { origin: 'sync' };

/** Detall de l'esdeveniment 'mestral-db-change'. */
export interface DbChangeDetail {
  store: string;
  /** Classes afectades (buit si no se sap o no en són de cap). */
  groupIds: string[];
  origin: WriteOrigin;
}

const GROUP_SCOPED_STORES = new Set(['students', 'activities', 'grades']);

/** Classes a què pertanyen uns registres d'un magatzem. */
export function groupIdsOf(storeName: string, items: unknown[]): string[] {
  const ids = new Set<string>();
  for (const item of items as Array<{ id?: unknown; groupId?: unknown }>) {
    if (!item) continue;
    const id = storeName === 'groups' ? item.id : GROUP_SCOPED_STORES.has(storeName) ? item.groupId : undefined;
    if (typeof id === 'string' && id) ids.add(id);
  }
  return [...ids];
}

const DB_NAME = 'NotesCatilena_NativeDB';
const DB_VERSION = 3; // 2: rubric_templates · 3: comment_phrases

export class NativeIndexedDB {
  private db: IDBDatabase | null = null;
  private dbPromise: Promise<IDBDatabase> | null = null;

  public async getDb(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // 1. Groups Store
        if (!db.objectStoreNames.contains('groups')) {
          db.createObjectStore('groups', { keyPath: 'id' });
        }

        // 2. Students Store
        if (!db.objectStoreNames.contains('students')) {
          const studentStore = db.createObjectStore('students', { keyPath: 'id' });
          studentStore.createIndex('groupId', 'groupId', { unique: false });
          studentStore.createIndex('gestibId', 'gestibId', { unique: false });
        }

        // 3. Activities Store
        if (!db.objectStoreNames.contains('activities')) {
          const activityStore = db.createObjectStore('activities', { keyPath: 'id' });
          activityStore.createIndex('groupId', 'groupId', { unique: false });
        }

        // 4. Grades Store
        if (!db.objectStoreNames.contains('grades')) {
          const gradeStore = db.createObjectStore('grades', { keyPath: 'id' });
          gradeStore.createIndex('groupId', 'groupId', { unique: false });
          gradeStore.createIndex('studentId', 'studentId', { unique: false });
          gradeStore.createIndex('activityId', 'activityId', { unique: false });
          gradeStore.createIndex('student_activity', ['studentId', 'activityId'], { unique: true });
        }

        // 5. Rubric Templates Store (New)
        if (!db.objectStoreNames.contains('rubric_templates')) {
          const templateStore = db.createObjectStore('rubric_templates', { keyPath: 'id' });
          templateStore.createIndex('category', 'category', { unique: false });
        }

        // 6. Banc de frases per als comentaris del butlletí
        if (!db.objectStoreNames.contains('comment_phrases')) {
          db.createObjectStore('comment_phrases', { keyPath: 'id' });
        }
      };

      request.onsuccess = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        // Si una altra pestanya (amb una versió nova de Mestral) vol migrar
        // l'esquema, aquesta connexió oberta la bloquejaria per sempre.
        db.onversionchange = () => {
          db.close();
          this.db = null;
          this.dbPromise = null;
        };
        this.db = db;
        resolve(db);
      };

      request.onblocked = () => {
        console.warn('[NativeDB] Una altra pestanya de Mestral bloqueja la migració de la base de dades. Tanca-la.');
      };

      request.onerror = (event) => {
        reject((event.target as IDBOpenDBRequest).error);
      };
    });

    return this.dbPromise;
  }

  /**
   * Avisa que hi ha hagut un canvi. A més del magatzem, diu de quines classes
   * és (per saber què cal pujar a Drive) i qui l'ha fet: `origin: 'sync'` són
   * les escriptures de la mateixa sincronització, que no s'han de tornar a pujar.
   */
  private notifyChange(storeName: string, items: unknown[] = [], origin: WriteOrigin = 'user') {
    if (typeof window !== 'undefined') {
      const detail: DbChangeDetail = { store: storeName, groupIds: groupIdsOf(storeName, items), origin };
      window.dispatchEvent(new CustomEvent('mestral-db-change', { detail }));
      // (abans també es disparava l'esdeveniment llegat 'notes-catilena-db-change':
      //  cada consulta viva l'escoltava dues vegades i feia el doble de lectures per tecla)
    }
  }

  public async get<T>(storeName: string, id: string): Promise<T | undefined> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });
  }

  public async getAll<T>(storeName: string): Promise<T[]> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  }

  public async queryByIndex<T>(storeName: string, indexName: string, queryValue: IDBValidKey | IDBKeyRange): Promise<T[]> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const index = store.index(indexName);
      const req = index.getAll(queryValue);
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  }

  public async getGradeByStudentAndActivity(studentId: string, activityId: string): Promise<Grade | undefined> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('grades', 'readonly');
      const store = tx.objectStore('grades');
      const index = store.index('student_activity');
      const req = index.get([studentId, activityId]);
      req.onsuccess = () => resolve(req.result as Grade | undefined);
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Cerca la nota d'un alumne per a una activitat i l'escriu DINS LA MATEIXA
   * transacció.
   *
   * Fer-ho en dues transaccions separades (llegir, després escriure) permetia que
   * dues desades ràpides sobre la mateixa cel·la veiessin totes dues "no existeix"
   * i creessin dos registres amb ids diferents per al mateix parell
   * alumne+activitat. El segon xocava amb l'índex únic `student_activity` i la
   * nota es perdia. IndexedDB serialitza les transaccions sobre un mateix magatzem,
   * així que aquí això ja no pot passar.
   */
  public async upsertGrade(
    studentId: string,
    activityId: string,
    build: (existing: Grade | undefined) => Grade
  ): Promise<Grade> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('grades', 'readwrite');
      const store = tx.objectStore('grades');
      const lookup = store.index('student_activity').get([studentId, activityId]);

      let built: Grade | undefined;

      lookup.onsuccess = () => {
        try {
          built = build(lookup.result as Grade | undefined);
        } catch (err) {
          reject(err);
          tx.abort();
          return;
        }
        store.put(built);
      };
      lookup.onerror = () => reject(lookup.error);

      tx.oncomplete = () => {
        this.notifyChange('grades', built ? [built] : []);
        resolve(built!);
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('Transacció de desat avortada'));
    });
  }

  public async put<T extends { id: string }>(storeName: string, item: T, options: WriteOptions = {}): Promise<string> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(item);
      req.onsuccess = () => {
        this.notifyChange(storeName, [item], options.origin);
        resolve(item.id);
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async save<T extends { id: string }>(storeName: string, item: T): Promise<string> {
    return this.put(storeName, item);
  }

  public async bulkPut<T extends { id: string }>(storeName: string, items: T[], options: WriteOptions = {}): Promise<void> {
    if (!items || items.length === 0) return;
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      items.forEach(item => store.put(item));
      tx.oncomplete = () => {
        this.notifyChange(storeName, items, options.origin);
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  /**
   * Escriu el resultat d'una sincronització sense trepitjar el que el docent
   * hagi canviat mentrestant.
   *
   * La sincronització llegeix les dades locals, va a Drive (uns segons) i
   * després escriu la fusió. Abans ho escrivia tot: una nota posada durant
   * aquells segons tornava al valor d'abans. Ara, dins una sola transacció,
   * cada registre només s'escriu si continua com quan es va llegir
   * (`baseline`: id → updatedAt en aquell moment). Els que han canviat es
   * deixen com estan i es retornen: la propera sincronització els pujarà, i
   * com que són més recents, guanyaran.
   */
  public async bulkPutIfUnchanged<T extends { id: string; updatedAt?: string }>(
    storeName: string,
    items: T[],
    baseline: Map<string, string | undefined>,
    options: WriteOptions = {}
  ): Promise<string[]> {
    if (!items || items.length === 0) return [];
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const kept: string[] = [];
      const written: T[] = [];
      for (const item of items) {
        const req = store.get(item.id);
        req.onsuccess = () => {
          const current = req.result as T | undefined;
          if (current) {
            const changedMeanwhile = !baseline.has(item.id) || baseline.get(item.id) !== current.updatedAt;
            if (changedMeanwhile) {
              kept.push(item.id);
              return;
            }
            // (sense comptar l'ordre de les claus: les dades validades el canvien)
            if (stableStringify(current) === stableStringify(item)) return; // res a canviar
          }
          store.put(item);
          written.push(item);
        };
      }
      tx.oncomplete = () => {
        if (written.length > 0) this.notifyChange(storeName, written, options.origin);
        resolve(kept);
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('Transacció avortada'));
    });
  }

  public async delete(storeName: string, id: string, options: WriteOptions = {}): Promise<void> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.delete(id);
      req.onsuccess = () => {
        // (no se sap de quina classe era: un esborrat real no es puja; les
        //  classes fan servir isDeleted, que és una escriptura normal)
        this.notifyChange(storeName, [], options.origin);
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async clearAllStores(): Promise<void> {
    const db = await this.getDb();
    const storeNames = ['groups', 'students', 'activities', 'grades', 'rubric_templates', 'comment_phrases'];
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      storeNames.forEach(name => {
        if (db.objectStoreNames.contains(name)) {
          tx.objectStore(name).clear();
        }
      });
      tx.oncomplete = () => {
        storeNames.forEach(s => this.notifyChange(s, [], 'sync'));
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  }
}

export const nativeDb = new NativeIndexedDB();

/**
 * React hook to reactively subscribe to IndexedDB queries.
 *
 * SECURITY / CORRECTNESS FIX:
 *  - Monotonically-increasing generation counter discards stale results when
 *    deps change faster than the async query resolves (race condition fix).
 *  - Errors dispatch a 'mestral-db-error' event so the global
 *    ToastProvider surfaces them to the teacher instead of silent console.error.
 */
export function useNativeLiveQuery<T>(
  queryFn: () => Promise<T>,
  deps: React.DependencyList = []
): T | undefined {
  const [data, setData] = useState<T | undefined>(undefined);
  const generationRef = React.useRef(0);

  useEffect(() => {
    let isMounted = true;
    const myGeneration = ++generationRef.current;

    const executeQuery = async () => {
      try {
        const result = await queryFn();
        if (isMounted && myGeneration === generationRef.current) {
          setData(result);
        }
      } catch (err: any) {
        if (isMounted && myGeneration === generationRef.current) {
          window.dispatchEvent(
            new CustomEvent('mestral-db-error', {
              detail: { message: err?.message ?? 'Error de base de dades local (IndexedDB)' },
            })
          );
        }
      }
    };

    executeQuery();

    const handleDbChange = () => { executeQuery(); };

    window.addEventListener('mestral-db-change', handleDbChange);
    return () => {
      isMounted = false;
      window.removeEventListener('mestral-db-change', handleDbChange);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return data;
}

/**
 * Security: Wipe all local school data.
 * Buida localStorage (testimoni de Google, preferències), sessionStorage i IndexedDB.
 */
export async function purgeAllLocalData(): Promise<void> {
  await nativeDb.clearAllStores();
  // Les còpies automàtiques de les classes (services/safety/class-snapshots.ts)
  await new Promise<void>(resolve => {
    try {
      const req = indexedDB.deleteDatabase('Mestral_Copies');
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
  // La referència de la darrera sincronització de cada classe (services/gdrive/sync-base.ts)
  await new Promise<void>(resolve => {
    try {
      const req = indexedDB.deleteDatabase('Mestral_SyncBase');
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
  sessionStorage.clear();
  try { localStorage.clear(); } catch { /* noop */ }
}
