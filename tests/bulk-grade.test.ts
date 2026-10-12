/**
 * tests/bulk-grade.test.ts
 * Posar la mateixa nota a tota la classe i desfer-ho tot d'una.
 */
import { check } from './helpers';
import { countGraded, gradeLabel, planBulkGrade } from '../src/services/grades/bulk-grade';
import { GradeValue } from '../src/types/models';

const SI: GradeValue = { type: 'QUALITATIVE', level: 'SI', label: 'Sí' };
const NO: GradeValue = { type: 'QUALITATIVE', level: 'NO', label: 'No' };
const current = new Map<string, GradeValue | null>([['a', null], ['b', NO], ['c', SI]]);
const get = (id: string) => current.get(id);
const ids = ['a', 'b', 'c', 'd']; // d: cap registre

{
  const plan = planBulkGrade({ studentIds: ids, value: SI, mode: 'EMPTY', current: get });
  check('només buits: posa la nota als que no en tenen', plan.changes.map(c => c.studentId).join() === 'a,d');
  check('només buits: no toca les notes posades', plan.keptExisting === 1 && plan.alreadySame === 1);
  check('guarda el que hi havia per poder-ho desfer', plan.changes.every(c => c.previous === null));
}
{
  const plan = planBulkGrade({ studentIds: ids, value: SI, mode: 'ALL', current: get });
  check('a tots: substitueix les diferents', plan.changes.map(c => c.studentId).join() === 'a,b,d');
  check('a tots: guarda la nota anterior per desfer', plan.changes.find(c => c.studentId === 'b')?.previous === NO);
  check('a tots: no reescriu les que ja són iguals', plan.alreadySame === 1 && plan.keptExisting === 0);
}
check('compta els que tenen nota', countGraded(ids, get) === 2);
check('text de la nota', gradeLabel(SI) === 'Sí' && gradeLabel({ type: 'NUMERIC', score: 8.5 }) === '8,5');
