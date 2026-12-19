/**
 * src/services/activities/activity-students.ts
 *
 * Activitats només per a alguns alumnes (una recuperació, una prova adaptada).
 * `Activity.studentIds` és la llista dels que la fan; sense llista (o buida),
 * la fa tota la classe. Per a la resta, la casella queda tancada i no compta
 * com a nota que falta (ni a les fórmules ni als recomptes).
 */

import type { Activity } from '../../types/models';

/** L'activitat és per a aquest alumne. */
export function appliesTo(activity: Pick<Activity, 'studentIds'>, studentId: string): boolean {
  const list = activity.studentIds;
  return !list || list.length === 0 || list.includes(studentId);
}

/** L'activitat només és per a una part de la classe. */
export function isPartial(activity: Pick<Activity, 'studentIds'>): boolean {
  return !!activity.studentIds && activity.studentIds.length > 0;
}

/** Els alumnes (de la llista donada) que fan l'activitat. */
export function studentsFor<S extends { id: string }>(activity: Pick<Activity, 'studentIds'>, students: S[]): S[] {
  return isPartial(activity) ? students.filter(s => appliesTo(activity, s.id)) : students;
}

/**
 * La llista que es desa: sense duplicats ni alumnes que ja no són a la classe;
 * si hi són tots, `undefined` (= tota la classe, també els que s'hi afegeixin).
 */
export function normalizeStudentIds(selected: Iterable<string>, classStudentIds: string[]): string[] | undefined {
  const inClass = new Set(classStudentIds);
  const list = [...new Set(selected)].filter(id => inClass.has(id));
  if (list.length === 0 || list.length === inClass.size) return undefined;
  return list;
}

/** «Només 3 alumnes». */
export function describePartial(activity: Pick<Activity, 'studentIds'>, classStudentIds?: string[]): string | null {
  if (!isPartial(activity)) return null;
  const n = classStudentIds ? activity.studentIds!.filter(id => classStudentIds.includes(id)).length : activity.studentIds!.length;
  return n === 1 ? 'Només 1 alumne' : `Només ${n} alumnes`;
}
