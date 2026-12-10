/**
 * src/services/grades/bulk-grade.ts
 *
 * Posar la mateixa nota a tota la classe d'una vegada (p. ex. «Sí» a «Ha fet
 * els deures?») i després canviar només els que falten.
 *
 * Aquí només es decideix qui canvia i què tenia abans (per poder-ho desfer
 * tot d'una). Desar-ho és a la graella.
 */

import { GradeValue } from '../../types/models';
import { gradeMark, markLabel } from './grade-marks';

export type BulkGradeMode =
  /** Només els alumnes que encara no tenen nota (no es toca res posat). */
  | 'EMPTY'
  /** Tots: les notes que ja hi ha se substitueixen. */
  | 'ALL';

export interface BulkGradeChange {
  studentId: string;
  previous: GradeValue | null;
  next: GradeValue;
}

export interface BulkGradePlan {
  changes: BulkGradeChange[];
  /** Alumnes amb nota que no es toquen (mode EMPTY). */
  keptExisting: number;
  /** Alumnes que ja tenien exactament aquesta nota. */
  alreadySame: number;
}

const same = (a: GradeValue | null, b: GradeValue | null) => JSON.stringify(a) === JSON.stringify(b);

export function planBulkGrade(options: {
  studentIds: string[];
  value: GradeValue;
  mode: BulkGradeMode;
  current: (studentId: string) => GradeValue | null | undefined;
}): BulkGradePlan {
  const { studentIds, value, mode, current } = options;
  const changes: BulkGradeChange[] = [];
  let keptExisting = 0;
  let alreadySame = 0;
  for (const studentId of studentIds) {
    const previous = current(studentId) ?? null;
    if (previous !== null && same(previous, value)) {
      alreadySame++;
      continue;
    }
    if (previous !== null && mode === 'EMPTY') {
      keptExisting++;
      continue;
    }
    changes.push({ studentId, previous, next: value });
  }
  return { changes, keptExisting, alreadySame };
}

/** Quants alumnes tenen nota en una columna (per mostrar-ho abans d'aplicar). */
export function countGraded(studentIds: string[], current: (studentId: string) => GradeValue | null | undefined): number {
  return studentIds.filter(id => (current(id) ?? null) !== null).length;
}

/** Text curt de la nota per als avisos («Sí», «8,5»). */
export function gradeLabel(value: GradeValue): string {
  const mark = gradeMark(value);
  if (mark) return markLabel(mark);
  if (value.type === 'NUMERIC') return String(value.score).replace('.', ',');
  if (value.type === 'QUALITATIVE') return value.label || value.level;
  return '';
}
