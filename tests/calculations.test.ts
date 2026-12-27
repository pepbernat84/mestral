/**
 * tests/calculations.test.ts
 * Fórmules de columnes calculades, codis estables d'activitat i normalització de notes.
 */

import { check } from './helpers';
import { evaluateFormula, validateFormula } from '../src/services/calculations/formula-evaluator';
import {
  resolveActivityCodes,
  nextActivityCode,
  activitiesNeedingCode,
} from '../src/services/calculations/activity-codes';
import {
  normalizeGradeScore,
  qualitativeLevelScore,
  scoreToQualitativeLevel,
} from '../src/services/calculations/grade-normalization';
import { Activity, GradeValue, QualitativeLevelOption, Group, showsQualitativeLevels, getGroupSubjects } from '../src/types/models';
import { currentAcademicYear } from '../src/services/academic-year';
import { GroupScorer } from '../src/services/calculations/group-scoring';
import { formatNota } from '../src/services/calculations/format';
import { clusterDesks, placeTeamsOnDesks, reseatOnTemplateChange } from '../src/services/seating/team-placement';
import { generatePresetDesks } from '../src/services/seating/seating-templates';

// ==========================================
// Fórmules amb percentatges
// ==========================================
// El preprocessat obria un parèntesi que no tancava mai, així que tota fórmula
// amb percentatges (la manera natural d'escriure una mitjana ponderada) fallava.

const vars = { A1: 8, A2: 6 };

check('40% * A1 + 60% * A2 = 6,8', evaluateFormula('40% * A1 + 60% * A2', vars).value === 6.8);
check('40%A1+60%A2 (multiplicació implícita) = 6,8', evaluateFormula('40%A1+60%A2', vars).value === 6.8);
check('50% * (A1 + A2) = 7', evaluateFormula('50% * (A1 + A2)', vars).value === 7);
check('A1 * 40% = 3,2', evaluateFormula('A1 * 40%', vars).value === 3.2);
check('MITJANA(A1, A2) = 7', evaluateFormula('MITJANA(A1, A2)', vars).value === 7);
check('validateFormula accepta els percentatges', validateFormula('40% * A1 + 60% * A2', ['A1', 'A2']).isValid);

const broken = evaluateFormula('40% * A1 + 60% * (', vars);
check('una fórmula realment invàlida segueix donant error', broken.value === null && !!broken.error);

// ==========================================
// Codis estables d'activitat
// ==========================================
// Abans es numeraven per posició, així que afegir o esborrar una activitat
// reescrivia en silenci el significat de totes les fórmules ja desades.

const act = (id: string, date: string, extra: Partial<Activity> = {}): Activity => ({
  id, groupId: 'g1', title: id, date, term: 'T1', weight: 1,
  evaluationType: 'NUMERIC', createdAt: date, updatedAt: date, ...extra,
});

const legacy = [act('b', '2026-02-01'), act('a', '2026-01-01'), act('c', '2026-03-01')];
const migrated = Object.fromEntries(activitiesNeedingCode(legacy).map(a => [a.id, a.code]));

check('la migració reprodueix la numeració antiga (a=A1, b=A2, c=A3)',
  migrated.a === 'A1' && migrated.b === 'A2' && migrated.c === 'A3', JSON.stringify(migrated));

const withCodes = legacy.map(a => ({ ...a, code: migrated[a.id] }));
const afterInsert = [...withCodes, act('nova', '2025-09-01', { code: nextActivityCode(withCodes) })];
const codes2 = resolveActivityCodes(afterInsert);

check('inserir una activitat amb data anterior no mou els codis existents',
  codes2.get('a') === 'A1' && codes2.get('b') === 'A2' && codes2.get('c') === 'A3');
check('la nova activitat rep el primer codi lliure', codes2.get('nova') === 'A4');

