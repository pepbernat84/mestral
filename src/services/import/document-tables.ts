/**
 * src/services/import/document-tables.ts
 *
 * Treu les taules (i els paràgrafs que hi ha entre elles) d'un document de
 * Word (.docx) o de LibreOffice (.odt). Serveix per importar rúbriques fetes
 * en un processador de textos, que gairebé sempre són una taula.
 *
 * Lògica pura (sense DOM): un recorregut lineal de les etiquetes de l'XML.
 * Només cal el text de les cel·les; els estils, imatges, etc. s'ignoren.
 * Les taules dins d'una cel·la s'afegeixen com a text de la cel·la exterior.
 */

import { isZipFile, readZipText } from './zip-reader';

export interface DocumentTable {
  /** rows[fila][columna]; una cel·la combinada (en horitzontal) ocupa diverses columnes, les de més buides. */
  rows: string[][];
  /** Paràgrafs de fora de taules que hi ha just abans d'aquesta (títol, enunciat…). */
  paragraphsBefore: string[];
}

export class DocumentFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DocumentFormatError';
  }
}

type Dialect = 'docx' | 'odt';

const TAGS = {
  docx: { table: ['w:tbl'], row: ['w:tr'], cell: ['w:tc'], coveredCell: [] as string[], para: ['w:p'] },
  odt: {
    table: ['table:table'],
    row: ['table:table-row'],
    cell: ['table:table-cell'],
    coveredCell: ['table:covered-table-cell'],
    para: ['text:p', 'text:h'],
  },
};

const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e: string) => {
    const k = e.toLowerCase();
    if (k === 'amp') return '&';
    if (k === 'lt') return '<';
    if (k === 'gt') return '>';
    if (k === 'quot') return '"';
    if (k === 'apos') return "'";
    const code = k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : m;
  });

const attr = (attrs: string, name: string): string | null => {
  const m = attrs.match(new RegExp(`${name.replace(/[.:]/g, '\\$&')}\\s*=\\s*"([^"]*)"`));
  return m ? m[1] : null;
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Taules d'un XML de document (word/document.xml o content.xml). */
export function extractDocumentTables(xml: string, dialect: Dialect): DocumentTable[] {
  const t = TAGS[dialect];
  const tables: DocumentTable[] = [];
  let pendingParagraphs: string[] = [];

  let depth = 0; // taules obertes
  let rows: string[][] = [];
  let row: string[] | null = null;
  let cellParas: string[] | null = null;
  let cellSpan = 1; // docx: <w:gridSpan>
  let cellRepeat = 1; // odt: number-columns-repeated
  let para: string | null = null;
  let inText = false; // docx: dins de <w:t>
  let skip = 0; // dins de text que no es veu (propietats, camps, text esborrat, cel·les tapades)

  const endParagraph = () => {
    if (para === null) return;
    const text = clean(para);
    if (text) {
      if (cellParas) cellParas.push(text);
      else if (depth === 0) pendingParagraphs.push(text);
    }
    para = null;
  };

  const re = /<(\/?)([\w.-]+:[\w.-]+|[\w.-]+)([^>]*?)(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const [, closing, name, attrs, selfClosing, chars] = m;
    if (chars !== undefined) {
      if (para === null || skip > 0) continue;
      if (dialect === 'docx' ? inText : true) para += decodeEntities(chars);
      continue;
    }
    const open = !closing;
    const empty = !!selfClosing;

    if (dialect === 'docx') {
      if (name === 'w:pPr' || name === 'w:rPr' || name === 'w:instrText' || name === 'w:delText') {
        if (open && !empty) skip++;
        else if (!open) skip = Math.max(0, skip - 1);
        continue;
      }
      if (name === 'w:t') {
        inText = open && !empty;
        continue;
      }
      if (skip === 0 && para !== null && open) {
        if (name === 'w:tab') para += ' ';
        else if (name === 'w:br' || name === 'w:cr') para += '\n';
      }
      if (name === 'w:gridSpan' && open && cellParas && depth === 1) {
        cellSpan = Math.max(1, Math.min(50, parseInt(attr(attrs, 'w:val') ?? '1', 10) || 1));
      }
    } else if (para !== null && open) {
      if (name === 'text:s') para += ' '.repeat(Math.max(1, Math.min(50, parseInt(attr(attrs, 'text:c') ?? '1', 10) || 1)));
      else if (name === 'text:tab') para += ' ';
      else if (name === 'text:line-break') para += '\n';
    }

    if (t.table.includes(name)) {
      if (open && !empty) {
        if (depth === 0) {
          rows = [];
        } else {
          endParagraph(); // taula dins d'una cel·la: el text s'hi afegeix
        }
        depth++;
      } else if (!open) {
        depth = Math.max(0, depth - 1);
        if (depth === 0) {
          tables.push({ rows, paragraphsBefore: pendingParagraphs });
          pendingParagraphs = [];
        }
      }
      continue;
    }
    if (depth !== 1) {
      // Fora de taules, o dins d'una taula niada: només compten els paràgrafs
      if (t.para.includes(name)) {
        if (open && !empty) {
          endParagraph();
          para = '';
        } else if (!open) endParagraph();
      }
      continue;
    }
    if (t.row.includes(name)) {
      if (open && !empty) row = [];
      else if (!open && row) {
        rows.push(row);
        row = null;
      }
      continue;
    }
    if (t.cell.includes(name) || t.coveredCell.includes(name)) {
      // LibreOffice: «repeated» repeteix la mateixa cel·la; «covered» és una
      // columna tapada per una cel·la combinada (compta com a buida)
      const repeated = dialect === 'odt' ? Math.max(1, Math.min(50, parseInt(attr(attrs, 'table:number-columns-repeated') ?? '1', 10) || 1)) : 1;
      if (open && (empty || t.coveredCell.includes(name))) {
        if (row) for (let i = 0; i < repeated; i++) row.push('');
        if (!empty) skip++; // el que hi hagi dins d'una cel·la tapada no es mostra
        continue;
      }
      if (!open && t.coveredCell.includes(name)) {
        skip = Math.max(0, skip - 1);
        continue;
      }
      if (open) {
        cellParas = [];
        cellRepeat = repeated;
      } else if (cellParas) {
        endParagraph();
        if (row) {
          const text = cellParas.join(' ');
          for (let i = 0; i < cellRepeat; i++) row.push(text);
          // Word: una cel·la combinada en horitzontal ocupa diverses columnes de la graella
          for (let i = 1; i < cellSpan; i++) row.push('');
        }
        cellParas = null;
        cellSpan = 1;
        cellRepeat = 1;
      }
      continue;
    }
    if (t.para.includes(name)) {
      if (open && !empty) {
        endParagraph();
        para = '';
      } else if (!open) endParagraph();
    }
  }
  return tables;
}

/** Llegeix les taules d'un fitxer .docx o .odt. */
export async function readDocumentTables(bytes: Uint8Array): Promise<DocumentTable[]> {
  if (!isZipFile(bytes)) {
    throw new DocumentFormatError(
      'No és un document de Word (.docx) ni de LibreOffice (.odt). Si és un .doc antic, obre\'l amb Word i desa\'l com a .docx.'
    );
  }
  const docx = await readZipText(bytes, 'word/document.xml');
  if (docx !== null) return extractDocumentTables(docx, 'docx');
  const odt = await readZipText(bytes, 'content.xml');
  if (odt !== null) return extractDocumentTables(odt, 'odt');
  throw new DocumentFormatError('Aquest fitxer no és un document de Word (.docx) ni de LibreOffice (.odt).');
}
