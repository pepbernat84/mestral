import React from 'react';
/**
 * src/db/native-db.ts
 * Zero-dependency native IndexedDB database wrapper with reactive custom event subscriptions and Rubric Templates store
 */

import { replaceEqualDeep } from './replace-equal-deep';
import { useState, useEffect } from 'react';
import { Grade } from '../types/models';
import { stableStringify } from '../services/gdrive/stable-json';
import { DbConnection, TransactionBody } from './open-db';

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

/**
 * Canal entre pestanyes. Amb Mestral obert en dues pestanyes, la segona no
 * s'assabentava del que es desava a la primera: continuava mostrant les dades
 * velles i, en desar-hi un canvi, tornava a escriure l'element sencer tal com
 * ella el tenia (esborrant el que s'havia fet a l'altra). Ara cada canvi
 * s'anuncia i totes les pestanyes tornen a llegir.
 */
const CHANNEL_NAME = 'mestral-db-v1';
let channel: BroadcastChannel | null | undefined;

function dbChannel(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  channel = null;
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return channel;
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent) => {
      const data = event.data as Partial<DbChangeDetail> | undefined;
      if (!data || typeof data.store !== 'string') return;
      // `origin: 'sync'`: aquesta pestanya no l'ha de marcar per pujar (ja ho ha fet la que l'ha desat)
      const detail: DbChangeDetail = { store: data.store, groupIds: Array.isArray(data.groupIds) ? data.groupIds : [], origin: 'sync' };
      window.dispatchEvent(new CustomEvent('mestral-db-change', { detail }));
    };
  } catch {
    channel = null;
  }
  return channel;
}

/** Avisa d'un canvi a la base de dades: a aquesta pestanya i a les altres. */
export function announceDbChange(detail: DbChangeDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('mestral-db-change', { detail }));
  try { dbChannel()?.postMessage(detail); } catch { /* canal tancat: les altres pestanyes ho veuran en recarregar */ }
}

/** Comença a escoltar els canvis de les altres pestanyes (en arrencar l'app). */
export function listenToOtherTabs(): void {
  dbChannel();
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

const timeOf = (x: unknown): number => {
  const raw = (x as { updatedAt?: unknown } | undefined)?.updatedAt;
  const t = typeof raw === 'string' ? Date.parse(raw) : NaN;
  return Number.isFinite(t) ? t : NaN;
};
const withoutStamp = (x: object) => {
  const { updatedAt, ...rest } = x as Record<string, unknown>;
  return stableStringify(rest);
};

/**
 * La data de modificació d'un canvi del docent no pot ser anterior a la de la
 * versió que substitueix (lògica pura).
 *
 * La sincronització desfà els empats per aquesta data. Si aquest ordinador té
 * l'hora endarrerida, o la versió que hi ha ve d'un ordinador amb l'hora
 * avançada, un canvi fet «ara» duria una data MÉS ANTIGA que el que substitueix
 * i podria perdre contra la versió vella a Drive. Amb això, un canvi sempre és
 * posterior a allò que canvia, sigui quina sigui l'hora de cada ordinador.
 */
export function monotonicStamp<T extends object>(incoming: T, existing: unknown): T {
  const before = timeOf(existing);
  if (!Number.isFinite(before)) return incoming;
  const after = timeOf(incoming);
  if (!Number.isFinite(after) || after > before) return incoming;
  // Mateix contingut: es conserva la data que ja hi havia (no es fa recular)
  if (withoutStamp(incoming) === withoutStamp(existing as object)) {
    return { ...incoming, updatedAt: (existing as { updatedAt: string }).updatedAt };
  }
  return { ...incoming, updatedAt: new Date(before + 1).toISOString() };
}

const DB_NAME = 'NotesCatilena_NativeDB';
const DB_VERSION = 3; // 2: rubric_templates · 3: comment_phrases

function upgradeSchema(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains('groups')) {
    db.createObjectStore('groups', { keyPath: 'id' });
  }
  if (!db.objectStoreNames.contains('students')) {
    const studentStore = db.createObjectStore('students', { keyPath: 'id' });
    studentStore.createIndex('groupId', 'groupId', { unique: false });
    studentStore.createIndex('gestibId', 'gestibId', { unique: false });
  }
  if (!db.objectStoreNames.contains('activities')) {
    const activityStore = db.createObjectStore('activities', { keyPath: 'id' });
    activityStore.createIndex('groupId', 'groupId', { unique: false });
  }
  if (!db.objectStoreNames.contains('grades')) {
    const gradeStore = db.createObjectStore('grades', { keyPath: 'id' });
    gradeStore.createIndex('groupId', 'groupId', { unique: false });
    gradeStore.createIndex('studentId', 'studentId', { unique: false });
    gradeStore.createIndex('activityId', 'activityId', { unique: false });
    gradeStore.createIndex('student_activity', ['studentId', 'activityId'], { unique: true });
  }
  if (!db.objectStoreNames.contains('rubric_templates')) {
    const templateStore = db.createObjectStore('rubric_templates', { keyPath: 'id' });
    templateStore.createIndex('category', 'category', { unique: false });
  }
  // Banc de frases per als comentaris del butlletí
  if (!db.objectStoreNames.contains('comment_phrases')) {
    db.createObjectStore('comment_phrases', { keyPath: 'id' });
  }
}

