/**
 * src/services/calculations/grade-categories.ts
 *
 * Nota per categories amb percentatge, PER ÀREA (Matemàtiques: exàmens 60 %,
 * treballs 30 %, actitud 10 %; Educació Física: pràctica 70 %, teoria 30 %…).
 * Lògica pura: la fa servir GroupScorer, i per tant la graella, la fitxa, el
 * butlletí, l'exportació i els equips.
 *
 * Com es calcula la nota d'una àrea que té categories:
 *  1. Dins de cada categoria, la mitjana ponderada de les seves activitats amb el
 *     pes que tenen a l'àrea (un examen x2 compta el doble).
 *  2. La nota de l'àrea és la suma de la nota de cada categoria pel seu percentatge.
 *  3. Si una categoria encara no té cap nota (p. ex. a principi de trimestre), el
 *     seu percentatge es reparteix entre les altres en proporció, i es diu
 *     (`missing`): no és el mateix un 8 amb tot avaluat que un 8 a mitges.
 *  4. Una activitat de l'àrea sense categoria NO compta a la nota de l'àrea, i es
 *     compta a `uncategorized` perquè la graella ho avisi.
 * Una àrea sense categories calcula com sempre (mitjana ponderada). Quan la classe
 * en fa servir, la nota global és la mitjana de les notes de cada àrea.
 *
 * On es guarda: les categories, a la classe (Group.gradeCategories, cadascuna amb
 * la seva àrea); la de cada activitat, a Activity.categoryByArea (àrea → categoria),
 * perquè una activitat que compta a dues àrees (un projecte) en pot tenir una a cada
 * una. Les versions anteriors de Mestral conserven aquests camps al fitxer de Drive
 * però no els fan servir (calculen la nota a l'antiga).
 */

import type { Activity, Group } from '../../types/models';
import { clean } from './round';

export interface GradeCategory {
  id: string;
  name: string;
  /** Percentatge de la nota de l'àrea (0-100). */
  percent: number;
  /** Codi de l'àrea (matèria) a què pertany. */
  area: string;
}

/** Categories vàlides d'una classe (buida: la classe no en fa servir). */
export function activeCategories(group?: Pick<Group, 'gradeCategories'> | null): GradeCategory[] {
  const list = (group as { gradeCategories?: unknown } | null | undefined)?.gradeCategories;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: GradeCategory[] = [];
  for (const raw of list as Array<Partial<GradeCategory>>) {
    if (!raw || typeof raw.id !== 'string' || !raw.id || seen.has(raw.id)) continue;
    if (typeof raw.area !== 'string' || !raw.area) continue;
    const percent = Number(raw.percent);
    if (!Number.isFinite(percent) || percent <= 0) continue;
    seen.add(raw.id);
    out.push({ id: raw.id, name: String(raw.name ?? '').trim() || 'Sense nom', percent: Math.min(percent, 100), area: raw.area });
  }
  return out;
}

/** Categories d'una àrea. */
export function categoriesForArea(categories: GradeCategory[], area: string): GradeCategory[] {
  return categories.filter(c => c.area === area);
}

/** Àrees que tenen categories. */
export function areasWithCategories(categories: GradeCategory[]): string[] {
  return [...new Set(categories.map(c => c.area))];
}

/** La categoria d'una activitat dins d'una àrea (si en té una d'aquella àrea). */
export function categoryOf(activity: Pick<Activity, 'categoryByArea'>, area: string, categories: GradeCategory[]): GradeCategory | undefined {
  const map = (activity as { categoryByArea?: unknown }).categoryByArea;
  const id = map && typeof map === 'object' ? (map as Record<string, unknown>)[area] : undefined;
  return typeof id === 'string' ? categories.find(c => c.id === id && c.area === area) : undefined;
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
  /** Categoria de l'activitat a l'àrea (undefined: no en té). */
  category: GradeCategory | undefined;
  /** Nota de 0 a 10 (null: sense nota, o exempt). */
  score: number | null;
  /** Pes de l'activitat a l'àrea (dins la seva categoria). */
  weight: number;
}

/** Nota d'una àrea per categories. `categories`: les d'aquella àrea. */
export function combineByCategory(categories: GradeCategory[], items: ScoredItem[]): CategoryBreakdown {
  const sums = new Map<string, { weighted: number; weight: number; graded: number }>();
  let uncategorized = 0;
  for (const item of items) {
    if (item.score === null || !Number.isFinite(item.score)) continue;
    const category = item.category && categories.some(c => c.id === item.category!.id) ? item.category : undefined;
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
    return { category, score: acc && acc.weight > 0 ? clean(acc.weighted / acc.weight) : null, graded: acc?.graded ?? 0 };
  });
  const present = scored.filter(p => p.score !== null);
  const presentPercent = present.reduce((s, p) => s + p.category.percent, 0);
  const score = presentPercent > 0
    ? clean(present.reduce((s, p) => s + (p.score as number) * p.category.percent, 0) / presentPercent)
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

/**
 * Famílies de categories habituals: paraules del NOM de la categoria i paraules
 * del TÍTOL d'una activitat que hi solen anar. Serveix per proposar la categoria
 * de les activitats que ja hi havia quan s'activen les categories en una àrea
 * (abans s'havien d'assignar una per una i, mentrestant, no comptaven).
 */
const CATEGORY_FAMILIES: { category: RegExp; title: RegExp }[] = [
  { category: /exam|prova|control|test/, title: /examen|exam|control|prova|test|recuperaci|avaluaci[oó] (inicial|final)/ },
  { category: /actitud|comportament|participaci|conducta|esfor|inter[eè]s|h[aà]bit/, title: /actitud|comportament|participaci|conducta|esfor|inter[eè]s|h[aà]bit|puntualitat|material/ },
  { category: /treball|projecte|tasc|activitat|pr[aà]ctic|deures|quadern|llibreta|exercic/, title: /treball|projecte|tasca|activitat|pr[aà]ctic|deures|quadern|llibreta|exercic|problemes|fitxa|dossier|exposici|redacci|informe|lectura|presentaci|investigaci|laboratori/ },
];

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Categoria proposada per a una activitat dins d'una àrea, pel títol. Amb una
 * sola categoria a l'àrea, aquesta. Sense cap coincidència clara, undefined (val
 * més deixar-la sense categoria i que es vegi l'avís que no pas endevinar-la).
 */
export function suggestCategory(activity: Pick<Activity, 'title' | 'evaluationType'>, categories: GradeCategory[]): GradeCategory | undefined {
  if (categories.length === 0) return undefined;
  if (categories.length === 1) return categories[0];
  const title = normalize(activity.title || '');
  // Una categoria que es diu com part del títol («Lectura» → categoria «Lectura»)
  const byName = categories.find(c => c.name.trim().length >= 4 && title.includes(normalize(c.name.trim())));
  if (byName) return byName;
  for (const family of CATEGORY_FAMILIES) {
    if (!family.title.test(title)) continue;
    const match = categories.filter(c => family.category.test(normalize(c.name)));
    if (match.length === 1) return match[0];
  }
  return undefined;
}
