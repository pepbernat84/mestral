/**
 * src/components/grading/mobile/StudentCardView.tsx
 * Single Student Mobile Grading Card with Fast Quick-Tap Buttons and Bottom Thumb Navigation
 */

import { GradeIconCode } from '../../../services/grades/grade-icons';
import { GradeIconChip } from '../GradeIcon';
import React, { useRef, useState } from 'react';
import { formatNota } from '../../../services/calculations/format';
import { isPass } from '../../../services/calculations/round';
import { numberText } from '../../../services/calculations/parse-number';
import {
  Student,
  Activity,
  Group,
  GradeValue,
  SubjectType,
  SubjectOption,
  QualitativeLevelOption,
  getActivityLevels,
} from '../../../types/models';
import { StudentAvatar } from '../../common/StudentAvatar';
import { EmptyState } from '../../common/EmptyState';
import { NumericCell } from '../cells/NumericCell';
import { FileText, Award, Calculator, Check, TrendingUp, Paperclip, PenLine } from '../../icons/Icons';
import { appliesTo } from '../../../services/activities/activity-students';
import { SupportBadge } from '../../students/SupportBadge';
import { AdjustedMark } from '../final-grade/AdjustedMark';
import { normalizeGradeScore } from '../../../services/calculations/grade-normalization';

import { useStudentNaming } from '../../common/StudentNaming';
import type { CategoryBreakdown } from '../../../services/calculations/grade-categories';
import { GradeMark, gradeMark, markHint, markLabel, markValue } from '../../../services/grades/grade-marks';
interface StudentCardViewProps {
  /** Avís de l'alumne en text (student-risk.ts); null si no en té. */
  riskOf?: (studentId: string) => string | null;
  /** Recompte de faltes i retards de l'alumne en text (vegeu attendance-summary.ts); null si no hi ha llistes. */
  attendanceOf?: (studentId: string) => string | null;
  students: Student[];
  activities: Activity[];
  group: Group;
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined;
  onSaveGrade: (studentId: string, activityId: string, value: GradeValue | null) => Promise<void>;
  savingKeys: Set<string>;
  calculateStudentFinalScore: (studentId: string) => { score: number; levelCode: string; levelLabel: string; color: string } | null;
  /** Obre «D'on surt la nota?», on també es pot ajustar. */
  onExplainFinal: (studentId: string) => void;
  /** La nota final duu un ajust del docent (null: no en duu cap). */
  isFinalAdjusted: (studentId: string) => { outdated: boolean } | null;
  /** Es mira una sola àrea: la nota final es pot posar encara que no n'hi hagi cap de calculada. */
  canSetFinal: boolean;
  /** Desglossament per categories de la nota final (null: la classe no en fa servir). */
  finalBreakdown?: (studentId: string) => CategoryBreakdown | null;
  /** Nota de cada àrea (quan la «Mitjana global» n'és la mitjana, en classes amb categories). */
  areaScores?: (studentId: string) => { area: string; label: string; score: number | null }[] | null;
  evaluateStudentCalculation: (studentId: string, activity: Activity) => { score: number | null; breakdown?: string; error?: string };
  activityCodeMap: Map<string, string>;
  getSubjectInfo: (subCode?: SubjectType) => SubjectOption;
  onOpenRubric: (student: Student, activity: Activity) => void;
  /** Observació de la nota (camp `feedback`) i com editar-la. */
  noteOf?: (studentId: string, activityId: string) => string | undefined;
  onEditNote?: (student: Student, activity: Activity) => void;
  /** Icones de seguiment de la cel·la. */
  iconsFor?: (studentId: string, activityId: string) => GradeIconCode[];
  /** Quants adjunts té la nota. */
  filesOf?: (studentId: string, activityId: string) => number;
  onOpenReport: (studentId: string) => void;
  onSwitchToGrid: () => void;
}

