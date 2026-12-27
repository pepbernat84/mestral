/**
 * src/db/operations.ts
 * Atomic database operations using Native IndexedDB and crypto.randomUUID()
 */

import { GradeIconCode, withIcons } from '../services/grades/grade-icons';
import { announceDbChange, monotonicStamp, nativeDb, RecordGoneError } from './native-db';
import { Group, Student, Activity, Grade, GradeValue, GestibMark, AdjustedGrade, EducationStage, GradingMode, getStoredAppSettings } from '../types/models';
import { GestibParsedStudent } from '../types/gestib';
import { importedFields } from '../services/gestib/native-parser';
import { withEntry } from '../services/students/student-entries';
import { nextActivityCode, activitiesNeedingCode } from '../services/calculations/activity-codes';
import { gradeCellKey } from '../services/gdrive/grade-dedupe';
import { sortActivityColumns } from '../services/activities/column-order';

// Helper for standard ISO timestamps
const nowISO = () => new Date().toISOString();

/** Identificador únic (UUID v4), també en navegadors sense crypto.randomUUID. */
export const generateUUID = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

// ==========================================
// 1. GROUP OPERATIONS
// ==========================================

export async function createGroup(
  name: string,
  academicYear: string,
  description?: string,
  options: { stage?: EducationStage; gradingMode?: GradingMode } = {}
): Promise<Group> {
  const schoolName = getStoredAppSettings().defaultSchoolName.trim();
  const group: Group = {
    id: generateUUID(),
    name,
    academicYear,
    description,
    ...(schoolName ? { schoolName } : {}),
    stage: options.stage,
    gradingMode: options.gradingMode,
    createdAt: nowISO(),
    updatedAt: nowISO(),
    isDeleted: false,
  };

  await nativeDb.put('groups', group);
  return group;
}

export async function getActiveGroups(): Promise<Group[]> {
  const all = await nativeDb.getAll<Group>('groups');
  return all.filter(g => !g.isDeleted);
}

// ==========================================
// 2. STUDENT OPERATIONS & GESTIB UPSERT
// ==========================================

export async function upsertGestibStudents(
  groupId: string,
  parsedStudents: GestibParsedStudent[],
  userEmail?: string
): Promise<{ added: number; updated: number }> {
  const timestamp = nowISO();
  const existing = parsedStudents.filter(item => item.isExisting && item.matchedStudentId);
  const byId = new Map(existing.map(item => [item.matchedStudentId!, item]));
  // El que la llista no duu (el codi, el correu, el segon llinatge) es queda com és:
  // tornar a importar una llista de només noms els esborrava a tota la classe
  const updated = await nativeDb.updateMany<Student>('students', [...byId.keys()], student => {
    const next = { ...student, ...importedFields(student, byId.get(student.id)!), ...(student.isDeleted ? { isDeleted: false } : {}) };
    return userEmail ? { ...next, updatedBy: userEmail } : next;
  });

  const newStudents = parsedStudents.filter(item => !existing.includes(item)).map((item): Student => ({
    id: generateUUID(),
    groupId,
    gestibId: item.gestibId,
    name: item.name,
    firstSurname: item.firstSurname,
    secondSurname: item.secondSurname,
    fullName: item.fullName,
    email: item.email,
    createdAt: timestamp,
    updatedAt: timestamp,
    updatedBy: userEmail,
    isDeleted: false,
  }));
  if (newStudents.length > 0) await nativeDb.bulkPut('students', newStudents);
  return { added: newStudents.length, updated };
}

/** Apunta què s'ha posat al GestIB de cada alumne (`null`: res) en un «trimestre|àrea». */
export function saveGestibMarks(key: string, marks: ReadonlyMap<string, GestibMark | null>, userEmail?: string): Promise<number> {
  return nativeDb.updateMany<Student>('students', [...marks.keys()], s =>
    ({ ...withEntry(s, 'gestibMarks', key, marks.get(s.id) ?? null), ...(userEmail ? { updatedBy: userEmail } : {}) }));
}

