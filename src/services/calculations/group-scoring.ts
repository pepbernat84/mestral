/**
 * src/services/calculations/group-scoring.ts
 *
 * Font única del càlcul de notes d'un grup: valor de cada columna calculada,
 * nota final ponderada i mitjana de columna.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 * Aquesta lògica estava copiada a la graella, al butlletí per a famílies i al
 * generador d'equips. Un canvi de normalització en un lloc feia que la graella i
 * el butlletí mostressin notes diferents per al mateix alumne.
 *
 * A més, una columna calculada que en referenciava una altra de calculada
 * («Nota final = MITJANA(C1, C2)») rebia `null` en silenci, perquè el valor
 * d'una columna calculada no es desa mai: només es coneixia el de les notes
 * introduïdes a mà. Ara les referències es resolen recursivament, amb detecció
 * de cicles (A → B → A) perquè el càlcul no es penji.
 */

import { Activity, AdjustedGrade, Grade, GradeValue, Group, QualitativeLevelOption, ReceivedAreaGrades, getGroupQualitativeLevels, showsQualitativeLevels } from '../../types/models';
import { receivedEntry } from '../area-grades/area-grades-file';
import { activityAreas, areaWeight, baseWeight, isInArea } from './activity-areas';
import { evaluateFormula, extractVariables } from './formula-evaluator';
import { resolveActivityCodes } from './activity-codes';
import { normalizeGradeScore, scoreToQualitativeLevel } from './grade-normalization';
import { gradeMark } from '../grades/grade-marks';
import { clean, isPass, roundTo } from './round';
import { Term, termAreaKey } from './term-area';
import { AdjustedGrades, isOutdated } from '../grades/adjusted-grades';
import { appliesTo } from '../activities/activity-students';
import { activeCategories, categoriesForArea, CategoryBreakdown, categoryOf, combineByCategory, GradeCategory } from './grade-categories';

export interface CalculationResult {
  score: number | null;
  breakdown?: string;
  error?: string;
  /**
   * Codis de les columnes que la fórmula fa servir i que no tenen nota (ni són
   * exemptes). MITJANA() se les salta en silenci: sense aquest avís, una mitjana
   * feta amb dues notes de tres semblava completa.
   */
  missing?: string[];
}

export interface FinalScore {
  score: number;
  levelCode: string;
  levelLabel: string;
  color: string;
}

/** Com compta una activitat a la nota final d'un alumne (per explicar-la). */
export type ExplainedStatus =
  | 'counts'       // té nota i hi compta
  | 'np'           // no presentat: compta com un 0
  | 'exempt'       // exempt: no compta
  | 'ungraded'     // encara sense nota: no compta
  | 'zero-weight'  // pes 0: no compta
  | 'uncategorized' // l'àrea fa servir categories i aquesta no en té: no compta
  | 'not-assigned'; // l'activitat no és per a aquest alumne (p. ex. una recuperació)

export interface ExplainedActivity {
  activity: Activity;
  code: string;
  score: number | null;
  weight: number;
  status: ExplainedStatus;
  /** Nivell qualitatiu posat (AE, AN…), per dir que «AE = 9,5» i no només 9,5. */
  level?: string;
}

export interface ExplainedCategory {
  category: GradeCategory;
  score: number | null;
  effectivePercent: number;
  activities: ExplainedActivity[];
}

/** Una àrea amb la nota ajustada pel docent, dins una mitjana global. */
export interface AdjustedArea { area: string; score: number; calculated: number | null }

/** Ajust del docent a la nota d'una àrea, amb el que dona el càlcul ara. */
export interface Adjustment {
  adjusted: AdjustedGrade;
  calculated: FinalScore | null;
  /** El càlcul ha canviat des que es va ajustar: val la pena tornar-s'ho a mirar. */
  outdated: boolean;
}