const afterDelete = afterInsert.map(a => (a.id === 'b' ? { ...a, isDeleted: true } : a));
const codes3 = resolveActivityCodes(afterDelete);
check('esborrar una activitat no renumera la resta', codes3.get('c') === 'A3');
check("el codi de l'activitat esborrada deixa de resoldre's", codes3.get('b') === undefined);
check('i no es recicla per a una activitat nova', nextActivityCode(afterDelete) === 'A5');

const asText = (m: Map<string, string>) =>
  [...m.entries()].map(([k, v]) => `${k}=${v}`).sort().join(' ');
check('dos dispositius amb la llista en ordres diferents obtenen els mateixos codis',
  asText(resolveActivityCodes(legacy)) === asText(resolveActivityCodes([...legacy].reverse())));

// A l'editor d'activitats, excloure l'activitat en curs desplaçava els codis:
// el xip retolat "A2" inseria una variable que a la graella era una altra activitat.
const allCodes = resolveActivityCodes(withCodes);
check('a l\'editor, el xip de "b" segueix essent A2', allCodes.get('b') === 'A2');

// ==========================================
// Normalització de notes a escala 0-10
// ==========================================

const qual = (level: string): GradeValue => ({ type: 'QUALITATIVE', level });
const withScale = (levels: QualitativeLevelOption[]): Activity =>
  act('a1', '2026-01-01', { evaluationType: 'QUALITATIVE', config: { qualitativeConfig: { allowedLevels: levels } } });
const level = (code: string, extra: Partial<QualitativeLevelOption> = {}): QualitativeLevelOption =>
  ({ code, label: code, shortLabel: code, color: '', ...extra });

check('el barem oficial dona els valors de sempre',
  [9.5, 7.5, 5.5, 3.5].every((v, i) => normalizeGradeScore(qual(['AE', 'AN', 'AS', 'NA'][i])) === v));

check('una escala pròpia sense equivalents numèrics recau al barem oficial',
  normalizeGradeScore(qual('AN'), withScale(['AE', 'AN', 'AS', 'NA'].map(c => level(c)))) === 7.5);

check("l'equivalent numèric de l'activitat mana sobre el barem oficial",
  normalizeGradeScore(qual('AE'), withScale([level('AE', { numericalEquivalent: 10 })])) === 10);

// Aquest era el defecte: un nivell fora d'AE/AN/AS/NA valia null i desapareixia
// en silenci de les mitjanes i de la nota final.
const custom4 = withScale(['EX', 'NT', 'BE', 'IN'].map(c => level(c)));
check('un nivell personalitzat ja no val null', normalizeGradeScore(qual('EX'), custom4) !== null);
check('una escala de 4 nivells reprodueix 9,5 / 7,5 / 5,5 / 3,5',
  [9.5, 7.5, 5.5, 3.5].every((v, i) => normalizeGradeScore(qual(['EX', 'NT', 'BE', 'IN'][i]), custom4) === v));
check('una escala de 3 nivells reparteix 9,5 / 6,5 / 3,5',
  [9.5, 6.5, 3.5].every((v, i) =>
    normalizeGradeScore(qual(['A', 'B', 'C'][i]), withScale(['A', 'B', 'C'].map(c => level(c)))) === v));
check("una escala d'un sol nivell no divideix per zero",
  normalizeGradeScore(qual('OK'), withScale([level('OK')])) === 9.5);
check('un codi desconegut sense escala segueix essent null (no ens l\'inventam)',
  normalizeGradeScore(qual('ZZ')) === null);
check('qualitativeLevelScore amb nivell buit = null', qualitativeLevelScore('') === null);

check('NUMERIC sobre 20 es reescala a 0-10',
  normalizeGradeScore({ type: 'NUMERIC', score: 15, maxScore: 20 }) === 7.5);
check("NUMERIC sense maxScore agafa el de la configuració de l'activitat",
  normalizeGradeScore({ type: 'NUMERIC', score: 15 },
    act('a', '2026-01-01', { config: { numericConfig: { minScore: 0, maxScore: 20, step: 1 } } })) === 7.5);
