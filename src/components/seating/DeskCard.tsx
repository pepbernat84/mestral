/**
 * src/components/seating/DeskCard.tsx
 * Individual Classroom Desk with Student Avatar, In-place Quick Grading, and Seat Management
 */

import React, { useRef, useState } from 'react';
import { formatNota } from '../../services/calculations/format';
import { isPass } from '../../services/calculations/round';
import { normalizeGradeScore } from '../../services/calculations/grade-normalization';
import { Student, Activity, GradeValue, QualitativeLevelOption } from '../../types/models';
import { StudentAvatar } from '../common/StudentAvatar';
import { Check, Edit, X } from '../icons/Icons';
import { useStudentNaming } from '../common/StudentNaming';
import { gradeMark, markLabel } from '../../services/grades/grade-marks';
import { appliesTo } from '../../services/activities/activity-students';
import { QuickGradeForm } from '../grading/QuickGradeForm';
import { useDismiss } from '../../hooks/useDismiss';

interface DeskCardProps {
  deskKey: string; // "row_col"
  row: number;
  col: number;
  isActive: boolean;
  student?: Student;
  unassignedStudents: Student[];
  selectedActivity?: Activity;
  /** Nivells de l'activitat triada (els seus o els de la classe). */
  levels: QualitativeLevelOption[];
  gradeValue?: GradeValue | null;
  finalScore?: { score: number; levelCode: string; color: string } | null;
  onAssignStudent: (deskKey: string, studentId: string) => void;
  onUnassignStudent: (deskKey: string) => void;
  onSaveGrade: (studentId: string, activityId: string, val: GradeValue | null) => Promise<void>;
  onOpenRubric: (student: Student, activity: Activity) => void;
  isSaving?: boolean;
}

