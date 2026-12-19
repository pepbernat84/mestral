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
