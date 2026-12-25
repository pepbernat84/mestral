/**
 * src/services/safety/snapshot-plan.ts
 *
 * Còpies automàtiques de cada classe dins Mestral: quines es guarden i com es
 * torna una classe a l'estat d'una còpia. Lògica pura (es prova sense IndexedDB).
 *
 * PER QUÈ: la sincronització amb Drive és la part més delicada de Mestral i, per
 * molt que es blindi, un error nostre no pot costar la feina a un docent. Cada
 * classe té una foto diària (30 dies) i una abans de cada canvi gros (sincronització
 * que porta canvis d'un altre dispositiu o recuperar una còpia); qualsevol d'elles
 * es pot recuperar amb un clic.
 */

import { Activity, Grade, Group, Student } from '../../types/models';
import { areEntitiesEqual } from '../gdrive/merge-entities';
import { erasedStudentIds, eraseFromClass } from './erase-student';
import { stableStringify } from '../gdrive/stable-json';

export type SnapshotKind =
  /** Com era la classe el primer cop que s'obre Mestral cada dia. */
  | 'DAILY'
  /** Just abans que una sincronització hi escrivís canvis d'un altre dispositiu. */
  | 'BEFORE_SYNC'
  /** Just abans de recuperar una còpia (per poder-ho desfer). */
  | 'BEFORE_RESTORE'
  /** Feta a mà pel docent. */
  | 'MANUAL';

export interface ClassData {
  group: Group;
  students: Student[];
  activities: Activity[];
  grades: Grade[];
}

export interface ClassSnapshot {
  id: string;
  groupId: string;
  groupName: string;
  kind: SnapshotKind;
  takenAt: string;
  counts: { students: number; activities: number; grades: number };
  data: ClassData;
}

/** Quantes se'n guarden de cada tipus i classe. */
export const SNAPSHOT_KEEP: Record<SnapshotKind, number> = {
  DAILY: 30,
  BEFORE_SYNC: 10,
  BEFORE_RESTORE: 10,
  MANUAL: 10,
};

/** Data local AAAA-MM-DD (el «dia» del docent, no l'UTC). */
export function localDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Identificador: una diària per dia, una «abans de sincronitzar» per hora com a
 * màxim (si no, una tarda de feina amb un co-tutor en faria centenars).
 */
export function snapshotId(groupId: string, kind: SnapshotKind, at: Date): string {
  const slot =
    kind === 'DAILY' ? localDay(at)
    : kind === 'BEFORE_SYNC' ? `${localDay(at)}T${String(at.getHours()).padStart(2, '0')}`
    : at.toISOString();
  return `${groupId}__${kind}__${slot}`;
}

/** El que cal saber d'una còpia sense haver-la de llegir (tot és a l'identificador). */
export function parseSnapshotId(id: string): Pick<ClassSnapshot, 'id' | 'groupId' | 'kind' | 'takenAt'> {
  const [slot, kind, ...group] = id.split('__').reverse();
  return { id, groupId: group.reverse().join('__'), kind: kind as SnapshotKind, takenAt: slot };
}

/** Dues versions de la classe són iguals (sense comptar quan es va sincronitzar). */
export function sameClassData(a: ClassData, b: ClassData): boolean {
  const view = (d: ClassData) => {
    const { lastSyncedAt, ...group } = d.group;
    const byId = <T extends { id: string }>(l: T[]) => [...l].sort((x, y) => (x.id < y.id ? -1 : 1));
    return stableStringify({ group, students: byId(d.students), activities: byId(d.activities), grades: byId(d.grades) });
  };
  return a.students.length === b.students.length && a.activities.length === b.activities.length && a.grades.length === b.grades.length && view(a) === view(b);
}

export function countLive(data: ClassData): ClassSnapshot['counts'] {
  return {
    students: data.students.filter(s => !s.isDeleted).length,
    activities: data.activities.filter(a => !a.isDeleted).length,
    grades: data.grades.filter(g => !g.isDeleted).length,
  };
}