/** Posa la nota final d'una àrea que ha decidit el docent (`null`: torna a ser la calculada). */
export function saveAdjustedGrade(studentId: string, key: string, adjusted: AdjustedGrade | null, userEmail?: string): Promise<Student> {
  return nativeDb.update<Student>('students', studentId, s =>
    ({ ...withEntry(s, 'adjustedGrades', key, adjusted), ...(userEmail ? { updatedBy: userEmail } : {}) }));
}

/** Passa a cada fitxa el progrés que abans es desava al navegador, sense trepitjar el que ja hi hagi. */
export function adoptGestibMarks(marks: ReadonlyMap<string, Record<string, GestibMark>>): Promise<number> {
  return nativeDb.updateMany<Student>('students', [...marks.keys()], s => ({ ...s, gestibMarks: { ...marks.get(s.id), ...s.gestibMarks } }));
}

export async function getGroupStudents(groupId: string): Promise<Student[]> {
  const list = await nativeDb.queryByIndex<Student>('students', 'groupId', groupId);
  return list.filter(s => !s.isDeleted).sort((a, b) => a.fullName.localeCompare(b.fullName, 'ca'));
}

// ==========================================
// 3. ACTIVITY OPERATIONS
// ==========================================

export async function createActivity(
  groupId: string,
  activityData: Omit<Activity, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'groupId'>,
  /** Id fix (p. ex. la llista d'assistència d'un dia: la mateixa a tots els dispositius). */
  fixedId?: string
): Promise<Activity> {
  const existing = await nativeDb.queryByIndex<Activity>('activities', 'groupId', groupId);

  const activity: Activity = {
    ...activityData,
    id: fixedId ?? generateUUID(),
    groupId,
    // El codi de fórmula es fixa en néixer i ja no canvia mai més.
    code: activityData.code || nextActivityCode(existing),
    createdAt: nowISO(),
    updatedAt: nowISO(),
    isDeleted: false,
  };

  await nativeDb.put('activities', activity);
  return activity;
}

/**
 * Migració única: assigna un codi estable a les activitats que encara no en tenen.
 *
 * L'ordre d'assignació reprodueix exactament la numeració posicional antiga, de
 * manera que les fórmules ja desades continuen calculant el mateix. A partir
 * d'aquí els codis queden congelats i afegir o esborrar activitats ja no els mou.
 *
 * No tocam `updatedAt` a propòsit: això no és una edició del docent i no ha de
 * provocar conflictes de sincronització. Cada dispositiu fa la mateixa migració
 * de forma determinista i tots arriben als mateixos codis.
 */
export async function ensureActivityCodes(groupId: string): Promise<number> {
  const activities = await nativeDb.queryByIndex<Activity>('activities', 'groupId', groupId);
  const pending = activitiesNeedingCode(activities);
  if (pending.length === 0) return 0;

  await nativeDb.bulkPut('activities', pending);
  return pending.length;
}

/**
 * Desa una activitat i, alhora, les notes que en depenen (canvi d'escala o de tipus).
 * O es desa tot o no es desa res: a mitges, les notes es llegirien amb una escala que no
 * és la seva. `changeGrade` rep cada nota tal com és ara (null: deixar-la).
 */
