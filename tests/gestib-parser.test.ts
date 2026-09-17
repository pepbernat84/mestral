/**
 * tests/gestib-parser.test.ts
 * Importació de llistes d'alumnat de GestIB, amb fitxers .xlsx reals.
 */

import { test, assert } from './helpers';
import * as XLSX from 'xlsx';
import { parseGestibFile, splitGestibFullName } from '../src/services/gestib/parser';
import { Student } from '../src/types/models';

const buildXlsx = (sheets: Record<string, unknown[][]>) => {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  }
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
};
const asFile = (data: unknown, name: string) => new File([data as BlobPart], name);

const roster = [
  ['Codi GestIB', 'Alumne', 'Correu'],
  ['GEST-101', 'ALCOVER PONS, MARINA', 'marina@educaib.eu'],
  ['GEST-102', 'DE LA TORRE GARCIA, JOAN PERE', 'joan@educaib.eu'],
  ['GEST-103', 'MOLL, AINA', ''],
];

test('llegeix una llista de GestIB normal', async () => {
  const parsed = await parseGestibFile(asFile(buildXlsx({ Alumnat: roster }), 'llista.xlsx'), []);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].gestibId, 'GEST-101');
  assert.equal(parsed[0].email, 'marina@educaib.eu');
  assert.equal(parsed[0].firstSurname, 'ALCOVER');
  assert.equal(parsed[0].name, 'MARINA');
  assert.equal(parsed[1].firstSurname, 'DE LA TORRE', 'llinatges compostos');
  assert.equal(parsed[2].fullName, 'MOLL, AINA', 'un sol llinatge');
});

test("les opcions restrictives de lectura no perden dades", async () => {
  // cellFormula:false no ha de fer perdre el valor visible d'una cel·la amb fórmula
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([['Alumne'], ['SOLER MAS, PERE']]);
  (ws as any)['A2'].f = 'CONCATENATE("SOLER MAS",", PERE")';
  XLSX.utils.book_append_sheet(wb, ws, 'F');
  const parsed = await parseGestibFile(
    asFile(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }), 'f.xlsx'), []);
  assert.equal(parsed[0].fullName, 'SOLER MAS, PERE');
});

test('només es llegeix el primer full del llibre', async () => {
  const multi = buildXlsx({
    Alumnat: [['Alumne'], ['BONA, FILA']],
    Amagat: [['Alumne'], ['NO, HAURIA DE SORTIR']],
  });
  const parsed = await parseGestibFile(asFile(multi, 'm.xlsx'), []);
  assert.equal(parsed.length, 1, 'les dades del segon full no entren');
});

test('els topalls d\'importació', async () => {
  await assert.rejects(
    () => parseGestibFile(new File([new Uint8Array(11 * 1024 * 1024)], 'enorme.xlsx'), []),
    (err: Error) => err.message.includes('massa gran'),
    'un fitxer de més de 10 MB es rebutja abans d\'analitzar-lo'
  );

  const many: unknown[][] = [['Alumne']];
  for (let i = 0; i < 6000; i++) many.push([`LLINATGE${i}, NOM${i}`]);
  const capped = await parseGestibFile(asFile(buildXlsx({ A: many }), 'moltes.xlsx'), []);
  assert.equal(capped.length, 5000, 'un full de 6.000 files es talla a 5.000');

  const csv = ['Alumne', ...Array.from({ length: 6000 }, (_, i) => `"LLINATGE${i}, NOM${i}"`)].join('\n');
  const csvParsed = await parseGestibFile(new File([csv], 'llista.csv'), []);
  assert.equal(csvParsed.length, 5000, 'el mateix topall val per al CSV');
});

test("l'ordre de detecció de columnes", async () => {
  // El defecte: la comprovació del nom busca "alumne", així que una capçalera
  // "Correu alumne" s'agafava com a columna de noms i el correu no s'importava mai.
  const trap = [
    ['Correu alumne', 'Codi GestIB', 'Nom i llinatges'],
    ['pere@educaib.eu', 'GEST-201', 'SOLER MAS, PERE'],
  ];
  const parsed = await parseGestibFile(asFile(buildXlsx({ A: trap }), 't.xlsx'), []);
  assert.equal(parsed[0].email, 'pere@educaib.eu');
  assert.equal(parsed[0].fullName, 'SOLER MAS, PERE');
  assert.equal(parsed[0].gestibId, 'GEST-201');

  // Sense cap capçalera que sembli un nom, no ha d'agafar la del codi
  const noName = [['Codi', 'Descripció lliure'], ['GEST-301', 'FERRER MOLL, AINA']];
  const fallback = await parseGestibFile(asFile(buildXlsx({ A: noName }), 'n.xlsx'), []);
  assert.equal(fallback[0].fullName, 'FERRER MOLL, AINA');

  // Decisió del centre: els NIF/NIE es desen com a identificador
  const nif = [['NIF', 'Alumne'], ['12345678Z', 'RIERA POU, LAIA']];
  const nifParsed = await parseGestibFile(asFile(buildXlsx({ A: nif }), 'nif.xlsx'), []);
  assert.equal(nifParsed[0].gestibId, '12345678Z');
});

test('la deduplicació contra l\'alumnat existent', async () => {
  const existing = [
    { id: 's1', gestibId: 'GEST-101', fullName: 'ALCOVER PONS, MARINA' },
    { id: 's9', gestibId: '', fullName: 'Moll, Aina' },
  ] as Student[];
  const parsed = await parseGestibFile(asFile(buildXlsx({ A: roster }), 'llista.xlsx'), existing);

  assert.equal(parsed[0].matchedStudentId, 's1', 'pel codi GestIB');
  assert.equal(parsed[2].matchedStudentId, 's9', 'pel nom, ignorant accents i majúscules');
  assert.equal(parsed[1].isExisting, false, 'un alumne nou no es marca com a existent');
});

test('separació de noms', () => {
  assert.equal(splitGestibFullName('DEL POZO SANZ, ANA').firstSurname, 'DEL POZO');
  assert.equal(splitGestibFullName('').fullName, '');
});
