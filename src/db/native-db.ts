import React from 'react';
/**
 * src/db/native-db.ts
 * Zero-dependency native IndexedDB database wrapper with reactive custom event subscriptions and Rubric Templates store
 */

import { useState, useEffect } from 'react';
import { Grade } from '../types/models';

const DB_NAME = 'NotesCatilena_NativeDB';
const DB_VERSION = 2; // Incremented for rubric_templates store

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

  private notifyChange(storeName: string) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mestral-db-change', { detail: { store: storeName } }));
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
        this.notifyChange('grades');
        resolve(built!);
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('Transacció de desat avortada'));
    });
  }

  public async put<T extends { id: string }>(storeName: string, item: T): Promise<string> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(item);
      req.onsuccess = () => {
        this.notifyChange(storeName);
        resolve(item.id);
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async save<T extends { id: string }>(storeName: string, item: T): Promise<string> {
    return this.put(storeName, item);
  }

  public async bulkPut<T extends { id: string }>(storeName: string, items: T[]): Promise<void> {
    if (!items || items.length === 0) return;
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      items.forEach(item => store.put(item));
      tx.oncomplete = () => {
        this.notifyChange(storeName);
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  public async delete(storeName: string, id: string): Promise<void> {
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.delete(id);
      req.onsuccess = () => {
        this.notifyChange(storeName);
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async clearAllStores(): Promise<void> {
    const db = await this.getDb();
    const storeNames = ['groups', 'students', 'activities', 'grades', 'rubric_templates'];
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      storeNames.forEach(name => {
        if (db.objectStoreNames.contains(name)) {
          tx.objectStore(name).clear();
        }
      });
      tx.oncomplete = () => {
        storeNames.forEach(s => this.notifyChange(s));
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
  sessionStorage.clear();
  try { localStorage.clear(); } catch { /* noop */ }
}
