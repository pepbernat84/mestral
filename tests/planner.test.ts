/**
 * tests/planner.test.ts — horari setmanal i programació per sessió.
 */
import { check } from './helpers';
import {
  addDays, dayOffOn, dayOffProblem, daysOffOf, mondayOf, nextSession, pendingSessions, restoredPlans, sessionKey, sessionsBetween, shortDate, showTime, slotProblem, timetableOf, weekToShow, weekday, withSession,
} from '../src/services/planner/planner';
import { groupSchema } from '../src/services/backup/backup-schema';
import { mergeClass, ClassState } from '../src/services/gdrive/class-merge';

const T0 = '2026-12-01T08:00:00.000Z', T1 = '2026-12-02T08:00:00.000Z', T2 = '2026-12-03T08:00:00.000Z';
const slot = (id: string, day: number, start: string, end: string, subject?: string, label?: string) => ({ id, day, start, end, ...(subject ? { subject } : {}), ...(label ? { label } : {}) });
const MON = '2027-01-11';
const g = (sessionPlans?: any, timetable: any = [slot('m1', 1, '09:00', '10:00', 'MATES'), slot('c1', 1, '10:00', '11:00', 'CATALA'), slot('m3', 3, '09:00', '10:00', 'MATES')]) =>
  ({ id: 'g', name: '5è', timetable, ...(sessionPlans ? { sessionPlans } : {}) });
const at = (group: any, key: string) => sessionsBetween(group, key.slice(0, 10), key.slice(0, 10)).find(s => s.key === key)!;

check('dies i setmanes', weekday(MON) === 1 && mondayOf('2027-01-17') === MON && addDays('2026-12-31', 1) === '2027-01-01' && addDays('2027-03-27', 2) === '2027-03-29');
check('en cap de setmana es mostra la setmana que ve', weekToShow('2027-01-16') === '2027-01-18' && weekToShow('2027-01-17') === '2027-01-18' && weekToShow('2027-01-15') === MON);
check('formats', shortDate(MON) === '11/1' && showTime('09:05') === '9.05' && showTime('12:30') === '12.30');
check('hora: sense dies, sense hora o al revés', !!slotProblem([], '09:00', '10:00') && !!slotProblem([1], '', '10:00') && !!slotProblem([1], '10:00', '09:00') && slotProblem([1], '09:00', '10:00') === null);
check('horari en ordre i sense valors estranys', timetableOf({ timetable: [slot('b', 3, '09:00', '10:00'), slot('a', 1, '10:00', '11:00'), slot('c', 1, '09:00', '10:00'), { id: 'x', day: 9, start: 'a', end: 'b' }, null] as any }).map(s => s.id).join() === 'c,a,b');
check('un horari o una programació il·legibles no peten', sessionsBetween({ id: 'g', name: 'x', timetable: 3, sessionPlans: ['a'] } as any, MON, addDays(MON, 4)).length === 0 && sessionsBetween(g({ [sessionKey(MON, 'm1')]: 7 }), MON, MON)[0].plan === null);
check('la setmana, en ordre', sessionsBetween(g(), MON, addDays(MON, 4)).map(s => s.key).join() === `${MON}|m1,${MON}|c1,2027-01-13|m3`);

const m1 = at(g(), `${MON}|m1`);
check('la sessió següent de la mateixa àrea', nextSession(g(), m1)?.key === '2027-01-13|m3');
check('salta la que no es fa', nextSession(g({ '2027-01-13|m3': { text: '', status: 'CANCELLED', start: '09:00', end: '10:00' } }), m1)?.key === '2027-01-18|m1');
check('dues hores de la mateixa àrea el mateix dia', nextSession(g(undefined, [slot('m1', 1, '09:00', '10:00', 'MATES'), slot('m2', 1, '12:00', '13:00', 'MATES')]), m1)?.key === `${MON}|m2`);
check('sense sessió següent', nextSession(g(undefined, []), m1) === null);

