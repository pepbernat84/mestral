/**
 * tests/gestib-rubric.test.ts
 * Lector de .xls (BIFF8) i importació de rúbriques exportades del GestIB.
 * La mostra és una rúbrica real exportada del GestIB (sense dades d'alumnat).
 */
import * as fs from 'fs';
import * as path from 'path';
import { check } from './helpers';
import { readXls, isXlsFile, XlsFormatError } from '../src/services/import/xls-reader';
import { rubricFromGestibSheet, GestibRubricError } from '../src/services/rubrics/gestib-rubric';
import { rubricTemplateSchema } from '../src/services/backup/backup-schema';

const ROOT = path.resolve(__dirname, '..', '..');
const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'gestib-rubrica-expressio-oral.xls')));

check('reconeix un .xls real del GestIB', isXlsFile(bytes));
const sheets = readXls(bytes);
check('llegeix un full amb el nom de la rúbrica', sheets.length === 1 && sheets[0].name === 'Expressió oral Cap lliure');
check('conserva accents, cometes tipogràfiques i «·»',
  JSON.stringify(sheets[0].rows).includes('connectors senzills (“primer”') &&
  JSON.stringify(sheets[0].rows).includes('vacil·lacions'));

const rubric = rubricFromGestibSheet(sheets[0], 'fitxer');
check('el títol surt de la primera fila', rubric.title === 'Expressió oral Cap lliure');
check('5 criteris amb el seu nom', rubric.criteria.length === 5 && rubric.criteria[0].title === 'Coherència (discurs entenedor)');
check('4 nivells per criteri, del millor (4p) al pitjor (1p)',
  rubric.criteria.every(c => c.levels.length === 4) &&
  rubric.criteria[0].levels.map(l => l.points).join() === '4,3,2,1' &&
  rubric.criteria[0].levels[0].title === 'Excel·lent (4p)' &&
  rubric.criteria[0].levels[3].title === 'No assolit (1p)');
check('els descriptors van al nivell correcte',
  rubric.criteria[0].levels[0].description.startsWith('Explica el cap de setmana de manera clara') &&
  rubric.criteria[0].levels[3].description === 'No es comprèn el que vol explicar');
check('els salts de línia dins una cel·la es converteixen en espais',
  !rubric.criteria[1].levels[3].description.includes('\n'));
check('la rúbrica importada passa la validació de les còpies de seguretat', rubricTemplateSchema.safeParse(rubric).success);

// Variants
const sheet = (rows: (string | number | null)[][]) => ({ name: 'Full', rows });
const withHeader = rubricFromGestibSheet(sheet([
  ['Treball en equip', 'Expert', 'Avançat', 'Aprenent'],
  ['Participació', 'Sempre', 'Sovint', 'Poc'],
]), 'x');
check('una capçalera amb noms de nivell es respecta',
  withHeader.title === 'Treball en equip' && withHeader.criteria[0].levels[0].title === 'Expert (3p)');
const noTitle = rubricFromGestibSheet(sheet([['Criteri A', 'molt bé', 'bé', 'malament']]), 'Rúbrica del fitxer');
check('sense fila de títol, el títol és el nom del fitxer', noTitle.title === 'Rúbrica del fitxer' && noTitle.criteria.length === 1);
const uneven = rubricFromGestibSheet(sheet([['T'], ['A', '1', '2', '3', '4'], ['B', '1', '2']]), 'x');
check('criteris amb menys nivells es completen amb nivells buits',
  uneven.criteria[1].levels.length === 4 && uneven.criteria[1].levels[3].description === '');

let emptyErr = false;
try { rubricFromGestibSheet(sheet([['Només títol']]), 'x'); } catch (e) { emptyErr = e instanceof GestibRubricError; }
check('un full sense criteris dona un error entenedor', emptyErr);
let notXls = false;
try { readXls(new TextEncoder().encode('PK\u0003\u0004 no sóc un xls')); } catch (e) { notXls = e instanceof XlsFormatError; }
check('un fitxer que no és .xls es rebutja', notXls);
