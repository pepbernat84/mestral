/**
 * tests/gestib-transfer.test.ts
 * Recorregut per passar les notes al GestIB alumne per alumne, i l'avís quan una nota
 * que ja s'hi havia passat canvia.
 */
import { check } from './helpers';
import {
  GestibTransfer, describeChange, firstToDo, gestibName, gestibOrder, marksFromOldProgress, newChanges, nextToDo, oldProgress, roundForGestib,
} from '../src/services/gestib/gestib-transfer';
import { scorersByTerm } from '../src/services/calculations/group-scoring';
import { termAreaKey } from '../src/services/calculations/term-area';
import { withEntry } from '../src/services/students/student-entries';
import type { Activity, GradeValue, Group, Student } from '../src/types/models';

const st = (id: string, name: string, firstSurname: string, secondSurname?: string) =>
  ({ id, name, firstSurname, secondSurname, fullName: `${firstSurname} ${secondSurname ?? ''}, ${name}` });
const list = [st('a', 'Biel', 'Àlvarez', 'Pons'), st('b', 'Aina', 'Alcover', 'Roig'), st('c', 'Pau', 'Ollers'), st('d', 'Joan', 'Alcover', 'Pizà'), st('e', 'Marta', "d'Abadal")];
check('ordre del GestIB: per llinatges (els accents no compten; «d\'Abadal» va a la D)',
  gestibOrder(list).map(s => s.id).join() === 'd,b,a,e,c', gestibOrder(list).map(s => s.id).join());
check('nom com al GestIB', gestibName(st('x', 'Aina', 'Alcover', 'Roig')) === 'Alcover Roig, Aina' && gestibName(st('y', 'Pau', 'Ollers')) === 'Ollers, Pau');
check('nota entera per a secundària', roundForGestib(6.5) === 7 && roundForGestib(6.49) === 6 && roundForGestib(4.5) === 5);

// ---------------------------------------------------------------- una classe amb notes

const base = { createdAt: '', updatedAt: '', isDeleted: false };
const primaria = { ...base, id: 'g', name: '6è A', academicYear: '2026-27', stage: 'EP', gradingMode: 'QUALITATIVE' } as unknown as Group;
const activity = (id: string, subject: string, term: string, more: Partial<Activity> = {}) =>
  ({ ...base, id, groupId: 'g', title: id, code: id.toUpperCase(), date: '2026-10-01', evaluationType: 'NUMERIC', subject, term, weight: 1, config: { numericConfig: { maxScore: 10 } }, ...more }) as unknown as Activity;
const student = (id: string, marks?: Student['gestibMarks']) => ({ ...base, ...st(id, id, id), groupId: 'g', ...(marks ? { gestibMarks: marks } : {}) }) as unknown as Student;
type Scores = Record<string, number>;
const transferOf = (group: Group, activities: Activity[], scores: Scores) => new GestibTransfer(group, scorersByTerm({
  adjusted: {},
  group, activities,
  resolveGradeValue: (s, a) => (scores[`${s}:${a}`] === undefined ? null : ({ type: 'NUMERIC', score: scores[`${s}:${a}`], maxScore: 10 }) as GradeValue),
}));

const activities = [activity('a1', 'MATES', 'T1'), activity('a2', 'MATES', 'T1'), activity('a3', 'CATALA', 'T1'), activity('a4', 'MATES', 'T2')];
const scores: Scores = { 's1:a1': 7, 's1:a2': 7.5, 's1:a3': 9.5, 's2:a1': 4 };
const t = transferOf(primaria, activities, scores);
const AN = t.mark('s1', 'T1', 'MATES');
check('va al GestIB el nivell que es veu a la graella', AN === t.grade('s1', 'T1', 'MATES')!.levelCode && AN !== '' && t.mark('s2', 'T1', 'MATES') !== AN);
check('un alumne sense nota hi va buit', t.mark('s3', 'T1', 'MATES') === '' && t.mark('s1', 'T2', 'MATES') === '');

const K = termAreaKey('T1', 'MATES');
check('sense marca: pendent; amb la mateixa nota: fet', t.status(student('s1'), 'T1', 'MATES') === 'PENDING' && t.status(student('s1', { [K]: { mark: AN } }), 'T1', 'MATES') === 'DONE');
check('la marca és de cada trimestre i àrea', t.status(student('s1', { [K]: { mark: AN } }), 'T1', 'CATALA') === 'PENDING' && t.status(student('s1', { [K]: { mark: AN } }), 'T2', 'MATES') === 'PENDING');

const passedAll = [student('s1', { [K]: { mark: AN } }), student('s2', { [K]: { mark: t.mark('s2', 'T1', 'MATES') } }), student('s3', { [K]: { mark: '' } })];
check('acabades de passar, cap canvi', t.changes(passedAll).length === 0);

