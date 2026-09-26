/**
 * src/services/rubrics/gestib-rubric.ts
 *
 * Converteix una rúbrica exportada del GestIB (Excel .xls) en una plantilla del
 * banc de rúbriques de Mestral.
 *
 * Format del GestIB (full únic):
 *   fila 1   → títol de la rúbrica (columna A)
 *   fila 2.. → criteri (columna A) i un descriptor per nivell (B, C, D, E…),
 *              del millor al pitjor. No porta noms de nivell ni puntuació.
 *
 * Si la primera fila porta textos a les columnes B… es tracta com a capçalera
 * amb els noms dels nivells (hi ha exportacions i fulls fets a mà així).
 */

import { RubricCriterionConfig, RubricLevelConfig, RubricTemplate } from '../../types/models';
import { XlsCell, XlsSheet } from '../import/xls-reader';

export class GestibRubricError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GestibRubricError';
  }
}

/** Noms de nivell per defecte, iguals que les rúbriques model de Mestral. */
const DEFAULT_LEVEL_NAMES: Record<number, string[]> = {
  2: ['Assolit', 'No assolit'],
  3: ['Excel·lent', 'Satisfactori', 'No assolit'],
  4: ['Excel·lent', 'Notable', 'Satisfactori', 'No assolit'],
  5: ['Excel·lent', 'Notable', 'Bé', 'Suficient', 'No assolit'],
};

const MAX_CRITERIA = 20;
const MAX_LEVELS = 10;

const text = (v: XlsCell): string =>
  v === null || v === undefined ? '' : String(v).replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();

const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s);

const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * @param sheet   full de l'Excel ja llegit
 * @param fallbackTitle nom del fitxer, per si la rúbrica no porta títol
 */
export function rubricFromGestibSheet(sheet: XlsSheet, fallbackTitle: string): RubricTemplate {
  const rows = sheet.rows.map(r => r.map(text)).filter(r => r.some(c => c !== ''));
  if (rows.length === 0) throw new GestibRubricError('El full és buit.');

  let title = fallbackTitle;
  let levelNames: string[] | null = null;
  let body = rows;

  const first = rows[0];
  const firstExtra = first.slice(1).filter(c => c !== '');
  if (firstExtra.length === 0) {
    // Fila de títol (format del GestIB)
    title = first[0] || fallbackTitle;
    body = rows.slice(1);
  } else if (firstExtra.length >= 2 && rows.length > 1 && firstExtra.every(c => c.length <= 40)) {
    // Capçalera amb els noms dels nivells
    if (first[0]) title = first[0];
    levelNames = first.slice(1).filter(c => c !== '');
    body = rows.slice(1);
  }

  const criteria: RubricCriterionConfig[] = [];
  for (const row of body) {
    const name = row[0];
    const descriptors = row.slice(1);
    // Retallar les columnes buides del final (però no les del mig: un nivell
    // pot no tenir descriptor)
    while (descriptors.length > 0 && descriptors[descriptors.length - 1] === '') descriptors.pop();
    if (!name && descriptors.length === 0) continue;
    if (descriptors.length === 0) continue; // fila solta sense nivells (nota, subtítol)
    criteria.push({
      id: newId('crit'),
      title: clip(name || `Criteri ${criteria.length + 1}`, 256),
      weight: 1,
      levels: descriptors.slice(0, MAX_LEVELS).map(d => ({ title: '', points: 0, description: clip(d, 512) })),
    });
  }

  if (criteria.length === 0) {
    throw new GestibRubricError(
      "No s'hi ha trobat cap criteri. Una rúbrica del GestIB té el títol a la primera fila i, a cada fila següent, el criteri a la columna A i els nivells a les columnes B, C, D…"
    );
  }
  if (criteria.length > MAX_CRITERIA) {
    throw new GestibRubricError(`La rúbrica té ${criteria.length} criteris; el màxim és ${MAX_CRITERIA}.`);
  }

  // Tots els criteris han de tenir el mateix nombre de nivells (el més alt trobat)
  const nLevels = Math.max(...criteria.map(c => c.levels.length));
  const names =
    levelNames && levelNames.length === nLevels
      ? levelNames
      : DEFAULT_LEVEL_NAMES[nLevels] ?? Array.from({ length: nLevels }, (_, i) => `Nivell ${nLevels - i}`);

  for (const c of criteria) {
    const levels: RubricLevelConfig[] = [];
    for (let i = 0; i < nLevels; i++) {
      const points = nLevels - i;
      levels.push({
        title: `${names[i]} (${points}p)`,
        points,
        description: c.levels[i]?.description ?? '',
      });
    }
    c.levels = levels;
  }

  const now = new Date().toISOString();
  return {
    id: newId('tmpl-gestib'),
    title: clip(title, 256),
    category: 'PERSONAL',
    description: 'Importada del GestIB',
    isDefault: false,
    criteria,
    createdAt: now,
    updatedAt: now,
    isDeleted: false,
  };
}
