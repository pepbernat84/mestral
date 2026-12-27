/**
 * tests/adjusted-grades.test.ts
 * Nota final d'una àrea ajustada pel docent: què mana, com queda la mitjana global, quan
 * s'ha de tornar a mirar i quins alumnes són a la frontera d'un nivell.
 */
import { check } from './helpers';
import { AdjustedGrades, adjustedGradesOf, describeNear, isOutdated, nearNext, scoreForLevel } from '../src/services/grades/adjusted-grades';
import { GroupScorer, ScoreExplanation, scorersByTerm } from '../src/services/calculations/group-scoring';
import { Term, termAreaKey } from '../src/services/calculations/term-area';
import { GestibTransfer } from '../src/services/gestib/gestib-transfer';
import { buildAreaGradesFile } from '../src/services/area-grades/area-grades-file';
import { buildGridCsv } from '../src/services/export/grid-export';
import { DEFAULT_QUALITATIVE_LEVELS as LEVELS } from '../src/types/models';

const near = (a: number | null | undefined, b: number) => typeof a === 'number' && Math.abs(a - b) < 1e-6;

// ---------------------------------------------------------------- la nota que correspon a un nivell

check('de 6,9 a AN: un 7, el mínim que cal', scoreForLevel(LEVELS, 'AN', 6.9) === 7 && scoreForLevel(LEVELS, 'AE', 3) === 9);
check('de 7,2 a AS: un 6,9', scoreForLevel(LEVELS, 'AS', 7.2) === 6.9 && scoreForLevel(LEVELS, 'NA', 5) === 4.9);
check('si ja és d\'aquell nivell, la calculada', scoreForLevel(LEVELS, 'AS', 6.94) === 6.94);
check('un 6,995 es veu com a 7: ja és AN', scoreForLevel(LEVELS, 'AN', 6.995) === 7);
check('sense nota calculada, la que val el nivell', scoreForLevel(LEVELS, 'AN', null) === 7.5 && scoreForLevel(LEVELS, 'NA', null) === 3.5);
const own = [{ code: 'NT', label: 'Notable', shortLabel: 'NT', color: '', minScoreThreshold: 7 }, { code: 'BE', label: 'Bé', shortLabel: 'BE', color: '', minScoreThreshold: 6.95 }, { code: 'SU', label: 'Suficient', shortLabel: 'SU', color: '', minScoreThreshold: 5 }] as any;
check('escala pròpia amb dos llindars ben junts: no se\'n surt', scoreForLevel(own, 'BE', 8) === 6.95 && scoreForLevel(own, 'SU', 8) === 6.85);

// ---------------------------------------------------------------- a la frontera

check('a dues dècimes o menys del nivell següent', nearNext(6.9, LEVELS)?.target === 'AN' && nearNext(6.9, LEVELS)?.gap === 0.1 && nearNext(6.8, LEVELS)?.gap === 0.2 && nearNext(6.79, LEVELS) === null);
check('la que ja hi arriba (també la que es veu com a 7) no és a la frontera', nearNext(7, LEVELS) === null && nearNext(6.996, LEVELS) === null && nearNext(9.9, LEVELS) === null);
check('amb notes numèriques, l\'enter que va al GestIB', nearNext(6.4, null)?.target === '7' && nearNext(6.5, null) === null && nearNext(4.45, null)?.gap === 0.05 && nearNext(9.4, null)?.target === '10' && nearNext(9.6, null) === null);
check('el nivell més baix no és el següent de ningú', nearNext(0.4, [...own.slice(0, 2), { ...own[2], minScoreThreshold: 0.5 }]) === null);
check('es diu en català', describeNear({ gap: 0.1, target: 'AN' }) === 'a 0,1 de l\'AN' && describeNear({ gap: 0.05, target: '5' }) === 'a 0,05 del 5' && describeNear({ gap: 0.1, target: '1' }) === 'a 0,1 de l\'1' && describeNear({ gap: 0.1, target: '10' }) === 'a 0,1 del 10' && describeNear({ gap: 0.2, target: 'NT' }) === 'a 0,2 del NT');

// ---------------------------------------------------------------- quan s'ha de tornar a mirar