const decimals = transferOf(primaria, activities, { ...scores, 's1:a2': 7.8 });
check('si canvien els decimals però no el nivell, no s\'avisa: al GestIB hi ha el mateix',
  decimals.grade('s1', 'T1', 'MATES')!.score !== t.grade('s1', 'T1', 'MATES')!.score && decimals.changes(passedAll).length === 0);

const lower = transferOf(primaria, activities, { ...scores, 's1:a2': 0 });
const [change] = lower.changes(passedAll);
check('si canvia el nivell, s\'avisa amb el que hi ha al GestIB i el que hi toca', lower.changes(passedAll).length === 1
  && change.studentId === 's1' && change.term === 'T1' && change.area === 'MATES' && change.passed === AN && change.now === lower.mark('s1', 'T1', 'MATES') && change.now !== AN);
check('es diu en català', describeChange({ passed: 'AN', now: 'AS' }) === 'hi ha AN i ara és AS' && describeChange({ passed: '', now: 'AS' }) === 'hi és sense nota i ara és AS' && describeChange({ passed: 'AN', now: '' }) === 'hi ha AN i ara no té nota');

const lateGrade = transferOf(primaria, activities, { ...scores, 's3:a1': 8 });
check('un que hi havia anat sense nota i ara en té, també', lateGrade.changes(passedAll).map(c => `${c.studentId}:${c.passed}`).join() === 's3:');
const without = transferOf(primaria, activities, { 's2:a1': 4 });
check('i un que en tenia i ara no', without.changes(passedAll).map(c => `${c.studentId}:${c.now}`).join() === 's1:');
check('una nota d\'un altre trimestre no hi té res a veure', transferOf(primaria, activities, { ...scores, 's1:a4': 0 }).changes(passedAll).length === 0);

// --- l'avaluació ja està tancada: es deixa com està
const kept = [withEntry(passedAll[0], 'gestibMarks', K, { mark: AN, keptFor: change.now })];
check('«Deixar-hi AN»: no es torna a avisar', lower.changes(kept).length === 0 && lower.status(kept[0], 'T1', 'MATES') === 'DONE');
const again = transferOf(primaria, activities, { ...scores, 's1:a2': 4 });
check('però sí si torna a canviar, i encara diu el que hi ha de veritat', again.mark('s1', 'T1', 'MATES') !== change.now && again.mark('s1', 'T1', 'MATES') !== AN && again.changes(kept)[0]?.passed === AN);
check('si torna a ser com al GestIB, està fet', t.status(kept[0], 'T1', 'MATES') === 'DONE');

// --- classe numèrica
const eso = { ...primaria, stage: 'ESO', gradingMode: 'NUMERIC' } as unknown as Group;
const num = transferOf(eso, activities, scores);
const numPassed = [student('s1', { [K]: { mark: num.mark('s1', 'T1', 'MATES') } })];
check('amb notes numèriques hi va l\'enter', num.mark('s1', 'T1', 'MATES') === '7' && num.mark('s2', 'T1', 'MATES') === '4');
check('de 7,25 a 7,4 continua essent un 7', transferOf(eso, activities, { ...scores, 's1:a2': 7.8 }).changes(numPassed).length === 0);
check('de 7,25 a 7,75 ja és un 8', transferOf(eso, activities, { ...scores, 's1:a2': 8.5 }).changes(numPassed)[0]?.now === '8');
check('si la classe passa de nivells a nombres no es pot comparar: no s\'avisa de tota la classe', num.changes(passedAll.slice(0, 2)).length === 0 && t.changes(numPassed).length === 0);

// --- àrees
const custom = { ...primaria, customSubjects: [{ code: 'ROBOTICA', label: 'Robòtica', shortLabel: 'Robòtica', icon: 'folder', color: '' }] } as unknown as Group;
const rob = termAreaKey('T1', 'ROBOTICA');
check('una àrea que s\'ha tret de la classe no avisa', t.changes([student('s1', { [rob]: { mark: 'AE' } })]).length === 0 && transferOf(custom, activities, scores).changes([student('s1', { [rob]: { mark: 'AE' } })]).length === 1);
check('àrees d\'un trimestre: les que tenen activitats i les que ja s\'havien passat',
  t.subjects([student('s1')], 'T1').map(s => s.code).sort().join() === 'CATALA,MATES'
  && t.subjects([student('s1', { [termAreaKey('T2', 'ANGLES')]: { mark: 'AN' } })], 'T2').map(s => s.code).sort().join() === 'ANGLES,MATES');
