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

import { Activity, Grade, GradeValue, Group, QualitativeLevelOption, getGroupQualitativeLevels, showsQualitativeLevels } from '../../types/models';
import { evaluateFormula } from './formula-evaluator';
import { resolveActivityCodes } from './activity-codes';
import { normalizeGradeScore, scoreToQualitativeLevel } from './grade-normalization';

export interface CalculationResult {
  score: number | null;
  breakdown?: string;
  error?: string;
}

export interface FinalScore {
  score: number;
  levelCode: string;
  levelLabel: string;
  color: string;
}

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
}

export class GroupScorer {
  private readonly activities: Activity[];
  private readonly activityById: Map<string, Activity>;
  private readonly codeById: Map<string, string>;
  private readonly levels: QualitativeLevelOption[];
  /** false en grups numèrics: la nota final no duu nivell (levelCode buit). */
  private readonly withLevels: boolean;
  private readonly resolveGradeValue: GroupScoringOptions['resolveGradeValue'];

  constructor(options: GroupScoringOptions) {
    this.activities = options.activities.filter(a => !a.isDeleted);
    this.activityById = new Map(this.activities.map(a => [a.id, a]));
    this.codeById = resolveActivityCodes(options.activities);
    this.levels = getGroupQualitativeLevels(options.group);
    this.withLevels = showsQualitativeLevels(options.group);
    this.resolveGradeValue = options.resolveGradeValue;
  }

  /** Puntuació 0-10 de qualsevol columna per a un alumne, calculada o no. */
  normalizedScore(studentId: string, activity: Activity): number | null {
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
    const formula = activity.config?.calculatedConfig?.formula;
    if (!formula || !formula.trim()) return { score: null, error: 'Fórmula no definida' };

    if (visiting.has(activity.id)) {
      return { score: null, error: 'Referència circular entre columnes calculades' };
    }
    visiting.add(activity.id);

    const vars: Record<string, number | null> = {};
    for (const act of this.activities) {
      if (act.id === activity.id) continue;
      const code = this.codeById.get(act.id);
      if (!code) continue;
      vars[code] =
        act.evaluationType === 'CALCULATED'
          ? this.evaluateCalculated(studentId, act, visiting).score
          : normalizeGradeScore(this.resolveGradeValue(studentId, act.id), act);
    }

    visiting.delete(activity.id);

    const decimals = activity.config?.calculatedConfig?.decimalPlaces ?? 2;
    const result = evaluateFormula(formula, vars, decimals);
    return { score: result.value, breakdown: result.breakdown, error: result.error };
  }

  /** Nota final ponderada d'un alumne sobre les columnes indicades (normalment les filtrades). */
  finalScore(studentId: string, activities: Activity[] = this.activities): FinalScore | null {
    let totalWeight = 0;
    let weightedSum = 0;
    let gradedCount = 0;

    for (const act of activities) {
      if (act.isDeleted) continue;
      const norm = this.normalizedScore(studentId, act);
      if (norm === null) continue;
      const w = act.weight !== undefined && act.weight !== null ? act.weight : 1;
      weightedSum += norm * w;
      totalWeight += w;
      gradedCount++;
    }

    if (gradedCount === 0 || totalWeight === 0) return null;

    const score = weightedSum / totalWeight;
    if (!this.withLevels) {
      // Grup numèric: cap xip AE/AN/AS/NA; el color només distingeix aprovat/suspès.
      return {
        score,
        levelCode: '',
        levelLabel: '',
        color: score >= 5 ? 'bg-slate-100 text-slate-800 border-slate-300' : 'bg-rose-50 text-rose-800 border-rose-200',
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
    return count === 0 ? null : sum / count;
  }

  activity(id: string): Activity | undefined {
    return this.activityById.get(id);
  }
}
