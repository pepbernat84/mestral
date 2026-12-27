/**
 * tests/area-grades.test.ts — notes d'àrea de l'especialista al tutor.
 */
import { check } from './helpers';
import {
  areaGradesFileName, buildAreaGradesFile, matchStudents, mergeReceived, parseAreaGradesFile, receivedEntry, receivedFromFile,
} from '../src/services/area-grades/area-grades-file';
import { GroupScorer } from '../src/services/calculations/group-scoring';
import { COLLECTION_FIELDS, mergeFields } from '../src/services/gdrive/merge-entities';

const meta = { createdAt: '', updatedAt: '', isDeleted: false };
const st = (id: string, name: string, firstSurname: string, gestibId?: string) =>
  ({ id, groupId: 'g', name, firstSurname, fullName: `${firstSurname}, ${name}`, ...(gestibId ? { gestibId } : {}), ...meta }) as any;

// Especialista d'anglès: la seva classe
const spec = [st('a1', 'Marina', 'Alcover', 'G1'), st('a2', 'Pau', 'Bernat'), st('a3', 'Aina', 'Ferrer')];
const file = buildAreaGradesFile({
  group: { name: '5è A (Anglès)', academicYear: '2026-2027' },
  students: spec,
  areas: [{ code: 'ANGLES', label: 'Llengua Estrangera (Anglès)' }],
  term: 'T1',
  teacherName: ' Joana ',
  areaScore: (id) => ({ a1: { score: 8.456, levelCode: 'AN' }, a2: { score: 4 }, a3: null } as any)[id],
  now: '2026-12-01T00:00:00Z',
});
check('el fitxer porta la nota arrodonida i el nivell', file.students[0].grades.ANGLES.score === 8.46 && file.students[0].grades.ANGLES.level === 'AN' && file.teacherName === 'Joana');
check('qui no té nota hi surt sense nota', Object.keys(file.students[2].grades).length === 0);
check('es pot tornar a llegir', parseAreaGradesFile(JSON.parse(JSON.stringify(file))) !== null && parseAreaGradesFile({ kind: 'CLASS_STRUCTURE' }) === null);
check('nom del fitxer net', areaGradesFileName(file) === 'NotesArea_Llengua_5e_A_Angles_1r_trimestre.json', areaGradesFileName(file));

// Classe del tutor: codis i noms una mica diferents
const tutor = [st('t1', 'Marina', 'Alcover Pons', 'G1'), st('t2', 'Pau', 'BERNAT'), st('t3', 'Joan', 'Gomila')];
const m = matchStudents(file, tutor);
check('aparella pel codi del GestIB i pel nom (sense majúscules ni accents)', m.matched.map(x => x.student.id).join() === 't1,t2');
check('diu qui no ha trobat', m.unmatched.map(u => u.fullName).join() === 'Ferrer, Aina');
{
  // Dues alumnes amb el mateix nom i primer llinatge: les notes no es poden canviar de persona
  const two = { ...file, students: [
    { ...file.students[0], fullName: 'Pons Coll, Maria', name: 'Maria', firstSurname: 'Pons', secondSurname: 'Coll', gestibId: undefined },
    { ...file.students[0], fullName: 'Pons Mas, Maria', name: 'Maria', firstSurname: 'Pons', secondSurname: 'Mas', gestibId: 'G7' },
  ] };
  const cls = [{ ...st('t7', 'Maria', 'Pons', 'G7'), secondSurname: 'Mas', fullName: 'Pons Mas, Maria' }, { ...st('t8', 'Maria', 'Pons'), secondSurname: 'Coll', fullName: 'Pons Coll, Maria' }];
  check('homònimes: cada una la seva', matchStudents(two as any, cls).matched.map(x => x.student.id).join() === 't8,t7');
  check('si només hi ha l\'altra, no s\'hi posa', matchStudents({ ...two, students: [two.students[0]] } as any, [cls[0]]).matched.length === 0);
}