/** El registre que s'anava a canviar ja no hi és. */
export class RecordGoneError extends Error {
  constructor() {
    super('Ja no hi és: potser s\'ha esborrat des d\'una altra pestanya o un altre dispositiu.');
    this.name = 'RecordGoneError';
  }
}

export class NativeIndexedDB {
  private readonly connection = new DbConnection(DB_NAME, DB_VERSION, upgradeSchema);

  public getDb(): Promise<IDBDatabase> {
    return this.connection.open();
  }

  /** Diverses escriptures en una sola transacció (vegeu DbConnection.run: si la connexió s'ha perdut, es repeteix). */
  public transaction<R>(stores: string | string[], mode: IDBTransactionMode, body: TransactionBody<R>): Promise<R> {
    return this.connection.run(stores, mode, body);
  }

  /**
   * Avisa que hi ha hagut un canvi. A més del magatzem, diu de quines classes
   * és (per saber què cal pujar a Drive) i qui l'ha fet: `origin: 'sync'` són
   * les escriptures de la mateixa sincronització, que no s'han de tornar a pujar.
   */
  private notifyChange(storeName: string, items: unknown[] = [], origin: WriteOrigin = 'user') {
    if (typeof window !== 'undefined') {
      announceDbChange({ store: storeName, groupIds: groupIdsOf(storeName, items), origin });
      // (abans també es disparava l'esdeveniment llegat 'notes-catilena-db-change':
      //  cada consulta viva l'escoltava dues vegades i feia el doble de lectures per tecla)
    }
  }

  private read<T>(storeName: string, query: (store: IDBObjectStore) => IDBRequest): Promise<T> {
    return this.connection.run(storeName, 'readonly', tx => {
      const req = query(tx.objectStore(storeName));
      return () => req.result as T;
    });
  }

  public get<T>(storeName: string, id: string): Promise<T | undefined> {
    return this.read<T | undefined>(storeName, s => s.get(id));
  }

  public async getAll<T>(storeName: string): Promise<T[]> {
    return (await this.read<T[]>(storeName, s => s.getAll())) || [];
  }

  public async queryByIndex<T>(storeName: string, indexName: string, queryValue: IDBValidKey | IDBKeyRange): Promise<T[]> {
    return (await this.read<T[]>(storeName, s => s.index(indexName).getAll(queryValue))) || [];
  }