const adj = (score: number, calculated: number | null, more = {}) => ({ score, calculated, at: '2026-12-27T10:00:00.000Z', ...more });
const mark = (s: number) => (s >= 7 ? 'AN' : s >= 5 ? 'AS' : 'NA');
check('si el càlcul dona el mateix, o gairebé, l\'ajust continua valent', !isOutdated(adj(7, 6.9), 6.9, mark) && !isOutdated(adj(7, 6.9), 6.8, mark) && !isOutdated(adj(7, 6.9), 6.9000000001, mark));
check('si el càlcul ja dona un altre nivell, s\'ha de mirar', isOutdated(adj(7, 6.9), 7.8, mark) && isOutdated(adj(7, 6.9), 4, mark));
check('i si ja arriba a la nota ajustada, també (en lloc de pujar-la, la baixaria)', isOutdated(adj(8, 7.2), 8.5, mark) && isOutdated(adj(8, 7.2), 8, mark) && !isOutdated(adj(8, 7.2), 7.5, mark));
check('posada a mà sense cap nota: es mira quan n\'hi ha', !isOutdated(adj(5, null), null, mark) && isOutdated(adj(5, null), 6, mark) && isOutdated(adj(5, 4.8), null, mark));

// ---------------------------------------------------------------- el càlcul de la classe

const meta = { createdAt: '', updatedAt: '', isDeleted: false };
const group = (more = {}) => ({ id: 'g', name: '6è', academicYear: '', gradingMode: 'QUALITATIVE', ...meta, ...more }) as any;
const act = (id: string, subject: string, more = {}) => ({ id, groupId: 'g', title: id, code: id.toUpperCase(), date: '2026-10-01', term: 'T1', weight: 1, subject, evaluationType: 'NUMERIC', ...meta, ...more }) as any;
type Values = Record<string, number>;
const build = (acts: any[], values: Values, adjusted: AdjustedGrades = {}, term: Term = 'T1', g = group()) => new GroupScorer({
  group: g, activities: acts, term, adjusted, resolveGradeValue: (_s, a) => (values[a] === undefined ? null : { type: 'NUMERIC', score: values[a], maxScore: 10 } as any),
});
const one = (area: string, a: ReturnType<typeof adj>, term: Term = 'T1'): AdjustedGrades => ({ s1: { [termAreaKey(term, area)]: a } });

