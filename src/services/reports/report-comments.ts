/**
 * src/services/reports/report-comments.ts
 *
 * Observació de la tutoria per al butlletí, una per trimestre.
 *
 * PER QUÈ: abans hi havia una sola observació per alumne per a tot el curs; la del
 * 2n trimestre trepitjava la del 1r. Ara n'hi ha una per trimestre (i una per al
 * butlletí de «Curs complet»). L'observació antiga (`reportComment`, d'un sol camp)
 * es fa servir com la del 1r trimestre fins que s'escrigui la nova; no s'esborra.
 */

import type { Student } from '../../types/models';

export type ReportTerm = 'T1' | 'T2' | 'T3' | 'ALL';

export function reportCommentFor(student: Pick<Student, 'reportComment' | 'reportComments'>, term: ReportTerm): string {
  const own = student.reportComments?.[term];
  if (own !== undefined) return own;
  return term === 'T1' ? student.reportComment ?? '' : '';
}

/** L'observació del trimestre anterior (per tenir-la a la vista mentre s'escriu la nova). */
export function previousReportComment(student: Pick<Student, 'reportComment' | 'reportComments'>, term: ReportTerm): { term: ReportTerm; text: string } | null {
  const prev: Partial<Record<ReportTerm, ReportTerm>> = { T2: 'T1', T3: 'T2', ALL: 'T3' };
  const p = prev[term];
  if (!p) return null;
  const text = reportCommentFor(student, p);
  return text ? { term: p, text } : null;
}

export function withReportComment<T extends Pick<Student, 'reportComments'>>(student: T, term: ReportTerm, text: string): T {
  return { ...student, reportComments: { ...(student.reportComments ?? {}), [term]: text } };
}
