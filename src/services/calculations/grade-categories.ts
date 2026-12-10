/**
 * src/services/calculations/grade-categories.ts
 *
 * Nota final per categories amb percentatge (exàmens 60 %, treballs 30 %,
 * actitud 10 %). Lògica pura: la fa servir GroupScorer, i per tant la graella,
 * la fitxa, el butlletí, l'exportació i els equips.
 *
 * Com es calcula:
 *  1. Dins de cada categoria, la mitjana ponderada de les seves activitats amb el
 *     pes de cada activitat (el de sempre: un examen x2 compta el doble).
 *  2. La nota final és la suma de la nota de cada categoria pel seu percentatge.
 *  3. Si una categoria encara no té cap nota (p. ex. a principi de trimestre), el
 *     seu percentatge es reparteix entre les altres en proporció, i es diu
 *     (`missing`): no és el mateix un 8 amb tot avaluat que un 8 a mitges.
 *  4. Una activitat sense categoria (o amb una que ja no existeix) NO compta a la
 *     nota final, i es compta a `uncategorized` perquè la graella ho avisi.
 *
 * Les categories són de la classe (Group.gradeCategories) i cada activitat en té
 * una (Activity.category). Les versions anteriors de Mestral conserven aquests
 * camps al fitxer de Drive però no els fan servir (calculen la nota a l'antiga).
 */

import type { Activity, Group } from '../../types/models';

export interface GradeCategory {
  id: string;
  name: string;
  /** Percentatge de la nota final (0-100). */
  percent: number;
}

/** Categories vàlides d'una classe (buida: la classe no en fa servir). */
export function activeCategories(group?: Pick<Group, 'gradeCategories'> | null): GradeCategory[] {
  const list = (group as { gradeCategories?: unknown } | null | undefined)?.gradeCategories;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: GradeCategory[] = [];
  for (const raw of list as Array<Partial<GradeCategory>>) {
    if (!raw || typeof raw.id !== 'string' || !raw.id || seen.has(raw.id)) continue;
    const percent = Number(raw.percent);
    if (!Number.isFinite(percent) || percent <= 0) continue;
    seen.add(raw.id);
    out.push({ id: raw.id, name: String(raw.name ?? '').trim() || 'Sense nom', percent: Math.min(percent, 100) });
  }
  return out;
}

export function categoryOf(activity: Pick<Activity, 'category'>, categories: GradeCategory[]): GradeCategory | undefined {
  const id = (activity as { category?: unknown }).category;
  return typeof id === 'string' ? categories.find(c => c.id === id) : undefined;
}

/** Suma dels percentatges (per avisar si no fa 100). */
export function percentTotal(categories: GradeCategory[]): number {
  return Math.round(categories.reduce((s, c) => s + c.percent, 0) * 100) / 100;
}

export interface CategoryPart {
  category: GradeCategory;
  /** Nota de 0 a 10 de la categoria (null: encara cap nota). */
  score: number | null;
  /** Quant pesa de veritat ara (en %): el seu percentatge, repartit si en falten. */
  effectivePercent: number;
  /** Activitats amb nota que hi compten. */
  graded: number;
}

export interface CategoryBreakdown {
  score: number | null;
  parts: CategoryPart[];
  /** Categories sense cap nota encara (el seu percentatge s'ha repartit). */
  missing: GradeCategory[];
  /** Activitats amb nota però sense categoria: no compten. */
  uncategorized: number;
}

export interface ScoredItem {
  activity: Pick<Activity, 'id' | 'category'>;
  /** Nota de 0 a 10 (null: sense nota, o exempt). */
  score: number | null;
  /** Pes de l'activitat (dins la seva categoria). */
  weight: number;
}

export function combineByCategory(categories: GradeCategory[], items: ScoredItem[]): CategoryBreakdown {
  const sums = new Map<string, { weighted: number; weight: number; graded: number }>();
  let uncategorized = 0;
  for (const item of items) {
    if (item.score === null || !Number.isFinite(item.score)) continue;
    const category = categoryOf(item.activity, categories);
    if (!category) { if (item.weight > 0) uncategorized++; continue; }
    if (!(item.weight > 0)) continue; // pes 0 (p. ex. una columna calculada auxiliar): no hi compta
    const acc = sums.get(category.id) ?? { weighted: 0, weight: 0, graded: 0 };
    acc.weighted += item.score * item.weight;
    acc.weight += item.weight;
    acc.graded++;
    sums.set(category.id, acc);
  }

  const scored = categories.map(category => {
    const acc = sums.get(category.id);
    return { category, score: acc && acc.weight > 0 ? acc.weighted / acc.weight : null, graded: acc?.graded ?? 0 };
  });
  const present = scored.filter(p => p.score !== null);
  const presentPercent = present.reduce((s, p) => s + p.category.percent, 0);
  const score = presentPercent > 0
    ? present.reduce((s, p) => s + (p.score as number) * p.category.percent, 0) / presentPercent
    : null;
  return {
    score,
    parts: scored.map(p => ({
      ...p,
      effectivePercent: p.score === null || presentPercent === 0 ? 0 : (p.category.percent / presentPercent) * 100,
    })),
    missing: scored.filter(p => p.score === null).map(p => p.category),
    uncategorized,
  };
}

/** Text curt del desglossament, per a un títol o un avís. */
export function describeBreakdown(b: CategoryBreakdown, format: (n: number) => string): string {
  const parts = b.parts.map(p => `${p.category.name} (${p.category.percent} %): ${p.score === null ? 'sense notes' : format(p.score)}`);
  const notes: string[] = [];
  if (b.missing.length > 0 && b.score !== null) notes.push(`Encara no hi ha notes de ${b.missing.map(m => m.name).join(', ')}: el seu percentatge es reparteix entre la resta.`);
  if (b.uncategorized > 0) notes.push(`${b.uncategorized} ${b.uncategorized === 1 ? 'activitat sense categoria no compta' : 'activitats sense categoria no compten'}.`);
  return [...parts, ...notes].join('\n');
}