/** D'on surt una nota final, tal com la calcula la graella. */
export type ScoreExplanation =
  | { kind: 'weighted'; score: number | null; area?: string; activities: ExplainedActivity[]; adjusted?: AdjustedArea[] }
  /** L'ha decidida el docent; `calculated` explica la que surt del càlcul. */
  | { kind: 'adjusted'; score: number; area: string; adjustment: Adjustment; calculated: ScoreExplanation }
  /** La nota de l'àrea l'ha enviada l'especialista (vegeu services/area-grades). */
  | { kind: 'received'; score: number; area: string; teacherName: string; sourceGroupName: string; receivedAt: string; term: string }
  /** L'àrea té una nota combinada marcada com a «nota de l'àrea» i aquesta en dona. */
  | { kind: 'formula'; score: number; area: string; activity: Activity; code: string; formula: string; breakdown?: string }
  | { kind: 'categories'; score: number | null; area: string; categories: ExplainedCategory[]; uncategorized: ExplainedActivity[] }
  | { kind: 'areas'; score: number | null; areas: { area: string; score: number | null; detail: ScoreExplanation }[] };

export const gradeKey = (studentId: string, activityId: string) => `${studentId}_${activityId}`;

/** Índex de notes per cel·la, ignorant les esborrades. */
export function buildGradeMap(grades: Grade[]): Map<string, Grade> {
  const map = new Map<string, Grade>();
  for (const g of grades) {
    if (!g.isDeleted) map.set(gradeKey(g.studentId, g.activityId), g);
  }
  return map;
}

export interface GroupScoringOptions {
  group?: Group;
  activities: Activity[];
  /** Valor d'una cel·la introduïda a mà (mai el d'una columna calculada). */
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined;
  /** Període que es mira (per triar les notes rebudes dels especialistes i els ajustos). */
  term?: Term;
  /** Notes finals ajustades pel docent. Obligatori: totes les pantalles han de donar la mateixa nota. */
  adjusted: AdjustedGrades;
}

export class GroupScorer {
  private readonly activities: Activity[];
  private readonly activityById: Map<string, Activity>;
  private readonly codeById: Map<string, string>;
  private readonly levels: QualitativeLevelOption[];
  /** Categories amb percentatge de la classe (buida: mitjana ponderada de sempre). */
  private readonly categories: GradeCategory[];
  /** false en grups numèrics: la nota final no duu nivell (levelCode buit). */
  private readonly withLevels: boolean;
  private readonly resolveGradeValue: GroupScoringOptions['resolveGradeValue'];
  /** Codi en majúscules (A7) → activitat, per resoldre les variables d'una fórmula. */
  private readonly activityByCode: Map<string, Activity>;
  /** Variables de la fórmula de cada columna calculada (s'analitza un cop). */
  private readonly formulaVariables = new Map<string, string[]>();
  /**
   * Resultat de cada columna calculada per alumne. Sense això, cada fórmula
   * tornava a calcular totes les altres per a cada cel·la, mitjana i nota final:
   * en una classe de 28×80 amb 5 notes combinades, posar una nota bloquejava la
   * pàgina uns segons. És segur perquè l'objecte es crea de nou cada vegada que
   * canvien les notes (la graella en fa un a cada render).
   */
  private readonly calculatedCache = new Map<string, CalculationResult>();
  /** Cicles trobats fins ara: un resultat afectat per un cicle no es desa. */
  private cycleCount = 0;
  private readonly received: ReceivedAreaGrades[];
  private readonly adjusted: AdjustedGrades;
  private readonly term: Term;

  constructor(options: GroupScoringOptions) {
    this.activities = options.activities.filter(a => !a.isDeleted);
    this.activityById = new Map(this.activities.map(a => [a.id, a]));
    this.codeById = resolveActivityCodes(options.activities);
    this.activityByCode = new Map();
    for (const act of this.activities) {
      const code = this.codeById.get(act.id);
      if (code) this.activityByCode.set(code.toUpperCase(), act);
    }
    this.categories = activeCategories(options.group);
    this.levels = getGroupQualitativeLevels(options.group);
    this.withLevels = showsQualitativeLevels(options.group);
    this.resolveGradeValue = options.resolveGradeValue;
    this.received = options.group?.receivedAreaGrades ?? [];
    this.adjusted = options.adjusted;
    this.term = options.term ?? 'ALL';
  }

