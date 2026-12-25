/**
 * src/services/students/student-risk.ts
 *
 * Avisos d'alumnes en risc (lògica pura): què fa que un alumne necessiti atenció.
 *
 *  - Una àrea per sota de 5 en el període que es mira (NA en els grups amb nivells).
 *  - Faltes: 3 o més sense justificar, o un 20 % o més dels dies de llista (si
 *    n'hi ha almenys 5, perquè una falta de 2 dies no faci saltar l'avís).
 *  - 5 retards o més.
 *
 * Només avisa: no canvia cap nota ni ho diu a ningú més. Els llindars per defecte
 * són aquí; cada classe els pot canviar (o apagar) als ajustos (Group.riskRules).
 */

import type { AttendanceSummary } from '../attendance/attendance-summary';
import { reaches, roundTo } from '../calculations/round';

/** Llindars per defecte (els de cada classe es poden canviar als ajustos: Group.riskRules). */
export const RISK_RULES = {
  enabled: true,
  passScore: 5,
  unexcusedAbsences: 3,
  absenceRate: 0.2,
  minDaysForRate: 5,
  lates: 5,
};
export type RiskRules = typeof RISK_RULES;

/** Llindars d'una classe a partir dels desats (valors absents o estranys → per defecte). Un 0 desactiva aquella regla. */
export function resolveRiskRules(saved: unknown): RiskRules {
  const r = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  const num = (v: unknown, min: number, max: number, def: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : def;
  return {
    enabled: r.enabled !== false,
    passScore: num(r.passScore, 0, 10, RISK_RULES.passScore),
    unexcusedAbsences: Math.round(num(r.unexcusedAbsences, 0, 365, RISK_RULES.unexcusedAbsences)),
    absenceRate: num(r.absencePercent, 0, 100, RISK_RULES.absenceRate * 100) / 100,
    minDaysForRate: RISK_RULES.minDaysForRate,
    lates: Math.round(num(r.lates, 0, 365, RISK_RULES.lates)),
  };
}

export type RiskKind = 'AREA' | 'ABSENCES' | 'LATES';

export interface RiskReason {
  kind: RiskKind;
  /** Text curt per a la fitxa i el títol de la icona: «Mates: 4,2». */
  text: string;
  area?: string;
  score?: number;
}

export interface AreaScoreInput {
  area: string;
  label: string;
  score: number | null;
}

const fmt = (n: number) => String(roundTo(n, 2)).replace('.', ',');

export function studentRisks(areaScores: AreaScoreInput[], attendance: AttendanceSummary | null, rules: RiskRules = RISK_RULES): RiskReason[] {
  const out: RiskReason[] = [];
  if (!rules.enabled) return out;
  for (const a of areaScores) {
    if (rules.passScore > 0 && a.score !== null && Number.isFinite(a.score) && !reaches(a.score, rules.passScore)) {
      out.push({ kind: 'AREA', area: a.area, score: a.score, text: `${a.label}: ${fmt(a.score)}` });
    }
  }
  if (attendance && attendance.days > 0) {
    const unexcused = attendance.absences - attendance.excused;
    const rate = attendance.absences / attendance.days;
    const byCount = rules.unexcusedAbsences > 0 && unexcused >= rules.unexcusedAbsences;
    const byRate = rules.absenceRate > 0 && attendance.days >= rules.minDaysForRate && rate >= rules.absenceRate;
    if (byCount || byRate) {
      const just = attendance.excused > 0 ? `, ${attendance.excused} ${attendance.excused === 1 ? 'justificada' : 'justificades'}` : '';
      out.push({ kind: 'ABSENCES', text: `${attendance.absences} ${attendance.absences === 1 ? 'falta' : 'faltes'} de ${attendance.days} ${attendance.days === 1 ? 'dia' : 'dies'}${just}` });
    }
    if (rules.lates > 0 && attendance.lates >= rules.lates) out.push({ kind: 'LATES', text: `${attendance.lates} ${attendance.lates === 1 ? 'retard' : 'retards'}` });
  }
  return out;
}

/** Text de l'avís en una línia: «Mates: 4,2 · 4 faltes de 20 dies». */
export function describeRisks(reasons: RiskReason[]): string {
  return reasons.map(r => r.text).join(' · ');
}
