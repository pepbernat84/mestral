/**
 * src/services/gestib/photo-matching.ts
 *
 * Fotos de l'alumnat des del PDF que imprimeix el GestIB («Fotos alumnat»).
 *
 * El PDF té una graella de fotos i, a sota de cada una, una etiqueta:
 *
 *     12-Cognom1 Cognom2, Nom        (el nom pot ocupar dues línies)
 *     Exp.: 1234
 *
 * Aquí hi ha la part pura (sense PDF ni navegador), que es pot provar:
 *  - `pairPhotoLabels`: quina etiqueta va amb cada foto, per posició.
 *  - `matchPhotosToStudents`: a quin alumne de la classe correspon cada foto,
 *    primer pel número d'expedient i, si no, pel nom.
 *
 * La lectura del PDF és a photo-pdf.ts.
 */

import { Student } from '../../types/models';

/** Rectangle en punts, amb l'origen a dalt a l'esquerra (com a la pantalla). */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Tros de text del PDF: `y` és la línia base, amb l'origen a dalt. */
export interface TextPiece {
  str: string;
  x: number;
  y: number;
  width: number;
}

export interface PhotoLabel {
  box: Box;
  /** Número de llista del GestIB («12-»). */
  listNumber?: number;
  /** Nom tal com surt: «Cognom1 Cognom2, Nom». */
  name: string;
  /** Número d'expedient («Exp.: 1234»). */
  exp?: string;
}

/** Distància màxima (punts) entre la foto i la primera línia de l'etiqueta. */
const LABEL_MAX_GAP = 50;

/**
 * Aparella cada foto amb l'etiqueta que té just a sota. Les imatges sense una
 * etiqueta de l'estil «NN-Nom» (el logotip del centre, per exemple) es descarten.
 */
export function pairPhotoLabels(images: Box[], texts: TextPiece[]): PhotoLabel[] {
  const result: PhotoLabel[] = [];
  for (const box of images) {
    const slack = (box.x1 - box.x0) * 0.1;
    const below = texts.filter(t => {
      const cx = t.x + t.width / 2;
      return t.str.trim() !== '' &&
        cx >= box.x0 - slack && cx <= box.x1 + slack &&
        t.y > box.y1 && t.y <= box.y1 + LABEL_MAX_GAP;
    });
    if (below.length === 0) continue;

    // Línies de dalt a baix; dins la línia, d'esquerra a dreta
    const sorted = [...below].sort((a, b) => (Math.abs(a.y - b.y) < 2 ? a.x - b.x : a.y - b.y));
    const lines: string[] = [];
    let prev: TextPiece | null = null;
    for (const t of sorted) {
      if (prev && Math.abs(t.y - prev.y) < 2) {
        // Mateixa línia: si hi ha un buit entre els dos trossos, és un espai
        const gap = t.x - (prev.x + prev.width);
        lines[lines.length - 1] += (gap > 1 ? ' ' : '') + t.str;
      } else {
        lines.push(t.str);
      }
      prev = t;
    }
    const label = parseLabel(lines);
    if (label) result.push({ box, ...label });
  }
  return result;
}

/** Interpreta les línies d'una etiqueta. Null si no té la forma «NN-Nom». */
export function parseLabel(lines: string[]): Omit<PhotoLabel, 'box'> | null {
  let text = lines.map(l => l.trim()).filter(Boolean).join(' ');
  const start = /^(\d{1,3})\s*-\s*/.exec(text);
  if (!start) return null;
  text = text.slice(start[0].length);

  let exp: string | undefined;
  const expMatch = /\bExp(?:edient)?\.?\s*:?\s*(\d+)/i.exec(text);
  if (expMatch) {
    exp = expMatch[1];
    text = text.slice(0, expMatch.index) + text.slice(expMatch.index + expMatch[0].length);
  }
  const name = text.replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/,(?=\S)/g, ', ').trim().replace(/,$/, '');
  if (!name) return null;
  return { listNumber: parseInt(start[1], 10), name, exp };
}

// ==========================================
// A quin alumne correspon cada foto
// ==========================================

export type MatchKind = 'exp' | 'name' | 'approx';

export interface PhotoMatch {
  /** Índex dins la llista d'etiquetes. */
  labelIndex: number;
  studentId: string | null;
  kind: MatchKind | null;
}

const normalize = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('ca')
    .replace(/[^a-z0-9ñç, ]/g, ' ').replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').trim();

const tokens = (s: string) => new Set(normalize(s).replace(/,/g, ' ').split(' ').filter(t => t.length > 1));

const digits = (s?: string) => (s ?? '').replace(/\D/g, '').replace(/^0+/, '');

/** Semblança entre una etiqueta i un alumne (0 = cap). */
export function scoreMatch(label: PhotoLabel, student: Student): { score: number; kind: MatchKind | null } {
  const exp = digits(label.exp);
  if (exp && exp === digits(student.gestibId)) return { score: 100, kind: 'exp' };

  const studentName = student.fullName || [[student.firstSurname, student.secondSurname].filter(Boolean).join(' '), student.name].filter(Boolean).join(', ');
  if (normalize(label.name) === normalize(studentName)) return { score: 90, kind: 'name' };

  const a = tokens(label.name);
  const b = tokens(studentName);
  if (a.size === 0 || b.size === 0) return { score: 0, kind: null };
  let common = 0;
  a.forEach(t => { if (b.has(t)) common++; });
  // Un nom dins l'altre (p. ex. sense el segon cognom, o amb un nom compost)
  if (common === Math.min(a.size, b.size) && common >= 2) return { score: 70, kind: 'approx' };
  const jaccard = common / (a.size + b.size - common);
  if (jaccard >= 0.6) return { score: Math.round(60 * jaccard), kind: 'approx' };
  return { score: 0, kind: null };
}

/**
 * Assigna cada foto a un alumne com a molt, i cada alumne a una foto com a
 * molt. Primer les coincidències més segures (expedient, nom exacte).
 */
export function matchPhotosToStudents(labels: PhotoLabel[], students: Student[]): PhotoMatch[] {
  const candidates: { labelIndex: number; studentId: string; score: number; kind: MatchKind }[] = [];
  labels.forEach((label, labelIndex) => {
    for (const s of students) {
      const { score, kind } = scoreMatch(label, s);
      if (score > 0 && kind) candidates.push({ labelIndex, studentId: s.id, score, kind });
    }
  });
  candidates.sort((x, y) => y.score - x.score || x.labelIndex - y.labelIndex);

  const byLabel = new Map<number, PhotoMatch>();
  const usedStudents = new Set<string>();
  for (const c of candidates) {
    if (byLabel.has(c.labelIndex) || usedStudents.has(c.studentId)) continue;
    // Dos alumnes igual de semblants a la mateixa foto: millor no endevinar
    const rivals = candidates.filter(o => o.labelIndex === c.labelIndex && o.score === c.score && !usedStudents.has(o.studentId));
    if (rivals.length > 1 && c.kind !== 'exp') continue;
    byLabel.set(c.labelIndex, { labelIndex: c.labelIndex, studentId: c.studentId, kind: c.kind });
    usedStudents.add(c.studentId);
  }
  return labels.map((_, i) => byLabel.get(i) ?? { labelIndex: i, studentId: null, kind: null });
}