  /** Nota de l'àrea enviada per l'especialista per a aquest alumne (al període que es mira). */
  receivedFor(studentId: string, area: string): { score: number; entry: ReceivedAreaGrades } | null {
    const entry = receivedEntry(this.received, area, this.term);
    const g = entry?.grades[studentId];
    return entry && g && Number.isFinite(g.score) ? { score: g.score, entry } : null;
  }

  /** Àrees amb notes rebudes al període que es mira. */
  receivedAreas(): string[] {
    return [...new Set(this.received.map(r => r.area))].filter(a => !!receivedEntry(this.received, a, this.term));
  }

  /**
   * De quin període és l'ajust d'una nota. Mentre l'alumne només té notes d'un trimestre a
   * l'àrea, la de tot el curs és la d'aquell trimestre, i l'ajust també: al desembre, amb la
   * graella a «Tot el curs», s'hi ajusta la nota de l'avaluació que toca, no la final. (Si no
   * en té cap, es mira de quin trimestre són les activitats de l'àrea.)
   */
  adjustTerm(studentId: string, area: string): Term {
    if (this.term !== 'ALL' || this.adjusted[studentId]?.[termAreaKey('ALL', area)]) return this.term;
    const own = this.activities.filter(a => a.evaluationType !== 'ATTENDANCE' && isInArea(a, area));
    const graded = own.filter(a => this.normalizedScore(studentId, a) !== null);
    const terms = new Set((graded.length > 0 ? graded : own).map(a => a.term));
    return terms.size === 1 ? [...terms][0] : 'ALL';
  }

  /** La nota d'aquesta àrea que ha decidit el docent. Si n'hi ha una de l'especialista, mana la seva. */
  private adjustedFor(studentId: string, area: string): AdjustedGrade | null {
    const all = this.adjusted[studentId];
    const own = all?.[termAreaKey(this.adjustTerm(studentId, area), area)];
    return own && !this.receivedFor(studentId, area) ? own : null;
  }

  /** L'ajust del docent, si aquesta nota en té, i el que dona el càlcul. */
  adjustment(studentId: string, activities: Activity[], area: string): Adjustment | null {
    const adjusted = this.adjustedFor(studentId, area);
    if (!adjusted) return null;
    const calculated = this.calculatedAreaScore(studentId, activities, area);
    const mark = (score: number) => this.toFinalScore(score).levelCode || String(roundTo(roundTo(score, 2), 0));
    return { adjusted, calculated, outdated: isOutdated(adjusted, calculated?.score ?? null, mark) };
  }

  /** Àrees d'aquestes activitats amb la nota ajustada. */
  private adjustedAreas(studentId: string, activities: Activity[]): AdjustedArea[] {
    if (!this.adjusted[studentId]) return [];
    return this.areasOf(activities).flatMap(area => {
      const own = this.adjustment(studentId, activities, area);
      return own ? [{ area, score: own.adjusted.score, calculated: own.calculated?.score ?? null }] : [];
    });
  }

  /** Àrees que tenen nota: les de les activitats i les rebudes dels especialistes. */
  areasWithGrades(activities: Activity[]): string[] {
    return [...new Set([...this.areasOf(activities), ...this.receivedAreas()])];
  }

  /** Puntuació 0-10 de qualsevol columna per a un alumne, calculada o no. */
  normalizedScore(studentId: string, activity: Activity): number | null {
    if (!appliesTo(activity, studentId)) return null;
    if (activity.evaluationType === 'CALCULATED') {
      return this.evaluateCalculated(studentId, activity).score;
    }
    return normalizeGradeScore(this.resolveGradeValue(studentId, activity.id), activity);
  }