/** Les còpies que sobren (les més antigues de cada tipus, per classe). */
export function snapshotsToPrune(list: Pick<ClassSnapshot, 'id' | 'groupId' | 'kind' | 'takenAt'>[]): string[] {
  const out: string[] = [];
  const buckets = new Map<string, typeof list>();
  for (const s of list) {
    const k = `${s.groupId}|${s.kind}`;
    buckets.set(k, [...(buckets.get(k) ?? []), s]);
  }
  for (const [k, items] of buckets) {
    const keep = SNAPSHOT_KEEP[k.split('|')[1] as SnapshotKind] ?? 10;
    const sorted = [...items].sort((a, b) => b.takenAt.localeCompare(a.takenAt));
    out.push(...sorted.slice(keep).map(s => s.id));
  }
  return out;
}

export interface RestorePlan {
  group: Group;
  students: Student[];
  activities: Activity[];
  grades: Grade[];
}

/** La data d'ara, però sempre posterior a la de la versió que se substitueix (un altre ordinador pot tenir l'hora avançada). */
const after = (now: string, current: { updatedAt?: string } | undefined): string => {
  const t = current?.updatedAt ? Date.parse(current.updatedAt) : NaN;
  return Number.isFinite(t) && t >= Date.parse(now) ? new Date(t + 1).toISOString() : now;
};

const cellOf = (g: Grade) => `${g.studentId}__${g.activityId}`;
const sameContent = (a: object, b: object) => {
  const strip = ({ id, createdAt, updatedAt, updatedBy, ...rest }: any) => rest;
  return areEntitiesEqual(strip(a), strip(b));
};

/**
 * Què cal escriure perquè la classe torni a ser com a la còpia.
 *
 * Tot el que canvia porta la data d'ara: així la versió recuperada guanya a la
 * sincronització i arriba a la resta de dispositius i co-tutors. El que s'ha creat
 * després de la còpia es marca com a esborrat (no s'elimina: es pot tornar a
 * recuperar des de la còpia «abans de recuperar»).
 *
 * Les notes van per cel·la (alumne + activitat), no per identificador: una cel·la
 * només en pot tenir una, i si ara n'hi ha una altra s'hi posa el valor de la còpia.
 */
export function planRestore(current: ClassData, saved: ClassData, now: string): RestorePlan {
  // Un alumne esborrat definitivament no torna des d'una còpia ni des d'una versió antiga de Drive
  const snap = eraseFromClass(saved, erasedStudentIds(current, saved));
  /** El que s'ha posat al GestIB no torna enrere amb la còpia: es conserva el que se sap ara. */
  const keepPassed = <T extends Student | Activity>(old: T, live: T | undefined): T => {
    const marks = (live as Student | undefined)?.gestibMarks;
    return marks && !(old as Student).erased ? { ...old, gestibMarks: { ...(old as Student).gestibMarks, ...marks } } : old;
  };
  const restoreList = <T extends Student | Activity>(cur: T[], old: T[]): T[] => {
    const curById = new Map(cur.map(x => [x.id, x]));
    const oldIds = new Set(old.map(x => x.id));
    const out: T[] = [];
    for (const saved of old) {
      const c = curById.get(saved.id);
      const o = keepPassed(saved, c);
      if (c && sameContent(c, o)) continue;
      out.push({ ...o, updatedAt: after(now, c) });
    }
    for (const c of cur) {
      if (!oldIds.has(c.id) && !c.isDeleted) out.push({ ...c, isDeleted: true, updatedAt: after(now, c) });
    }
    return out;
  };

  const curByCell = new Map(current.grades.map(g => [cellOf(g), g]));
  const oldCells = new Set(snap.grades.map(cellOf));
  const grades: Grade[] = [];
  for (const o of snap.grades) {
    const c = curByCell.get(cellOf(o));
    if (c && sameContent(c, o)) continue;
    grades.push(c ? { ...o, id: c.id, createdAt: c.createdAt, updatedAt: after(now, c) } : { ...o, updatedAt: now });
  }
  for (const c of current.grades) {
    if (!oldCells.has(cellOf(c)) && !c.isDeleted) grades.push({ ...c, isDeleted: true, updatedAt: after(now, c) });
  }

  return {
    group: {
      ...snap.group,
      // Com es connecta amb Drive és d'ara, no de la còpia
      driveFileId: current.group.driveFileId,
      syncEnabled: current.group.syncEnabled,
      lastSyncedAt: current.group.lastSyncedAt,
      isDeleted: false,
      updatedAt: after(now, current.group),
    },
    students: restoreList(current.students, snap.students),
    activities: restoreList(current.activities, snap.activities),
    grades,
  };
}