export async function updateActivityAndGrades(
  activityId: string,
  changeActivity: (latest: Activity) => Activity,
  gradeIds: string[],
  changeGrade: (latest: Grade) => Grade | null,
  userEmail?: string
): Promise<{ activity: Activity; grades: Grade[] }> {
  const timestamp = nowISO();
  const by = userEmail ? { updatedBy: userEmail } : {};
  const result = await nativeDb.transaction(['activities', 'grades'], 'readwrite', (tx, guard) => {
    let activity: Activity;
    const grades: Grade[] = [];
    const activities = tx.objectStore('activities');
    const lookup = activities.get(activityId);
    lookup.onsuccess = guard(() => {
      const latest = lookup.result as Activity | undefined;
      if (!latest || latest.isDeleted) throw new RecordGoneError();
      activity = monotonicStamp({ ...changeActivity(latest), updatedAt: timestamp, ...by }, latest);
      activities.put(activity);
    });
    const store = tx.objectStore('grades');
    for (const id of gradeIds) {
      const req = store.get(id);
      req.onsuccess = guard(() => {
        const latest = req.result as Grade | undefined;
        const next = latest && !latest.isDeleted ? changeGrade(latest) : null;
        if (!latest || !next) return;
        const stored = monotonicStamp({ ...next, updatedAt: timestamp, ...by }, latest);
        store.put(stored);
        grades.push(stored);
      });
    }
    return () => ({ activity, grades });
  });
  announceDbChange({ store: 'activities', groupIds: [result.activity.groupId], origin: 'user' });
  if (result.grades.length > 0) announceDbChange({ store: 'grades', groupIds: [result.activity.groupId], origin: 'user' });
  return result;
}

export async function getGroupActivities(groupId: string): Promise<Activity[]> {
  const list = await nativeDb.queryByIndex<Activity>('activities', 'groupId', groupId);
  return sortActivityColumns(list.filter(a => !a.isDeleted));
}

// ==========================================
// 4. GRADE OPERATIONS
// ==========================================

export async function saveGrade(
  studentId: string,
  activityId: string,
  groupId: string,
  value: GradeValue | null,
  feedback?: string,
  userEmail?: string
): Promise<Grade> {
  const timestamp = nowISO();

  // Llegir i escriure en una sola transacció: dues desades ràpides sobre la
  // mateixa cel·la ja no poden crear dos registres duplicats.
  return nativeDb.upsertGrade(studentId, activityId, existingGrade =>
    // (d'un registre esborrat no se'n recuperen l'observació, les icones ni els adjunts vells)
    existingGrade && !existingGrade.isDeleted
      ? {
          ...existingGrade,
          value,
          feedback: feedback !== undefined ? feedback : existingGrade.feedback,
          updatedAt: timestamp,
          updatedBy: userEmail,
          isDeleted: false,
        }
      : {
          // Id determinista per cel·la: si dos dispositius creen la mateixa nota
          // abans de sincronitzar, el motor de fusió la veu com UNA entitat i
          // aplica LWW en lloc de xocar amb l'índex únic `student_activity`.
          id: existingGrade?.id ?? gradeCellKey(studentId, activityId),
          studentId,
          activityId,
          groupId,
          value,
          feedback,
          createdAt: existingGrade?.createdAt ?? timestamp,
          updatedAt: timestamp,
          updatedBy: userEmail,
          isDeleted: false,
        }
  );
}

/** Posa o treu icones d'una cel·la, sense tocar-ne la nota ni l'observació. */
export async function saveGradeIcons(
  studentId: string,
  activityId: string,
  groupId: string,
  changes: Record<GradeIconCode, boolean>,
  userEmail?: string
): Promise<Grade> {
  const timestamp = nowISO();
  return nativeDb.upsertGrade(studentId, activityId, existing => {
    // (d'un registre esborrat no se n'ha de recuperar la nota vella)
    const live = existing && !existing.isDeleted ? existing : undefined;
    const next: Grade = {
      ...(live ?? { id: existing?.id ?? gradeCellKey(studentId, activityId), studentId, activityId, groupId, value: null, createdAt: existing?.createdAt ?? timestamp }),
      updatedAt: timestamp,
      updatedBy: userEmail,
      isDeleted: false,
    };
    const icons = withIcons(live?.icons, changes);
    if (icons) next.icons = icons;
    else delete next.icons;
    return next;
  });
}

export async function getGroupGrades(groupId: string): Promise<Grade[]> {
  const list = await nativeDb.queryByIndex<Grade>('grades', 'groupId', groupId);
  return list.filter(g => !g.isDeleted);
}