export const DeskCard: React.FC<DeskCardProps> = ({
  deskKey,
  row,
  col,
  isActive,
  student,
  unassignedStudents,
  selectedActivity,
  levels,
  gradeValue,
  finalScore,
  onAssignStudent,
  onUnassignStudent,
  onSaveGrade,
  onOpenRubric,
  isSaving,
}) => {
  const { display: nameOf } = useStudentNaming();
  const [isAssignMenuOpen, setIsAssignMenuOpen] = useState(false);
  const [isGradingMenuOpen, setIsGradingMenuOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  useDismiss(cardRef, () => { setIsAssignMenuOpen(false); setIsGradingMenuOpen(false); }, isAssignMenuOpen || isGradingMenuOpen);

  // If this position is an empty aisle / inactive cell
  if (!isActive) {
    return (
      <div
        className="w-full min-h-[105px] rounded-2xl border border-transparent bg-slate-50/20 select-none flex items-center justify-center opacity-30"
        title={`Passadís (Fila ${row + 1}, Columna ${col + 1})`}
      >
        <span className="text-slate-500 text-xs tabular-nums">·</span>
      </div>
    );
  }

  // If the desk is active but has no student assigned yet
  if (!student) {
    return (
      <div
        ref={cardRef}
        data-testid="empty-desk"
        className="relative w-full min-h-[105px] rounded-2xl border-2 border-dashed border-slate-300 hover:border-sky-400 bg-white/70 hover:bg-sky-50/40 transition p-2.5 flex flex-col items-center justify-center text-center group"
      >
        <span className="text-slate-500 text-xs tabular-nums mb-1">
          T{row + 1}.{col + 1}
        </span>
        <button
          type="button"
          onClick={() => setIsAssignMenuOpen(!isAssignMenuOpen)}
          className="px-2.5 py-1.5 bg-slate-100 hover:bg-sky-600 hover:text-white text-slate-600 font-bold text-xs rounded-xl transition cursor-pointer flex items-center space-x-1 touch-manipulation"
        >
          <span>+ Assignar</span>
        </button>

        {/* Dropdown to assign an unassigned student */}
        {isAssignMenuOpen && (
          <div className="absolute z-30 top-full mt-1 left-1/2 -translate-x-1/2 w-48 max-h-56 overflow-y-auto bg-white rounded-2xl shadow-xl border border-slate-200 p-1.5 text-left text-xs animate-fadeIn">
            <div className="px-2 py-1 text-xs font-bold text-slate-500 uppercase border-b border-slate-100 flex items-center justify-between">
              <span>Alumnes lliures ({unassignedStudents.length})</span>
              <button
                type="button"
                onClick={() => setIsAssignMenuOpen(false)}
                className="text-slate-500 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            {unassignedStudents.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-500">Tots els alumnes tenen taula.</div>
            ) : (
              unassignedStudents.map(s => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onAssignStudent(deskKey, s.id);
                    setIsAssignMenuOpen(false);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-100 text-left font-medium flex items-center space-x-2 transition truncate cursor-pointer"
                >
                  <StudentAvatar student={s} size="sm" />
                  <span className="truncate text-slate-800">{nameOf(s)}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  // La nota tal com es veu a la graella: el nivell amb el nom curt, o el número (sobre quant, si no és sobre 10)
  const mark = gradeMark(gradeValue);
  const maxScore = selectedActivity?.config?.numericConfig?.maxScore || 10;
  const score10 = normalizeGradeScore(gradeValue, selectedActivity);
  const gradeText = mark ? markLabel(mark)
    : gradeValue?.type === 'QUALITATIVE' ? levels.find(l => l.code === gradeValue.level)?.shortLabel || gradeValue.level
    : gradeValue?.type === 'NUMERIC' ? `${formatNota(gradeValue.score)}${maxScore !== 10 ? `/${formatNota(maxScore)}` : ''}`
    : gradeValue?.type === 'RUBRIC' ? formatNota(score10)
    : '';
  const failing = mark === 'NP' || (score10 !== null && !isPass(score10));

  // The desk is occupied by an assigned student
  return (
    <div
      ref={cardRef}
      data-testid="occupied-desk"
      className="relative w-full min-h-[105px] bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-2xs hover:shadow transition p-2.5 flex flex-col justify-between group"
    >
      {/* Top row: Desk Coordinate & Unassign Button */}
      <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
        <span>T{row + 1}.{col + 1}</span>
        <button
          type="button"
          onClick={() => onUnassignStudent(deskKey)}
          className="opacity-0 group-hover:opacity-100 hover:text-rose-600 transition cursor-pointer p-0.5"
          title="Alliberar taula (treure alumne)"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* Student Profile Info */}
      <div className="flex items-center space-x-2 my-1">
        <StudentAvatar student={student} size="sm" />
        <div className="truncate min-w-0">
          <div className="font-bold text-xs text-slate-900 truncate leading-tight" title={nameOf(student)}>
            {student.name} {student.firstSurname.charAt(0)}.
          </div>
          <div className="text-xs text-slate-500 truncate">
            {student.firstSurname}
          </div>
        </div>
      </div>

      {/* Bottom Area: Grade Indicator or Quick Grade Trigger */}
      <div className="pt-1 border-t border-slate-100 flex items-center justify-between">
        {selectedActivity && !appliesTo(selectedActivity, student.id) ? (
          <span className="w-full px-2 py-1 text-xs text-slate-500" title="Aquest alumne no fa l'activitat triada">No la fa</span>
        ) : selectedActivity ? (
          /* Show grade for selected activity */
          <div className="w-full flex items-center justify-between">
            <button
              type="button"
              data-testid="desk-grade-trigger"
              disabled={!!selectedActivity.locked}
              title={selectedActivity.locked ? 'Columna bloquejada: les notes no es poden canviar' : 'Tocar per avaluar'}
              aria-label={`${nameOf(student)}, ${selectedActivity.title}: ${gradeText || 'sense nota'}`}
              aria-expanded={isGradingMenuOpen}
              onClick={() => {
                if (selectedActivity.evaluationType === 'RUBRIC') onOpenRubric(student, selectedActivity);
                else setIsGradingMenuOpen(open => !open);
              }}
              className="flex-1 flex items-center justify-between px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 transition cursor-pointer border border-slate-200/70 text-xs font-bold touch-manipulation disabled:cursor-default"
            >
              <span className={gradeText ? `tabular-nums ${failing ? 'text-rose-700' : 'text-slate-800'}` : 'text-slate-500 font-normal'}>{gradeText || 'Sense nota'}</span>
              {!selectedActivity.locked && <Edit className="w-3 h-3 text-slate-500" />}
            </button>

            {isSaving && (
              <span className="text-emerald-500 pl-1.5 animate-pulse">
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
        ) : (
          /* Show student's final grade if no specific activity selected */
          <div className="w-full flex items-center justify-between text-xs">
            <span className="text-xs text-slate-500 font-medium">Nota Final:</span>
            {finalScore ? (
              <span className={`px-1.5 py-0.5 rounded tabular-nums font-bold text-xs border ${finalScore.color}`}>
                {formatNota(finalScore.score, 2)}{finalScore.levelCode ? ` ${finalScore.levelCode}` : ''}
              </span>
            ) : (
              <span className="text-slate-500 tabular-nums text-xs">-</span>
            )}
          </div>
        )}
      </div>

      {/* La nota, sense sortir del plànol. A la primera fila s'obre cap avall (cap amunt quedava tallada). */}
      {isGradingMenuOpen && selectedActivity && (
        <div
          data-testid="desk-grade-popover"
          draggable={false}
          className={`absolute z-30 left-1/2 -translate-x-1/2 w-52 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 text-xs animate-fadeIn ${row === 0 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'}`}
        >
          <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-100 font-bold text-xs text-slate-700">
            <span className="truncate" title={selectedActivity.title}>{selectedActivity.title}</span>
            <button type="button" onClick={() => setIsGradingMenuOpen(false)} aria-label="Tancar" className="text-slate-500 hover:text-slate-700">✕</button>
          </div>
          <QuickGradeForm
            key={`${student.id}_${selectedActivity.id}`}
            activity={selectedActivity}
            levels={levels}
            value={gradeValue}
            who={nameOf(student)}
            canClear
            onSave={value => {
              void onSaveGrade(student.id, selectedActivity.id, value);
              setIsGradingMenuOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
};