  /**
   * Avalua una columna calculada per a un alumne.
   *
   * `visiting` és la pila de columnes calculades que s'estan avaluant ara
   * mateix: si una fórmula torna a una que ja hi és, hi ha un cicle.
   */
  evaluateCalculated(studentId: string, activity: Activity, visiting: Set<string> = new Set()): CalculationResult {
    if (activity.evaluationType !== 'CALCULATED') return { score: null };
    if (!appliesTo(activity, studentId)) return { score: null };
    const formula = activity.config?.calculatedConfig?.formula;
    if (!formula || !formula.trim()) return { score: null, error: 'Fórmula no definida' };

    const cacheKey = gradeKey(studentId, activity.id);
    const cached = this.calculatedCache.get(cacheKey);
    if (cached) return cached;

    if (visiting.has(activity.id)) {
      this.cycleCount++;
      return { score: null, error: 'Referència circular entre columnes calculades' };
    }
    visiting.add(activity.id);
    const cyclesBefore = this.cycleCount;

    // Només les columnes que la fórmula fa servir (abans es calculaven totes)
    let codes = this.formulaVariables.get(activity.id);
    if (!codes) {
      codes = extractVariables(formula);
      this.formulaVariables.set(activity.id, codes);
    }
    const vars: Record<string, number | null> = {};
    const missing: string[] = [];
    for (const code of codes) {
      const act = this.activityByCode.get(code);
      if (!act || act.id === activity.id) continue;
      // Una activitat que l'alumne no fa (la recuperació d'un aprovat) no hi és ni hi falta
      if (!appliesTo(act, studentId)) { vars[code] = null; continue; }
      if (act.evaluationType === 'CALCULATED') {
        const inner = this.evaluateCalculated(studentId, act, visiting);
        vars[code] = inner.score;
        for (const m of inner.missing ?? []) if (!missing.includes(m)) missing.push(m);
      } else {
        const value = this.resolveGradeValue(studentId, act.id);
        vars[code] = normalizeGradeScore(value, act);
        // Exempt no hi compta, però no FALTA
        if (vars[code] === null && gradeMark(value) !== 'EXEMPT' && !missing.includes(code)) missing.push(code);
      }
    }

    visiting.delete(activity.id);

    const decimals = activity.config?.calculatedConfig?.decimalPlaces ?? 2;
    const evaluated = evaluateFormula(formula, vars, decimals);
    const result: CalculationResult = { score: evaluated.value, breakdown: evaluated.breakdown, error: evaluated.error, ...(missing.length ? { missing } : {}) };
    if (this.cycleCount === cyclesBefore) this.calculatedCache.set(cacheKey, result);
    return result;
  }

  /**
   * Nota final ponderada d'un alumne sobre les columnes indicades (normalment
   * les filtrades). Amb `area`, cada activitat hi compta amb el pes que té en
   * aquella àrea (vegeu activity-areas.ts); sense, amb el pes general.
   */
  finalScore(studentId: string, activities: Activity[] = this.activities, area?: string): FinalScore | null {
    if (area) {
      // La nota de l'especialista mana (és qui fa l'àrea) i, si no, la que ha decidit el docent
      const decided = this.receivedFor(studentId, area)?.score ?? this.adjustedFor(studentId, area)?.score;
      return decided !== undefined ? this.toFinalScore(decided) : this.calculatedAreaScore(studentId, activities, area);
    }
    const adjusted = this.adjustedAreas(studentId, activities);
    if (this.usesAreaMean(activities) || adjusted.some(a => a.calculated === null)) {
      // Nota global d'una classe amb categories o amb notes d'àrea que no surten de les
      // activitats: la mitjana de les notes de cada àrea
      return this.combinedAreasScore(studentId, activities, this.areasWithGrades(activities));
    }
    return this.weightedMean(studentId, activities, undefined, adjusted);
  }

  /** La nota d'una àrea que surt del càlcul, sense cap ajust del docent. */
  calculatedAreaScore(studentId: string, activities: Activity[], area: string): FinalScore | null {
    const own = activities.filter(a => isInArea(a, area));
    // Una nota combinada marcada com a nota de l'àrea mana (si ja en dona)
    const override = this.areaGradeFor(studentId, own, area);
    if (override) return this.toFinalScore(override.score);
    // Una àrea amb categories: per categories (grade-categories.ts)
    const breakdown = this.categoryBreakdown(studentId, own, area);
    if (breakdown) return breakdown.score !== null ? this.toFinalScore(breakdown.score) : null;
    return this.weightedMean(studentId, own, area);
  }

