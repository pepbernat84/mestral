/**
 * tests/grid-export.test.ts — la graella en un fitxer per a Excel.
 */
import { check } from './helpers';
import { buildGridCsv, csvNumber, csvText } from '../src/services/export/grid-export';
import { GroupScorer } from '../src/services/calculations/group-scoring';

const meta = { createdAt: '', updatedAt: '', isDeleted: false };
const group = { id: 'g', name: '5è', academicYear: '2026-2027', ...meta } as any;
const students = [
  { id: 's1', groupId: 'g', name: 'Aina', firstSurname: 'Alfa', secondSurname: 'Prova', fullName: 'Alfa Prova, Aina', gestibId: '101', ...meta },
  { id: 's2', groupId: 'g', name: 'Biel', firstSurname: '=Beta', fullName: '=Beta, Biel', ...meta },
] as any[];
const activities = [
  { id: 'a1', groupId: 'g', code: 'A1', title: 'Control; fraccions', date: '2026-10-10', term: 'T1', weight: 1, subject: 'MATES', evaluationType: 'NUMERIC', ...meta },
  { id: 'a2', groupId: 'g', code: 'A2', title: 'Redacció', date: '2026-10-11', term: 'T1', weight: 1, subject: 'CATALA', evaluationType: 'QUALITATIVE', ...meta },
  { id: 'a3', groupId: 'g', code: 'A3', title: 'Examen', date: '2026-10-12', term: 'T1', weight: 2, subject: 'MATES', evaluationType: 'NUMERIC',
    config: { numericConfig: { minScore: 0, maxScore: 20, step: 0.5 } }, ...meta },
  { id: 'a4', groupId: 'g', code: 'A4', title: 'Mitjana mates', date: '2026-10-13', term: 'T1', weight: 0, subject: 'MATES', evaluationType: 'CALCULATED',
    config: { calculatedConfig: { formula: '(A1 + A3 / 2) / 2', decimalPlaces: 2 } }, ...meta },
] as any[];
const values: Record<string, any> = {
  s1_a1: { type: 'NUMERIC', score: 8.5 },
  s1_a2: { type: 'QUALITATIVE', level: 'AE' },
  s1_a3: { type: 'NUMERIC', score: 15 },
  s2_a1: { type: 'NUMERIC', score: 4.25 },
};
const resolveGradeValue = (s: string, a: string) => values[`${s}_${a}`];
const scorer = new GroupScorer({ adjusted: {}, group, activities, resolveGradeValue });
const csv = buildGridCsv({
  students, activities, scorer, resolveGradeValue,
  codeOf: a => a.code,
  areas: [{ code: 'MATES', label: 'Matemàtiques' }, { code: 'CATALA', label: 'Català' }],
  withLevels: true,
  finalScore: id => scorer.finalScore(id, activities),
});
const lines = csv.replace(/^﻿/, '').trim().split('\r\n');
const cols = (i: number) => lines[i].split(';');

check('comença amb la marca UTF-8 (accents bé a Excel)', csv.startsWith('﻿'));
check('capçalera: alumne, codi GestIB, activitats, àrees i nota final', lines[0].startsWith('Núm.;Alumne;Codi GestIB;"A1 Control; fraccions";A2 Redacció;A3 Examen (sobre 20);A4 Mitjana mates;Matemàtiques;Matemàtiques · nivell;Català;Català · nivell;Nota final;Nivell'), lines[0]);
check('les notes són nombres amb coma decimal, en la seva escala', cols(1)[3] === '8,5' && cols(1)[5] === '15' && cols(2)[3] === '4,25');
check('una nota qualitativa surt com el nivell', cols(1)[4] === 'AE');
check('la columna calculada surt amb el mateix resultat que a la graella (fórmula sobre notes de 0 a 10)', cols(1)[6] === '6,13', cols(1)[6]);
check('el nom surt com al GestIB i amb el seu codi', cols(1)[1] === 'Alfa Prova, Aina' && cols(1)[2] === '101');
check('un nom que sembla una fórmula no s\'executa en obrir el fitxer', cols(2)[1] === "'=Beta, Biel");
check('una cel·la buida queda buida (no 0)', cols(2)[4] === '' && cols(2)[5] === '');
check('nota final i nivell, de 0 a 10', /^\d+(,\d+)?$/.test(cols(1).at(-2)!) && ['AE', 'AN', 'AS', 'NA'].includes(cols(1).at(-1)!), lines[1]);
check('al final, la mitjana de cada columna (només dels que tenen nota)', lines.at(-1)!.startsWith(';Mitjana de la classe;;6,38;;15;'), lines.at(-1));

check('nombres: arrodonits a dos decimals i sense valors impossibles', csvNumber(7.256) === '7,26' && csvNumber(6) === '6' && csvNumber(NaN) === '' && csvNumber(null) === '');
check('text: cometes i salts de línia protegits', csvText('Diu "hola"') === '"Diu ""hola"""' && csvText('a\nb') === '"a\nb"' && csvText('+34') === "'+34" && csvText('-') === "'-");