{
  const before = { '2027-01-13|m3': { text: 'Decimals', status: 'DONE', start: '09:00', end: '10:00' }, [`${MON}|c1`]: { text: 'Lectura', start: '10:00', end: '11:00' } };
  const plans = withSession(g(before), m1, { text: ' Fraccions ', status: 'PARTIAL', carry: 'ex. 5' });
  check('passar el pendent: s\'afegeix a dalt i no toca res més', plans['2027-01-13|m3'].text === 'Pendent del 11/1: ex. 5\nDecimals' && plans['2027-01-13|m3'].status === 'DONE' && plans[`${MON}|m1`].text === 'Fraccions' && plans[`${MON}|m1`].carriedTo === '2027-01-13|m3' && plans[`${MON}|c1`].text === 'Lectura');
  check('no canvia l\'original', !(`${MON}|m1` in before) && before['2027-01-13|m3'].text === 'Decimals');
  check('a mitges i passada: ja no és pendent', pendingSessions(g(plans)).length === 0);
  check('a mitges sense passar: pendent', pendingSessions(g(withSession(g(), m1, { text: 'x', status: 'PARTIAL' }))).length === 1);
  check('buidar la sessió la treu', !(m1.key in withSession(g(plans), m1, { text: '  ' })));
  const gone = sessionsBetween(g(plans, []), MON, MON);
  check('treure l\'hora no s\'endú el que s\'hi va escriure', gone.length === 2 && gone.every(s => s.outOfTimetable) && gone[0].subject === 'MATES' && gone[0].start === '09:00');
  const long = 'x'.repeat(5000);
  check('el que es passa no es retalla', withSession(g({ '2027-01-13|m3': { text: long, start: '09:00', end: '10:00' } }), m1, { text: 'a', status: 'PARTIAL', carry: 'b' })['2027-01-13|m3'].text.endsWith(long));
}
{
  const r = restoredPlans({ a: { text: 'nou' }, c: { text: 'c' } }, { a: { text: 'vell' }, b: { text: 'b' } }) as any;
  check('recuperar del registre: no es perd la d\'ara', r.a.text === 'nou\nvell' && r.b.text === 'b' && r.c.text === 'c');
}
check('l\'esquema de còpies ho conserva', (() => { const x = groupSchema.parse({ id: 'g', name: '5è', academicYear: '2026-2027', createdAt: T0, updatedAt: T0, timetable: [slot('m1', 1, '09:00', '10:00')], sessionPlans: { k: { text: 'a', start: '09:00', end: '10:00' } } }) as any; return x.timetable[0].start === '09:00' && x.sessionPlans.k.text === 'a'; })());
{
  const cls = (plans: any, updatedAt: string): ClassState => ({ group: { ...g(plans), createdAt: T0, updatedAt } as any, students: [], activities: [], grades: [] });
  const p = (text: string) => ({ text, start: '09:00', end: '10:00' });
  const r = mergeClass(cls({ a: p('1'), b: p('2') }, T1), cls({ a: p('1'), c: p('3') }, T2), T0, cls({ a: p('1') }, T0));
  check('dos docents programen sessions diferents alhora: totes dues', Object.keys(r.state.group.sessionPlans!).sort().join() === 'a,b,c' && r.conflicts.length === 0);
  const same = mergeClass(cls({ a: p('x') }, T1), cls({ a: p('y') }, T2), T0, cls({ a: p('1') }, T0));
  check('la mateixa sessió: guanya la més recent i l\'altra queda anotada', same.state.group.sessionPlans!.a.text === 'y' && same.conflicts[0].fields?.join() === 'sessionPlans');
}

// Dies no lectius
{
  const off = [{ id: 'n', from: '2027-01-12', to: '2027-01-18', label: 'Neu' }];
  const withOff = (plans?: any) => ({ ...g(plans), daysOff: off });
  check('en un dia no lectiu no hi ha sessions', sessionsBetween(withOff(), MON, addDays(MON, 7)).map(s => s.date).every(d => d === MON));
  check('el pendent bota al primer dia de classe', nextSession(withOff(), m1)?.key === '2027-01-20|m3');
  const kept = sessionsBetween(withOff({ '2027-01-13|m3': { text: 'escrit', start: '09:00', end: '10:00' } }), '2027-01-13', '2027-01-13');
  check('el que s\'hi havia escrit no s\'amaga', kept.length === 1 && kept[0].dayOff === true && !kept[0].outOfTimetable);
  check('primer i darrer dia hi compten', !!dayOffOn(withOff(), '2027-01-12') && !!dayOffOn(withOff(), '2027-01-18') && !dayOffOn(withOff(), '2027-01-19') && !dayOffOn(withOff(), MON));
  check('dates al revés, buides o d\'un altre any', !!dayOffProblem('2027-01-02', '2027-01-01') && !!dayOffProblem('', '') && !!dayOffProblem('2026-12-22', '2028-01-07') && dayOffProblem(MON, MON) === null);
  check('valors il·legibles del fitxer: es boten', daysOffOf({ daysOff: [null, { id: 'x' }, { id: 'y', from: 'a', to: 'b' }, off[0]] as any }).length === 1 && daysOffOf({ daysOff: 'x' as any }).length === 0);
}
