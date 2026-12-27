/**
 * src/services/gestib/native-parser.ts
 *
 * Llegeix una llista d'alumnat: un CSV (coma, punt i coma o tabulador) o el text
 * copiat de la pantalla del GestIB, amb capçalera o sense. Sense dependències.
 */

import { GestibParsedStudent } from '../../types/gestib';
import { Student } from '../../types/models';
import { matchStudentList, normalizeName } from '../students/match-students';
import { withoutShouting } from '../students/name-case';

/** Partícules que van enganxades al llinatge que segueix («de la Torre», «El Khalfi», «da Silva»). */
const PARTICLES = new Set([
  'de', 'del', 'dels', 'la', 'las', 'les', 'los', 'lo', 'el', 'al', "d'", 'da', 'das', 'do', 'dos', 'di', 'della',
  'van', 'von', 'der', 'den', 'ten', 'ter', 'ben', 'bin', 'ibn', 'ait', 'aït', 'abd', 'abu', 'ould', 'san', 'santa', 'sant', 'mac', 'mc', 'le',
]);

/** Primer llinatge i la resta: «DE LA TORRE GARCIA» → «DE LA TORRE» i «GARCIA». */
function splitSurnames(raw: string): { firstSurname: string; secondSurname: string } {
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  let n = 0;
  while (n < tokens.length - 1 && PARTICLES.has(tokens[n].toLowerCase())) n++;
  // («Al-Hassan i Pons»: la «i» entre llinatges no n'és cap)
  const rest = tokens.slice(n + 1);
  return { firstSurname: tokens.slice(0, n + 1).join(' '), secondSurname: rest.join(' ') };
}

type NameFields = { firstSurname: string; secondSurname: string; name: string; fullName: string };

const nameFields = (firstSurname: string, secondSurname: string, name: string): NameFields => {
  const surnames = [firstSurname, secondSurname].filter(Boolean).join(' ');
  return { firstSurname, secondSurname, name, fullName: surnames && name ? `${surnames}, ${name}` : surnames || name };
};

/**
 * «PONS COLL, MIQUEL ÀNGEL» → llinatges i nom. Sense coma, el nom va davant i els dos
 * darrers mots són els llinatges («Maria Antònia Pons Coll»: abans el nom era només
 * «Maria» i el primer llinatge, «Antònia»).
 */
export function splitGestibFullName(raw: string): NameFields {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return nameFields('', '', '');

  if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    const { firstSurname, secondSurname } = splitSurnames(parts[0]);
    return nameFields(firstSurname, secondSurname, parts.slice(1).join(',').trim());
  }

  const tokens = cleaned.split(' ');
  if (tokens.length === 1) return nameFields('', '', tokens[0]);
  /** Un llinatge des del final, amb les seves partícules (deixant sempre el nom). */
  const takeSurname = (end: number): number => {
    let from = end - 1;
    while (from > 1 && PARTICLES.has(tokens[from - 1].toLowerCase())) from--;
    return from;
  };
  const lastFrom = takeSurname(tokens.length);
  if (lastFrom <= 1) return nameFields(tokens.slice(lastFrom).join(' '), '', tokens.slice(0, lastFrom).join(' '));
  const firstFrom = takeSurname(lastFrom);
  return nameFields(tokens.slice(firstFrom, lastFrom).join(' '), tokens.slice(lastFrom).join(' '), tokens.slice(0, firstFrom).join(' '));
}

// ---------------------------------------------------------------- capçaleres

const setOf = (words: string) => new Set(words.split(' '));
const HEADER = {
  email: setOf('mail email correu correus correo'),
  code: setOf('gestib expedient expediente matricula codi codigo identificador nif dni'),
  surname: setOf('llinatge llinatges cognom cognoms apellido apellidos llinatge1 llinatge2 cognom1 cognom2 apellido1 apellido2'),
  given: setOf('nom noms nombre'),
  student: setOf('alumne alumna alumnes alumnat estudiant estudiants alumno alumnos'),
  /** Columnes d'altres coses: «Nom del pare», «Codi del centre». */
  other: setOf('pare mare tutor tutora tutors familia familiar familiars centre grup classe curs escola naixement telefon adreca municipi localitat padre madre'),
  /** Mots que acompanyen, i que també poden ser el nom o el llinatge d'algú si van amb un altre mot. */
  weak: setOf('id nie nia i y e o a as os n de del dels la el els les l d num numero no complet complert sencer primer segon 1 2 1r 2n 1er electronic electronica corporatiu personal'),
};
type HeaderKind = 'EMAIL' | 'CODE' | 'FULL' | 'SURNAME' | 'GIVEN';

