/**
 * src/services/safety/erase-student.ts
 *
 * Esborrar definitivament un alumne (petició d'una família). Lògica pura.
 *
 * PER QUÈ NO S'ELIMINA EL REGISTRE: la fusió amb Drive conserva tot el que només
 * té un costat (merge-entities.ts). Si l'alumne simplement desaparegués d'aquí,
 * tornaria sencer des de Drive o des de l'ordinador d'un co-tutor. En el seu lloc
 * hi queda una marca buida (`erased`) amb l'identificador intern i prou, i les
 * seves notes queden també buides.
 *
 * LA MARCA GUANYA SEMPRE, sigui quina sigui la data (class-merge.ts): si un altre
 * dispositiu havia canviat l'alumne sense connexió, el seu canvi no el fa tornar.
 * El contingut de les marques només depèn dels identificadors: dos dispositius
 * que esborren el mateix alumne arriben exactament al mateix.
 */

import type { BaseEntity, Grade, Group, Student } from '../../types/models';

/** Les dades d'una classe (com ClassState, sense dependre de la sincronització). */
interface ClassLike<A> {
  group: Group;
  students: Student[];
  activities: A[];
  grades: Grade[];
}

/** Data fixa: quan es va crear la fitxa tampoc no es guarda, i així totes les marques són iguals. */
const ERASED_CREATED_AT = '2000-01-01T00:00:00.000Z';

const timeOf = (e: { updatedAt?: string }): number => {
  const t = e.updatedAt ? Date.parse(e.updatedAt) : NaN;
  return Number.isFinite(t) ? t : 0;
};

/** La marca només es data de nou si l'element encara tenia dades (i sempre després d'elles). */
function stamped<T extends BaseEntity>(blank: T, current: T, now?: string): T {
  const { updatedAt: _, ...rest } = current;
  const keys = Object.keys(rest).filter(k => (rest as any)[k] !== undefined);
  const same = keys.length === Object.keys(blank).length - 1 && keys.every(k => (rest as any)[k] === (blank as any)[k]);
  if (same) return current;
  const after = timeOf(current) + 1;
  return { ...blank, updatedAt: new Date(now ? Math.max(Date.parse(now), after) : after).toISOString() };
}

export function eraseStudentRecord(s: Student, now?: string): Student {
  // (els noms no poden quedar buits: una versió antiga mostraria una fila sense nom a la paperera)
  return stamped<Student>({
    id: s.id, groupId: s.groupId, name: 'Alumne', firstSurname: 'esborrat', fullName: 'Alumne esborrat',
    isDeleted: true, erased: true, createdAt: ERASED_CREATED_AT, updatedAt: '',
  }, s, now);
}

function eraseGradeRecord(g: Grade, now?: string): Grade {
  return stamped<Grade>({
    id: g.id, studentId: g.studentId, activityId: g.activityId, groupId: g.groupId, value: null,
    isDeleted: true, createdAt: ERASED_CREATED_AT, updatedAt: '',
  } as Grade, g, now);
}

/** La configuració de la classe sense cap rastre d'aquests alumnes (el mateix objecte si no n'hi havia). */
export function eraseFromGroup(group: Group, ids: ReadonlySet<string>): Group {
  let out = group;
  const seating = group.seatingChart;
  if (seating?.assignments && Object.values(seating.assignments).some(id => ids.has(id))) {
    out = { ...out, seatingChart: { ...seating, assignments: Object.fromEntries(Object.entries(seating.assignments).filter(([, id]) => !ids.has(id))) } };
  }
  const inSet = (s: NonNullable<Group['cooperativeSets']>[number]) =>
    (s.unassignedStudentIds ?? []).some(id => ids.has(id)) || (s.teams ?? []).some(t => (t.members ?? []).some(m => ids.has(m.studentId)));
  if (group.cooperativeSets?.some(inSet)) {
    out = {
      ...out,
      cooperativeSets: group.cooperativeSets.map(s => !inSet(s) ? s : {
        ...s,
        teams: (s.teams ?? []).map(t => ({ ...t, members: (t.members ?? []).filter(m => !ids.has(m.studentId)) })),
        ...(s.unassignedStudentIds ? { unassignedStudentIds: s.unassignedStudentIds.filter(id => !ids.has(id)) } : {}),
      }),
    };
  }
  const inReceived = (r: NonNullable<Group['receivedAreaGrades']>[number]) => Object.keys(r.grades ?? {}).some(id => ids.has(id));
  if (group.receivedAreaGrades?.some(inReceived)) {
    out = {
      ...out,
      receivedAreaGrades: group.receivedAreaGrades.map(r => !inReceived(r) ? r : {
        ...r, grades: Object.fromEntries(Object.entries(r.grades).filter(([id]) => !ids.has(id))),
      }),
    };
  }
  return out;
}

/** Els alumnes esborrats definitivament en alguna d'aquestes versions de la classe. */
export function erasedStudentIds(...versions: ({ students: Student[] } | null | undefined)[]): Set<string> {
  const out = new Set<string>();
  for (const v of versions) for (const s of v?.students ?? []) if (s.erased) out.add(s.id);
  return out;
}

/**
 * La classe sense les dades d'aquests alumnes: la seva fitxa i les seves notes
 * queden com a marques buides. Amb `now`, com a canvi del docent (també es data
 * de nou la configuració, si en tenia rastre).
 */
export function eraseFromClass<A, C extends ClassLike<A>>(data: C, ids: ReadonlySet<string>, now?: string): C {
  if (ids.size === 0) return data;
  let group = eraseFromGroup(data.group, ids);
  if (now && group !== data.group) {
    group = { ...group, updatedAt: new Date(Math.max(Date.parse(now), timeOf(data.group) + 1)).toISOString() };
  }
  return {
    ...data,
    group,
    students: data.students.map(s => (ids.has(s.id) ? eraseStudentRecord(s, now) : s)),
    grades: data.grades.map(g => (ids.has(g.studentId) ? eraseGradeRecord(g, now) : g)),
  };
}
