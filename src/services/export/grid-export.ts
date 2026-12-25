/**
 * src/services/export/grid-export.ts
 *
 * La graella de notes en un fitxer que s'obre amb Excel, LibreOffice o Google
 * Fulls (lògica pura: es prova sola).
 *
 * PER A QUÈ: la junta d'avaluació (ordenar, filtrar, comparar àrees) i passar
 * les notes al GestIB a mà mentre no hi hagi exportació directa.
 *
 * Decisions:
 *  - CSV amb «;» i coma decimal, i amb marca UTF-8 al començament: és el que
 *    Excel en català o castellà obre amb doble clic amb les columnes separades,
 *    els accents bé i les notes com a NOMBRES (es poden sumar i ordenar).
 *    Un .xlsx de veritat necessitaria una llibreria grossa per a res més.
 *  - Cada cel·la és el que el docent veu a la graella: la nota numèrica tal com
 *    l'ha posada (amb la seva escala a la capçalera si no és sobre 10), el nivell
 *    (AE, AN…) si és qualitativa, i la nota de 0 a 10 de rúbriques i columnes
 *    calculades. La nota final i la de cada àrea, de 0 a 10, i el nivell a part.
 *  - Un nom que comenci per «=», «+», «-» o «@» no s'ha d'executar com a fórmula
 *    en obrir el fitxer: se li posa un apòstrof davant.
 */

import type { Activity, GradeValue, Student } from '../../types/models';
import type { FinalScore, GroupScorer } from '../calculations/group-scoring';
import { normalizeGradeScore } from '../calculations/grade-normalization';
import { gestibName } from '../gestib/gestib-transfer';
import { gradeMark, markLabel } from '../grades/grade-marks';
import type { CategoryBreakdown, GradeCategory } from '../calculations/grade-categories';
import { roundTo } from '../calculations/round';

export const CSV_SEPARATOR = ';';

export interface GridExportInput {
  students: Student[];
  /** Les activitats que es veuen ara (trimestre i àrees filtrats), en el mateix ordre. */
  activities: Activity[];
  scorer: GroupScorer;
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined;
  /** Codi curt de cada activitat (A1, A2…), com a la graella. */
  codeOf: (activity: Activity) => string | undefined;
  /** Àrees que tenen columna pròpia (codi → nom llegible). Buit: només la nota final. */
  areas: { code: string; label: string }[];
  /** Si la classe fa servir nivells (AE, AN, AS, NA). */
  withLevels: boolean;
  /** Nota final com a la graella: global, d'una àrea o de diverses. */
  finalScore: (studentId: string) => FinalScore | null;
  /** Categories de la nota final (exàmens 60 %…): una columna per a cadascuna. */
  categories?: GradeCategory[];
  categoryBreakdown?: (studentId: string) => CategoryBreakdown | null;
}

/** Nombre amb coma decimal i com a màxim dos decimals (8,5 · 7,25 · 6). */
export function csvNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '';
  return String(roundTo(n, 2)).replace('.', ',');
}

