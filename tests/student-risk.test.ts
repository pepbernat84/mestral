/**
 * tests/student-risk.test.ts — avisos d'alumnes en risc.
 */
import { check } from './helpers';
import { studentRisks, describeRisks } from '../src/services/students/student-risk';

const att = (days: number, absences: number, excused = 0, lates = 0) => ({ days, absences, excused, lates, absenceDates: [], lateDates: [] });
const areas = [
  { area: 'MATES', label: 'Mates', score: 4.2 },
  { area: 'CATALA', label: 'Català', score: 5 },
  { area: 'ANGLES', label: 'Anglès', score: null },
];

check('una àrea per sota de 5 avisa; un 5 just i una àrea sense notes, no', (() => {
  const r = studentRisks(areas, null);
  return r.length === 1 && r[0].kind === 'AREA' && r[0].area === 'MATES' && r[0].text === 'Mates: 4,2';
})());
check('3 faltes sense justificar avisen', studentRisks([], att(40, 3)).some(r => r.kind === 'ABSENCES'));
check('3 faltes justificades de 40 dies no avisen (no arriben al 20 %)', studentRisks([], att(40, 3, 3)).length === 0);
check('un 20 % de faltes avisa encara que siguin justificades', studentRisks([], att(10, 2, 2)).some(r => r.kind === 'ABSENCES'));
check('amb pocs dies de llista, el percentatge no compta (1 falta de 2 dies)', studentRisks([], att(2, 1)).length === 0);
check('5 retards avisen; 4, no', studentRisks([], att(30, 0, 0, 5)).some(r => r.kind === 'LATES') && studentRisks([], att(30, 0, 0, 4)).length === 0);
check('sense llistes d\'assistència no hi ha avís de faltes', studentRisks([], att(0, 0)).length === 0);
check('text en una línia', describeRisks(studentRisks(areas, att(20, 4, 1, 6))) === 'Mates: 4,2 · 4 faltes de 20 dies, 1 justificada · 6 retards',
  describeRisks(studentRisks(areas, att(20, 4, 1, 6))));