  /**
   * Mitjana ponderada de les activitats. A la global, una àrea ajustada hi ha de comptar amb
   * la nota ajustada: la diferència amb la calculada es reparteix entre les seves activitats.
   * Així, pujar una dècima a Mates puja la global només el que pesa Mates.
   */
  private weightedMean(studentId: string, activities: Activity[], area?: string, adjusted: AdjustedArea[] = []): FinalScore | null {
    const moved = new Map(adjusted.map(a => [a.area, a.score - (a.calculated ?? a.score)]));
    let totalWeight = 0;
    let weightedSum = 0;
    let gradedCount = 0;

    for (const act of activities) {
      if (act.isDeleted) continue;
      const norm = this.normalizedScore(studentId, act);
      if (norm === null) continue;
      const w = area ? areaWeight(act, area) : baseWeight(act);
      const areas = moved.size > 0 ? activityAreas(act) : [];
      const move = areas.reduce((sum, a) => sum + (moved.get(a) ?? 0), 0) / (areas.length || 1);
      weightedSum += (norm + move) * w;
      totalWeight += w;
      gradedCount++;
    }

    if (gradedCount === 0 || totalWeight === 0) return null;

    return this.toFinalScore(Math.min(10, Math.max(0, weightedSum / totalWeight)));
  }

  /**
   * Columna calculada marcada com a nota de l'àrea, entre les indicades (si n'hi
   * ha més d'una, la de data més recent: p. ex. la de la recuperació).
   */
  areaGradeColumn(activities: Activity[], area: string): Activity | undefined {
    let found: Activity | undefined;
    for (const a of activities) {
      if (a.isDeleted || a.evaluationType !== 'CALCULATED' || !a.isAreaGrade || !isInArea(a, area)) continue;
      if (!found || a.date > found.date || (a.date === found.date && (this.codeById.get(a.id) ?? '') > (this.codeById.get(found.id) ?? ''))) found = a;
    }
    return found;
  }

  /** La nota de l'àrea per fórmula, si l'àrea en té i la fórmula ja en dona; si no, null (es fa la mitjana). */
  areaGradeFor(studentId: string, activities: Activity[], area: string): { activity: Activity; score: number; result: CalculationResult } | null {
    const activity = this.areaGradeColumn(activities, area);
    if (!activity) return null;
    const result = this.evaluateCalculated(studentId, activity);
    return result.score === null ? null : { activity, score: result.score, result };
  }

  /** Alguna activitat de la llista és la nota d'una àrea per fórmula. */
  hasAreaGrades(activities: Activity[]): boolean {
    return activities.some(a => !a.isDeleted && a.evaluationType === 'CALCULATED' && !!a.isAreaGrade);
  }

  /** La nota global és la mitjana de les notes de cada àrea (categories o notes d'àrea per fórmula). */
  usesAreaMean(activities: Activity[] = this.activities): boolean {
    return this.categories.length > 0 || this.hasAreaGrades(activities) || this.receivedAreas().length > 0;
  }

  /** La classe calcula la nota final per categories amb percentatge. */
  usesCategories(): boolean {
    return this.categories.length > 0;
  }

  /** Àrees que tenen activitats (sense les esborrades ni l'assistència). */
  areasOf(activities: Activity[]): string[] {
    return [...new Set(activities.filter(a => !a.isDeleted && a.evaluationType !== 'ATTENDANCE').flatMap(a => activityAreas(a)))];
  }

  /**
   * Desglossament per categories de la nota d'una àrea. null si l'àrea no en té.
   */
  categoryBreakdown(studentId: string, activities: Activity[], area: string): CategoryBreakdown | null {
    const categories = categoriesForArea(this.categories, area);
    if (categories.length === 0) return null;
    return combineByCategory(
      categories,
      activities
        .filter(act => !act.isDeleted && isInArea(act, area))
        .map(act => ({ category: categoryOf(act, area, categories), score: this.normalizedScore(studentId, act), weight: areaWeight(act, area) }))
    );
  }

