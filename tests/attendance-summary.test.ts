/**
 * tests/attendance-summary.test.ts — recompte de faltes i retards.
 */
import { check } from './helpers';
import { attendanceSummary, describeAttendance, attendanceLists } from '../src/services/attendance/attendance-summary';

const meta = { createdAt: '', updatedAt: '', isDeleted: false };
const list = (id: string, date: string, term: string, extra: object = {}) =>
  ({ id, groupId: 'g', title: `Assistència ${date}`, date, term, weight: 0, subject: 'ALTRES', evaluationType: 'ATTENDANCE', ...meta, ...extra }) as any;
const acts = [
  list('l1', '2026-10-01', 'T1'), list('l2', '2026-10-02', 'T1'), list('l3', '2026-10-03', 'T1'),
  list('l4', '2027-01-10', 'T2'), list('l5', '2027-01-11', 'T2'),
  list('esborrada', '2026-10-04', 'T1', { isDeleted: true }),
  { id: 'n1', groupId: 'g', title: 'Control', date: '2026-10-01', term: 'T1', weight: 1, evaluationType: 'NUMERIC', ...meta } as any,
];
const marks: Record<string, string> = { 's|l1': 'ABSENT', 's|l2': 'LATE', 's|l3': 'EXCUSED', 's|l4': 'ABSENT', 's|esborrada': 'ABSENT', 's|n1': 'ABSENT' };
const resolve = (st: string, a: string) => (marks[`${st}|${a}`] ? { type: 'ATTENDANCE', status: marks[`${st}|${a}`] } : undefined) as any;

{
  const all = attendanceSummary('s', acts, resolve);
  check('curs sencer: faltes (justificades incloses), justificades i retards; sense llistes esborrades ni altres activitats',
    all.days === 5 && all.absences === 3 && all.excused === 1 && all.lates === 1, JSON.stringify(all));
  check('les dates de cada falta, de més antiga a més recent', all.absenceDates.join() === '2026-10-01,2026-10-03,2027-01-10');
  const t1 = attendanceSummary('s', acts, resolve, 'T1');
  check('per trimestre', t1.days === 3 && t1.absences === 2 && t1.lates === 1 && attendanceSummary('s', acts, resolve, 'T3').days === 0);
  check('un alumne sense res marcat hi era cada dia', attendanceSummary('altre', acts, resolve).absences === 0 && attendanceSummary('altre', acts, resolve).days === 5);
  check('text: «3 faltes (1 justificada) · 1 retard»', describeAttendance(all) === '3 faltes (1 justificada) · 1 retard', describeAttendance(all));
  check('text sense res i sense llistes',
    describeAttendance(attendanceSummary('altre', acts, resolve)) === 'Cap falta ni retard'
    && describeAttendance(attendanceSummary('s', acts, resolve, 'T3')) === "Sense llistes d'assistència");
  check('llistes ordenades per data', attendanceLists([acts[4], acts[0]]).map(a => a.id).join() === 'l1,l5');
}

// Llistes duplicades del mateix dia i gestos de la pantalla completa
{
  const { attendanceDays, attendanceDayId, dayStatus, nextStatus } = require('../src/services/attendance/attendance-summary');
  const dup = [
    list('vella', '2026-11-05', 'T1', { createdAt: '2026-11-05T08:00:00Z' }),
    list(attendanceDayId('g', '2026-11-05'), '2026-11-05', 'T1', { createdAt: '2026-11-05T09:00:00Z' }),
    list('altra', '2026-11-06', 'T1'),
  ];
  const days = attendanceDays(dup);
  check('dues llistes del mateix dia són un sol dia', days.length === 2 && days[0].lists.length === 2);
  check('la principal és la de l\'id del dia', days[0].primary.id === 'att-g-2026-11-05');
  const m: Record<string, string> = { 'a|vella': 'ABSENT', 'b|vella': 'ABSENT', 'b|att-g-2026-11-05': 'EXCUSED', 'c|att-g-2026-11-05': 'LATE' };
  const r = (st: string, a: string) => (m[`${st}|${a}`] ? { type: 'ATTENDANCE', status: m[`${st}|${a}`] } : undefined) as any;
  check('una falta a qualsevol de les dues compta', dayStatus('a', days[0], r) === 'ABSENT');
  check('la justificada corregeix la falta', dayStatus('b', days[0], r) === 'EXCUSED');
  check('el recompte no compta dues vegades el mateix dia', (() => { const s = attendanceSummary('a', dup, r); return s.days === 2 && s.absences === 1; })());
  check('toc: falta i, un altre toc, present', nextStatus('PRESENT', 'tap') === 'ABSENT' && nextStatus('ABSENT', 'tap') === 'PRESENT' && nextStatus('LATE', 'tap') === 'PRESENT');
  check('toc llarg: retard i, un altre, present', nextStatus('PRESENT', 'long') === 'LATE' && nextStatus('LATE', 'long') === 'PRESENT' && nextStatus('ABSENT', 'long') === 'LATE');
  check('id del dia estable', attendanceDayId('g', '2026-11-05T10:00:00') === 'att-g-2026-11-05');
}
