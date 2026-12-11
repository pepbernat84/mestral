/**
 * src/services/gestib/native-parser.ts
 * 100% Zero-Dependency Native CSV & GestIB Text Parser
 * Supports CSV (comma/semicolon/tab), copy-pasted text, and robust Catalan name splitting
 */

import { GestibParsedStudent, GestibRawRow } from '../../types/gestib';
import { Student } from '../../types/models';

/**
 * Splits standard GestIB name strings ("PONS COLL, MIQUEL ÀNGEL") into structured name fields
 */
export function splitGestibFullName(raw: string): {
  firstSurname: string;
  secondSurname: string;
  name: string;
  fullName: string;
} {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { firstSurname: '', secondSurname: '', name: '', fullName: '' };
  }

  // If there's a comma: "SURNAME(S), NAME"
  if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    const surnamesPart = parts[0].trim();
    const namePart = parts.slice(1).join(',').trim();

    const surnameTokens = surnamesPart.split(' ').filter(Boolean);
    let firstSurname = '';
    let secondSurname = '';

    if (surnameTokens.length === 1) {
      firstSurname = surnameTokens[0];
    } else if (surnameTokens.length === 2) {
      firstSurname = surnameTokens[0];
      secondSurname = surnameTokens[1];
    } else if (surnameTokens.length > 2) {
      // Check for compound surname particles (e.g., "De la Torre", "Del Pozo")
      const lower = surnameTokens.map(t => t.toLowerCase());
      if (lower[0] === 'de' && lower[1] === 'la') {
        firstSurname = surnameTokens.slice(0, 3).join(' ');
        secondSurname = surnameTokens.slice(3).join(' ');
      } else if (lower[0] === 'de' || lower[0] === 'del') {
        firstSurname = surnameTokens.slice(0, 2).join(' ');
        secondSurname = surnameTokens.slice(2).join(' ');
      } else {
        firstSurname = surnameTokens[0];
        secondSurname = surnameTokens.slice(1).join(' ');
      }
    }

    const formattedFullName = secondSurname
      ? `${firstSurname} ${secondSurname}, ${namePart}`
      : `${firstSurname}, ${namePart}`;

    return {
      firstSurname,
      secondSurname,
      name: namePart,
      fullName: formattedFullName,
    };
  }

  // Fallback if no comma: split by spaces (assumes "Name Surname1 Surname2")
  const tokens = cleaned.split(' ');
  if (tokens.length === 1) {
    return { firstSurname: '', secondSurname: '', name: tokens[0], fullName: tokens[0] };
  }
  if (tokens.length === 2) {
    return { firstSurname: tokens[1], secondSurname: '', name: tokens[0], fullName: `${tokens[1]}, ${tokens[0]}` };
  }

  const name = tokens[0];
  const firstSurname = tokens[1];
  const secondSurname = tokens.slice(2).join(' ');

  return {
    firstSurname,
    secondSurname,
    name,
    fullName: `${firstSurname} ${secondSurname}, ${name}`,
  };
}

/**
 * Normalizes text for comparison
 */
