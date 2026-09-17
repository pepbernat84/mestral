/**
 * src/components/grading/cells/NumericCell.tsx
 * Numeric score cell editor with Excel-grade keyboard navigation, tabular nums, and instant save feedback
 */

import React, { useState, useEffect, useRef } from 'react';
import { NumericGradeValue } from '../../../types/models';
import { Check } from '../../icons/Icons';

interface NumericCellProps {
  gradeValue: NumericGradeValue | null;
  maxScore?: number;
  studentName: string;
  activityTitle: string;
  onSave: (val: NumericGradeValue | null) => void;
  isSaving?: boolean;
  isEditing?: boolean;
  onStartEdit?: () => void;
  onCloseEdit?: () => void;
  onNavigate?: (direction: 'up' | 'down' | 'left' | 'right') => void;
}

export const NumericCell: React.FC<NumericCellProps> = ({
  gradeValue,
  maxScore = 10,
  studentName,
  activityTitle,
  onSave,
  isSaving = false,
  isEditing: controlledIsEditing,
  onStartEdit,
  onCloseEdit,
  onNavigate,
}) => {
  const [localIsEditing, setLocalIsEditing] = useState(false);
  const isEditing = controlledIsEditing !== undefined ? controlledIsEditing : localIsEditing;

  const [inputValue, setInputValue] = useState<string>(
    gradeValue?.score !== undefined ? String(gradeValue.score) : ''
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const committedRef = useRef(false);

  useEffect(() => {
    setInputValue(gradeValue?.score !== undefined ? String(gradeValue.score) : '');
  }, [gradeValue]);

  useEffect(() => {
    if (isEditing) {
      setInputValue(gradeValue?.score !== undefined ? String(gradeValue.score) : '');
      const timer = setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      }, 20);
      return () => clearTimeout(timer);
    }
  }, [isEditing, gradeValue]);

  const commitValue = () => {
    committedRef.current = true;
    const trimmed = inputValue.trim();
    if (trimmed === '') {
      if (gradeValue !== null) {
        onSave(null);
      }
      return;
    }

    // Support comma or dot as decimal separator
    const parsed = parseFloat(trimmed.replace(',', '.'));
    if (isNaN(parsed) || parsed < 0 || parsed > maxScore) {
      // Invalid, reset to original score
      setInputValue(gradeValue?.score !== undefined ? String(gradeValue.score) : '');
      return;
    }

    const newScore = Math.round(parsed * 100) / 100;
    if (gradeValue?.score !== newScore) {
      onSave({
        type: 'NUMERIC',
        score: newScore,
        maxScore,
      });
    }
  };

  const handleBlur = () => {
    if (committedRef.current) {
      committedRef.current = false;
      return;
    }
    commitValue();
    setLocalIsEditing(false);
    onCloseEdit?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitValue();
      setLocalIsEditing(false);
      onCloseEdit?.();
      if (e.shiftKey) {
        onNavigate?.('up');
      } else {
        onNavigate?.('down');
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      commitValue();
      setLocalIsEditing(false);
      onCloseEdit?.();
      onNavigate?.('down');
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      commitValue();
      setLocalIsEditing(false);
      onCloseEdit?.();
      onNavigate?.('up');
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      commitValue();
      setLocalIsEditing(false);
      onCloseEdit?.();
      if (e.shiftKey) {
        onNavigate?.('left');
      } else {
        onNavigate?.('right');
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      committedRef.current = true;
      setInputValue(gradeValue?.score !== undefined ? String(gradeValue.score) : '');
      setLocalIsEditing(false);
      onCloseEdit?.();
      return;
    }
  };

  if (isEditing) {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        enterKeyHint="next"
        value={inputValue}
        onChange={e => setInputValue(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        aria-label={`Nota numèrica per a ${studentName} a l'activitat ${activityTitle}`}
        title={`Nota numèrica per a ${studentName} a l'activitat ${activityTitle} (Enter = Següent alumne, Fletxes = Moure's)`}
        className="w-full h-full text-center text-sm font-extrabold font-mono tabular-nums bg-sky-50 text-sky-950 border-2 border-sky-500 ring-2 ring-sky-500/30 rounded-lg outline-none p-0 touch-manipulation shadow-xs"
      />
    );
  }

  const score = gradeValue?.score;
  const isPassing = score !== undefined && score >= maxScore / 2;

  return (
    <div
      onClick={() => {
        if (onStartEdit) {
          onStartEdit();
        } else {
          setLocalIsEditing(true);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`Editar nota per a ${studentName} a l'activitat ${activityTitle}`}
      title={`Editar nota per a ${studentName} a l'activitat ${activityTitle} (Fes clic o prem Enter)`}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (onStartEdit) {
            onStartEdit();
          } else {
            setLocalIsEditing(true);
          }
        }
      }}
      className={`relative w-full h-full flex items-center justify-center cursor-pointer transition-all duration-200 group touch-manipulation select-none rounded-lg ${
        isSaving
          ? 'bg-emerald-50/90 ring-2 ring-emerald-400/80 shadow-2xs'
          : 'hover:bg-slate-100/80'
      }`}
    >
      {score !== undefined ? (
        <span
          className={`font-mono font-bold text-sm tabular-nums tracking-tight ${
            isPassing ? 'text-slate-800' : 'text-rose-600 font-black'
          }`}
        >
          {score.toLocaleString('ca-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
        </span>
      ) : (
        <span className="text-slate-400 text-xs group-hover:text-slate-500 font-mono">-</span>
      )}

      {/* Save indicator feedback (Item 5) */}
      {isSaving && (
        <span
          className="absolute top-0.5 right-0.5 flex items-center justify-center w-3.5 h-3.5 bg-emerald-500 text-white rounded-full shadow-2xs animate-in zoom-in-75 duration-150"
          title="Desat a la base de dades"
        >
          <Check size={9} className="stroke-[3]" />
        </span>
      )}
    </div>
  );
};