const wordsOf = (cell: string) => cell.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * Quina columna encapçala aquest text, o null si no és una capçalera. Per MOTS sencers:
 * abans es miraven trossos de paraula i «GARCIA PONS, DANIEL» es prenia per la capçalera
 * del NIE (daNIEl): en una llista enganxada, el primer alumne es perdia sense avisar.
 */
function headerKind(cell: string | undefined): HeaderKind | null {
  if (!cell || cell.includes('@') || cell.length > 60) return null;
  const words = wordsOf(cell);
  const has = (set: Set<string>) => words.some(w => set.has(w));
  if (words.length === 0 || has(HEADER.other)) return null;
  const onlyKnown = words.every(w => Object.values(HEADER).some(set => set.has(w)));
  if (has(HEADER.email)) return 'EMAIL';
  if (has(HEADER.surname)) return has(HEADER.given) ? 'FULL' : 'SURNAME';
  if (has(HEADER.code)) return 'CODE';
  if (!onlyKnown) return null;
  if (has(HEADER.given)) return words.some(w => w === 'complet' || w === 'complert' || w === 'sencer') ? 'FULL' : 'GIVEN';
  if (has(HEADER.student)) return words.some(w => /^\d+$/.test(w)) ? null : 'FULL'; // («Alumne 1» no és cap capçalera)
  return words.every(w => w === 'id' || w === 'nie' || w === 'nia') ? 'CODE' : null;
}

const HAS_LETTER = /\p{L}/u;

/** Un text que no pot ser el nom d'un alumne: «12», «Grup: 6è A», una capçalera repetida. */
const notAPerson = (text: string) =>
  !HAS_LETTER.test(text) || /[:@]/.test(text) || headerKind(text) !== null || wordsOf(text).some(w => w === 'alumnes' || w === 'alumnat' || w === 'estudiants');

/**
 * Pure native CSV/TSV parser supporting quotes, commas, semicolons, and newlines
 */