check('una nota de 0 no es confon amb "sense nota"',
  normalizeGradeScore({ type: 'NUMERIC', score: 0, maxScore: 10 }) === 0);
check('RUBRIC: percentatge / 10', normalizeGradeScore({ type: 'RUBRIC', percentage: 82, criteria: {}, totalScore: 82, maxTotalScore: 100 }) === 8.2);
check('CALCULATED passa el valor tal qual',
  normalizeGradeScore({ type: 'CALCULATED', score: 6.8, formula: 'x' }) === 6.8);
check('sense nota = null', normalizeGradeScore(null) === null);

// ==========================================
// Conversió de puntuació a nivell qualitatiu (Barem & Llindars)
// ==========================================

check('scoreToQualitativeLevel amb barem per defecte: 9.5 -> AE', scoreToQualitativeLevel(9.5).code === 'AE');
check('scoreToQualitativeLevel amb barem per defecte: 9.0 -> AE (llindar)', scoreToQualitativeLevel(9.0).code === 'AE');
check('scoreToQualitativeLevel amb barem per defecte: 8.9 -> AN', scoreToQualitativeLevel(8.9).code === 'AN');
check('scoreToQualitativeLevel amb barem per defecte: 7.0 -> AN (llindar)', scoreToQualitativeLevel(7.0).code === 'AN');
check('scoreToQualitativeLevel amb barem per defecte: 6.9 -> AS', scoreToQualitativeLevel(6.9).code === 'AS');
check('scoreToQualitativeLevel amb barem per defecte: 5.0 -> AS (llindar)', scoreToQualitativeLevel(5.0).code === 'AS');
check('scoreToQualitativeLevel amb barem per defecte: 4.9 -> NA', scoreToQualitativeLevel(4.9).code === 'NA');
check('scoreToQualitativeLevel amb barem per defecte: 0.0 -> NA', scoreToQualitativeLevel(0.0).code === 'NA');

const customTestScale: QualitativeLevelOption[] = [
  { code: 'EX', label: 'Excel·lent', shortLabel: 'EX', color: 'emerald', numericalEquivalent: 9.5, minScoreThreshold: 8.5 },
  { code: 'NT', label: 'Notable', shortLabel: 'NT', color: 'blue', numericalEquivalent: 7.5, minScoreThreshold: 7.0 },
  { code: 'AP', label: 'Aprovat', shortLabel: 'AP', color: 'amber', numericalEquivalent: 5.5, minScoreThreshold: 5.0 },
  { code: 'SS', label: 'Suspens', shortLabel: 'SS', color: 'rose', numericalEquivalent: 3.0, minScoreThreshold: 0.0 },
];

check('escala personalitzada amb llindar 8.5: 8.5 -> EX', scoreToQualitativeLevel(8.5, customTestScale).code === 'EX');
check('escala personalitzada amb llindar 8.5: 8.4 -> NT', scoreToQualitativeLevel(8.4, customTestScale).code === 'NT');
check('escala personalitzada: 4.9 -> SS', scoreToQualitativeLevel(4.9, customTestScale).code === 'SS');
check('qualitativeLevelScore amb escala personalitzada resol equivalent numèric',
  qualitativeLevelScore('SS', customTestScale) === 3.0);

// ==========================================
// Curs acadèmic vigent
// ==========================================
// Estava escrit a mà ('2025-2026'): cada setembre els grups nous naixien amb
// el curs anterior.

check('setembre obre curs nou', currentAcademicYear(new Date(2026, 8, 1)) === '2026-2027');
check('desembre encara és el mateix curs', currentAcademicYear(new Date(2026, 11, 31)) === '2026-2027');
check('gener continua el curs començat el setembre anterior', currentAcademicYear(new Date(2027, 0, 15)) === '2026-2027');
check("l'agost és el final del curs, no l'inici del següent", currentAcademicYear(new Date(2027, 7, 31)) === '2026-2027');

