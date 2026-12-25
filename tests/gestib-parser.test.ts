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
  decodeListFile,
  importedFields,
  MAX_IMPORT_ROWS,
} from '../src/services/gestib/native-parser';
import { matchStudentList } from '../src/services/students/match-students';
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
  const many = ['Alumne', ...Array.from({ length: MAX_IMPORT_ROWS + 1000 }, (_, i) => `PONS${i}, PAU${i}`)];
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

// --- auditoria de desembre de 2026

const short = (text: string, existing: Student[] = []) =>
  parseGestibTextContent(text, existing).map(s => [s.firstSurname, s.secondSurname, s.name, s.gestibId, s.email].map(x => x ?? '').join('|'));

test('el primer alumne d\'una llista sense capçalera no es perd mai (el NIE de «daNIEl» no és cap capçalera)', () => {
  for (const name of ['GARCIA PONS, DANIEL', 'NIETO ROIG, AINA', 'NOMDEDÉU PONS, ANNA', 'PONS COLL, NIA', 'CODINA MAS, PAU', 'NIE, WEI', 'MAILLOL ROS, JOAN']) {
    const parsed = parseGestibTextContent(`${name}\nMOLL, AINA`, []);
    assert.equal(parsed.length, 2, name);
    assert.equal(parsed[0].fullName.toLowerCase(), name.toLowerCase());
  }
  assert.equal(parseGestibTextContent('Alumne\nNomdedéu Pons, Anna\nNoms Roig, Pere', []).length, 2, 'ni enmig de la llista');
  assert.equal(parseGestibTextContent('Alumne 1\nAlumne 2\nAlumne 3', []).length, 3);
});

test('nom i llinatges en columnes separades', () => {
  assert.deepEqual(short('Nom;Llinatge 1;Llinatge 2\nMarina;Alcover;Pons\nPau;Bernat;'), ['Alcover|Pons|Marina||', 'Bernat||Pau||']);
  assert.deepEqual(short('Llinatges\tNom\tCodi\nDe la Torre Mas\tAina\tg-1'), ['De la Torre|Mas|Aina|G-1|']);
  assert.deepEqual(short('Nom,Llinatges\nMarina,Alcover Pons'), ['Alcover|Pons|Marina||'], 'dues columnes amb coma: ho diu la capçalera');
  assert.deepEqual(short('Nom,Correu\nMarina Alcover,marina@educaib.eu'), ['Alcover||Marina||marina@educaib.eu']);
  assert.deepEqual(short('Llinatges, nom\nAlcover Pons, Marina'), ['Alcover|Pons|Marina||'], 'capçalera d\'una llista d\'una sola columna');
});

test('columnes que no són de l\'alumne i títols abans de la taula', () => {
  assert.deepEqual(short('Nom del centre;Nom del pare;Alumne\nCEIP X;Toni;ALCOVER PONS, MARINA'), ['ALCOVER|PONS|MARINA||']);
  assert.deepEqual(short('Grup: 6è A\nCodi GestIB;Alumne/a;Correu electrònic\nG-1;ALCOVER PONS, MARINA;m@educaib.eu'), ['ALCOVER|PONS|MARINA|G-1|m@educaib.eu']);
  assert.deepEqual(short('NIF;Codi GestIB;Alumne\n1Z;G-1;MOLL, AINA'), ['MOLL||AINA|G-1|'], 'amb més d\'un codi, el del GestIB');
});

test('sense capçalera, es mira què hi ha a cada columna', () => {
  assert.deepEqual(short('GEST-101;ALCOVER PONS, MARINA;marina@educaib.eu\nGEST-102;MOLL, AINA;aina@educaib.eu'),
    ['ALCOVER|PONS|MARINA||marina@educaib.eu', 'MOLL||AINA||aina@educaib.eu']);
});

test('llinatges amb partícules i noms compostos sense coma', () => {
  assert.equal(splitGestibFullName('EL KHALFI, MOHAMED').firstSurname, 'EL KHALFI');
  assert.equal(splitGestibFullName('DE LEÓN, MARIA').firstSurname, 'DE LEÓN');
  assert.equal(splitGestibFullName('DA SILVA PONS, JOAO').secondSurname, 'PONS');
  assert.equal(splitGestibFullName('LE, ANNA').firstSurname, 'LE');
  assert.equal(splitGestibFullName('Maria Antònia Pons Coll').fullName, 'Pons Coll, Maria Antònia');
  assert.equal(splitGestibFullName('Maria del Mar Pons Coll').name, 'Maria del Mar');
  assert.equal(splitGestibFullName('Joan de la Torre Garcia').fullName, 'de la Torre Garcia, Joan');
  assert.equal(splitGestibFullName('Pau Bernat').fullName, 'Bernat, Pau');
});

