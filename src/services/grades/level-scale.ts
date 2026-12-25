/**
 * src/services/grades/level-scale.ts
 *
 * Editar una escala de nivells (la de la classe o la d'una activitat): lògica pura.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: les tres pantalles que l'editen ho feien cadascuna a la
 * seva manera. Treure un nivell i afegir-ne un altre repetia el codi («N5» dues vegades: en
 * triar-ne un es marcaven tots dos), i en canviar el codi «AE» per «EX» la graella
 * continuava dient AE, perquè el que s'hi veu és el nom curt.
 */

import type { QualitativeLevelOption } from '../../types/models';

const norm = (code: string) => String(code ?? '').trim().toUpperCase();

/** Canvia el codi d'un nivell. El nom curt (el que surt a la graella) el segueix si era igual que el codi. */
export function withCode(level: QualitativeLevelOption, code: string): QualitativeLevelOption {
  const next = code.toUpperCase();
  const follows = !level.shortLabel || norm(level.shortLabel) === norm(level.code);
  return { ...level, code: next, shortLabel: follows ? next : level.shortLabel };
}

/** Un nivell nou, amb un codi que cap altre no tingui. */
export function newLevel(levels: QualitativeLevelOption[]): QualitativeLevelOption {
  const used = new Set(levels.map(l => norm(l.code)));
  let n = levels.length + 1;
  while (used.has(`N${n}`)) n++;
  return {
    code: `N${n}`,
    label: 'Nou nivell',
    shortLabel: `N${n}`,
    color: 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100',
    numericalEquivalent: 5,
    minScoreThreshold: 5,
  };
}

/** Per què aquesta escala no es pot desar, o null si és bona. */
export function scaleProblem(levels: QualitativeLevelOption[]): string | null {
  const seen = new Set<string>();
  for (const l of levels) {
    const code = norm(l.code);
    if (!code) return 'Hi ha una categoria sense codi. Posa-li\'n un (p. ex. AE) o treu-la.';
    if (code === 'EXEMPT' || code === 'NP') return `«${code}» ja vol dir una altra cosa a Mestral. Tria un altre codi.`;
    if (seen.has(code)) return `Hi ha dues categories amb el codi «${code}». Cada una n'ha de tenir un de diferent.`;
    seen.add(code);
  }
  return null;
}

/** L'escala a punt de desar: codis i noms sense espais sobrants, i cap nom en blanc. */
export function tidyScale(levels: QualitativeLevelOption[]): QualitativeLevelOption[] {
  return levels.map(l => {
    const code = String(l.code).trim();
    return { ...l, code, label: l.label.trim() || code, shortLabel: (l.shortLabel ?? '').trim() || code };
  });
}
