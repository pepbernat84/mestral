/**
 * src/services/safety/class-snapshots.ts
 *
 * Còpies automàtiques de cada classe dins aquest navegador (vegeu snapshot-plan.ts).
 *
 * Van en una base de dades a part (`Mestral_Copies`): no cal migrar la principal
 * (una pestanya oberta amb una versió antiga la bloquejaria) i una fallada aquí no
 * pot fer malbé les dades. Són al mateix dispositiu que les dades: protegeixen
 * d'errors de Mestral i de la sincronització, no d'un ordinador espatllat (per a
 * això hi ha Drive i les còpies de seguretat xifrades).
 */

import { eraseFromClass } from './erase-student';
import { nativeDb, announceDbChange } from '../../db/native-db';
import { Activity, Grade, Group, Student } from '../../types/models';
import {
  ClassData, ClassSnapshot, SnapshotKind, countLive, planRestore, snapshotId, snapshotsToPrune,
} from './snapshot-plan';

export const SNAPSHOT_DB_NAME = 'Mestral_Copies';
const STORE = 'snapshots';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(SNAPSHOT_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' }).createIndex('groupId', 'groupId', { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

function request<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(db => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = run(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transacció avortada'));
  }));
}

async function readClass(groupId: string): Promise<ClassData | null> {
  const group = await nativeDb.get<Group>('groups', groupId);
  if (!group) return null;
  const [students, activities, grades] = await Promise.all([
    nativeDb.queryByIndex<Student>('students', 'groupId', groupId),
    nativeDb.queryByIndex<Activity>('activities', 'groupId', groupId),
    nativeDb.queryByIndex<Grade>('grades', 'groupId', groupId),
  ]);
  // Les fotos dels alumnes no es copien: ocupen molt i no es perden amb la sincronització
  return { group, students: students.map(({ avatarUrl, ...s }) => s as Student), activities, grades };
}

/** Totes les còpies d'una classe, de la més nova a la més antiga. */
export async function listSnapshots(groupId: string): Promise<ClassSnapshot[]> {
  const all = await request<ClassSnapshot[]>('readonly', s => s.index('groupId').getAll(groupId));
  return all.sort((a, b) => b.takenAt.localeCompare(a.takenAt));
}

async function prune(groupId: string): Promise<void> {
  const ids = snapshotsToPrune(await listSnapshots(groupId));
  for (const id of ids) await request('readwrite', s => s.delete(id));
}

/** Fa una còpia de la classe tal com és ara. Null si la classe és buida o no existeix. */
export async function takeSnapshot(groupId: string, kind: SnapshotKind, at = new Date()): Promise<ClassSnapshot | null> {
  const data = await readClass(groupId);
  if (!data || data.group.isDeleted) return null;
  const counts = countLive(data);
  if (counts.students === 0 && counts.activities === 0) return null;
  const snap: ClassSnapshot = {
    id: snapshotId(groupId, kind, at),
    groupId,
    groupName: data.group.name,
    kind,
    takenAt: at.toISOString(),
    counts,
    data,
  };
  await request('readwrite', s => s.put(snap));
  await prune(groupId);
  return snap;
}

/** La còpia diària, si avui encara no se n'ha fet (la primera del dia guarda com era la classe en començar). */
export async function ensureDailySnapshot(groupId: string, at = new Date()): Promise<void> {
  const id = snapshotId(groupId, 'DAILY', at);
  const existing = await request<ClassSnapshot | undefined>('readonly', s => s.get(id) as IDBRequest<ClassSnapshot | undefined>);
  if (!existing) await takeSnapshot(groupId, 'DAILY', at);
}

/** Còpia «abans de sincronitzar» (com a màxim una per hora i classe). */
export async function ensureBeforeSyncSnapshot(groupId: string, at = new Date()): Promise<void> {
  const id = snapshotId(groupId, 'BEFORE_SYNC', at);
  const existing = await request<ClassSnapshot | undefined>('readonly', s => s.get(id) as IDBRequest<ClassSnapshot | undefined>);
  if (!existing) await takeSnapshot(groupId, 'BEFORE_SYNC', at);
}

/** Alumnes esborrats definitivament: fora també de totes les còpies automàtiques de la classe. */
export async function eraseFromSnapshots(groupId: string, ids: ReadonlySet<string>): Promise<void> {
  for (const snap of await listSnapshots(groupId)) {
    await request('readwrite', s => s.put({ ...snap, data: eraseFromClass(snap.data, ids) }));
  }
}

export async function ensureDailySnapshotsForAll(at = new Date()): Promise<void> {
  const groups = (await nativeDb.getAll<Group>('groups')).filter(g => !g.isDeleted);
  for (const g of groups) {
    try {
      await ensureDailySnapshot(g.id, at);
    } catch (err) {
      console.warn('[Còpies] No s\'ha pogut fer la còpia diària de', g.name, (err as Error)?.message);
    }
  }
}

/**
 * Torna la classe a l'estat d'una còpia. Abans en fa una de com és ara («abans de
 * recuperar»), perquè recuperar també es pugui desfer. Tot s'escriu en una sola
 * transacció i com a canvi del docent: es puja a Drive i arriba als co-tutors.
 */
export async function restoreSnapshot(snapshotIdToRestore: string): Promise<ClassSnapshot> {
  const snap = await request<ClassSnapshot | undefined>('readonly', s => s.get(snapshotIdToRestore) as IDBRequest<ClassSnapshot | undefined>);
  if (!snap) throw new Error('Aquesta còpia ja no existeix.');
  await restoreClassData(snap.groupId, snap.data);
  return snap;
}

/**
 * Torna la classe a l'estat d'unes dades (una còpia d'aquí o una versió de
 * l'historial de Drive). Abans en fa una còpia «abans de recuperar».
 */
export async function restoreClassData(groupId: string, data: ClassData): Promise<void> {
  if (data.group.id !== groupId) throw new Error('Aquestes dades són d\'una altra classe.');
  const current = await readClass(groupId);
  if (current) await takeSnapshot(groupId, 'BEFORE_RESTORE');
  const now = new Date().toISOString();
  const base: ClassData = current ?? { group: data.group, students: [], activities: [], grades: [] };
  const plan = planRestore(base, data, now);

  // Les fotos actuals dels alumnes es conserven
  const avatars = new Map((await nativeDb.queryByIndex<Student>('students', 'groupId', groupId)).filter(s => s.avatarUrl).map(s => [s.id, s.avatarUrl]));
  const students = plan.students.map(s => (avatars.has(s.id) ? { ...s, avatarUrl: avatars.get(s.id) } : s));

  const db = await nativeDb.getDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['groups', 'students', 'activities', 'grades'], 'readwrite');
    tx.objectStore('groups').put(plan.group);
    students.forEach(s => tx.objectStore('students').put(s));
    plan.activities.forEach(a => tx.objectStore('activities').put(a));
    plan.grades.forEach(g => tx.objectStore('grades').put(g));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('No s\'ha pogut recuperar la còpia'));
  });
  for (const store of ['groups', 'students', 'activities', 'grades']) {
    announceDbChange({ store, groupIds: [groupId], origin: 'user' });
  }
}

