/**
 * tests/document-rubric.test.ts
 * Importació de rúbriques fetes amb Word (.docx) i LibreOffice (.odt).
 * Les mostres són documents reals (fets amb LibreOffice) amb contingut inventat.
 */
import * as fs from 'fs';
import * as path from 'path';
import { check, checkAsync } from './helpers';
import { readDocumentTables, extractDocumentTables, DocumentFormatError } from '../src/services/import/document-tables';
import { rubricFromDocumentTables, parseLevelLabel, DocumentRubricError } from '../src/services/rubrics/document-rubric';
import { rubricTemplateSchema } from '../src/services/backup/backup-schema';

const ROOT = path.resolve(__dirname, '..', '..');
const fixture = (name: string) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', name)));
const levelTitles = (r: { criteria: { levels: { title: string }[] }[] }) => r.criteria[0].levels.map(l => l.title).join(' · ');

checkAsync('Word: capçalera amb punts, files de secció i columna «Puntuació»', async () => {
  const tables = await readDocumentTables(fixture('rubrica-expressio-escrita.docx'));
  const r = rubricFromDocumentTables(tables, 'fitxer');
  return r.title === "Rúbrica d'expressió escrita"
    && r.criteria.map(c => c.title).join('|') === 'Adequació al tema|Coherència & cohesió|Ortografia|Presentació'
    && levelTitles(r) === 'Excel·lent (4p) · Notable (3p) · Satisfactori (2p) · No assolit (1p)'
    && r.criteria[1].levels[0].description === 'Ordena les idees amb connectors variats («primer», «després», «finalment»).'
    && r.criteria[2].levels[3].description === 'Més de cinc faltes.'
    && rubricTemplateSchema.safeParse(r).success;
});

for (const file of ['rubrica-cooperatiu.odt', 'rubrica-cooperatiu.docx']) {
  checkAsync(`${file}: títol dins la taula, capçalera en dues files i del pitjor al millor`, async () => {
    const r = rubricFromDocumentTables(await readDocumentTables(fixture(file)), 'fitxer');
    return r.title === 'Rúbrica de treball cooperatiu'
      && r.criteria.length === 3 && r.criteria[0].title === 'Participació'
      && levelTitles(r) === 'Excel·lent (4p) · Assolit (3p) · En procés (2p) · Inicial (1p)'
      && r.criteria[0].levels[0].description === 'Participa i anima els altres.'
      && r.criteria[0].levels[3].description === 'No participa.'
      && rubricTemplateSchema.safeParse(r).success;
  });
}

checkAsync('un .doc antic o un fitxer que no és un document s\'explica', async () => {
  try {
    await readDocumentTables(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3, 4]));
    return false;
  } catch (e) {
    return e instanceof DocumentFormatError && /\.docx/.test((e as Error).message);
  }
});