/** Un camp de text: entre cometes si cal, i sense poder-se llegir com a fórmula. */
export function csvText(value: string | null | undefined): string {
  let s = (value ?? '').replace(/\r\n?/g, '\n');
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function maxScoreOf(activity: Activity): number {
  return activity.config?.numericConfig?.maxScore || 10;
}

/** Capçalera d'una activitat: «A1 Control de fraccions», i l'escala si no és sobre 10. */
function activityHeader(activity: Activity, code: string | undefined): string {
  const title = [code, activity.title].filter(Boolean).join(' ');
  return activity.evaluationType === 'NUMERIC' && maxScoreOf(activity) !== 10 ? `${title} (sobre ${maxScoreOf(activity)})` : title;
}

/** El valor d'una cel·la tal com es veu a la graella; `number` és el que compta per a la mitjana de la columna. */
function cellOf(input: GridExportInput, student: Student, activity: Activity): { text: string; number: number | null } {
  if (activity.evaluationType === 'CALCULATED') {
    const score = input.scorer.evaluateCalculated(student.id, activity).score;
    return { text: csvNumber(score), number: score };
  }
  const value = input.resolveGradeValue(student.id, activity.id);
  if (!value) return { text: '', number: null };
  // NP compta com un 0 a la mitjana de la columna; Exempt no hi compta
  const mark = gradeMark(value);
  if (mark) return { text: csvText(markLabel(mark)), number: mark === 'NP' ? 0 : null };
  switch (value.type) {
    case 'NUMERIC':
      return Number.isFinite(value.score) ? { text: csvNumber(value.score), number: value.score } : { text: '', number: null };
    case 'QUALITATIVE':
      return { text: csvText(String(value.level ?? '')), number: null };
    default: {
      const score = normalizeGradeScore(value, activity);
      return { text: csvNumber(score), number: score };
    }
  }
}

export function buildGridCsv(input: GridExportInput): string {
  const { students, activities, areas, withLevels } = input;
  const cats = input.categoryBreakdown && input.categories ? input.categories : [];
  const header = [
    'Núm.',
    'Alumne',
    'Codi GestIB',
    ...activities.map(a => csvText(activityHeader(a, input.codeOf(a)))),
    ...areas.flatMap(a => (withLevels ? [csvText(a.label), csvText(`${a.label} · nivell`)] : [csvText(a.label)])),
    ...cats.map(c => csvText(`${c.name} (${String(c.percent).replace('.', ',')} %)`)),
    'Nota final',
    ...(withLevels ? ['Nivell'] : []),
  ];

  const columnNumbers: (number | null)[][] = activities.map(() => []);
  const categoryNumbers: (number | null)[][] = cats.map(() => []);
  const areaNumbers: (number | null)[][] = areas.map(() => []);
  const finals: (number | null)[] = [];

  const rows = students.map((student, index) => {
    const cells = activities.map((activity, i) => {
      const cell = cellOf(input, student, activity);
      columnNumbers[i].push(cell.number);
      return cell.text;
    });
    const areaCells = areas.flatMap((area, i) => {
      const score = input.scorer.areaScore(student.id, activities, area.code);
      areaNumbers[i].push(score?.score ?? null);
      return withLevels ? [csvNumber(score?.score), csvText(score?.levelCode)] : [csvNumber(score?.score)];
    });
    const breakdown = cats.length > 0 ? input.categoryBreakdown!(student.id) : null;
    const categoryCells = cats.map((c, i) => {
      const score = breakdown?.parts.find(p => p.category.id === c.id)?.score ?? null;
      categoryNumbers[i].push(score);
      return csvNumber(score);
    });
    const final = input.finalScore(student.id);
    finals.push(final?.score ?? null);
    return [
      String(index + 1),
      csvText(gestibName(student)),
      csvText(student.gestibId),
      ...cells,
      ...areaCells,
      ...categoryCells,
      csvNumber(final?.score),
      ...(withLevels ? [csvText(final?.levelCode)] : []),
    ];
  });

  const average = (values: (number | null)[]) => {
    const ok = values.filter((v): v is number => v !== null && Number.isFinite(v));
    return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
  };
  const averageRow = [
    '',
    'Mitjana de la classe',
    '',
    ...columnNumbers.map(v => csvNumber(average(v))),
    ...areaNumbers.flatMap(v => (withLevels ? [csvNumber(average(v)), ''] : [csvNumber(average(v))])),
    ...categoryNumbers.map(v => csvNumber(average(v))),
    csvNumber(average(finals)),
    ...(withLevels ? [''] : []),
  ];

  const lines = [header, ...rows, [], averageRow].map(r => r.join(CSV_SEPARATOR));
  // Marca UTF-8 (BOM): sense ella, Excel llegeix «Mitjana» bé però «Núm.» i els accents malament
  return '﻿' + lines.join('\r\n') + '\r\n';
}