export function parseDelimitedText(text: string): string[][] {
  const lines: string[][] = [];
  if (!text || !text.trim()) return lines;

  // El separador, mirant les primeres línies (la primera pot ser un títol: «Grup 6è A»)
  const allLines = text.split(/\r\n|\n|\r/).map(l => l.trim()).filter(Boolean);
  const sample = allLines.slice(0, 20);
  const usual = (char: string) => sample.filter(l => l.includes(char)).length * 2 >= sample.length;
  let delimiter = ',';
  if (usual('\t')) {
    delimiter = '\t';
  } else if (usual(';')) {
    delimiter = ';';
  } else {
    // Només comes. Una llista enganxada de GestIB és «LLINATGES, NOM», una per
    // línia: aquesta coma separa llinatges i nom, NO columnes. Si totes les
    // línies amb coma tenen exactament aquesta forma, és una sola columna.
    // (Un CSV real amb capçalera «Codi,Alumne,Correu» té més d'una coma, i un de
    // dues columnes ho diu a la capçalera: «Nom,Correu», «Nom,Llinatges».)
    const withComma = allLines.filter(l => l.includes(','));
    const kinds = (withComma[0] ?? '').split(',').map(c => headerKind(c.replace(/"/g, '')));
    const isTable = kinds.length === 2 && kinds.every(k => k !== null) && !(kinds[0] === 'SURNAME' && kinds[1] === 'GIVEN');
    const looksLikeNameList =
      withComma.length > 0 && !isTable && withComma.every(l => /^[^,]+,\s*[^,]+$/.test(l));
    if (looksLikeNameList) delimiter = '\u0000'; // mai apareix: una columna per línia
  }

  let row: string[] = [];
  let currentVal = '';
  let insideQuote = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (insideQuote && nextChar === '"') {
        currentVal += '"';
        i++; // skip escaped quote
      } else {
        insideQuote = !insideQuote;
      }
    } else if (char === delimiter && !insideQuote) {
      row.push(currentVal.trim());
      currentVal = '';
    } else if ((char === '\r' || char === '\n') && !insideQuote) {
      if (char === '\r' && nextChar === '\n') i++; // handle CRLF
      row.push(currentVal.trim());
      if (row.some(cell => cell.length > 0)) {
        lines.push(row);
      }
      row = [];
      currentVal = '';
    } else {
      currentVal += char;
    }
  }

  if (currentVal.length > 0 || row.length > 0) {
    row.push(currentVal.trim());
    if (row.some(cell => cell.length > 0)) {
      lines.push(row);
    }
  }

  return lines;
}

/**
 * Límits d'importació.
 *
 * Una llista de classe de GestIB són desenes de files i uns quants KB. Aquests
 * topalls no molesten cap ús real i acoten el cost d'analitzar un fitxer que
 * ve de fora (un fitxer equivocat de desenes de MB penjaria la pestanya).
 */
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMPORT_ROWS = 5000;

interface Columns {
  /** Fila de la capçalera (-1 si no n'hi ha). */
  headerRow: number;
  code: number;
  email: number;
  /** Nom sencer en una sola columna… */
  full: number;
  /** …o llinatges i nom en columnes separades. */
  surnames: number[];
  given: number;
}

const filled = (row: string[]) => row.filter(c => c.trim() !== '').length;

/** La fila de capçalera, entre les primeres. Abans només hi pot haver títols, no alumnes. */
function findHeader(rows: string[][]): number {
  const limit = Math.min(rows.length, 10);
  for (let i = 0; i < limit; i++) {
    if (!rows[i].some(c => headerKind(c) !== null)) continue;
    const before = rows.slice(0, i);
    return before.every(r => filled(r) < filled(rows[i]) || r.every(c => c.trim() === '' || notAPerson(c))) ? i : -1;
  }
  return -1;
}

function detectColumns(rows: string[][]): Columns {
  const headerRow = findHeader(rows);
  const width = Math.max(...rows.slice(0, 30).map(r => r.length));
  const kinds = headerRow === -1 ? [] : Array.from({ length: width }, (_, i) => headerKind(rows[headerRow][i]));
  const all = (k: HeaderKind) => kinds.flatMap((x, i) => (x === k ? [i] : []));

  const codes = all('CODE');
  const code = codes.find(i => wordsOf(rows[headerRow][i]).includes('gestib')) ?? codes[0] ?? -1;
  const surnames = all('SURNAME');
  const given = all('GIVEN')[0] ?? -1;
  let email = all('EMAIL')[0] ?? -1;
  let full = all('FULL')[0] ?? -1;
  if (surnames.length > 0 && given !== -1) return { headerRow, code, email, full: -1, surnames, given };
  if (full === -1) full = given !== -1 ? given : surnames[0] ?? -1;

  // Sense capçalera que ho digui, es mira què hi ha a cada columna
  const body = rows.slice(headerRow + 1, headerRow + 31);
  const share = (i: number, test: (v: string) => boolean) => {
    const values = body.map(r => (r[i] ?? '').trim()).filter(Boolean);
    return values.length === 0 ? 0 : values.filter(test).length / values.length;
  };
  const others = Array.from({ length: width }, (_, i) => i).filter(i => i !== code && i !== email);
  if (email === -1) email = others.find(i => share(i, v => /^\S+@\S+$/.test(v)) >= 0.5) ?? -1;
  if (full === -1) {
    const candidates = others.filter(i => i !== email);
    // Primer una columna de noms de veritat; una de codis («GEST-101») també té lletres
    full = candidates.find(i => share(i, v => HAS_LETTER.test(v) && !/[\d@]/.test(v) && /[\s,]/.test(v)) >= 0.5)
      ?? candidates.find(i => share(i, v => HAS_LETTER.test(v)) >= 0.5)
      ?? candidates[0] ?? 0;
  }
  return { headerRow, code, email, full, surnames: [], given: -1 };
}

/** El text d'un fitxer de llista. Els CSV de l'Excel al Windows no van en UTF-8: hi sortien «MART\uFFFDNEZ» i no lligaven amb ningú. */
export function decodeListFile(bytes: ArrayBuffer): string {
  const head = new Uint8Array(bytes.slice(0, 4));
  if (head[0] === 0x50 && head[1] === 0x4b) throw new Error('és un llibre d\'Excel o de LibreOffice. Desa\'l com a CSV, o copia les files de l\'alumnat i enganxa-les a «Enganxar una llista».');
  if (head[0] === 0xd0 && head[1] === 0xcf) throw new Error('és un llibre d\'Excel antic. Desa\'l com a CSV, o copia les files de l\'alumnat i enganxa-les a «Enganxar una llista».');
  if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44) throw new Error('és un PDF. Copia\'n la llista de noms i enganxa-la a «Enganxar una llista».');
  if (head[0] === 0xff && head[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (head[0] === 0xfe && head[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Els alumnes d'una llista (CSV o text enganxat), aparellats amb els que ja hi ha a la classe. */
export function parseGestibTextContent(textContent: string, existingStudents: Student[]): GestibParsedStudent[] {
  const rows = parseDelimitedText(textContent.replace(/^\uFEFF/, ''));
  if (rows.length === 0) return [];
  const columns = detectColumns(rows);
  const cell = (row: string[], i: number) => (i === -1 ? '' : (row[i] ?? '').trim());

  const people: (NameFields & { gestibId?: string; email?: string; wasShouting: boolean })[] = [];
  const start = columns.headerRow + 1;
  for (const row of rows.slice(start, start + MAX_IMPORT_ROWS)) {
    let split: NameFields;
    if (columns.given !== -1) {
      const surnameCells = columns.surnames.map(i => cell(row, i));
      const given = cell(row, columns.given);
      const surnames = surnameCells.filter(Boolean).join(' ');
      if (notAPerson(`${surnames} ${given}`)) continue;
      const parts = columns.surnames.length > 1 ? { firstSurname: surnameCells[0], secondSurname: surnameCells.slice(1).filter(Boolean).join(' ') } : splitSurnames(surnames);
      split = nameFields(parts.firstSurname, parts.secondSurname, given);
    } else {
      const raw = cell(row, columns.full);
      if (notAPerson(raw)) continue;
      split = splitGestibFullName(raw);
    }
    const email = cell(row, columns.email);
    const tidy = withoutShouting(split);
    people.push({ ...split, ...tidy, wasShouting: tidy !== null, gestibId: cell(row, columns.code).toUpperCase() || undefined, email: email.includes('@') ? email : undefined });
  }

  // Una llista enganxada dues vegades (o repartida en pàgines) repeteix alumnes
  const seen = new Set<string>();
  const repeated = people.map(p => {
    const key = p.gestibId ?? normalizeName(p.fullName);
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  });

  const unique = people.filter((_, i) => !repeated[i]);
  const matched = new Map(matchStudentList(unique, existingStudents, true).map((s, i) => [unique[i], s]));
  return people.map((p, i) => {
    const student = matched.get(p);
    return {
      gestibId: p.gestibId,
      firstSurname: p.firstSurname,
      secondSurname: p.secondSurname,
      name: p.name,
      fullName: p.fullName,
      email: p.email,
      isExisting: !!student,
      matchedStudentId: student?.id,
      ...(repeated[i] ? { isRepeated: true } : {}),
      ...(p.wasShouting ? { wasShouting: true } : {}),
    };
  });
}

/** El que canvia d'un alumne que ja hi era: només el que la llista duu i és diferent de veritat. */
export function importedFields(student: Student, item: GestibParsedStudent): Partial<Student> {
  const surnames = (s: { firstSurname?: string; secondSurname?: string }) => normalizeName([s.firstSurname, s.secondSurname].filter(Boolean).join(' '));
  // El mateix nom en majúscules o sense accents, o amb un llinatge de menys: el del docent és millor
  const sameName = !!student.name && !!student.firstSurname && (
    normalizeName(student.fullName) === normalizeName(item.fullName)
    || (normalizeName(student.name) === normalizeName(item.name) && surnames(student).startsWith(`${surnames(item)} `))
  );
  return {
    ...(sameName ? {} : { firstSurname: item.firstSurname, secondSurname: item.secondSurname, name: item.name, fullName: item.fullName }),
    ...(item.gestibId ? { gestibId: item.gestibId } : {}),
    ...(item.email ? { email: item.email } : {}),
  };
}
