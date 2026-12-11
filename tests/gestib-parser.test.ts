/**
 * tests/gestib-parser.test.ts
 * Importació de llistes d'alumnat de GestIB (CSV, TSV i text enganxat).
 *
 * Es prova `native-parser.ts`, que és el que fa servir l'aplicació. Abans les
 * proves cobrien un segon parser (amb SheetJS) que no s'importava enlloc: el
 * defecte de l'ordre de columnes es donava per corregit i continuava viu al
 * parser real.
 */

import { test, assert } from './helpers';
import {
  parseGestibTextContent,
  parseDelimitedText,
  splitGestibFullName,
  MAX_IMPORT_ROWS,
} from '../src/services/gestib/native-parser';
import { Student } from '../src/types/models';

const csv = (rows: string[][], sep = ';') => rows.map(r => r.join(sep)).join('\r\n');

const roster = [
  ['Codi GestIB', 'Alumne', 'Correu'],
  ['GEST-101', 'ALCOVER PONS, MARINA', 'marina@educaib.eu'],
  ['GEST-102', 'DE LA TORRE GARCIA, JOAN PERE', 'joan@educaib.eu'],
  ['GEST-103', 'MOLL, AINA', ''],
];

test('llegeix una llista de GestIB normal (CSV amb punt i coma)', () => {
  const parsed = parseGestibTextContent(csv(roster), []);
  assert.equal(parsed.length, 3, 'la capçalera no compta com a alumne');
  assert.equal(parsed[0].gestibId, 'GEST-101');
  assert.equal(parsed[0].email, 'marina@educaib.eu');
  assert.equal(parsed[0].firstSurname, 'ALCOVER');
  assert.equal(parsed[0].name, 'MARINA');
  assert.equal(parsed[1].firstSurname, 'DE LA TORRE', 'llinatges compostos');
  assert.equal(parsed[2].fullName, 'MOLL, AINA', 'un sol llinatge');
  assert.equal(parsed[2].email, undefined, 'una cel·la de correu buida no es desa com a cadena buida');
});

test('el mateix amb coma, tabulador i cometes', () => {
  assert.equal(parseGestibTextContent(csv(roster, ','), []).length, 3);
  assert.equal(parseGestibTextContent(csv(roster, '\t'), []).length, 3);

  const quoted = 'Alumne,Correu\n"SOLER MAS, PERE",pere@educaib.eu\n"ROIG ""ES PETIT"", TONI",';
  const parsed = parseGestibTextContent(quoted, []);
  assert.equal(parsed[0].fullName, 'SOLER MAS, PERE', 'la coma dins cometes no separa columnes');
  assert.equal(parsed[1].name, 'TONI');
  assert.deepEqual(parseDelimitedText('a;"b;c";d')[0], ['a', 'b;c', 'd']);
});

test('text enganxat sense capçalera', () => {
  // Una llista copiada de GestIB: «LLINATGES, NOM», una per línia. Aquesta coma
  // separa llinatges i nom, no columnes: abans es partia i sortien alumnes amb
  // el nom i els llinatges intercanviats ("PONS, ALCOVER").
  const pasted = 'ALCOVER PONS, MARINA\nMOLL, AINA\nDE LA TORRE GARCIA, JOAN PERE\n';
  const parsed = parseGestibTextContent(pasted, []);
  assert.equal(parsed.length, 3, 'sense capçalera, la primera fila també és un alumne');
  assert.equal(parsed[0].fullName, 'ALCOVER PONS, MARINA');
  assert.equal(parsed[0].name, 'MARINA');
  assert.equal(parsed[2].firstSurname, 'DE LA TORRE');

  // Amb capçalera d'una sola columna, igual
  const withHeader = parseGestibTextContent('Alumne\nALCOVER PONS, MARINA\nMOLL, AINA', []);
  assert.equal(withHeader.length, 2);
  assert.equal(withHeader[1].name, 'AINA');
});