  /** Nota d'una àrea: les activitats d'aquella àrea, amb el pes que hi tenen. */
  areaScore(studentId: string, activities: Activity[], area: string): FinalScore | null {
    return this.finalScore(studentId, activities.filter(a => isInArea(a, area)), area);
  }

  /**
   * Mitjana de diverses àrees: la mitjana simple de la nota de cada àrea (cada
   * àrea pesa igual, tingui les activitats que tingui). Les àrees sense cap nota
   * no compten.
   */
  combinedAreasScore(studentId: string, activities: Activity[], areas: string[]): FinalScore | null {
    const scores = areas
      .map(area => this.areaScore(studentId, activities, area))
      .filter((s): s is FinalScore => s !== null)
      .map(s => s.score);
    if (scores.length === 0) return null;
    return this.toFinalScore(scores.reduce((a, b) => a + b, 0) / scores.length);
  }

  /**
   * Explicació de la nota final que es veu (la mateixa tria que la graella):
   * cap àrea → nota global; una → la de l'àrea; diverses → mitjana de les àrees.
   */
  explain(studentId: string, activities: Activity[], areas: string[] = []): ScoreExplanation {
    if (areas.length === 1) return this.explainArea(studentId, activities.filter(a => isInArea(a, areas[0])), areas[0]);
    const adjusted = this.adjustedAreas(studentId, activities);
    if (areas.length > 1 || this.usesAreaMean(activities) || adjusted.some(a => a.calculated === null)) {
      const list = areas.length > 1 ? areas : this.areasWithGrades(activities);
      const parts = list.map(area => {
        const detail = this.explainArea(studentId, activities.filter(a => isInArea(a, area)), area);
        return { area, score: detail.score, detail };
      });
      const scored = parts.filter(p => p.score !== null).map(p => p.score as number);
      return { kind: 'areas', score: scored.length ? clean(scored.reduce((a, b) => a + b, 0) / scored.length) : null, areas: parts };
    }
    const rows = this.explainActivities(studentId, activities, undefined);
    return { kind: 'weighted', score: this.finalScore(studentId, activities)?.score ?? null, activities: rows, ...(adjusted.length > 0 ? { adjusted } : {}) };
  }

  private explainArea(studentId: string, activities: Activity[], area: string): ScoreExplanation {
    const fromSpecialist = this.receivedFor(studentId, area);
    if (fromSpecialist) {
      const e = fromSpecialist.entry;
      return { kind: 'received', area, score: fromSpecialist.score, teacherName: e.teacherName, sourceGroupName: e.sourceGroupName, receivedAt: e.receivedAt, term: e.term };
    }
    const adjustment = this.adjustment(studentId, activities, area);
    const calculated = this.explainCalculated(studentId, activities, area);
    return adjustment ? { kind: 'adjusted', area, score: adjustment.adjusted.score, adjustment, calculated } : calculated;
  }

  private explainCalculated(studentId: string, activities: Activity[], area: string): ScoreExplanation {
    const override = this.areaGradeFor(studentId, activities, area);
    if (override) {
      return {
        kind: 'formula',
        area,
        score: override.score,
        activity: override.activity,
        code: this.codeById.get(override.activity.id) ?? '',
        formula: override.activity.config?.calculatedConfig?.formula ?? '',
        ...(override.result.breakdown ? { breakdown: override.result.breakdown } : {}),
      };
    }
    const rows = this.explainActivities(studentId, activities, area);
    const categories = categoriesForArea(this.categories, area);
    if (categories.length === 0) {
      return { kind: 'weighted', area, score: this.calculatedAreaScore(studentId, activities, area)?.score ?? null, activities: rows };
    }
    const breakdown = this.categoryBreakdown(studentId, activities, area);
    const uncategorized: ExplainedActivity[] = [];
    const byCategory = new Map<string, ExplainedActivity[]>();
    for (const row of rows) {
      const cat = categoryOf(row.activity, area, categories);
      if (!cat) {
        if (row.weight > 0) uncategorized.push(row.status === 'counts' || row.status === 'np' ? { ...row, status: 'uncategorized' } : row);
        continue;
      }
      byCategory.set(cat.id, [...(byCategory.get(cat.id) ?? []), row]);
    }
    return {
      kind: 'categories',
      area,
      score: breakdown?.score ?? null,
      categories: (breakdown?.parts ?? []).map(p => ({
        category: p.category,
        score: p.score,
        effectivePercent: p.effectivePercent,
        activities: byCategory.get(p.category.id) ?? [],
      })),
      uncategorized,
    };
  }