const acts = [act('m1', 'MATES'), act('m2', 'MATES'), act('c1', 'CATALA')];
const values = { m1: 6.8, m2: 7, c1: 5 }; // Mates 6,9 (AS) · Català 5
const plain = build(acts, values);
const adjusted = build(acts, values, one('MATES', adj(7, 6.9)));
check('(sense ajust, el càlcul de sempre)', near(plain.areaScore('s1', acts, 'MATES')?.score, 6.9) && plain.areaScore('s1', acts, 'MATES')?.levelCode === 'AS' && near(plain.finalScore('s1', acts)?.score, (6.8 + 7 + 5) / 3));
check('la nota de l\'àrea és la ajustada, amb el seu nivell', adjusted.areaScore('s1', acts, 'MATES')?.score === 7 && adjusted.areaScore('s1', acts, 'MATES')?.levelCode === 'AN');
check('les altres àrees i els altres alumnes no canvien', adjusted.areaScore('s1', acts, 'CATALA')?.score === 5 && near(adjusted.areaScore('s2', acts, 'MATES')?.score, 6.9));
{
  // Dos trimestres: Mates en té de tots dos, Català només del 1r
  const year = [...acts, act('m3', 'MATES', { term: 'T2' }), act('c2', 'CATALA', { term: 'T2' })];
  const v = { ...values, m3: 6.9 };
  const both = { s1: { 'T1|MATES': adj(7, 6.9), 'T1|CATALA': adj(5.5, 5) } };
  const all = build(year, v, both, 'ALL');
  check('l\'ajust d\'un trimestre no passa a l\'altre ni a la nota de tot el curs', near(all.areaScore('s1', year, 'MATES')?.score, 6.9) && all.adjustTerm('s1', 'MATES') === 'ALL'
    && near(build(year, v, both, 'T2').areaScore('s1', year.filter(a => a.term === 'T2'), 'MATES')?.score, 6.9));
  check('però mentre l\'alumne només té notes d\'un trimestre a l\'àrea, la de tot el curs és aquella', all.areaScore('s1', year, 'CATALA')?.score === 5.5 && all.adjustTerm('s1', 'CATALA') === 'T1'
    && build(acts, values, one('MATES', adj(7, 6.9)), 'ALL').areaScore('s1', acts, 'MATES')?.score === 7);
  check('la nota final de curs té el seu propi ajust, que mana', build(year, v, one('MATES', adj(8, 6.9), 'ALL'), 'ALL').areaScore('s1', year, 'MATES')?.score === 8
    && build(acts, values, { s1: { 'ALL|MATES': adj(8, 6.9), 'T1|MATES': adj(7, 6.9) } }, 'ALL').areaScore('s1', acts, 'MATES')?.score === 8);
  check('un alumne sense cap nota: el trimestre de les activitats de l\'àrea, si només n\'hi ha d\'un', build(acts, {}, {}, 'ALL').adjustTerm('s1', 'MATES') === 'T1'
    && build(year, {}, {}, 'ALL').adjustTerm('s1', 'MATES') === 'ALL' && build(acts, {}, {}, 'ALL').adjustTerm('s1', 'EF') === 'ALL');
}
const a1 = adjusted.adjustment('s1', acts, 'MATES');
check('es continua sabent què dona el càlcul', near(a1?.calculated?.score, 6.9) && a1?.calculated?.levelCode === 'AS' && a1?.outdated === false && adjusted.adjustment('s1', acts, 'CATALA') === null);
check('si canvia una nota, es diu', build(acts, { ...values, m2: 9 }, one('MATES', adj(7, 6.9))).adjustment('s1', acts, 'MATES')?.outdated === true);

// --- la mitjana global
const G = (values: Values, a: AdjustedGrades = {}, list = acts, g = group()) => build(list, values, a, 'T1', g).finalScore('s1', list)?.score;
check('pujar Mates una dècima puja la global el que pesa Mates (2 de 3 activitats)', near(G(values, one('MATES', adj(7, 6.9))), (6.8 + 7 + 5) / 3 + 0.1 * (2 / 3)));
check('amb una sola àrea, la global és la ajustada', near(G({ m1: 6.8, m2: 7 }, one('MATES', adj(7, 6.9)), acts.slice(0, 2)), 7));
check('totes les àrees ajustades a 5: la global és 5', near(G({ m1: 3, m2: 3.4, c1: 4 }, { s1: { 'T1|MATES': adj(5, 3.2), 'T1|CATALA': adj(5, 4) } }), 5));
{
  const project = [...acts, act('p', 'MATES', { subjects: ['MATES', 'CATALA'] })];
  const v = { ...values, p: 8 };
  const calc = (6.8 + 7 + 8) / 3;
  check('un projecte de dues àrees només es mou per la meitat que li toca', near(G(v, one('MATES', adj(calc + 0.3, calc)), project), (6.8 + 7 + 5 + 8) / 4 + (0.3 + 0.3 + 0.15) / 4));
}
check('una àrea posada a mà sense cap nota: la global és la mitjana de les àrees', near(G({ m1: 6, m2: 8 }, one('CATALA', adj(5, null))), (7 + 5) / 2));
check('i si no en té cap de cap àrea però totes són posades a mà, també en té', near(G({}, { s1: { 'T1|MATES': adj(6, null), 'T1|CATALA': adj(5, null) } }), 5.5));
check('mai surt de 0 a 10', G({ m1: 10, m2: 0, c1: 10 }, one('MATES', adj(10, 5)))! <= 10);

