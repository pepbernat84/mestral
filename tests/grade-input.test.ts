/**
 * tests/grade-input.test.ts — el que s'escriu en una casella de nota (parse-number.ts,
 * parse-grade-input.ts) i editar escales de nivells (level-scale.ts).
 */
import { check } from './helpers';
import { numberText, parseDecimal } from '../src/services/calculations/parse-number';
import { parseGradeInput } from '../src/services/grades/parse-grade-input';
import { newLevel, scaleProblem, tidyScale, withCode } from '../src/services/grades/level-scale';
import { gradeMark } from '../src/services/grades/grade-marks';
import { DEFAULT_QUALITATIVE_LEVELS } from '../src/types/models';

check('coma, punt i apòstrof (8\'5, com s\'escriu a mà)', parseDecimal('8,5') === 8.5 && parseDecimal('8.5') === 8.5 && parseDecimal("8'5") === 8.5 && parseDecimal('8’5') === 8.5);
check('espais, zeros i formes curtes', parseDecimal(' 7 ') === 7 && parseDecimal('07') === 7 && parseDecimal('7,') === 7 && parseDecimal(',5') === 0.5 && parseDecimal('-1') === -1);
check('el que no és un nombre sencer no s\'endevina (abans «8abc» era 8, «6-7» 6 i «7.5.3» 7,5)',
  ['8abc', '6-7', '7.5.3', '1.234,5', '7 5', '', ' ', '-', ',', 'NaN', 'Infinity', '1e3', '10/10', '٥'].every(t => parseDecimal(t) === null));
check('escriure un nombre amb coma', numberText(8.5) === '8,5' && numberText(10) === '10' && numberText(0) === '0' && numberText(undefined) === '' && numberText(NaN) === '');

const value = (t: string, max = 10) => { const r = parseGradeInput(t, max); return r.kind === 'VALUE' ? r.value : null; };
check('una nota: valor, màxim i dos decimals', JSON.stringify(value('8,456')) === JSON.stringify({ type: 'NUMERIC', score: 8.46, maxScore: 10 }) && (value('15', 20) as any).maxScore === 20);
check('NP i EX', gradeMark(value('np')) === 'NP' && gradeMark(value('EX')) === 'EXEMPT' && gradeMark(value('n.p.')) === 'NP');
check('buit vol dir treure la nota', parseGradeInput('  ', 10).kind === 'EMPTY');
check('fora d\'escala: no es desa i es diu entre quant i quant', ['85', '10,01', '-0,5'].every(t => { const r = parseGradeInput(t, 10); return r.kind === 'INVALID' && /entre 0 i 10/.test(r.message); }));
check('el màxim, amb coma si en té', (() => { const r = parseGradeInput('9', 7.5); return r.kind === 'INVALID' && /entre 0 i 7,5/.test(r.message); })());
check('els extrems valen', (value('0') as any).score === 0 && (value('10') as any).score === 10);
check('un text qualsevol es diu tal com s\'ha escrit', (() => { const r = parseGradeInput('vuit', 10); return r.kind === 'INVALID' && r.message.includes('«vuit»'); })());

// ---- Escales de nivells
const levels = JSON.parse(JSON.stringify(DEFAULT_QUALITATIVE_LEVELS));
check('canviar el codi canvia el nom curt que es veu a la graella', withCode(levels[0], 'ex').code === 'EX' && withCode(levels[0], 'ex').shortLabel === 'EX');
check('…menys si el nom curt n\'era un altre', withCode({ ...levels[0], shortLabel: 'Molt bé' }, 'MB').shortLabel === 'Molt bé');
{
  // Treure'n un i afegir-ne un altre repetia el codi (N5 dues vegades)
  const five = [...levels, newLevel(levels)];
  const again = [...five.slice(1), newLevel(five.slice(1))];
  check('un nivell nou mai repeteix codi', five[4].code === 'N5' && new Set(again.map(l => l.code)).size === again.length);
}
check('escala bona', scaleProblem(levels) === null);
check('codis repetits, buits o reservats: no es desa', !!scaleProblem([levels[0], { ...levels[1], code: 'ae' }]) && !!scaleProblem([{ ...levels[0], code: ' ' }]) && !!scaleProblem([{ ...levels[0], code: 'EXEMPT' }]) && !!scaleProblem([{ ...levels[0], code: 'np' }]));
check('en desar, cap nom en blanc', (() => { const [l] = tidyScale([{ ...levels[0], code: ' AE ', label: '  ', shortLabel: '' }]); return l.code === 'AE' && l.label === 'AE' && l.shortLabel === 'AE'; })());
