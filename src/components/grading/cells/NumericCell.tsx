/**
 * src/components/grading/cells/NumericCell.tsx
 * Numeric score cell editor with Excel-grade keyboard navigation, tabular nums, and instant save feedback
 */

import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { GradeValue, NumericGradeValue } from '../../../types/models';
import { GradeMark, gradeMark, markHint, markLabel } from '../../../services/grades/grade-marks';
import { parseGradeInput } from '../../../services/grades/parse-grade-input';
import { numberText } from '../../../services/calculations/parse-number';
import { isPass } from '../../../services/calculations/round';
import { Check } from '../../icons/Icons';

interface NumericCellProps {
  gradeValue: NumericGradeValue | null;
  /** NP o Exempt (grade-marks.ts): es mostra en lloc de la nota. */
  mark?: GradeMark | null;
  maxScore?: number;
  studentName: string;
  activityTitle: string;
  onSave: (val: GradeValue | null) => void;
  isSaving?: boolean;
  isEditing?: boolean;
  onStartEdit?: () => void;
  onCloseEdit?: () => void;
  /** Retorna false si no hi ha cel·la de destí (el Tab natiu continua). */
  onNavigate?: (direction: 'up' | 'down' | 'left' | 'right') => boolean | void;
}

export const NumericCell: React.FC<NumericCellProps> = ({
  gradeValue,
  mark = null,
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

  const initialText = mark ? (mark === 'NP' ? 'NP' : 'EX') : numberText(gradeValue?.score);
  const [inputValue, setInputValue] = useState<string>(initialText);
  const inputRef = useRef<HTMLInputElement>(null);
  const cellRef = useRef<HTMLDivElement>(null);
  const committedRef = useRef(false);
  /** S'hi ha escrit res des que s'ha obert. */
  const typedRef = useRef(false);
  const [invalidMessage, setInvalidMessage] = useState<string | null>(null);

  // La nota ha canviat des de fora (el co-tutor, una altra pestanya): es posa al dia, menys
  // si s'hi està escrivint (abans esborrava el que ja s'havia teclejat)
  useEffect(() => {
    if (!typedRef.current) setInputValue(initialText);
  }, [initialText]);

  // El focus s'ha de donar de manera SÍNCRONA dins del mateix toc que obre
  // l'edició: iOS només mostra el teclat si el focus() arriba dins d'un gest
  // d'usuari. Amb un setTimeout (com abans), a l'iPhone apareixia la casella
  // però cap teclat, i semblava que la nota no es podia editar.
  useLayoutEffect(() => {
    typedRef.current = false;
    if (!isEditing) return;
    setInputValue(initialText);
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [isEditing]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Desa el valor. Retorna false si NO és vàlid: la cel·la es queda oberta,
   * marcada en vermell, i el focus no se'n va. Abans, «85» en lloc de «8,5»
   * es descartava en silenci i el cursor baixava a l'alumne següent: el docent
   * creia que havia posat la nota.
   */
  const commitValue = (): boolean => {
    committedRef.current = true;
    const typed = parseGradeInput(inputValue, maxScore);
    if (typed.kind === 'INVALID') {
      committedRef.current = false;
      setInvalidMessage(typed.message);
      inputRef.current?.focus();
      inputRef.current?.select();
      return false;
    }
    setInvalidMessage(null);
    if (typed.kind === 'EMPTY') {
      if (gradeValue !== null || mark) onSave(null);
      return true;
    }
    const newMark = gradeMark(typed.value);
    const same = newMark ? newMark === mark : !mark && typed.value.type === 'NUMERIC' && typed.value.score === gradeValue?.score;
    if (!same) onSave(typed.value);
    return true;
  };

  const handleBlur = () => {
    if (committedRef.current) {
      committedRef.current = false;
      return;
    }
    // En sortir amb el ratolí, un valor invàlid es descarta (torna a l'original).
    if (!commitValue()) {
      setInputValue(initialText);
      setInvalidMessage(null);
    }
    setLocalIsEditing(false);
    onCloseEdit?.();
  };

  /** Tanca l'edició i navega; si no hi ha destí, deixa passar l'esdeveniment natiu. */
  const commitAndMove = (e: React.KeyboardEvent, direction: 'up' | 'down' | 'left' | 'right', alwaysPrevent: boolean) => {
    if (!commitValue()) {
      e.preventDefault();
      return;
    }
    setLocalIsEditing(false);
    onCloseEdit?.();
    const moved = onNavigate?.(direction);
    if (alwaysPrevent || moved !== false) e.preventDefault();
    // Sense destí (última fila), el focus es queda a la cel·la en lloc de
    // perdre's al <body>: el docent pot continuar amb les fletxes.
    if (moved === false && alwaysPrevent) setTimeout(() => cellRef.current?.focus(), 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      commitAndMove(e, e.shiftKey ? 'up' : 'down', true);
      return;
    }
    if (e.key === 'ArrowDown') {
      commitAndMove(e, 'down', true);
      return;
    }
    if (e.key === 'ArrowUp') {
      commitAndMove(e, 'up', true);
      return;
    }
    if (e.key === 'Tab') {
      // Sense destí, el Tab natiu surt de la graella (abans quedava atrapat).
      commitAndMove(e, e.shiftKey ? 'left' : 'right', false);
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      committedRef.current = true;
      setInputValue(initialText);
      setLocalIsEditing(false);
      onCloseEdit?.();
      // El focus torna a la cel·la perquè es pugui seguir amb les fletxes.
      setTimeout(() => cellRef.current?.focus(), 0);
      return;
    }
  };

  if (isEditing) {
    // Mentre s'escriu: un valor que no pot ser una nota es marca (sense missatge encara)
    const looksWrong = !/^(n|np?|e|ex|ex[a-z]*)$/i.test(inputValue.trim()) && parseGradeInput(inputValue, maxScore).kind === 'INVALID';
    const errorId = `nota-error-${studentName}-${activityTitle}`.replace(/\s+/g, '-');
    return (
      <div className="relative w-full h-full">
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        enterKeyHint="next"
        value={inputValue}
        onChange={e => { typedRef.current = true; setInputValue(e.target.value); if (invalidMessage) setInvalidMessage(null); }}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        aria-label={`Nota numèrica per a ${studentName} a l'activitat ${activityTitle}`}
        aria-invalid={invalidMessage || looksWrong ? true : undefined}
        aria-describedby={invalidMessage ? errorId : undefined}
        title={invalidMessage ?? `Nota numèrica per a ${studentName} a l'activitat ${activityTitle} (NP = no presentat, EX = exempt · Enter = Següent alumne, Fletxes = Moure's)`}
        className={`w-full h-full text-center text-sm font-bold tabular-nums rounded-lg outline-none p-0 touch-manipulation shadow-xs border-2 ring-2 ${
          invalidMessage
            ? 'bg-rose-50 text-rose-900 border-rose-500 ring-rose-500/30'
            : looksWrong
            ? 'bg-amber-50 text-amber-950 border-amber-500 ring-amber-500/30'
            : 'bg-sky-50 text-sky-950 border-sky-500 ring-sky-500/30'
        }`}
      />
      {/* L'error, al costat de la casella (abans era un avís a l'altra punta de la pantalla) */}
      {invalidMessage && (
        <div
          id={errorId}
          role="alert"
          data-testid="grade-error"
          className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-50 w-max max-w-[15rem] px-2.5 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-medium leading-snug shadow-lg text-left whitespace-normal"
        >
          {invalidMessage}
        </div>
      )}
      </div>
    );
  }

  const score = gradeValue?.score;
  const isPassing = score !== undefined && isPass((score / maxScore) * 10);
  /** Una nota vella que passa del màxim (posada quan no es comprovava): compta com un 10. */
  const overMax = score !== undefined && score > maxScore;

  return (
    <div
      ref={cellRef}
      onClick={() => {
        if (onStartEdit) {
          onStartEdit();
        } else {
          setLocalIsEditing(true);
        }
      }}
      role="button"
      tabIndex={0}
      // La nota, dins el nom: un lector de pantalla la diu en passar per la casella
      aria-label={`${studentName}, ${activityTitle}: ${mark ? markLabel(mark) : score !== undefined ? `${score.toLocaleString('ca-ES', { maximumFractionDigits: 2 })}${maxScore !== 10 ? `/${maxScore.toLocaleString('ca-ES')}` : ''}` : 'sense nota'}`}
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
      {mark ? (
        <span
          className={`px-1.5 py-0.5 rounded text-xs font-bold border ${mark === 'NP' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-600 border-slate-300'}`}
          title={markHint(mark)}
        >
          {markLabel(mark)}
        </span>
      ) : score !== undefined ? (
        <span
          className={`font-bold text-sm tabular-nums tracking-tight ${
            overMax ? 'text-amber-800 underline decoration-dotted' : isPassing ? 'text-slate-800' : 'text-rose-600 font-bold'
          }`}
          title={overMax ? `Passa del màxim (${numberText(maxScore)}): compta com un 10. Corregeix-la.` : undefined}
        >
          {score.toLocaleString('ca-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
          {/* Si no és sobre 10, es diu: un 6 sobre 20 no és un 6 */}
          {maxScore !== 10 && (
            <span className="ml-0.5 text-[10px] font-semibold text-slate-500">/{maxScore.toLocaleString('ca-ES')}</span>
          )}
        </span>
      ) : (
        <span className="text-slate-500 text-xs group-hover:text-slate-500 tabular-nums">-</span>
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