export const StudentCardView: React.FC<StudentCardViewProps> = ({
  riskOf,
  attendanceOf,
  students,
  activities,
  group,
  resolveGradeValue,
  onSaveGrade,
  savingKeys,
  calculateStudentFinalScore,
  onExplainFinal,
  isFinalAdjusted,
  canSetFinal,
  finalBreakdown,
  areaScores,
  evaluateStudentCalculation,
  activityCodeMap,
  getSubjectInfo,
  onOpenRubric,
  noteOf,
  onEditNote,
  iconsFor,
  filesOf,
  onOpenReport,
  onSwitchToGrid,
}) => {
  const { display: nameOf } = useStudentNaming();
  // Per alumne i no per posició: si la llista canvia (se n'esborra un, n'arriba un de nou del
  // co-tutor), es continua mirant el mateix; i si és el que ja no hi és, el que ocupa el seu lloc
  const [studentId, setStudentId] = useState<string | null>(null);
  const lastIndex = useRef(0);

  if (students.length === 0) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
        <p className="text-sm text-slate-500">No hi ha cap alumne en aquesta classe.</p>
      </div>
    );
  }

  const found = studentId === null ? 0 : students.findIndex(s => s.id === studentId);
  const currentIndex = found >= 0 ? found : Math.min(lastIndex.current, students.length - 1);
  lastIndex.current = currentIndex;
  const setCurrentIndex = (index: number) => setStudentId(students[index]?.id ?? null);
  const currentStudent = students[currentIndex];
  const own = activities.filter(activity => appliesTo(activity, currentStudent.id));
  const finalScore = calculateStudentFinalScore(currentStudent.id);
  const finalAdjusted = isFinalAdjusted(currentStudent.id);
  const breakdown = finalBreakdown?.(currentStudent.id) ?? null;
  const perArea = breakdown ? null : areaScores?.(currentStudent.id) ?? null;

  const handlePrev = () => {
    if (currentIndex > 0) setCurrentIndex(currentIndex - 1);
  };

  const handleNext = () => {
    if (currentIndex < students.length - 1) setCurrentIndex(currentIndex + 1);
  };

  return (
    <div className="flex flex-col space-y-4 pb-28">
      {/* 1. Alumne i nota final. Al mòbil queda fix a dalt en desplaçar-se: abans, baixant per
          les activitats, es perdia de vista de qui eren les notes (revisió visual). */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-xs border border-slate-200/80 sticky top-0 z-20 sm:static">
        {/* Previous / Counter / Next Controls */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            aria-label="Alumne anterior"
            className="hidden sm:flex items-center space-x-1 px-3 py-2 text-xs font-bold rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 active:scale-95 disabled:opacity-50 disabled:pointer-events-none transition cursor-pointer touch-manipulation"
            title="Alumne anterior"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
            <span className="hidden sm:inline">Anterior</span>
          </button>

          {/* Direct Student Selector Dropdown */}
          <div className="flex-1 sm:max-w-xs text-center">
            <select aria-label="Alumne"
              value={currentIndex}
              onChange={e => setCurrentIndex(Number(e.target.value))}
              className="w-full text-xs font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-center outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 cursor-pointer"
            >
              {students.map((s, idx) => (
                <option key={s.id} value={idx}>
                  {idx + 1}. {nameOf(s)} ({idx + 1}/{students.length})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleNext}
            disabled={currentIndex === students.length - 1}
            aria-label="Alumne següent"
            className="hidden sm:flex items-center space-x-1 px-3 py-2 text-xs font-bold rounded-xl bg-sky-50 text-sky-800 hover:bg-sky-100 active:scale-95 disabled:opacity-50 disabled:pointer-events-none transition cursor-pointer touch-manipulation border border-sky-200 shadow-2xs"
            title="Alumne següent"
          >
            <span className="hidden sm:inline">Següent</span>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        </div>

        {/* Current Student Profile & Final Grade Banner */}
        <div className="pt-3 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center space-x-3">
            <span className="hidden sm:block"><StudentAvatar student={currentStudent} size="md" editable /></span>
            {/* Al mòbil el nom ja és al selector de dalt: la targeta fixa ocupa menys */}
            <div className="hidden sm:block">
              <div className="font-bold text-base text-slate-900 leading-tight">
                {nameOf(currentStudent)}
              </div>
              <div className="text-xs text-slate-500 tabular-nums mt-0.5 flex items-center space-x-2 font-medium">
                <span>#{currentIndex + 1} de {students.length}</span>
                {currentStudent.gestibId && <span className="hidden sm:inline">· GestIB: {currentStudent.gestibId}</span>}
              </div>
            </div>
            <SupportBadge student={currentStudent} areaLabel={code => getSubjectInfo(code as SubjectType).label} />
          </div>

          <div className="flex items-center space-x-2 ml-auto">
            {/* Final Grade Summary Card */}
            {finalScore || canSetFinal ? (
              <button
                type="button"
                onClick={() => onExplainFinal(currentStudent.id)}
                title="D'on surt la nota, i ajustar-la"
                data-testid="card-final"
                className="flex items-center space-x-2 px-3 py-1.5 bg-slate-50 hover:bg-sky-50 border border-slate-200/90 rounded-2xl shadow-2xs"
              >
                <span className="text-right">
                  <span className="flex items-center justify-end gap-1 text-xs font-medium text-slate-600">
                    {finalAdjusted && <AdjustedMark outdated={finalAdjusted.outdated} />}Nota final
                  </span>
                  <span className="block text-base font-bold text-slate-900 tabular-nums leading-none">
                    {finalScore ? formatNota(finalScore.score, 2) : '—'}
                  </span>
                </span>
                {finalScore?.levelCode && (
                  <span className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${finalScore.color}`}>
                    {finalScore.levelCode}
                  </span>
                )}
              </button>
            ) : (
              <span className="text-xs text-slate-600 font-semibold px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-xl">
                Sense nota final
              </span>
            )}

            {/* Student Report Button */}
            <button
              type="button"
              onClick={() => onOpenReport(currentStudent.id)}
              className="icon-btn border border-slate-200"
              title="Butlletí d'aquest alumne"
              aria-label="Butlletí d'aquest alumne"
            >
              <FileText className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Avís: necessita atenció */}
        {riskOf && riskOf(currentStudent.id) && (
          <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2" data-testid="card-risks">
            <span className="font-semibold">Necessita atenció:</span> {riskOf(currentStudent.id)}
          </p>
        )}

        {/* Assistència de l'alumne: faltes i retards */}
        {attendanceOf && attendanceOf(currentStudent.id) && (
          <p className="text-xs text-slate-600 pt-1" data-testid="card-attendance">
            <span className="font-medium text-slate-700">Assistència:</span> {attendanceOf(currentStudent.id)}
          </p>
        )}

        {/* Amb categories, la «Mitjana global» és la mitjana de les àrees */}
        {perArea && perArea.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1" data-testid="card-area-scores">
            {perArea.map(x => (
              <span key={x.area} className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700">
                <strong className="font-bold">{x.label}</strong> · <span className="tabular-nums font-bold">{x.score === null ? '—' : formatNota(x.score, 2)}</span>
              </span>
            ))}
          </div>
        )}

        {/* Nota final per categories: d'on surt (grade-categories.ts) */}
        {breakdown && (
          <div className="flex flex-wrap gap-1.5 pt-1" data-testid="card-breakdown">
            {breakdown.parts.map(p => (
              <span key={p.category.id} className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700">
                <strong className="font-bold">{p.category.name}</strong> {p.category.percent.toLocaleString('ca-ES')} % ·{' '}
                <span className="tabular-nums font-bold">{p.score === null ? '—' : formatNota(p.score, 2)}</span>
              </span>
            ))}
            {breakdown.uncategorized > 0 && (
              <span className="px-2 py-1 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800">
                {breakdown.uncategorized === 1 ? '1 activitat sense categoria no compta' : `${breakdown.uncategorized} activitats sense categoria no compten`}
              </span>
            )}
          </div>
        )}

      </div>

      {/* Evolució de qualificacions (mini gràfic de barres, escala 0-10 normalitzada) */}
        {(() => {
          const scoreData = activities
            .filter(a => a.evaluationType !== 'CALCULATED' && a.evaluationType !== 'ATTENDANCE' && !a.isDeleted)
            .map(a => ({
              code: activityCodeMap.get(a.id) || '',
              title: a.title,
              score: normalizeGradeScore(resolveGradeValue(currentStudent.id, a.id), a),
            }))
            .filter((d): d is { code: string; title: string; score: number } => d.score !== null);

          if (scoreData.length < 2) return null;

          return (
            <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-xs border border-slate-200/80 flex flex-col h-40 relative">
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-sky-600" />
                Notes per activitat
              </h4>
              <div className="flex-1 flex items-end justify-between gap-1 sm:gap-2 relative">
                <div className="absolute inset-0 pointer-events-none opacity-30">
                  <div className="border-t border-slate-300 w-full h-1/2"></div>
                  <div className="border-t border-slate-300 w-full h-1/2"></div>
                </div>
                {scoreData.map((d, i) => {
                  const height = Math.max(5, (d.score / 10) * 100);
                  const passes = isPass(d.score);
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center justify-end h-full gap-0.5 group relative z-10" title={`${d.title}: ${formatNota(d.score, 2)}`}>
                      {/* El valor a sobre: sense, les barres semblaven iguals i no deien res */}
                      <div className={`text-xs font-semibold tabular-nums ${passes ? 'text-slate-700' : 'text-rose-700'}`}>{formatNota(d.score, 1)}</div>
                      <div
                        className={`w-full max-w-[40px] rounded-t-sm transition-all duration-300 ${passes ? 'bg-sky-500' : 'bg-rose-400'}`}
                        style={{ height: `${Math.min(height, 100)}%` }}
                      />
                      <div className="text-xs text-slate-500 truncate w-full text-center font-medium">{d.code}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

      {/* 2. Vertical Activity Grade Cards List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
            Activitats ({own.length})
          </h3>
          <span className="text-xs text-slate-600 font-bold">
            Tria una nota per a cada activitat
          </span>
        </div>

        {own.length === 0 ? (
          <EmptyState
            badgeText="Sense activitats"
            title="Cap activitat amb aquest filtre"
            description="Tria un altre trimestre o matèria per veure i qualificar les activitats d'aquest alumne."
          />
        ) : (
          own.map(activity => {
            const sub = getSubjectInfo(activity.subject);
            const code = activityCodeMap.get(activity.id) || 'A?';
            const gradeVal = resolveGradeValue(currentStudent.id, activity.id);
            const saveKey = `${currentStudent.id}_${activity.id}`;
            const isSaving = savingKeys.has(saveKey);
            const note = noteOf?.(currentStudent.id, activity.id);
            const icons = iconsFor?.(currentStudent.id, activity.id) ?? [];
            const files = filesOf?.(currentStudent.id, activity.id) ?? 0;
            const notable = !!onEditNote && (activity.evaluationType === 'NUMERIC' || activity.evaluationType === 'QUALITATIVE');

            return (
              <div
                key={activity.id}
                className="bg-white rounded-2xl p-3.5 shadow-2xs border border-slate-200/90 flex flex-col space-y-2.5 hover:border-slate-300 transition"
              >
                {/* Activity Metadata Header */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
                    <span className="px-1.5 py-0.5 rounded tabular-nums font-bold text-xs bg-sky-50 text-sky-800 border border-sky-200">
                      {code}
                    </span>
                    <span className="text-xs font-bold text-slate-700 flex items-center space-x-1">
                      <span>{sub.shortLabel}</span>
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      · {activity.term} · x{formatNota(activity.weight ?? 1, 2)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {isSaving && (
                      <div className="flex items-center space-x-1 text-emerald-600 font-bold text-xs animate-pulse">
                        <Check className="w-3.5 h-3.5" />
                        <span>Desat</span>
                      </div>
                    )}
                    {notable && (
                      <button
                        type="button"
                        onClick={() => onEditNote!(currentStudent, activity)}
                        aria-label={note ? `Canviar l'observació de ${activity.title}` : `Afegir una observació o icones a ${activity.title}`}
                        title={note ? 'Canviar l\'observació' : 'Observació, icones i adjunts'}
                        className={`icon-btn ${note ? 'text-amber-700' : 'text-slate-500'}`}
                      >
                        <PenLine size={16} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Activity Title */}
                <div className="font-bold text-sm text-slate-900 leading-snug">
                  {activity.title}
                  {activity.locked && <span className="ml-2 align-middle text-xs font-semibold text-slate-600 bg-slate-100 rounded px-1.5 py-0.5">Bloquejada</span>}
                </div>
                {note && (
                  <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-2 py-1" data-testid="card-grade-note">{note}</p>
                )}

                {(icons.length > 0 || files > 0) && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1">{icons.map(c => <GradeIconChip key={c} code={c} />)}{files > 0 && <span className="inline-flex items-center gap-1 text-xs text-slate-700"><Paperclip size={14} />{files === 1 ? '1 adjunt' : `${files} adjunts`}</span>}</div>
                )}

                {/* 3. Input Controls based on Activity Type */}
                <div className="pt-1">
                  {/* Case A: NUMERIC */}
                  {activity.evaluationType === 'NUMERIC' && (
                    <div className="flex items-center space-x-3">
                      <div className="w-28 h-10 border-2 border-slate-200 rounded-xl overflow-hidden bg-slate-50 focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20 transition">
                        <NumericCell
                          key={currentStudent.id}
                          studentName={nameOf(currentStudent)}
                          activityTitle={activity.title}
                          gradeValue={gradeVal?.type === 'NUMERIC' && !gradeMark(gradeVal) ? gradeVal : null}
                          mark={gradeMark(gradeVal)}
                          maxScore={activity.config?.numericConfig?.maxScore || 10}
                          onSave={val => onSaveGrade(currentStudent.id, activity.id, val)}
                          isSaving={isSaving}
                        />
                      </div>
                      <span className="text-xs text-slate-600 font-semibold">
                        Sobre {numberText(activity.config?.numericConfig?.maxScore || 10)}
                      </span>
                    </div>
                  )}

                  {/* Case B: QUALITATIVE (One-Touch Quick Tap Buttons) */}
                  {activity.evaluationType === 'QUALITATIVE' && (() => {
                    const allowed = getActivityLevels(activity, group);
                    const currentMark = gradeMark(gradeVal);
                    const currentLevelCode = gradeVal?.type === 'QUALITATIVE' && !currentMark ? gradeVal.level : null;

                    return (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {allowed.map((lvl: QualitativeLevelOption) => {
                          const isSelected = currentLevelCode === lvl.code;
                          return (
                            <button
                              key={lvl.code}
                              type="button"
                              title={lvl.label}
                              aria-pressed={isSelected}
                              onClick={() => {
                                if (isSelected) {
                                  // toggle off
                                  onSaveGrade(currentStudent.id, activity.id, null);
                                } else {
                                  onSaveGrade(currentStudent.id, activity.id, {
                                    type: 'QUALITATIVE',
                                    level: lvl.code,
                                    label: lvl.label,
                                  });
                                }
                              }}
                              className={`flex-1 min-w-[56px] py-2 px-2.5 rounded-xl font-bold text-xs flex flex-col items-center justify-center space-y-0.5 border transition cursor-pointer active:scale-95 touch-manipulation ${
                                isSelected
                                  ? `${lvl.color} ring-2 ring-sky-500/40 font-bold shadow-xs`
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              <span className="text-xs tracking-wider">{lvl.shortLabel}</span>
                            </button>
                          );
                        })}

                        {currentLevelCode && !allowed.some(l => l.code === currentLevelCode) && (
                          <span className="py-2 px-2.5 rounded-xl font-bold text-xs border border-dashed border-slate-400 bg-slate-50 text-slate-600" title="Aquesta categoria ja no és a l'escala de l'activitat">
                            {currentLevelCode}
                          </span>
                        )}

                        {/* NP i Exempt (grade-marks.ts) */}
                        {(['NP', 'EXEMPT'] as GradeMark[]).map(m => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => onSaveGrade(currentStudent.id, activity.id, currentMark === m ? null : markValue(m))}
                            title={markHint(m)}
                            aria-pressed={currentMark === m}
                            className={`min-w-[56px] py-2 px-2.5 rounded-xl font-bold text-xs border transition cursor-pointer active:scale-95 touch-manipulation ${
                              currentMark === m
                                ? (m === 'NP' ? 'bg-rose-50 text-rose-700 border-rose-300 ring-2 ring-sky-500/40' : 'bg-slate-200 text-slate-700 border-slate-400 ring-2 ring-sky-500/40')
                                : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {markLabel(m)}
                          </button>
                        ))}

                        {/* Clear Button if graded */}
                        {(currentLevelCode || currentMark) && (
                          <button
                            type="button"
                            onClick={() => onSaveGrade(currentStudent.id, activity.id, null)}
                            className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer touch-manipulation"
                            title="Esborrar qualificació"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <line x1="18" y1="6" x2="6" y2="18"></line>
                              <line x1="6" y1="6" x2="18" y2="18"></line>
                            </svg>
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {/* Case C: CALCULATED */}
                  {activity.evaluationType === 'CALCULATED' && (() => {
                    const calc = evaluateStudentCalculation(currentStudent.id, activity);
                    return (
                      <div className="flex items-center justify-between p-2.5 bg-cyan-50/70 border border-cyan-200 rounded-xl text-xs">
                        <div className="flex items-center space-x-2">
                          <Calculator className="w-4 h-4 text-cyan-600 shrink-0" />
                          <div className="text-cyan-900 tabular-nums font-medium text-xs truncate">
                            {calc.breakdown || activity.config?.calculatedConfig?.formula || 'Fórmula automàtica'}
                          </div>
                        </div>
                        <div className="font-bold tabular-nums text-sm text-cyan-950 pl-2 shrink-0">
                          {calc.score !== null ? formatNota(calc.score, activity.config?.calculatedConfig?.decimalPlaces ?? 2) : '-'}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Case D: RUBRIC */}
                  {activity.evaluationType === 'RUBRIC' && (
                    <button
                      type="button"
                      onClick={() => onOpenRubric(currentStudent, activity)}
                      className="w-full flex items-center justify-between p-2.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl text-xs font-bold text-sky-900 transition cursor-pointer active:scale-98 touch-manipulation"
                    >
                      <div className="flex items-center space-x-2">
                        <Award className="w-4 h-4 text-sky-700" />
                        <span>Avaluar amb rúbrica</span>
                      </div>
                      <div className="tabular-nums font-bold text-sm text-sky-950">
                        {gradeMark(gradeVal) ? markLabel(gradeMark(gradeVal)!) : gradeVal?.type === 'RUBRIC' ? formatNota(normalizeGradeScore(gradeVal, activity), 2) : 'Pendent'}
                      </div>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 4. Fixed Bottom Thumb-Friendly Floating Bar for Mobile */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 p-2.5 px-4 safe-bottom shadow-lg sm:hidden">
        <div className="max-w-md mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            className="flex-1 py-2.5 px-3 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 disabled:opacity-50 rounded-xl font-bold text-xs text-slate-800 flex items-center justify-center space-x-1.5 transition touch-manipulation"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
            <span>Anterior</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToGrid}
            className="btn btn-primary btn-sm justify-center"
            title="Tornar a la vista de graella d'Excel"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="3" y1="9" x2="21" y2="9"></line>
              <line x1="3" y1="15" x2="21" y2="15"></line>
              <line x1="9" y1="3" x2="9" y2="21"></line>
              <line x1="15" y1="3" x2="15" y2="21"></line>
            </svg>
            <span>Graella</span>
          </button>

          <button
            type="button"
            onClick={handleNext}
            disabled={currentIndex === students.length - 1}
            className="btn btn-primary btn-sm flex-1 justify-center"
          >
            <span>Següent</span>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};
