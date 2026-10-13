/**
 * src/services/rubrics/document-rubric.ts
 *
 * Converteix una rúbrica feta amb Word, Google Docs (baixada com a .docx) o
 * LibreOffice (.odt) en una plantilla del banc de rúbriques.
 *
 * Cada docent la fa a la seva manera, però gairebé sempre és una taula:
 *   - una fila per criteri: el nom a la primera columna i un descriptor per nivell;
 *   - sovint, una fila de capçalera amb el nom dels nivells («Excel·lent (4)»,
 *     «Notable», «3 punts»…), de vegades del pitjor al millor;
 *   - de vegades, una fila de títol a dalt, una fila amb els punts sota la
 *     capçalera, files de secció amb una sola cel·la, i columnes per omplir
 *     («Puntuació», «Observacions») que no són nivells.
 *   - més rarament, girada: un nivell per fila i un criteri per columna.
 * El títol surt de la primera fila de la taula si és una cel·la sola, o del
 * primer paràgraf de text de damunt la taula, o del nom del fitxer.
 */

import { RubricCriterionConfig, RubricTemplate } from '../../types/models';
import type { DocumentTable } from '../import/document-tables';
import { MAX_LEVELS, assembleRubric, clip, newId } from './gestib-rubric';

export class DocumentRubricError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DocumentRubricError';
  }
}

const filled = (row: string[]) => row.filter(c => c !== '').length;
const avgLength = (cells: string[]) => {
  const f = cells.filter(c => c !== '');
  return f.length ? f.reduce((n, c) => n + c.length, 0) / f.length : 0;
};

/** Paraules habituals als noms de nivell (català, castellà i les sigles del GestIB). */
const LEVEL_WORDS =
  /excel|notable|\bb[eé](?![a-zà-ú])|bien|suficient|assol|aconsegu|logrado|inicia|proc[eé]s|avan[çc]|expert|aprenent|novell|millorable|adequat|nivell|nivel|^(AE|AN|AS|NA|A|B|C|D)$/i;