test("l'ordre de detecció de columnes", () => {
  // El defecte: la comprovació del nom busca "alumne", així que una capçalera
  // "Correu alumne" s'agafava com a columna de noms i el correu no s'importava mai.
  const trap = [
    ['Correu alumne', 'Codi GestIB', 'Nom i llinatges'],
    ['pere@educaib.eu', 'GEST-201', 'SOLER MAS, PERE'],
  ];
  const parsed = parseGestibTextContent(csv(trap), []);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].email, 'pere@educaib.eu');
  assert.equal(parsed[0].fullName, 'SOLER MAS, PERE');
  assert.equal(parsed[0].gestibId, 'GEST-201');

  // Sense cap capçalera que sembli un nom, no ha d'agafar la del codi
  const noName = [['Codi', 'Descripció lliure'], ['GEST-301', 'FERRER MOLL, AINA']];
  const fallback = parseGestibTextContent(csv(noName), []);
  assert.equal(fallback.length, 1, 'la fila "Codi" es reconeix com a capçalera');
  assert.equal(fallback[0].fullName, 'FERRER MOLL, AINA');
  assert.equal(fallback[0].gestibId, 'GEST-301');

  // Decisió del centre: els NIF/NIE es desen com a identificador
  const nif = [['NIF', 'Alumne'], ['12345678Z', 'RIERA POU, LAIA']];
  assert.equal(parseGestibTextContent(csv(nif), [])[0].gestibId, '12345678Z');
});

test("el topall de files d'importació", () => {
  const many = ['Alumne', ...Array.from({ length: MAX_IMPORT_ROWS + 1000 }, (_, i) => `LLINATGE${i}, NOM${i}`)];
  const capped = parseGestibTextContent(many.join('\n'), []);
  assert.equal(capped.length, MAX_IMPORT_ROWS, `una llista de ${MAX_IMPORT_ROWS + 1000} files es talla a ${MAX_IMPORT_ROWS}`);
});

test("la deduplicació contra l'alumnat existent", () => {
  const existing = [
    { id: 's1', gestibId: 'GEST-101', fullName: 'ALCOVER PONS, MARINA' },
    { id: 's9', gestibId: '', fullName: 'Moll, Aina' },
  ] as Student[];
  const parsed = parseGestibTextContent(csv(roster), existing);

  assert.equal(parsed[0].matchedStudentId, 's1', 'pel codi GestIB');
  assert.equal(parsed[2].matchedStudentId, 's9', 'pel nom, ignorant accents i majúscules');
  assert.equal(parsed[1].isExisting, false, 'un alumne nou no es marca com a existent');
});

test('separació de noms', () => {
  assert.equal(splitGestibFullName('DEL POZO SANZ, ANA').firstSurname, 'DEL POZO');
  assert.equal(splitGestibFullName('PONS COLL, MIQUEL ÀNGEL').name, 'MIQUEL ÀNGEL');
  assert.equal(splitGestibFullName('Marina Alcover Pons').fullName, 'Alcover Pons, Marina', 'sense coma: nom davant');
  assert.equal(splitGestibFullName('').fullName, '');
});

test('sense capçaleres, la columna del número de llista no es pren pels noms', () => {
  const rows = [
    ['1', 'Puig Serra, Anna'],
    ['2', 'Mas Coll, Biel'],
    ['3', 'Vidal Roig, Carla'],
  ];
  const parsed = parseGestibTextContent(csv(rows), []);
  assert.equal(parsed.length, 3);
  assert.ok(parsed.every(p => /[a-z]/i.test(p.fullName)), parsed.map(p => p.fullName).join(' | '));
});

test('les files amb un «nom» sense cap lletra no són alumnes', () => {
  const rows = [['Nom'], ['Puig Serra, Anna'], ['12'], ['---'], ['Mas Coll, Biel']];
  assert.equal(parseGestibTextContent(csv(rows), []).length, 2);
});