// --- qui mana
const received = { receivedAreaGrades: [{ id: 'MATES|T1', area: 'MATES', areaLabel: 'Mates', term: 'T1', teacherName: 'X', sourceGroupName: '6è', receivedAt: '', grades: { s1: { score: 8 } } }] };
const withReceived = build(acts, values, one('MATES', adj(7, 6.9)), 'T1', group(received));
check('la nota de l\'especialista mana sobre l\'ajust', withReceived.areaScore('s1', acts, 'MATES')?.score === 8 && withReceived.adjustment('s1', acts, 'MATES') === null && withReceived.explain('s1', acts, ['MATES']).kind === 'received');
const formula = [...acts.slice(0, 2), act('f', 'MATES', { evaluationType: 'CALCULATED', isAreaGrade: true, weight: 0, config: { calculatedConfig: { formula: 'MAX(M1, M2)', decimalPlaces: 2 } } })];
const f = build(formula, values, one('MATES', adj(7.5, 7)));
check('l\'ajust mana sobre la fórmula de l\'àrea, i se\'n sap el resultat', f.areaScore('s1', formula, 'MATES')?.score === 7.5 && f.adjustment('s1', formula, 'MATES')?.calculated?.score === 7);
const cats = { gradeCategories: [{ id: 'k1', name: 'Exàmens', percent: 70, area: 'MATES' }, { id: 'k2', name: 'Treball', percent: 30, area: 'MATES' }] };
const catActs = [act('m1', 'MATES', { categoryByArea: { MATES: 'k1' } }), act('m2', 'MATES', { categoryByArea: { MATES: 'k2' } }), acts[2]];
const c = build(catActs, values, one('MATES', adj(7, 6.86)), 'T1', group(cats));
check('i sobre les categories; la global continua essent la mitjana de les àrees', c.areaScore('s1', catActs, 'MATES')?.score === 7 && near(c.finalScore('s1', catActs)?.score, 6) && near(c.adjustment('s1', catActs, 'MATES')?.calculated?.score, 6.8 * 0.7 + 7 * 0.3));

// --- l'explicació diu el mateix que es veu
const ex = adjusted.explain('s1', acts, ['MATES']);
check('explicació d\'una àrea ajustada: la decidida i, a dins, com es calcula', ex.kind === 'adjusted' && ex.score === 7 && ex.calculated.kind === 'weighted' && near(ex.calculated.score, 6.9) && ex.adjustment.adjusted.calculated === 6.9);
const global = adjusted.explain('s1', acts);
check('explicació de la global: diu quina àrea hi va ajustada', global.kind === 'weighted' && near(global.score, adjusted.finalScore('s1', acts)!.score) && global.adjusted?.map(x => `${x.area}:${x.score}`).join() === 'MATES:7');
check('sense ajustos, l\'explicació és la de sempre', JSON.stringify(Object.keys(plain.explain('s1', acts))) === JSON.stringify(['kind', 'score', 'activities']));
const byHand = build(acts, { m1: 6, m2: 8 }, one('CATALA', adj(5, null))).explain('s1', acts);
check('amb una àrea posada a mà, s\'expliquen les àrees', byHand.kind === 'areas' && near(byHand.score, 6) && byHand.areas.find(a => a.area === 'CATALA')?.detail.kind === 'adjusted');

// --- va a tot arreu
const students = [{ id: 's1', name: 'Aina', firstSurname: 'Pons', fullName: 'Pons, Aina', groupId: 'g', ...meta }, { id: 's2', name: 'Biel', firstSurname: 'Roig', fullName: 'Roig, Biel', groupId: 'g', ...meta }] as any[];
const transferOf = (a: AdjustedGrades) => new GestibTransfer(group(), scorersByTerm({ group: group(), activities: acts, adjusted: a, resolveGradeValue: (_s, id) => ({ type: 'NUMERIC', score: (values as Values)[id], maxScore: 10 } as any) }));
check('al GestIB hi va la nota ajustada, i ajustar-ne una que ja hi era avisa', transferOf(one('MATES', adj(7, 6.9))).mark('s1', 'T1', 'MATES') === 'AN'
  && transferOf(one('MATES', adj(7, 6.9))).changes([{ id: 's1', gestibMarks: { 'T1|MATES': { mark: 'AS' } } }])[0]?.now === 'AN');