function normalizeForComparison(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Pure native CSV/TSV parser supporting quotes, commas, semicolons, and newlines
 */
export function parseDelimitedText(text: string): string[][] {
  const lines: string[][] = [];
  if (!text || !text.trim()) return lines;

  // Auto-detect delimiter from first line (; is common in European/GestIB Excel CSVs)
  const allLines = text.split(/\r\n|\n|\r/).map(l => l.trim()).filter(Boolean);
  const firstLine = allLines[0] || '';
  let delimiter = ',';
  if (firstLine.includes(';') && !firstLine.includes(',')) {
    delimiter = ';';
  } else if (firstLine.includes('\t')) {
    delimiter = '\t';
  } else if ((firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length) {
    delimiter = ';';
  } else {
    // Només comes. Una llista enganxada de GestIB és «LLINATGES, NOM», una per
    // línia: aquesta coma separa llinatges i nom, NO columnes. Si totes les
    // línies amb coma tenen exactament aquesta forma, és una sola columna.
    // (Un CSV real amb capçalera «Codi,Alumne,Correu» té més d'una coma.)
    const withComma = allLines.filter(l => l.includes(','));
    const looksLikeNameList =
      withComma.length > 0 && withComma.every(l => /^[^,]+,\s*[^,]+$/.test(l));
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

const looksLikeEmailHeader = (h: string) => h.includes('mail') || h.includes('correu');
const looksLikeIdHeader = (h: string) =>
  h.includes('gestib') ||
  h.includes('matr') ||
  h.includes('expedient') ||
  h.includes('codi') ||
  h === 'id' ||
  h.includes('nif') ||
  h.includes('nie');
const looksLikeNameHeader = (h: string) =>
  h.includes('alumne') ||
  h.includes('nom') ||
  h.includes('estudiant') ||
  h.includes('llinatge');

const HAS_LETTER = /\p{L}/u;

/**
 * Detects header indexes from table columns.
 *
 * L'ORDRE DE COMPROVACIÓ IMPORTA. Abans era: identificador, després nom, després
 * correu. Com que la comprovació del nom busca la paraula "alumne", una capçalera
 * com "Correu alumne" es prenia com a columna de noms i el correu no s'importava
 * mai. Es comprova del criteri més específic al més genèric: primer el correu,
 * després l'identificador i finalment el nom.
 */
function detectColumnMapping(headers: string[], rows: string[][] = []): {
  idIndex: number;
  nameIndex: number;
  emailIndex: number;
  /** true si la primera fila sembla una capçalera i no un alumne */
  hasHeaderRow: boolean;
} {
  let idIndex = -1;
  let nameIndex = -1;
  let emailIndex = -1;

  headers.forEach((header, index) => {
    const h = (header || '').toLowerCase().trim();
    if (looksLikeEmailHeader(h)) {
      if (emailIndex === -1) emailIndex = index;
    } else if (looksLikeIdHeader(h)) {
      if (idIndex === -1) idIndex = index;
    } else if (looksLikeNameHeader(h)) {
      if (nameIndex === -1) nameIndex = index;
    }
  });

  const hasHeaderRow = idIndex !== -1 || nameIndex !== -1 || emailIndex !== -1;

  // Si cap capçalera sembla un nom, agafam la primera columna que no s'hagi
  // reconegut ja com a identificador o correu (abans agafava sempre la 0, que
  // podia ser justament la del codi) i que dugui lletres: una columna de
  // números (núm. de llista, codi) no és la dels noms.
  if (nameIndex === -1) {
    const sample = rows.slice(0, 30);
    const hasLetters = (i: number) => {
      const values = sample.map(r => (r[i] || '').trim()).filter(Boolean);
      return values.length > 0 && values.filter(v => HAS_LETTER.test(v)).length * 2 >= values.length;
    };
    const candidates: number[] = [];
    for (let i = 0; i < Math.max(headers.length, 1); i++) {
      if (i !== idIndex && i !== emailIndex) candidates.push(i);
    }
    nameIndex = candidates.find(hasLetters) ?? candidates[0] ?? 0;
  }

  return { idIndex, nameIndex, emailIndex, hasHeaderRow };
}

/**
 * Parses raw CSV text or file into GestibParsedStudent objects
 */
export function parseGestibTextContent(
  textContent: string,
  existingStudents: Student[]
): GestibParsedStudent[] {
  const rows = parseDelimitedText(textContent);
  if (rows.length === 0) return [];

  const headers = rows[0];
  const { idIndex, nameIndex, emailIndex, hasHeaderRow } = detectColumnMapping(headers, rows);

  const startIndex = hasHeaderRow && rows.length > 1 ? 1 : 0;
  const rawRows: GestibRawRow[] = [];

  const endIndex = Math.min(rows.length, startIndex + MAX_IMPORT_ROWS);
  for (let i = startIndex; i < endIndex; i++) {
    const row = rows[i];
    const rawFullName = row[nameIndex] || '';
    if (!rawFullName.trim() || rawFullName.toLowerCase().startsWith('nom')) continue;
    if (!HAS_LETTER.test(rawFullName)) continue; // «12», «---»: no és el nom de ningú

    rawRows.push({
      rawFullName,
      gestibId: idIndex !== -1 && row[idIndex] ? row[idIndex].trim() : undefined,
      email: emailIndex !== -1 && row[emailIndex] ? row[emailIndex].trim() : undefined,
      rowNumber: i + 1,
    });
  }

  // Deduplication matching
  const existingById = new Map<string, Student>();
  const existingByName = new Map<string, Student>();

  existingStudents.forEach(s => {
    if (s.gestibId) existingById.set(s.gestibId.trim().toUpperCase(), s);
    existingByName.set(normalizeForComparison(s.fullName), s);
  });

  return rawRows.map(row => {
    const split = splitGestibFullName(row.rawFullName);
    const gestibId = row.gestibId ? row.gestibId.trim().toUpperCase() : undefined;

    let matchedStudent: Student | undefined;

    if (gestibId && existingById.has(gestibId)) {
      matchedStudent = existingById.get(gestibId);
    } else {
      const normalized = normalizeForComparison(split.fullName);
      if (existingByName.has(normalized)) {
        matchedStudent = existingByName.get(normalized);
      }
    }

    return {
      gestibId,
      firstSurname: split.firstSurname,
      secondSurname: split.secondSurname,
      name: split.name,
      fullName: split.fullName,
      email: row.email,
      isExisting: !!matchedStudent,
      matchedStudentId: matchedStudent?.id,
    };
  });
}
