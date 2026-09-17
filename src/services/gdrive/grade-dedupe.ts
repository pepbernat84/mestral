/**
 * src/services/gdrive/grade-dedupe.ts
 *
 * Una cel·la de la graella (alumne + activitat) només pot tenir una nota: ho
 * garanteix l'índex únic `student_activity` d'IndexedDB.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 * Les notes es creaven amb un UUID aleatori a cada dispositiu. Si dos co-tutors
 * omplien la mateixa cel·la buida abans de sincronitzar, la fusió duia dos
 * registres per a la mateixa cel·la, `bulkPut` xocava amb l'índex únic i la
 * sincronització del grup fallava... a cada intent, per sempre.
 *
 * Ara les notes noves tenen un id determinista (vegeu db/operations.ts), però
 * les antigues encara duen UUID i poden xocar. Aquesta funció resol el xoc de
 * manera determinista: tots els dispositius arriben a la mateixa nota.
 */

import { Grade } from '../../types/models';

export interface GradeDedupeResult {
  /** Una nota per cel·la, com a màxim. */
  kept: Grade[];
  /** Les que han perdut i cal esborrar del magatzem local. */
  dropped: Grade[];
}

/** Clau de cel·la compartida amb l'índex `student_activity`. */
export function gradeCellKey(studentId: string, activityId: string): string {
  return `${studentId}__${activityId}`;
}

/**
 * Criteri: guanya la nota amb `updatedAt` més recent. En cas d'empat exacte,
 * l'id més petit, perquè el resultat no depengui de l'ordre d'entrada.
 */
function wins(candidate: Grade, current: Grade): boolean {
  const candidateTime = new Date(candidate.updatedAt).getTime();
  const currentTime = new Date(current.updatedAt).getTime();
  if (candidateTime !== currentTime) return candidateTime > currentTime;
  return candidate.id < current.id;
}

export function dedupeGradesByCell(grades: Grade[]): GradeDedupeResult {
  const byCell = new Map<string, Grade>();
  const dropped: Grade[] = [];

  for (const grade of grades) {
    const key = gradeCellKey(grade.studentId, grade.activityId);
    const current = byCell.get(key);
    if (!current) {
      byCell.set(key, grade);
    } else if (wins(grade, current)) {
      dropped.push(current);
      byCell.set(key, grade);
    } else {
      dropped.push(grade);
    }
  }

  return { kept: Array.from(byCell.values()), dropped };
}