  private explainActivities(studentId: string, activities: Activity[], area: string | undefined): ExplainedActivity[] {
    return activities
      .filter(a => !a.isDeleted && a.evaluationType !== 'ATTENDANCE')
      .map(activity => {
        const weight = area ? areaWeight(activity, area) : baseWeight(activity);
        const score = this.normalizedScore(studentId, activity);
        const raw = activity.evaluationType === 'CALCULATED' ? null : this.resolveGradeValue(studentId, activity.id);
        const mark = gradeMark(raw);
        const level = raw?.type === 'QUALITATIVE' && !mark ? String(raw.level) : undefined;
        const status: ExplainedStatus =
          !appliesTo(activity, studentId) ? 'not-assigned'
          : !(weight > 0) ? 'zero-weight'
          : mark === 'EXEMPT' ? 'exempt'
          : score === null ? 'ungraded'
          : mark === 'NP' ? 'np'
          : 'counts';
        return { activity, code: this.codeById.get(activity.id) ?? '', score, weight, status, ...(level ? { level } : {}) };
      });
  }

  /** Nivell i color d'una puntuació amb els llindars del grup (els de la graella). */
  scoreTone(score: number): FinalScore {
    return this.toFinalScore(score);
  }

  private toFinalScore(raw: number): FinalScore {
    const score = clean(raw);
    if (!this.withLevels) {
      // Grup numèric: cap xip AE/AN/AS/NA; el color només distingeix aprovat/suspès.
      return {
        score,
        levelCode: '',
        levelLabel: '',
        color: isPass(score) ? 'bg-slate-100 text-slate-800 border-slate-300' : 'bg-rose-50 text-rose-800 border-rose-200',
      };
    }
    const lvl = scoreToQualitativeLevel(score, this.levels);
    return {
      score,
      levelCode: lvl.code,
      levelLabel: lvl.label,
      color: lvl.color || 'bg-emerald-100 text-emerald-800 border-emerald-300',
    };
  }

  /** Mitjana 0-10 d'una columna sobre els alumnes que hi tenen nota, o null si cap. */
  columnAverage(activity: Activity, studentIds: string[]): number | null {
    let sum = 0;
    let count = 0;
    for (const id of studentIds) {
      const score = this.normalizedScore(id, activity);
      if (score !== null) {
        sum += score;
        count++;
      }
    }
    return count === 0 ? null : clean(sum / count);
  }

  activity(id: string): Activity | undefined {
    return this.activityById.get(id);
  }
}

/** Les notes d'un període: el calculador i les activitats que hi entren. */
export interface TermScores { scorer: GroupScorer; activities: Activity[] }

/** El calculador de cada trimestre, fet quan es demana i un sol cop. */
export type TermScorers = (term: Term) => TermScores;

export function scorersByTerm(options: Omit<GroupScoringOptions, 'term'>): TermScorers {
  const live = options.activities.filter(a => !a.isDeleted);
  const made = new Map<Term, TermScores>();
  return term => {
    let scores = made.get(term);
    if (!scores) {
      scores = { scorer: new GroupScorer({ ...options, term }), activities: term === 'ALL' ? live : live.filter(a => a.term === term) };
      made.set(term, scores);
    }
    return scores;
  };
}