// Lectura de l'XML
const docx = (body: string) => `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${body}</w:body></w:document>`;
const p = (text: string) => `<w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs><w:rPr><w:b/></w:rPr></w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const tc = (text: string, span = 1) => `<w:tc><w:tcPr>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}</w:tcPr>${p(text)}</w:tc>`;
const tr = (...cells: string[]) => `<w:tr>${cells.join('')}</w:tr>`;
{
  const [t] = extractDocumentTables(docx(
    p('Títol &amp; més') +
    `<w:tbl>${tr(tc('Tot', 3))}${tr(tc('A'), tc('B'), `<w:tc>${p('C1')}${p('C2')}</w:tc>`)}</w:tbl>`
  ), 'docx');
  check('Word: cel·les combinades, paràgrafs i entitats', JSON.stringify(t.rows) === JSON.stringify([['Tot', '', ''], ['A', 'B', 'C1 C2']]) && t.paragraphsBefore.join() === 'Títol & més');
  const [d] = extractDocumentTables(docx(`<w:tbl>${tr(`<w:tc><w:p><w:r><w:t>vist</w:t></w:r><w:del><w:r><w:delText>esborrat</w:delText></w:r></w:del></w:p></w:tc>`)}</w:tbl>`), 'docx');
  check('Word: el text esborrat amb control de canvis no hi surt', d.rows[0][0] === 'vist');
}

// De taula a rúbrica
const table = (rows: string[][], paragraphsBefore: string[] = []) => [{ rows, paragraphsBefore }];
const long = (s: string) => `${s}: descriptor prou llarg per semblar un descriptor de nivell`;
{
  const r = rubricFromDocumentTables(table([
    ['Criteri', '1 punt', '2 punts', '3 punts'],
    ['Lectura', long('poc'), long('bé'), long('molt bé')],
  ], ['Nom: ________', 'Lectura en veu alta']), 'f');
  check('punts al revés (1, 2, 3): es giren i el títol és el primer paràgraf útil',
    r.title === 'Lectura en veu alta' && r.criteria[0].levels.map(l => l.points).join() === '3,2,1'
    && r.criteria[0].levels[0].description.startsWith('molt bé') && r.criteria[0].levels[0].title === 'Excel·lent (3p)');
}
{
  const r = rubricFromDocumentTables(table([
    ['', long('a1'), long('a2'), long('a3')],
    ['', long('b1'), long('b2'), long('b3')],
  ]), 'Nom del fitxer');
  check('sense capçalera ni títol: nivells habituals i el nom del fitxer',
    r.title === 'Nom del fitxer' && levelTitles(r) === 'Excel·lent (3p) · Satisfactori (2p) · No assolit (1p)' && r.criteria[1].title === 'Criteri 2');
}
{
  const r = rubricFromDocumentTables(table([
    ['', 'Respecte', 'Participació'],
    ['Excel·lent', long('r4'), long('p4')],
    ['Notable', long('r3'), long('p3')],
    ['Suficient', long('r2'), long('p2')],
  ]), 'f');
  check('girada (un nivell per fila): es llegeix igual',
    r.criteria.map(c => c.title).join() === 'Respecte,Participació' && levelTitles(r) === 'Excel·lent (3p) · Notable (2p) · Suficient (1p)'
    && r.criteria[1].levels[2].description.startsWith('p2'));
}
{
  const r = rubricFromDocumentTables(table([
    ['Criteri', 'Excel·lent', 'Bé', 'Millorable', 'Observacions'],
    ['', '4', '3', '1', ''],
    ['Ortografia', 'Cap falta', 'Poques', 'Moltes', ''],
  ]), 'f');
  check('fila de punts sota la capçalera i columna d\'observacions',
    levelTitles(r) === 'Excel·lent (4p) · Bé (3p) · Millorable (1p)' && r.criteria[0].levels.length === 3);
}
check('noms de nivell amb punts', JSON.stringify([parseLevelLabel('Excel·lent (4p)'), parseLevelLabel('Notable 7-8'), parseLevelLabel('3 punts'), parseLevelLabel('Nivell 2'), parseLevelLabel('Assolit')])
  === JSON.stringify([{ name: 'Excel·lent', points: 4 }, { name: 'Notable', points: 8 }, { name: '', points: 3 }, { name: 'Nivell 2', points: 2 }, { name: 'Assolit', points: null }]));
{
  let ok = false;
  try { rubricFromDocumentTables([{ rows: [['Només text']], paragraphsBefore: ['Hola'] }], 'f'); } catch (e) { ok = e instanceof DocumentRubricError; }
  check('un document sense taula de rúbrica s\'explica', ok);
}
{
  const r = rubricFromDocumentTables(table([
    ['', 'Molt bé', 'Bé', 'Regular'],
    ['1. Adequació', long('a'), long('b'), long('c')],
    ['2. Coherència', long('d'), long('e'), long('f')],
    ['3. Correcció', long('g'), long('h'), long('i')],
  ]), 'f');
  check('criteris numerats («1. Adequació») no es prenen per nivells',
    r.criteria.map(c => c.title).join() === '1. Adequació,2. Coherència,3. Correcció' && levelTitles(r) === 'Molt bé (3p) · Bé (2p) · Regular (1p)');
}