/** Un número sol o entre parèntesis («4», «(3 punts)», «Notable 7-8»), no «1. Adequació». */
const LEVEL_NUMBER = /^\(?\s*\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(punts?|pts?\.?|p\.?)?\s*\)?$|\(\s*\d|\d\s*(punts?|pts?|p)\b|\s\d+(?:\s*[-–]\s*\d+)?$/i;
const looksLikeLevel = (s: string) => s.length <= 60 && (LEVEL_WORDS.test(s) || LEVEL_NUMBER.test(s));
/** Columnes per omplir a mà: no són nivells. */
const EXTRA_COLUMN = /^(puntuaci|punts\b|nota\b|pes\b|ponderaci|observaci|total|comentari|valoraci|qualificaci)/i;
/** Primer nivell = el pitjor (la taula va del pitjor al millor). */
const WORST_FIRST = /^(no |insuficient|inicia|en proc|millorable|novell|^NA$|^1\b)/i;
const BEST_LAST = /(excel|expert|avan[çc]at|^AE$|^4\b|^5\b|^10\b)/i;

/** «Excel·lent (4p)», «3 punts», «Notable 7-8» → nom i punts. */
export function parseLevelLabel(label: string): { name: string; points: number | null } {
  const num = '(\\d+(?:[.,]\\d+)?)';
  const re = new RegExp(`[\\(\\[]?\\s*(?:${num}\\s*[-–]\\s*)?${num}\\s*(?:punts?|pts?\\.?|p\\.?)?\\s*[\\)\\]]?`, 'i');
  const m = label.match(re);
  if (!m) return { name: label.trim(), points: null };
  const points = parseFloat(m[2].replace(',', '.'));
  let name = label.replace(m[0], ' ').replace(/^[\s\-–—:.,/]+|[\s\-–—:.,/]+$/g, '').replace(/\s+/g, ' ').trim();
  if (/^(nivell|nivel|level)$/i.test(name)) name = label.trim(); // «Nivell 4»: millor sencer
  return { name, points: Number.isFinite(points) ? points : null };
}

function transpose(rows: string[][]): string[][] {
  const n = Math.max(0, ...rows.map(r => r.length));
  return Array.from({ length: n }, (_, c) => rows.map(r => r[c] ?? ''));
}

/** Una fila de capçalera: noms de nivell curts (i més curts que els descriptors). */
function isHeaderRow(row: string[], body: string[][]): boolean {
  const levels = row.slice(1).filter(c => c !== '');
  if (levels.length < 2 || levels.some(c => c.length > 60)) return false;
  if (levels.filter(looksLikeLevel).length >= Math.ceil(levels.length / 2)) return true;
  const bodyCells = body.flatMap(r => r.slice(1));
  return bodyCells.length > 0 && avgLength(levels) * 2 < avgLength(bodyCells);
}

const isPointsRow = (row: string[]) => {
  const cells = row.slice(1).filter(c => c !== '');
  return cells.length >= 2 && row[0].length <= 40 && cells.every(c => /^\(?\s*\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(punts?|pts?\.?|p\.?)?\s*\)?$/i.test(c));
};

const isTitleCandidate = (p: string) =>
  p.length >= 3 && p.length <= 120 && !/_{3,}|\.{4,}|:\s*$/.test(p) && !/^(nom|alumn|data|curs|grup|classe)\b/i.test(p);

function dropEmptyColumns(rows: string[][]): string[][] {
  const n = Math.max(0, ...rows.map(r => r.length));
  // La primera columna (criteris) es queda encara que sigui buida: si no, els nivells es desplaçarien
  const keep = Array.from({ length: n }, (_, c) => c === 0 || rows.some(r => (r[c] ?? '') !== ''));
  return rows.map(r => Array.from({ length: n }, (_, c) => r[c] ?? '').filter((_, c) => keep[c]));
}

/** La taula que sembla la rúbrica: la que té més files amb un criteri i dos nivells o més. */
function pickTable(tables: DocumentTable[]): number {
  let best = -1;
  let bestScore = 0;
  tables.forEach((t, i) => {
    const score = t.rows.filter(r => filled(r) >= 3).length;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

export function rubricFromDocumentTables(tables: DocumentTable[], fallbackTitle: string): RubricTemplate {
  const index = pickTable(tables);
  if (index < 0) {
    throw new DocumentRubricError(
      "No s'hi ha trobat cap taula amb criteris i nivells. La rúbrica ha de ser una taula: una fila per criteri, amb el nom a la primera columna i un descriptor per nivell a les següents."
    );
  }
  let rows = dropEmptyColumns(tables[index].rows.filter(r => filled(r) > 0));

  // Títol: una fila de dalt amb una sola cel·la (a la primera columna)
  let title: string | null = null;
  while (rows.length > 0 && filled(rows[0]) <= 1) {
    if (!title && rows[0][0] && isTitleCandidate(rows[0][0])) title = rows[0][0];
    rows = rows.slice(1);
  }
  if (!title) {
    const before = tables.slice(0, index + 1).flatMap(t => t.paragraphsBefore);
    title = before.find(isTitleCandidate) ?? null;
  }

  // Capçalera amb els nivells (de vegades en dues files: «Nivells» i a sota els noms)
  let header: string[] | null = null;
  const findHeader = (rs: string[][]) => {
    if (rs.length >= 3 && filled(rs[0].slice(1)) <= 1 && isHeaderRow(rs[1], rs.slice(2))) return 1;
    if (rs.length >= 2 && isHeaderRow(rs[0], rs.slice(1))) return 0;
    return -1;
  };
  // Girada? Un nivell per fila (noms de nivell a la primera columna) i un criteri per columna
  const firstCol = rows.slice(1).map(r => r[0] ?? '').filter(c => c !== '');
  const firstRowLevels = (rows[0] ?? []).slice(1).filter(c => c !== '');
  const levelsDown = firstCol.length >= 2 && firstCol.filter(looksLikeLevel).length > firstCol.length / 2;
  const levelsAcross = firstRowLevels.length >= 2 && firstRowLevels.filter(looksLikeLevel).length > firstRowLevels.length / 2;
  if (levelsDown && !levelsAcross && findHeader(transpose(rows)) >= 0) rows = transpose(rows);
  const h = findHeader(rows);
  if (h >= 0) {
    header = rows[h];
    rows = rows.slice(h + 1);
    if (rows.length > 1 && isPointsRow(rows[0])) {
      const pts = rows[0];
      header = header.map((c, i) => (i > 0 && pts[i] ? `${c} (${pts[i]})` : c));
      rows = rows.slice(1);
    }
    // Columnes per omplir («Puntuació», «Observacions») o sense res a cap criteri
    const keep = header.map((label, c) => c === 0 || (!EXTRA_COLUMN.test(label) && rows.some(r => (r[c] ?? '') !== '')));
    header = header.filter((_, c) => keep[c]);
    rows = rows.map(r => r.filter((_, c) => keep[c]));
  }

  // Criteris
  const parsedRows: { name: string; descriptors: string[] }[] = [];
  for (const r of rows) {
    const descriptors = r.slice(1);
    while (descriptors.length > 0 && descriptors[descriptors.length - 1] === '') descriptors.pop();
    if (filled(descriptors) === 0) continue; // fila de secció o d'observacions
    if (filled(descriptors) === 1 && descriptors.length > 1 && !r[0]) continue;
    parsedRows.push({ name: r[0], descriptors });
  }
  if (parsedRows.length === 0) {
    throw new DocumentRubricError(
      "La taula no té cap criteri amb nivells. Cada fila ha de tenir el criteri a la primera columna i un descriptor per nivell a les següents."
    );
  }

  const headerLevels = header ? header.slice(1) : null;
  const nLevels = Math.min(MAX_LEVELS, headerLevels?.length || Math.max(...parsedRows.map(r => r.descriptors.length)));
  if (nLevels < 2) {
    throw new DocumentRubricError('La rúbrica ha de tenir almenys dos nivells (dues columnes després del criteri).');
  }

  // Noms i punts dels nivells
  const parsedLevels = headerLevels ? headerLevels.slice(0, nLevels).map(parseLevelLabel) : null;
  let levelPoints = parsedLevels && parsedLevels.every(l => l.points !== null) ? parsedLevels.map(l => l.points as number) : null;
  if (levelPoints && new Set(levelPoints).size !== levelPoints.length) levelPoints = null;
  let levelNames = parsedLevels && parsedLevels.every(l => l.name) ? parsedLevels.map(l => clip(l.name, 100)) : null;

  // Del pitjor al millor? A Mestral, el primer nivell és el millor
  let reverse = false;
  if (levelPoints) reverse = levelPoints[0] < levelPoints[levelPoints.length - 1];
  else if (levelNames) reverse = WORST_FIRST.test(levelNames[0]) || BEST_LAST.test(levelNames[levelNames.length - 1]);
  if (reverse) {
    levelPoints = levelPoints?.slice().reverse() ?? null;
    levelNames = levelNames?.slice().reverse() ?? null;
  }

  const criteria: RubricCriterionConfig[] = parsedRows.map((r, i) => {
    const descriptors = Array.from({ length: nLevels }, (_, k) => r.descriptors[k] ?? '');
    if (reverse) descriptors.reverse();
    return {
      id: newId('crit'),
      title: clip(r.name || `Criteri ${i + 1}`, 256),
      weight: 1,
      levels: descriptors.map(d => ({ title: '', points: 0, description: clip(d, 512) })),
    };
  });

  return assembleRubric({
    title: title || fallbackTitle,
    criteria,
    levelNames,
    levelPoints,
    idPrefix: 'tmpl-doc',
    description: 'Importada d\'un document',
  });
}
