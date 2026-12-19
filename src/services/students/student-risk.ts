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
 * Només avisa: no canvia cap nota ni ho diu a ningú més. Els llindars són aquí
 * perquè es puguin ajustar en un sol lloc.
 */

import type { AttendanceSummary } from '../attendance/attendance-summary';

export const RISK_RULES = {
  passScore: 5,
  unexcusedAbsences: 3,
  absenceRate: 0.2,
  minDaysForRate: 5,
  lates: 5,
} as const;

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

const fmt = (n: number) => (Math.round(n * 100) / 100).toString().replace('.', ',');

export function studentRisks(areaScores: AreaScoreInput[], attendance: AttendanceSummary | null): RiskReason[] {
  const out: RiskReason[] = [];
  for (const a of areaScores) {
    if (a.score !== null && Number.isFinite(a.score) && a.score < RISK_RULES.passScore) {
      out.push({ kind: 'AREA', area: a.area, score: a.score, text: `${a.label}: ${fmt(a.score)}` });
    }
  }
  if (attendance && attendance.days > 0) {
    const unexcused = attendance.absences - attendance.excused;
    const rate = attendance.absences / attendance.days;
    if (unexcused >= RISK_RULES.unexcusedAbsences || (attendance.days >= RISK_RULES.minDaysForRate && rate >= RISK_RULES.absenceRate)) {
      const just = attendance.excused > 0 ? `, ${attendance.excused} ${attendance.excused === 1 ? 'justificada' : 'justificades'}` : '';
      out.push({ kind: 'ABSENCES', text: `${attendance.absences} faltes de ${attendance.days} dies${just}` });
    }
    if (attendance.lates >= RISK_RULES.lates) out.push({ kind: 'LATES', text: `${attendance.lates} retards` });
  }
  return out;
}

/** Text de l'avís en una línia: «Mates: 4,2 · 4 faltes de 20 dies». */
export function describeRisks(reasons: RiskReason[]): string {
  return reasons.map(r => r.text).join(' · ');
}
