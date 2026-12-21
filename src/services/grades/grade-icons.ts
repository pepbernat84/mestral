/**
 * src/services/grades/grade-icons.ts
 *
 * Icones d'una cel·la («Deures no fets», «Sense material», «Participa bé»…):
 * seguiment ràpid que NO compta per a la nota. Lògica pura.
 *
 * Es desen a Grade.icons com { CODI: true }, i no com una llista, perquè si dos
 * docents posen icones diferents a la mateixa cel·la la fusió les conservi totes
 * dues (merge-entities.ts). Una cel·la pot tenir icones sense tenir nota.
 */

import type { Activity, Grade } from '../../types/models';

export type GradeIconCode = 'HOMEWORK' | 'MATERIAL' | 'LATE' | 'DISRUPT' | 'HELP' | 'PARTICIPATE' | 'DONE';

export interface GradeIconInfo {
  code: GradeIconCode;
  label: string;
  /** Traços del dibuix (24×24). */
  path: string;
  color: string;
}

/** En aquest ordre surten a tot arreu. */
export const GRADE_ICONS: GradeIconInfo[] = [
  { code: 'HOMEWORK', label: 'Deures no fets', path: 'M5 3h14v18H5zM9.5 9.5l5 5M14.5 9.5l-5 5', color: 'bg-rose-100 text-rose-800 border-rose-300' },
  { code: 'MATERIAL', label: 'Sense material', path: 'M5 19l1-4L16 5l3 3L9 18zM4 4l16 16', color: 'bg-orange-100 text-orange-900 border-orange-300' },
  { code: 'LATE', label: 'Entregat tard', path: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7.5V12l3 2', color: 'bg-amber-100 text-amber-900 border-amber-300' },
  { code: 'DISRUPT', label: 'Ha destorbat', path: 'M12 4v10M12 19v.5', color: 'bg-red-100 text-red-800 border-red-300' },
  { code: 'HELP', label: 'Ha necessitat ajuda', path: 'M8.5 8.5a3.5 3.5 0 1 1 5.2 3c-1.2.8-1.7 1.4-1.7 3M12 19v.5', color: 'bg-violet-100 text-violet-800 border-violet-300' },
  { code: 'PARTICIPATE', label: 'Participa bé', path: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z', color: 'bg-sky-100 text-sky-800 border-sky-300' },
  { code: 'DONE', label: 'Lliurat', path: 'M4.5 12.5l5 5L19.5 7', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
];

const BY_CODE = new Map(GRADE_ICONS.map(i => [i.code, i]));

/** Les icones d'una cel·la, en ordre (les que aquesta versió no coneix no surten, però es conserven). */
export function iconsOf(grade: Pick<Grade, 'icons'> | null | undefined): GradeIconCode[] {
  const icons = grade?.icons;
  return icons ? GRADE_ICONS.filter(i => icons[i.code]).map(i => i.code) : [];
}

export const iconInfo = (code: GradeIconCode): GradeIconInfo => BY_CODE.get(code)!;

export const describeIcons = (codes: GradeIconCode[]): string => codes.map(c => iconInfo(c).label).join(', ');

/** Camp `icons` amb els canvis aplicats; `undefined` si no en queda cap. */
export function withIcons(current: Record<string, boolean> | undefined, changes: Partial<Record<GradeIconCode, boolean>>): Record<string, boolean> | undefined {
  const out: Record<string, boolean> = { ...(current ?? {}) };
  for (const [code, on] of Object.entries(changes)) {
    if (on) out[code] = true;
    else delete out[code];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export interface IconCount {
  code: GradeIconCode;
  count: number;
}

const toCounts = (byCode: Map<GradeIconCode, number>): IconCount[] =>
  GRADE_ICONS.filter(i => byCode.has(i.code)).map(i => ({ code: i.code, count: byCode.get(i.code)! }));

/** Quantes n'hi ha de cada a cada activitat (només les que en tenen). */
export function iconCountsByActivity(grades: Grade[], studentIds: ReadonlySet<string>): Map<string, IconCount[]> {
  const acc = new Map<string, Map<GradeIconCode, number>>();
  for (const g of grades) {
    if (g.isDeleted || !g.icons || !studentIds.has(g.studentId)) continue;
    for (const code of iconsOf(g)) {
      const m = acc.get(g.activityId) ?? new Map<GradeIconCode, number>();
      m.set(code, (m.get(code) ?? 0) + 1);
      acc.set(g.activityId, m);
    }
  }
  return new Map([...acc].map(([id, m]) => [id, toCounts(m)]));
}

export interface StudentIcons {
  code: GradeIconCode;
  /** Activitats on la té, de la més nova a la més antiga. */
  activities: Activity[];
}

/** Totes les icones d'un alumne, amb les activitats on les té. */
export function studentIcons(studentId: string, grades: Grade[], activities: Activity[]): StudentIcons[] {
  const byId = new Map(activities.filter(a => !a.isDeleted).map(a => [a.id, a]));
  const acc = new Map<GradeIconCode, Activity[]>();
  for (const g of grades) {
    if (g.isDeleted || !g.icons || g.studentId !== studentId) continue;
    const activity = byId.get(g.activityId);
    if (!activity) continue;
    for (const code of iconsOf(g)) acc.set(code, [...(acc.get(code) ?? []), activity]);
  }
  return GRADE_ICONS.filter(i => acc.has(i.code)).map(i => ({
    code: i.code,
    activities: acc.get(i.code)!.sort((a, b) => (b.date || '').localeCompare(a.date || '')),
  }));
}