  public getGradeByStudentAndActivity(studentId: string, activityId: string): Promise<Grade | undefined> {
    return this.read<Grade | undefined>('grades', s => s.index('student_activity').get([studentId, activityId]));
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
    const built = await this.connection.run('grades', 'readwrite', (tx, guard) => {
      const store = tx.objectStore('grades');
      const lookup = store.index('student_activity').get([studentId, activityId]);
      let grade: Grade;
      lookup.onsuccess = guard(() => {
        grade = monotonicStamp(build(lookup.result as Grade | undefined), lookup.result);
        store.put(grade);
      });
      return () => grade;
    });
    this.notifyChange('grades', [built]);
    return built;
  }

  /**
   * Canvia un registre a partir de com és ARA a la base de dades, llegint i escrivint
   * dins la mateixa transacció. És la manera de desar un canvi del docent a una classe,
   * un alumne o una activitat.
   *
   * PER QUÈ: les pantalles escrivien l'element sencer tal com el tenien en obrir-se. Si
   * mentrestant n'havia canviat un altre camp (el co-tutor, una altra pestanya, la
   * sincronització), aquell canvi s'esborrava sense avisar.
   *
   * `change` rep la versió d'ara i torna la nova (o null per no tocar res). Si no canvia
   * res, no s'escriu ni es torna a pujar a Drive. `updatedAt` es posa sol (menys si és la
   * sincronització qui escriu: no és cap canvi del docent).
   */
  public async update<T extends { id: string }>(
    storeName: string,
    id: string,
    change: (current: T) => T | null,
    options: WriteOptions = {}
  ): Promise<T> {
    const { stored, written } = await this.connection.run(storeName, 'readwrite', (tx, guard) => {
      const store = tx.objectStore(storeName);
      const lookup = store.get(id);
      let out: { stored: T; written: boolean };
      lookup.onsuccess = guard(() => {
        const current = lookup.result as T | undefined;
        if (!current) throw new RecordGoneError();
        const next = change(current);
        if (!next || withoutStamp(next) === withoutStamp(current)) { out = { stored: current, written: false }; return; }
        out = { stored: options.origin === 'sync' ? next : monotonicStamp({ ...next, updatedAt: new Date().toISOString() }, current), written: true };
        store.put(out.stored);
      });
      return () => out;
    });
    if (written) this.notifyChange(storeName, [stored], options.origin);
    return stored;
  }

  /**
   * Desa un registre. La promesa es resol quan la transacció s'ha completat
   * (abans, quan la petició tenia èxit: si després la transacció s'avortava
   * —disc ple, pestanya que es tanca—, l'app ja havia dit «desat»).
   *
   * Per a un registre que ja existeix, millor `update`: aquest escriu l'element sencer.
   */
  public async put<T extends { id: string }>(storeName: string, item: T, options: WriteOptions = {}): Promise<string> {
    const stored = await this.connection.run(storeName, 'readwrite', (tx, guard) => {
      const store = tx.objectStore(storeName);
      let kept: T = item;
      if (options.origin === 'sync') {
        store.put(item);
      } else {
        const lookup = store.get(item.id);
        lookup.onsuccess = guard(() => {
          kept = monotonicStamp(item, lookup.result);
          store.put(kept);
        });
      }
      return () => kept;
    });
    this.notifyChange(storeName, [stored], options.origin);
    return item.id;
  }

  public async save<T extends { id: string }>(storeName: string, item: T): Promise<string> {
    return this.put(storeName, item);
  }

  public async bulkPut<T extends { id: string }>(storeName: string, items: T[], options: WriteOptions = {}): Promise<void> {
    if (!items || items.length === 0) return;
    await this.connection.run(storeName, 'readwrite', (tx, guard) => {
      const store = tx.objectStore(storeName);
      if (options.origin === 'sync') {
        items.forEach(item => store.put(item));
      } else {
        for (const item of items) {
          const lookup = store.get(item.id);
          lookup.onsuccess = guard(() => { store.put(monotonicStamp(item, lookup.result)); });
        }
      }
      return () => undefined;
    });
    this.notifyChange(storeName, items, options.origin);
  }