test('una llista enganxada dues vegades marca els repetits', () => {
  const parsed = parseGestibTextContent('Alumne\nMOLL, AINA\nROIG, PERE\nAlumne\nMoll, Aina\nROIG, PERE', []);
  assert.deepEqual(parsed.map(p => !!p.isRepeated), [false, false, true, true]);
});

test('fitxers que no van en UTF-8', () => {
  const latin = new Uint8Array([...'Alumne\nMART'].map(c => c.charCodeAt(0)).concat([0xcd], [...'NEZ, IN'].map(c => c.charCodeAt(0)), [0xc8], [...'S'].map(c => c.charCodeAt(0))));
  assert.equal(parseGestibTextContent(decodeListFile(latin.buffer), [])[0].fullName, 'MARTÍNEZ, INÈS');
  const utf16 = new Uint8Array([0xff, 0xfe, ...[...'Nom\nMOLL, ANNA'].flatMap(c => [c.charCodeAt(0), 0])]);
  assert.equal(parseGestibTextContent(decodeListFile(utf16.buffer), [])[0].name, 'ANNA');
  assert.equal(decodeListFile(new TextEncoder().encode('MARTÍNEZ').buffer as ArrayBuffer), 'MARTÍNEZ');
  assert.throws(() => decodeListFile(new Uint8Array([0x50, 0x4b, 3, 4]).buffer), /Excel/);
});

const pupil = (id: string, fullName: string, over: object = {}): Student => {
  const [surnames, name] = fullName.split(', ');
  const [firstSurname, ...rest] = surnames.split(' ');
  return { id, groupId: 'g', fullName, name, firstSurname, secondSurname: rest.join(' ') || undefined, createdAt: '', updatedAt: '', isDeleted: false, ...over } as Student;
};

test('aparellar: primer els codis de tothom, després els noms', () => {
  const ids = (list: Student[], students: Student[], pair = false) => matchStudentList(list, students, pair).map(s => s?.id ?? '-').join();
  const twins = [pupil('a', 'Pons Coll, Maria', { gestibId: 'G1' }), pupil('b', 'Pons Coll, Maria', { gestibId: 'G2' })];
  assert.equal(ids([pupil('x', 'Pons Coll, Maria'), pupil('y', 'Pons Coll, Maria', { gestibId: 'g1' })], twins), 'b,a', 'qui té codi no perd el seu lloc');
  assert.equal(ids([pupil('x', 'Pons Coll, Maria'), pupil('y', 'Pons Coll, Maria')], twins), '-,-', 'dos homònims sense codi: no s\'endevina');
  assert.equal(ids([pupil('x', 'Pons Coll, Maria'), pupil('y', 'Pons Coll, Maria')], twins, true), 'a,b');
  assert.equal(ids([pupil('x', 'Alcover, Marina')], [pupil('a', 'Alcover Pons, Marina')]), 'a', 'hi falta un llinatge');
  assert.equal(ids([pupil('x', 'Alcover Mas, Marina')], [pupil('a', 'Alcover Pons, Marina')]), '-', 'dos segons llinatges diferents són dues persones');
  assert.equal(ids([pupil('x', 'Alcover, Marina')], [pupil('a', 'Alcover Pons, Marina'), pupil('b', 'Alcover Mas, Marina')]), '-', 'dos candidats: no s\'endevina');
});

test('tornar a importar no esborra el que la llista no duu', () => {
  const s = pupil('a', 'Alcover Pons, Marina', { gestibId: 'G1', email: 'm@educaib.eu' });
  const item = parseGestibTextContent('ALCOVER PONS, MARINA', [s])[0];
  assert.equal(item.matchedStudentId, 'a');
  assert.deepEqual(importedFields(s, item), {}, 'ni el codi, ni el correu, ni com el docent ha escrit el nom');
  assert.deepEqual(importedFields(s, parseGestibTextContent('Alumne;Codi\nAlcover, Marina;G9', [s])[0]), { gestibId: 'G9' }, 'ni el segon llinatge');
  const renamed = parseGestibTextContent('Alumne;Codi\nAlcover Pons, Marina Aina;G1', [s])[0];
  assert.equal(importedFields(s, renamed).name, 'Marina Aina', 'si el nom ha canviat de veritat, sí');
});