// ==========================================
// Càlcul unificat del grup (group-scoring.ts)
// ==========================================
// Una columna calculada que en referenciava una altra de calculada rebia null
// en silenci: «Nota final = MITJANA(C1, C2)» amb C1 i C2 calculades no
// calculava res. I si A referenciava B i B referenciava A, calia no penjar-se.

const scoringActivities: Activity[] = [
  { id: 'a1', groupId: 'g', title: 'Control', date: '2026-09-01', term: 'T1', weight: 1, evaluationType: 'NUMERIC', code: 'A1', createdAt: '', updatedAt: '' },
  { id: 'a2', groupId: 'g', title: 'Projecte', date: '2026-09-02', term: 'T1', weight: 1, evaluationType: 'NUMERIC', code: 'A2', createdAt: '', updatedAt: '' },
  { id: 'c1', groupId: 'g', title: 'Mitjana', date: '2026-09-03', term: 'T1', weight: 0, evaluationType: 'CALCULATED', code: 'A3',
    config: { calculatedConfig: { formula: 'MITJANA(A1, A2)' } }, createdAt: '', updatedAt: '' },
  { id: 'c2', groupId: 'g', title: 'Final', date: '2026-09-04', term: 'T1', weight: 2, evaluationType: 'CALCULATED', code: 'A4',
    config: { calculatedConfig: { formula: 'A3 * 0.5 + A1 * 0.5' } }, createdAt: '', updatedAt: '' },
];
const scoringGrades: Record<string, GradeValue> = {
  's1_a1': { type: 'NUMERIC', score: 8 },
  's1_a2': { type: 'NUMERIC', score: 6 },
};
const scorer = new GroupScorer({
  adjusted: {},
  activities: scoringActivities,
  resolveGradeValue: (s, a) => scoringGrades[`${s}_${a}`] ?? null,
});

check('una columna calculada normal funciona', scorer.evaluateCalculated('s1', scoringActivities[2]).score === 7);
check('una columna calculada pot referenciar-ne una altra de calculada',
  scorer.evaluateCalculated('s1', scoringActivities[3]).score === 7.5);
check('la nota final pondera també les columnes calculades',
  // (8·1 + 6·1 + 7·0 + 7.5·2) / (1+1+0+2) = 7.25
  Math.abs((scorer.finalScore('s1')?.score ?? 0) - 7.25) < 1e-9);
check('la mitjana de columna ignora els alumnes sense nota',
  scorer.columnAverage(scoringActivities[0], ['s1', 's2']) === 8);

const cyclic: Activity[] = [
  { id: 'x', groupId: 'g', title: 'X', date: '2026-09-01', term: 'T1', weight: 1, evaluationType: 'CALCULATED', code: 'A1',
    config: { calculatedConfig: { formula: 'A2 + 1' } }, createdAt: '', updatedAt: '' },
  { id: 'y', groupId: 'g', title: 'Y', date: '2026-09-02', term: 'T1', weight: 1, evaluationType: 'CALCULATED', code: 'A2',
    config: { calculatedConfig: { formula: 'A1 + 1' } }, createdAt: '', updatedAt: '' },
];
const cyclicScorer = new GroupScorer({ adjusted: {}, activities: cyclic, resolveGradeValue: () => null });
const cyclicResult = cyclicScorer.evaluateCalculated('s1', cyclic[0]);
check('una referència circular no penja el càlcul i retorna null', cyclicResult.score === null);
check('i la nota final tampoc', cyclicScorer.finalScore('s1') === null);

// ==========================================
// Format de xifres (format.ts)
// ==========================================
// A la mateixa fila hi havia «8,5» i «9.00»: coma a les cel·les, punt a les
// columnes calculades. Una sola funció per a tot.
check('coma decimal i sense zeros finals', formatNota(9) === '9' && formatNota(7.5) === '7,5');
check('màxim dos decimals per defecte', formatNota(7.126) === '7,13');
check('decimals fixos quan cal alinear', formatNota(9, 2, true) === '9,00');
check('sense valor mostra un guió', formatNota(null) === '—' && formatNota(NaN) === '—');