  /**
   * Com `update`, per a diversos registres en una sola transacció (o es desen tots o
   * cap). Els que ja no hi són se salten. Retorna quants n'ha canviat.
   */
  public async updateMany<T extends { id: string }>(
    storeName: string,
    ids: string[],
    change: (current: T) => T | null
  ): Promise<number> {
    if (ids.length === 0) return 0;
    const written = await this.connection.run(storeName, 'readwrite', (tx, guard) => {
      const store = tx.objectStore(storeName);
      const out: T[] = [];
      const now = new Date().toISOString();
      for (const id of ids) {
        const lookup = store.get(id);
        lookup.onsuccess = guard(() => {
          const current = lookup.result as T | undefined;
          const next = current ? change(current) : null;
          if (!current || !next || withoutStamp(next) === withoutStamp(current)) return;
          const stored = monotonicStamp({ ...next, updatedAt: now }, current);
          store.put(stored);
          out.push(stored);
        });
      }
      return () => out;
    });
    if (written.length > 0) this.notifyChange(storeName, written);
    return written.length;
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
   * com que són més recents, guanyaran. Un que hi era i ja no hi és (s'han
   * esborrat les dades des d'una altra pestanya) tampoc es torna a escriure.
   */
  public async bulkPutIfUnchanged<T extends { id: string; updatedAt?: string }>(
    storeName: string,
    items: T[],
    baseline: Map<string, string | undefined>,
    options: WriteOptions = {}
  ): Promise<string[]> {
    if (!items || items.length === 0) return [];
    const { kept, written } = await this.connection.run(storeName, 'readwrite', (tx, guard) => {
      const store = tx.objectStore(storeName);
      const out = { kept: [] as string[], written: [] as T[] };
      for (const item of items) {
        const req = store.get(item.id);
        req.onsuccess = guard(() => {
          const current = req.result as T | undefined;
          if (current) {
            const changedMeanwhile = !baseline.has(item.id) || baseline.get(item.id) !== current.updatedAt;
            if (changedMeanwhile) {
              out.kept.push(item.id);
              return;
            }
            // (sense comptar l'ordre de les claus: les dades validades el canvien)
            if (stableStringify(current) === stableStringify(item)) return; // res a canviar
          } else if (baseline.has(item.id)) {
            out.kept.push(item.id);
            return;
          }
          store.put(item);
          out.written.push(item);
        });
      }
      return () => out;
    });
    if (written.length > 0) this.notifyChange(storeName, written, options.origin);
    return kept;
  }

  public async delete(storeName: string, id: string, options: WriteOptions = {}): Promise<void> {
    await this.connection.run(storeName, 'readwrite', tx => {
      tx.objectStore(storeName).delete(id);
      return () => undefined;
    });
    // (no se sap de quina classe era: un esborrat real no es puja; les
    //  classes fan servir isDeleted, que és una escriptura normal)
    this.notifyChange(storeName, [], options.origin);
  }

  public async clearAllStores(): Promise<void> {
    const storeNames = ['groups', 'students', 'activities', 'grades', 'rubric_templates', 'comment_phrases'];
    await this.connection.run(storeNames, 'readwrite', tx => {
      storeNames.forEach(name => tx.objectStore(name).clear());
      return () => undefined;
    });
    storeNames.forEach(s => this.notifyChange(s, [], 'sync'));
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
          // Els objectes que no han canviat es reaprofiten (vegeu replace-equal-deep.ts)
          setData(prev => replaceEqualDeep(prev, result));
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
  const others = [
    'Mestral_Copies', // còpies automàtiques de les classes (services/safety/class-snapshots.ts)
    'Mestral_SyncBase', // referència de la darrera sincronització (services/gdrive/sync-base.ts)
    'Mestral_Adjunts', // fotos i PDF adjunts (services/attachments/attachment-store.ts)
    'Mestral_AutoBackup', // clau i carpeta de les còpies a fitxer (services/backup/auto-backup-store.ts)
  ];
  await Promise.all(others.map(name => new Promise<void>(resolve => {
    try {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  })));
  sessionStorage.clear();
  try { localStorage.clear(); } catch { /* noop */ }
}
