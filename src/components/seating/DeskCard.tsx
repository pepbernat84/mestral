/**
 * src/components/seating/DeskCard.tsx
 * Individual Classroom Desk with Student Avatar, In-place Quick Grading, and Seat Management
 */

import React, { useState } from 'react';
import { formatNota } from '../../services/calculations/format';
import {
  Student,
  Activity,
  GradeValue,
  DEFAULT_QUALITATIVE_LEVELS,
  QualitativeLevelOption,
} from '../../types/models';
import { StudentAvatar } from '../common/StudentAvatar';
import { Check, Edit, X } from '../icons/Icons';

import { useStudentNaming } from '../common/StudentNaming';
import { gradeMark, markLabel } from '../../services/grades/grade-marks';
interface DeskCardProps {
  deskKey: string; // "row_col"
  row: number;
  col: number;
  isActive: boolean;
  student?: Student;
  unassignedStudents: Student[];
  selectedActivity?: Activity;
  gradeValue?: GradeValue | null;
  finalScore?: { score: number; levelCode: string; color: string } | null;
  onAssignStudent: (deskKey: string, studentId: string) => void;
  onUnassignStudent: (deskKey: string) => void;
  onSaveGrade: (studentId: string, activityId: string, val: GradeValue | null) => Promise<void>;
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
  gradeValue,
  finalScore,
  onAssignStudent,
  onUnassignStudent,
  onSaveGrade,
  isSaving,
}) => {
  const { display: nameOf } = useStudentNaming();
  const [isAssignMenuOpen, setIsAssignMenuOpen] = useState(false);
  const [isGradingMenuOpen, setIsGradingMenuOpen] = useState(false);
  const [numericInput, setNumericInput] = useState<string>(
    gradeValue?.type === 'NUMERIC' && !gradeMark(gradeValue) ? String(gradeValue.score) : ''
  );

  // If this position is an empty aisle / inactive cell
  if (!isActive) {
    return (
      <div
        className="w-full min-h-[105px] rounded-2xl border border-transparent bg-slate-50/20 select-none flex items-center justify-center opacity-30"
        title={`Passadís (Fila ${row + 1}, Columna ${col + 1})`}
      >
        <span className="text-slate-400 text-xs font-mono">·</span>
      </div>
    );
  }

  // If the desk is active but has no student assigned yet
  if (!student) {
    return (
      <div
        data-testid="empty-desk"
        className="relative w-full min-h-[105px] rounded-2xl border-2 border-dashed border-slate-300 hover:border-sky-400 bg-white/70 hover:bg-sky-50/40 transition p-2.5 flex flex-col items-center justify-center text-center group"
      >
        <span className="text-slate-400 text-xs font-mono mb-1">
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
            <div className="px-2 py-1 text-[11px] font-bold text-slate-500 uppercase border-b border-slate-100 flex items-center justify-between">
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
              <div className="p-3 text-center text-[11px] text-slate-500">Tots els alumnes tenen taula.</div>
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

  // The desk is occupied by an assigned student
  return (
    <div
      data-testid="occupied-desk"
      className="relative w-full min-h-[105px] bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-2xs hover:shadow transition p-2.5 flex flex-col justify-between group"
    >
      {/* Top row: Desk Coordinate & Unassign Button */}
      <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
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
          <div className="text-[11px] text-slate-500 truncate">
            {student.firstSurname}
          </div>
        </div>
      </div>

      {/* Bottom Area: Grade Indicator or Quick Grade Trigger */}
      <div className="pt-1 border-t border-slate-100 flex items-center justify-between">
        {selectedActivity ? (
          /* Show grade for selected activity */
          <div className="w-full flex items-center justify-between">
            <button
              type="button"
              data-testid="desk-grade-trigger"
              title="Clic per avaluar"
              onClick={() => setIsGradingMenuOpen(!isGradingMenuOpen)}
              className="flex-1 flex items-center justify-between px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 transition cursor-pointer border border-slate-200/70 text-xs font-bold touch-manipulation"
            >
              {gradeMark(gradeValue) && (
                <span className={gradeMark(gradeValue) === 'NP' ? 'text-rose-700 font-black' : 'text-slate-600 font-black'}>
                  {markLabel(gradeMark(gradeValue)!)}
                </span>
              )}
              {gradeValue?.type === 'NUMERIC' && !gradeMark(gradeValue) && (
                <span className="text-blue-900 font-mono">
                  {gradeValue.score} pts
                </span>
              )}
              {gradeValue?.type === 'QUALITATIVE' && !gradeMark(gradeValue) && (
                <span className="text-emerald-800 font-black">
                  {gradeValue.level}
                </span>
              )}
              {gradeValue?.type === 'RUBRIC' && (
                <span className="text-sky-900 font-mono font-bold">
                  {formatNota(gradeValue.totalScore, 1)}p
                </span>
              )}
              {!gradeValue && (
                <span className="text-slate-500 font-normal text-[11px]">Sense nota</span>
              )}
              <Edit className="w-3 h-3 text-slate-500" />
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
            <span className="text-[11px] text-slate-500 font-medium">Nota Final:</span>
            {finalScore ? (
              <span className={`px-1.5 py-0.2 rounded font-mono font-black text-[11px] border ${finalScore.color}`}>
                {formatNota(finalScore.score, 1)}{finalScore.levelCode ? ` ${finalScore.levelCode}` : ''}
              </span>
            ) : (
              <span className="text-slate-400 font-mono text-xs">-</span>
            )}
          </div>
        )}
      </div>

      {/* Quick Grading Popover for Selected Activity */}
      {isGradingMenuOpen && selectedActivity && (
        <div className="absolute z-30 bottom-full mb-1.5 left-1/2 -translate-x-1/2 w-48 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 text-xs animate-fadeIn font-sans">
          <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-100 font-bold text-[11px] text-slate-700">
            <span className="truncate">Avaluar: {selectedActivity.title}</span>
            <button
              type="button"
              onClick={() => setIsGradingMenuOpen(false)}
              className="text-slate-500 hover:text-slate-700"
            >
              ✕
            </button>
          </div>

          {/* If QUALITATIVE activity: quick buttons */}
          {selectedActivity.evaluationType === 'QUALITATIVE' && (
            <div className="grid grid-cols-2 gap-1">
              {(selectedActivity.config?.qualitativeConfig?.allowedLevels || DEFAULT_QUALITATIVE_LEVELS).map((lvl: QualitativeLevelOption) => (
                <button
                  key={lvl.code}
                  type="button"
                  onClick={() => {
                    onSaveGrade(student.id, selectedActivity.id, {
                      type: 'QUALITATIVE',
                      level: lvl.code,
                      label: lvl.label,
                    });
                    setIsGradingMenuOpen(false);
                  }}
                  className={`py-1.5 px-2 rounded-lg font-black text-xs border transition cursor-pointer ${lvl.color} hover:opacity-90 active:scale-95 touch-manipulation`}
                >
                  {lvl.shortLabel} ({lvl.code})
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onSaveGrade(student.id, selectedActivity.id, null);
                  setIsGradingMenuOpen(false);
                }}
                className="col-span-2 py-1 text-[11px] text-slate-500 hover:text-rose-600 transition cursor-pointer text-center"
              >
                Esborrar nota
              </button>
            </div>
          )}

          {/* If NUMERIC activity: quick number input */}
          {selectedActivity.evaluationType === 'NUMERIC' && (
            <form
              onSubmit={e => {
                e.preventDefault();
                const score = parseFloat(numericInput.replace(',', '.'));
                if (!isNaN(score)) {
                  onSaveGrade(student.id, selectedActivity.id, {
                    type: 'NUMERIC',
                    score: Math.round(score * 100) / 100,
                    maxScore: selectedActivity.config?.numericConfig?.maxScore || 10,
                  });
                }
                setIsGradingMenuOpen(false);
              }}
              className="space-y-2"
            >
              <input
                type="text"
                inputMode="decimal"
                value={numericInput}
                onChange={e => setNumericInput(e.target.value)}
                placeholder="0 - 10"
                autoFocus
                className="w-full text-center font-bold text-sm py-1.5 bg-slate-50 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
              />
              <button
                type="submit"
                className="w-full py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-lg shadow-xs transition cursor-pointer"
              >
                Desar Nota
              </button>
            </form>
          )}

          {selectedActivity.evaluationType === 'CALCULATED' && (
            <div className="text-[11px] text-slate-500 p-1 text-center">
              Aquesta activitat es calcula automàticament per fórmula.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