const file = buildAreaGradesFile({ group: group(), students, areas: [{ code: 'MATES', label: 'Mates' }], term: 'T1', teacherName: 'X', now: '', areaScore: (s, a) => adjusted.areaScore(s, acts, a) });
check('l\'especialista envia al tutor la nota ajustada', file.students[0].grades.MATES.score === 7 && file.students[0].grades.MATES.level === 'AN' && file.students[1].grades.MATES.score === 6.9);
const csv = buildGridCsv({
  students, activities: acts, scorer: adjusted, resolveGradeValue: (_s: string, id: string) => ({ type: 'NUMERIC', score: (values as Values)[id], maxScore: 10 } as any), codeOf: (a: any) => a.code,
  areas: [{ code: 'MATES', label: 'Mates' }], withLevels: true, finalScore: (id: string) => adjusted.areaScore(id, acts, 'MATES'),
} as any).split('\r\n');
check('i al full de càlcul', /;7;AN;7;AN$/.test(csv[1]) && /;6,9;AS;6,9;AS$/.test(csv[2]), csv.slice(0, 3).join(' | '));

// --- dades que no s'entenen
check('un ajust il·legible no compta', JSON.stringify(adjustedGradesOf([
  { id: 'a', adjustedGrades: { 'T1|MATES': adj(7, 6.9), 'T1|EF': { score: 77 } as any, 'T1|CATALA': null as any, 'T1|MEDI': { score: NaN } as any } }, { id: 'b' }, { id: 'c', adjustedGrades: {} },
])) === JSON.stringify({ a: { 'T1|MATES': adj(7, 6.9) } }));

// ---------------------------------------------------------------- classes a l'atzar

let seed = 20261227;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = <T>(list: T[]) => list[Math.floor(rnd() * list.length)];
const AREAS = ['MATES', 'CATALA', 'ANGLES'];
let bad = '';
const scoreOfExplanation = (e: ScoreExplanation) => e.score;
for (let i = 0; i < 3000 && !bad; i++) {
  const list = Array.from({ length: 1 + Math.floor(rnd() * 8) }, (_, k) => {
    const subjects = AREAS.filter(() => rnd() < 0.4);
    const main = subjects[0] ?? pick(AREAS);
    return act(`a${k}`, main, { weight: pick([0, 0.25, 1, 1, 2, 3]), ...(subjects.length > 1 ? { subjects } : {}) });
  });
  const v: Values = {};
  for (const a of list) if (rnd() < 0.8) v[a.id] = Math.round(rnd() * 1000) / 100;
  const base = build(list, v);
  const own: Record<string, ReturnType<typeof adj>> = {};
  for (const area of AREAS) if (rnd() < 0.5) own[`T1|${area}`] = adj(Math.round(rnd() * 100) / 10, base.areaScore('s1', list, area)?.score ?? null);
  const s = build(list, v, Object.keys(own).length ? { s1: own } : {});
  const final = s.finalScore('s1', list)?.score ?? null;
  for (const area of AREAS) {
    const x = own[`T1|${area}`];
    const got = s.areaScore('s1', list, area)?.score ?? null;
    if (x ? got !== x.score : got !== (base.areaScore('s1', list, area)?.score ?? null)) bad = `àrea ${area}`;
    if (scoreOfExplanation(s.explain('s1', list, [area])) !== got) bad = `explicació de ${area}`;
  }
  if (scoreOfExplanation(s.explain('s1', list)) !== final) bad = 'explicació de la global';
  if (final !== null && !(final >= 0 && final <= 10)) bad = `global fora d'escala: ${final}`;
  const used = Object.keys(own).filter(k => list.some(a => (a.subjects ?? [a.subject]).includes(k.slice(3))));
  if (used.length === 0 && final !== (base.finalScore('s1', list)?.score ?? null)) bad = 'la global ha canviat sense cap ajust';
  // Pujar un ajust no pot baixar mai la global
  const up = pick(used);
  if (up && final !== null) {
    const more = build(list, v, { s1: { ...own, [up]: { ...own[up], score: Math.min(10, own[up].score + 1) } } }).finalScore('s1', list)!.score;
    if (more < final - 1e-9) bad = `pujar ${up} ha baixat la global de ${final} a ${more}`;
  }
  if (bad) bad += ` (cas ${i})`;
}
check('3.000 classes a l\'atzar: l\'àrea dona l\'ajust, la global hi quadra i l\'explicació diu el mateix', bad === '', bad);