// ==========================================
// Plànol d'aula: equips per illes i canvi de plantilla (team-placement.ts)
// ==========================================
// «Enviar equips al plànol» omplia les taules en fila índia; canviar de
// plantilla feia desaparèixer els alumnes de les taules que ja no existien.

const islands = generatePresetDesks('GROUPS', 5, 6); // illes de 2x2
check('les illes de 4 es detecten com a grups de taules', clusterDesks(islands).every(c => c.length === 4) && clusterDesks(islands).length === 4);
check('una plantilla en files és una sola illa', clusterDesks(generatePresetDesks('GRID', 5, 6)).length === 1);

const placed = placeTeamsOnDesks(islands, {}, [
  { id: 't1', memberIds: ['a', 'b', 'c', 'd'] },
  { id: 't2', memberIds: ['e', 'f', 'g'] },
]);
const deskOf = (s: string) => Object.entries(placed).find(([, id]) => id === s)![0];
const sameIsland = (s1: string, s2: string) => clusterDesks(islands).some(c => c.includes(deskOf(s1)) && c.includes(deskOf(s2)));
check("un equip de 4 seu a la mateixa illa", sameIsland('a', 'b') && sameIsland('a', 'c') && sameIsland('a', 'd'));
check("l'equip de 3 seu a una altra illa, junts", sameIsland('e', 'g') && !sameIsland('a', 'e'));
check("qui no és de cap equip conserva la taula",
  placeTeamsOnDesks(islands, { '0_0': 'z' }, [{ id: 't', memberIds: ['a', 'b'] }])['0_0'] === 'z');

const reseat = reseatOnTemplateChange(['0_0', '0_1', '0_3'], { '0_0': 'a', '2_5': 'b', '4_4': 'c', '4_5': 'd' });
check('en canviar de plantilla ningú no desapareix mentre hi hagi taula',
  reseat.assignments['0_0'] === 'a' && Object.values(reseat.assignments).length === 3 && reseat.unseated.length === 1);

// ==========================================
// Grups numèrics (secundària): sense nivells AE/AN/AS/NA
// ==========================================
const numericGroup: Group = { id: 'g', name: '3r ESO A', academicYear: '2026-2027', stage: 'ESO', createdAt: '', updatedAt: '' };
const primaryGroup: Group = { id: 'g', name: '5è A', academicYear: '2026-2027', stage: 'EP', createdAt: '', updatedAt: '' };
check("un grup d'ESO és numèric per defecte", showsQualitativeLevels(numericGroup) === false);
check('un grup de primària mostra nivells', showsQualitativeLevels(primaryGroup) === true);
check('un grup antic sense etapa es comporta com fins ara (nivells)', showsQualitativeLevels({ ...primaryGroup, stage: undefined }) === true);
check("el mode explícit mana per damunt de l'etapa", showsQualitativeLevels({ ...numericGroup, gradingMode: 'QUALITATIVE' }) === true);
check("les matèries d'ESO inclouen Física i Química", getGroupSubjects(numericGroup).some(s => s.code === 'FISQUIM'));
check('les de primària inclouen Coneixement del Medi', getGroupSubjects(primaryGroup).some(s => s.code === 'MEDI'));

const numericScorer = new GroupScorer({ adjusted: {}, group: numericGroup, activities: scoringActivities, resolveGradeValue: (s, a) => scoringGrades[`${s}_${a}`] ?? null });
const numericFinal = numericScorer.finalScore('s1');
check('en un grup numèric la nota final no duu nivell', numericFinal !== null && numericFinal.levelCode === '' && numericFinal.levelLabel === '');
check('...però la puntuació és la mateixa', numericFinal !== null && Math.abs(numericFinal.score - 7.25) < 1e-9);
