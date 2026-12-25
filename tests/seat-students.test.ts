/** tests/seat-students.test.ts — asseure la classe al plànol (seat-students.ts) i trimestre d'una data. */
import { check } from './helpers';
import { liveAssignments, reseatAll, seatInOrder, shuffled } from '../src/services/seating/seat-students';
import { termForDate } from '../src/services/academic-year';

const desks = ['0_0', '0_1', '1_0', '1_1'];
check('per ordre, de davant cap enrere (encara que les taules arribin desordenades)', JSON.stringify(seatInOrder(['1_1', '0_1', '0_0', '1_0'], {}, ['a', 'b', 'c']).assignments) === JSON.stringify({ '0_0': 'a', '0_1': 'b', '1_0': 'c' }));
check('10 files: la 10 va després de la 9', Object.values(seatInOrder(['10_0', '9_0'], {}, ['a', 'b']).assignments).length === 2 && seatInOrder(['10_0', '9_0'], {}, ['a', 'b']).assignments['9_0'] === 'a');
check('els que ja seuen no es mouen; els que no hi caben, es diuen', (() => { const r = seatInOrder(desks, { '0_1': 'x' }, ['a', 'b', 'c', 'd']); return r.assignments['0_1'] === 'x' && r.assignments['1_1'] === 'c' && r.unseated.join() === 'd'; })());
check('la taula d\'un alumne donat de baixa queda lliure', JSON.stringify(liveAssignments({ '0_0': 'a', '0_1': 'fora' }, new Set(['a', 'b']))) === JSON.stringify({ '0_0': 'a' }));
{
  const now = { '0_0': 'a', '1_1': 'b' };
  const r = reseatAll(desks, now, ['b', 'a']);
  check('barrejar tothom: les mateixes taules ocupades, amb altra gent', JSON.stringify(r.assignments) === JSON.stringify({ '0_0': 'b', '1_1': 'a' }) && r.unseated.length === 0);
  const more = reseatAll(desks, now, ['c', 'b', 'a']);
  check('si algú encara no seia, també té taula', Object.values(more.assignments).sort().join() === 'a,b,c');
  check('més alumnes que taules', reseatAll(['0_0'], {}, ['a', 'b']).unseated.join() === 'b');
}
{
  // Barreja justa: en 6.000 barreges de 3, cada ordre surt aproximadament 1.000 vegades
  const count = new Map<string, number>();
  for (let i = 0; i < 6000; i++) { const k = shuffled(['a', 'b', 'c']).join(''); count.set(k, (count.get(k) ?? 0) + 1); }
  check('la barreja és justa', count.size === 6 && [...count.values()].every(v => v > 820 && v < 1180), JSON.stringify([...count]));
  const list = ['a', 'b'];
  shuffled(list);
  check('i no toca la llista original', list.join() === 'a,b');
}

check('trimestre d\'una data', ['2026-09-10', '2026-12-22', '2027-01-08', '2027-03-31', '2027-04-01', '2027-06-20', '2027-08-31'].map(d => termForDate(d)).join() === 'T1,T1,T2,T2,T3,T3,T3');
check('…i d\'una data del rellotge', termForDate(new Date(2027, 0, 15)) === 'T2');