const several = lower.changes([student('s1', { [termAreaKey('T2', 'MATES')]: { mark: 'AN' }, [termAreaKey('T1', 'MATES')]: { mark: AN }, [termAreaKey('T1', 'CATALA')]: { mark: 'NA' } })]);
check('els canvis van per trimestre i, dins, en l\'ordre de les àrees', several.length === 3 && several[2].term === 'T2' && several.slice(0, 2).every(c => c.term === 'T1'));
check('una clau estranya no fa res', t.changes([student('s1', { 'T9|MATES': { mark: 'AN' }, 'MATES': { mark: 'AN' } })]).length === 0);
check('trimestres amb notes', t.gradedTerms(passedAll).join() === 'T1' && transferOf(primaria, activities, { ...scores, 's1:a4': 5 }).gradedTerms(passedAll).join() === 'T1,T2' && transferOf(primaria, activities, {}).gradedTerms(passedAll).length === 0);
{
  const received = { ...primaria, receivedAreaGrades: [{ id: 'EF|T1', area: 'EF', areaLabel: 'Educació Física', term: 'T1', teacherName: 'X', sourceGroupName: '6è', receivedAt: '', grades: { s1: { score: 9.5 } } }] } as unknown as Group;
  const r = transferOf(received, activities, scores);
  const ef = student('s1', { [termAreaKey('T1', 'EF')]: { mark: r.mark('s1', 'T1', 'EF') } });
  check('la nota rebuda d\'un especialista també hi va, i si n\'envia una altra s\'avisa', ef.gestibMarks!['T1|EF'].mark === 'AE'
    && r.changes([ef]).length === 0
    && transferOf({ ...received, receivedAreaGrades: [{ ...received.receivedAreaGrades![0], grades: { s1: { score: 3 } } }] } as Group, activities, scores).changes([ef])[0]?.now === 'NA');
}

// ---------------------------------------------------------------- recórrer la llista

check('es comença pel que ha canviat i, si no, pel que falta', firstToDo(['DONE', 'PENDING', 'CHANGED']) === 2 && firstToDo(['DONE', 'PENDING']) === 1 && firstToDo(['DONE']) === -1);
check('el següent salta els fets i torna a començar', nextToDo(['PENDING', 'DONE', 'CHANGED'], 0) === 2 && nextToDo(['PENDING', 'PENDING', 'DONE'], 1) === 0 && nextToDo(['DONE', 'PENDING', 'DONE'], 1) === -1);

const at = (area: string, studentId = 's1') => ({ studentId, term: 'T1' as const, area, passed: 'AN', now: 'AS' });
check('s\'avisa quan una àrea que estava al dia deixa d\'estar-hi, i no de cada nota', newChanges([], [at('MATES')]).length === 1
  && newChanges([at('MATES')], [at('MATES'), at('MATES', 's2')]).length === 0
  && newChanges([at('MATES')], [at('MATES'), at('CATALA')]).map(c => c.area).join() === 'CATALA');

const cleared = withEntry(student('s1', { [K]: { mark: AN } }), 'gestibMarks', K, null);
check('desmarcar el darrer no deixa cap rastre a la fitxa', !('gestibMarks' in cleared));
check('marcar no toca les altres àrees', Object.keys(withEntry(student('s1', { [K]: { mark: AN } }), 'gestibMarks', termAreaKey('T2', 'MATES'), { mark: 'AE' }).gestibMarks!).length === 2);

// ---------------------------------------------------------------- el progrés d'abans (v1.70)

const memory = (data: Record<string, string>) => ({ length: Object.keys(data).length, key: (i: number) => Object.keys(data)[i] ?? null, getItem: (k: string) => data[k] ?? null });
const old = oldProgress('g', memory({
  'mestral_gestib_done_v1:g:T1:MATES': '["s1","s2","esborrat"]',
  'mestral_gestib_done_v1:g:ALL:CATALA': '["s1"]',
  'mestral_gestib_done_v1:g:T1:ANGLES': 'no és json',
  'mestral_gestib_done_v1:g2:T1:MATES': '["s1"]',
  'mestral_app_settings': '{}',
}));
check('del navegador es llegeix només el progrés d\'aquesta classe', old.length === 3 && old.every(p => p.storageKey.includes(':g:')) && old.find(p => p.area === 'ANGLES')?.ids.length === 0);
const adopted = marksFromOldProgress(old, t, [student('s1'), student('s2')]);
check('els que ja estaven fets hi queden, amb la nota d\'ara', adopted.size === 2 && adopted.get('s1')?.[K]?.mark === AN && adopted.get('s2')?.[K]?.mark === t.mark('s2', 'T1', 'MATES'));
check('«Tot el curs» amb notes d\'un sol trimestre era aquell trimestre', adopted.get('s1')?.['T1|CATALA'] !== undefined && adopted.get('s1')?.['ALL|CATALA'] === undefined);
check('i amb notes de dos trimestres, no', marksFromOldProgress(old, transferOf(primaria, activities, { ...scores, 's1:a4': 5 }), [student('s1')]).get('s1')?.['ALL|CATALA'] !== undefined);