const received = receivedFromFile(file, m.matched, 'now');
check('una entrada per àrea i període', received.length === 1 && received[0].id === 'ANGLES|T1' && received[0].grades.t1.score === 8.46 && !received[0].grades.t3);
const again = mergeReceived(received, [{ ...received[0], teacherName: 'Joana (nou)' }]);
check('tornar-les a rebre substitueix (no duplica)', again.length === 1 && again[0].teacherName === 'Joana (nou)');
const withT2 = mergeReceived(received, [{ ...received[0], id: 'ANGLES|T2', term: 'T2' }]);
check('tot el curs: la del darrer trimestre', receivedEntry(withT2, 'ANGLES', 'ALL')!.term === 'T2' && receivedEntry(withT2, 'ANGLES', 'T1')!.term === 'T1' && !receivedEntry(withT2, 'ANGLES', 'T3'));

// Al tutor: la nota de l'especialista mana, i la nota global és la mitjana d'àrees
const acts = [
  { id: 'm1', groupId: 'g', code: 'A1', title: 'Control', date: '2026-10-01', term: 'T1', weight: 1, subject: 'MATES', evaluationType: 'NUMERIC', ...meta },
  { id: 'e1', groupId: 'g', code: 'A2', title: 'Speaking del tutor', date: '2026-10-01', term: 'T1', weight: 1, subject: 'ANGLES', evaluationType: 'NUMERIC', ...meta },
] as any[];
const scorer = new GroupScorer({
  adjusted: {},
  group: { id: 'g', name: '5è A', academicYear: '2026-2027', receivedAreaGrades: received, ...meta } as any,
  activities: acts,
  resolveGradeValue: (s, a) => ({ t1_m1: 6, t1_e1: 2, t3_m1: 7 } as any)[`${s}_${a}`] !== undefined ? { type: 'NUMERIC', score: ({ t1_m1: 6, t1_e1: 2, t3_m1: 7 } as any)[`${s}_${a}`] } as any : undefined,
  term: 'T1',
});
check('la nota de l\'àrea és la de l\'especialista', scorer.areaScore('t1', acts, 'ANGLES')?.score === 8.46);
check('qui no en té, la de les activitats', scorer.areaScore('t3', acts, 'ANGLES') === null);
check('nota global = mitjana de les àrees (6 i 8,46)', Math.abs((scorer.finalScore('t1', acts)?.score ?? 0) - (6 + 8.46) / 2) < 1e-9);
check('àrees amb nota, també sense activitats', new GroupScorer({ adjusted: {}, group: { id: 'g', receivedAreaGrades: received, ...meta } as any, activities: [], resolveGradeValue: () => undefined, term: 'T1' }).areasWithGrades([]).join() === 'ANGLES');
check('en un altre trimestre no compta', new GroupScorer({ adjusted: {}, group: { id: 'g', receivedAreaGrades: received, ...meta } as any, activities: acts, resolveGradeValue: () => undefined, term: 'T2' }).receivedFor('t1', 'ANGLES') === null);
const ex = scorer.explain('t1', acts, ['ANGLES']);
check('l\'explicació diu qui l\'ha enviada', ex.kind === 'received' && ex.teacherName === 'Joana');

// Sincronització: dos especialistes envien notes alhora a la mateixa classe → es queden totes dues
const g = (over: object, at: string) => ({ id: 'g', name: '5è A', academicYear: '2026-2027', createdAt: '', updatedAt: at, isDeleted: false, ...over }) as any;
const base = g({}, '2026-12-01T00:00:00Z');
const music = { ...received[0], id: 'MUSICA|T1', area: 'MUSICA' };
const merged = mergeFields(base, g({ receivedAreaGrades: received }, '2026-12-02T00:00:00Z'), g({ receivedAreaGrades: [music] }, '2026-12-03T00:00:00Z'), COLLECTION_FIELDS.group);
check('fusió: es conserven les de tots dos especialistes', merged.entity.receivedAreaGrades.map((r: any) => r.id).sort().join() === 'ANGLES|T1,MUSICA|T1' && !merged.overlap);
