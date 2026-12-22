/**
 * src/components/grading/GradeCell.tsx
 *
 * Una cel·la de nota de la graella (numèrica, qualitativa, rúbrica o calculada).
 *
 * PER QUÈ ÉS UN COMPONENT A PART (i memoritzat): abans la graella pintava
 * totes les cel·les cada vegada que canviava qualsevol cosa (desplaçar-se,
 * passar el ratolí, posar una nota a una altra casella). En una classe de
 * 28 alumnes × 80 activitats són unes 2.000 cel·les per pintada i la pàgina
 * anava a batzegades. Ara una cel·la només es torna a pintar si canvia la seva
 * nota o el seu estat (editant, desant, sota el ratolí).
 *
 * Perquè el memo funcioni, les accions arriben en un objecte estable
 * (`GradeCellActions`, sempre el mateix) i la resta de propietats són valors
 * que només canvien quan canvia la cel·la.
 */

import { Paperclip } from '../icons/Icons';
import { GradeIcon, useGradeIcons } from './GradeIcon';
import { describeIcons } from '../../services/grades/grade-icons';
import React, { useEffect, useRef } from 'react';
import { Activity, GradeValue, QualitativeLevelOption, Student } from '../../types/models';
import { NumericCell } from './cells/NumericCell';
import { QualitativeCell } from './cells/QualitativeCell';
import { formatNota } from '../../services/calculations/format';
import { gradeMark, markHint, markLabel } from '../../services/grades/grade-marks';
import { scoreToQualitativeLevel } from '../../services/calculations/grade-normalization';

export interface GradeCellActions {
  save: (studentId: string, activityId: string, value: GradeValue | null) => void;
  startEdit: (studentIndex: number, activityId: string) => void;
  /** Tanca l'edició només si és aquesta cel·la la que s'edita. */
  closeEdit: (studentIndex: number, activityId: string) => void;
  navigate: (studentIndex: number, activityId: string, direction: GridDirection) => boolean;
  invalid: (message: string) => void;
  openRubric: (student: Student, activity: Activity) => void;
  /** Obre «Qui la fa» (activitats només per a alguns alumnes). */
  openAssign: (activity: Activity) => void;
  /** S'ha intentat editar una columna bloquejada. */
  lockedHint: (activity: Activity) => void;
  /** Obre l'observació de la nota (numèriques i qualitatives). */
  openNote: (student: Student, activity: Activity) => void;
  /** Icones de tota la columna. */
  openIcons: (activity: Activity) => void;
  hover: (studentId: string, activityId: string) => void;
  leaveColumn: () => void;
}

/*
 * La fila i la columna de la cel·la que s'edita es ressalten amb CSS des de la
 * graella (GradingGrid, `activeStyleRef`), no amb una propietat de cada cel·la:
 * abans, a cada Enter es tornaven a pintar la fila d'abans, la nova i la
 * columna sencera (~190 cel·les en una classe de 28×80) en lloc de 2.
 */

/**
 * Cap on es mou el focus: fletxes, Inici/Fi (primera/última columna de la fila)
 * i Ctrl+Inici/Ctrl+Fi (primer/últim alumne de la columna), com en un full de càlcul.
 */
export type GridDirection = 'up' | 'down' | 'left' | 'right' | 'home' | 'end' | 'top' | 'bottom';

/** Inici/Fi des de qualsevol cel·la que no estigui escrivint (al quadre de text mouen el cursor). */
function jumpDirection(e: React.KeyboardEvent): GridDirection | null {
  const tag = (e.target as HTMLElement).tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return null;
  if (e.altKey || e.metaKey) return null;
  if (e.key === 'Home') return e.ctrlKey ? 'top' : 'home';
  if (e.key === 'End') return e.ctrlKey ? 'bottom' : 'end';
  return null;
}

/**
 * Cel·la de rúbrica: un botó que obre la rúbrica (Enter o Espai) i que es mou
 * amb les fletxes com la resta. Abans les fletxes no hi feien res i, en arribar-hi
 * des d'una altra columna, el focus es perdia.
 */
const RubricCellButton: React.FC<{
  isEditing: boolean;
  onOpen: () => void;
  onNavigate: (d: GridDirection) => boolean;
  label: string;
  children: React.ReactNode;
}> = ({ isEditing, onOpen, onNavigate, label, children }) => {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (isEditing && ref.current && document.activeElement !== ref.current) ref.current.focus();
  }, [isEditing]);
  const ARROWS: Record<string, GridDirection> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      onClick={onOpen}
      onKeyDown={e => {
        const d = ARROWS[e.key];
        if (!d || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        onNavigate(d);
      }}
      className="w-full h-full flex items-center justify-center p-1 hover:bg-sky-50 transition rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
    >
      {children}
    </button>
  );
};

/** Icones de la cel·la, a dalt a l'esquerra (fins a tres). */
const CellIcons: React.FC<{ icons: string; files: number; studentName: string; onOpen: () => void }> = ({ icons, files, studentName, onOpen }) => {
  const set = useGradeIcons();
  const codes = icons ? icons.split(',') : [];
  const shown = files > 0 ? 2 : 3; // el clip ocupa un lloc
  const text = [describeIcons(codes, set), files > 0 && (files === 1 ? '1 adjunt' : `${files} adjunts`)].filter(Boolean).join(', ');
  return (
    <button
      type="button"
      tabIndex={-1}
      onClick={e => { e.stopPropagation(); onOpen(); }}
      aria-label={`Icones de ${studentName}: ${text}`}
      title={text}
      data-testid="cell-icons"
      className="absolute top-0.5 left-0.5 z-10 flex items-center gap-px"
    >
      {codes.slice(0, codes.length > shown ? shown - 1 : shown).map(c => <GradeIcon key={c} code={c} size={15} />)}
      {codes.length > shown && <span className="text-[10px] font-bold text-slate-700 leading-none pl-px">+{codes.length - shown + 1}</span>}
      {files > 0 && <Paperclip size={13} className="text-slate-600" data-testid="cell-clip" />}
    </button>
  );
};

interface GradeCellProps {
  student: Student;
  studentName: string;
  studentIndex: number;
  activity: Activity;
  value: GradeValue | null | undefined;
  /** Observació de la nota (qualsevol tipus; a les rúbriques es posa des de la rúbrica). */
  feedback?: string;
  /** Icones de la cel·la, separades per comes (text i no llista, per la memorització). */
  icons?: string;
  /** Quants adjunts té la nota. */
  files?: number;
  /** Columnes calculades: resultat de la fórmula. */
  calcScore?: number | null;
  calcTitle?: string;
  /** Columnes que la fórmula fa servir i no tenen nota (vegeu GroupScorer). */
  calcMissing?: string; // (text i no llista: la cel·la està memoritzada i una llista nova a cada pintada la tornaria a pintar)
  isSaving: boolean;
  isEditing: boolean;
  /** Classe de color de la columna (column-colors.ts), si en té. */
  colorClass?: string;
  allowedLevels: QualitativeLevelOption[];
  /** Nivells del grup per al xip de les columnes calculades (null: grup numèric). */
  calcLevels: QualitativeLevelOption[] | null;
  actions: GradeCellActions;
  /** L'alumne no fa aquesta activitat: casella tancada. */
  notAssigned?: boolean;
  /** Columna bloquejada: la nota es veu però no es pot canviar. */
  locked?: boolean;
}

const GradeCellImpl: React.FC<GradeCellProps> = ({
  student,
  studentName,
  studentIndex,
  activity,
  value,
  feedback,
  icons,
  files = 0,
  calcScore,
  calcTitle,
  calcMissing,
  isSaving,
  isEditing,
  colorClass,
  allowedLevels,
  calcLevels,
  actions,
  notAssigned,
  locked,
}) => {
  const isCalculated = activity.evaluationType === 'CALCULATED';
  if (notAssigned) {
    return (
      <td
        data-col={activity.id}
        data-testid="cell-not-assigned"
        onMouseEnter={() => actions.hover(student.id, activity.id)}
        onMouseLeave={actions.leaveColumn}
        className="p-1 border-r border-slate-100 h-11 text-center bg-slate-50 bg-[repeating-linear-gradient(135deg,transparent,transparent_6px,rgb(var(--border-slate-200)/0.7)_6px,rgb(var(--border-slate-200)/0.7)_7px)]"
      >
        <RubricCellButton
          isEditing={isEditing}
          label={`${studentName} no fa l'activitat ${activity.title}. Tocar per canviar qui la fa`}
          onOpen={() => actions.openAssign(activity)}
          onNavigate={direction => actions.navigate(studentIndex, activity.id, direction)}
        >
          <span className="text-xs text-slate-400" aria-hidden="true">No la fa</span>
        </RubricCellButton>
      </td>
    );
  }
  const mark = gradeMark(value);
  const notable = activity.evaluationType === 'NUMERIC' || activity.evaluationType === 'QUALITATIVE';

  return (
    <td
      data-col={activity.id}
      onKeyDown={e => {
        // Maj+F2, com els comentaris del full de càlcul: observació de la nota
        if (notable && e.key === 'F2' && e.shiftKey) {
          e.preventDefault();
          actions.openNote(student, activity);
          return;
        }
        const d = jumpDirection(e);
        if (!d) return;
        e.preventDefault();
        actions.navigate(studentIndex, activity.id, d);
      }}
      onMouseEnter={() => actions.hover(student.id, activity.id)}
      onMouseLeave={actions.leaveColumn}
      className={`p-1 border-r border-slate-100 h-11 text-center relative transition-all duration-150 ${
        isSaving
          ? 'bg-emerald-50/80 ring-2 ring-emerald-400/70 z-10'
          : isEditing
          ? 'bg-sky-100/80 ring-2 ring-sky-500/50 z-10'
          : locked
          ? 'bg-slate-100/70'
          : colorClass
          ? colorClass
          : isCalculated
          ? 'bg-cyan-50/20'
          : ''
      }`}
    >
      {locked && (activity.evaluationType === 'NUMERIC' || activity.evaluationType === 'QUALITATIVE') && (
        <RubricCellButton
          isEditing={isEditing}
          label={`${studentName}, ${activity.title}: ${mark ? markLabel(mark) : value?.type === 'NUMERIC' ? formatNota(value.score, 2) : value?.type === 'QUALITATIVE' ? String(value.level) : 'sense nota'}. Columna bloquejada`}
          onOpen={() => actions.lockedHint(activity)}
          onNavigate={direction => actions.navigate(studentIndex, activity.id, direction)}
        >
          {mark ? (
            <span className={`px-1.5 py-0.5 rounded text-xs font-bold border ${mark === 'NP' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-600 border-slate-300'}`}>{markLabel(mark)}</span>
          ) : value?.type === 'NUMERIC' ? (
            <span className={`text-sm font-bold tabular-nums ${value.score / (activity.config?.numericConfig?.maxScore || 10) < 0.5 ? 'text-rose-700' : 'text-slate-800'}`}>{formatNota(value.score, 2)}</span>
          ) : value?.type === 'QUALITATIVE' ? (
            <span className={`px-2 py-0.5 rounded text-xs font-bold border ${allowedLevels.find(l => l.code === value.level)?.color ?? 'bg-slate-100 border-slate-300'}`}>{allowedLevels.find(l => l.code === value.level)?.shortLabel || String(value.level)}</span>
          ) : (
            <span className="text-slate-400">-</span>
          )}
        </RubricCellButton>
      )}

      {!locked && activity.evaluationType === 'NUMERIC' && (
        <NumericCell
          studentName={studentName}
          activityTitle={activity.title}
          gradeValue={value?.type === 'NUMERIC' && !mark ? value : null}
          mark={mark}
          maxScore={activity.config?.numericConfig?.maxScore || 10}
          onSave={newVal => actions.save(student.id, activity.id, newVal)}
          isSaving={isSaving}
          isEditing={isEditing}
          onStartEdit={() => actions.startEdit(studentIndex, activity.id)}
          onCloseEdit={() => actions.closeEdit(studentIndex, activity.id)}
          onNavigate={direction => actions.navigate(studentIndex, activity.id, direction)}
          onInvalid={actions.invalid}
        />
      )}

      {!locked && activity.evaluationType === 'QUALITATIVE' && (
        <QualitativeCell
          studentName={studentName}
          activityTitle={activity.title}
          gradeValue={value?.type === 'QUALITATIVE' && !mark ? value : null}
          mark={mark}
          allowedLevels={allowedLevels}
          onSave={newVal => actions.save(student.id, activity.id, newVal)}
          isSaving={isSaving}
          isFocused={isEditing}
          onNavigate={direction => actions.navigate(studentIndex, activity.id, direction)}
        />
      )}

      {activity.evaluationType === 'RUBRIC' && (
        <RubricCellButton
          isEditing={isEditing}
          label={`${studentName}, ${activity.title} (rúbrica): ${mark ? markLabel(mark) : value?.type === 'RUBRIC' ? `${formatNota(value.maxTotalScore > 0 ? (value.totalScore / value.maxTotalScore) * 10 : value.percentage / 10, 2)} ${value.percentage}%` : 'sense nota'}`}
          onOpen={() => actions.openRubric(student, activity)}
          onNavigate={direction => actions.navigate(studentIndex, activity.id, direction)}
        >
          {mark ? (
            <span
              className={`px-1.5 py-0.5 rounded text-xs font-bold border ${mark === 'NP' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-600 border-slate-300'}`}
              title={markHint(mark)}
            >
              {markLabel(mark)}
            </span>
          ) : value?.type === 'RUBRIC' ? (
            <span
              className="inline-flex items-baseline gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-900 border border-sky-200 tabular-nums"
              title={`${formatNota(value.maxTotalScore > 0 ? (value.totalScore / value.maxTotalScore) * 10 : value.percentage / 10, 2)} sobre 10 · ${value.percentage} % · ${value.totalScore}/${value.maxTotalScore} punts`}
            >
              <span className={`text-sm font-bold ${(value.maxTotalScore > 0 ? value.totalScore / value.maxTotalScore : value.percentage / 100) < 0.5 ? 'text-rose-700' : ''}`}>
                {formatNota(value.maxTotalScore > 0 ? (value.totalScore / value.maxTotalScore) * 10 : value.percentage / 10, 2)}
              </span>
              <span className="text-[10px] font-semibold text-sky-700">{value.percentage}%</span>
              {feedback && (
                <svg
                  className="w-3 h-3 text-sky-600 self-center shrink-0"
                  viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                  role="img" aria-label={`Observació: ${feedback}`}
                >
                  <title>{`Observació: ${feedback}`}</title>
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              )}
            </span>
          ) : (
            <span className="text-slate-500 text-xs hover:text-sky-700 font-medium">
              + Rúbrica
            </span>
          )}
        </RubricCellButton>
      )}

      {isCalculated && (() => {
        const score = calcScore ?? null;
        let levelBadge: { code: string; color: string } | null = null;
        if (score !== null && calcLevels) {
          const lvl = scoreToQualitativeLevel(score, calcLevels);
          levelBadge = { code: lvl.code, color: lvl.color || 'bg-cyan-100 text-cyan-800 border-cyan-300' };
        }
        return (
          <div className="relative w-full h-full flex items-center justify-center p-1 cursor-help" title={calcTitle}>
            {calcMissing && (
              <span
                className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-400 text-amber-950 text-[10px] font-bold leading-[16px]"
                aria-label={`Falta la nota de ${calcMissing}`}
                title={`Falta la nota de ${calcMissing}: la nota combinada es calcula sense`}
                data-testid="calc-missing"
              >!</span>
            )}
            {score !== null ? (
              <div className="flex items-center gap-1.5 text-cyan-900 tabular-nums">
                <span className="font-semibold text-sm tabular-nums">
                  {formatNota(score, activity.config?.calculatedConfig?.decimalPlaces ?? 2)}
                </span>
                {levelBadge && (
                  <span className={`px-1 py-0.5 rounded text-xs font-bold border ${levelBadge.color}`}>
                    {levelBadge.code}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-slate-500 text-xs tabular-nums">-</span>
            )}
          </div>
        );
      })()}
      {(icons || files > 0) && <CellIcons icons={icons ?? ''} files={files} studentName={studentName} onOpen={() => { if (notable) actions.openNote(student, activity); else if (files > 0) actions.openRubric(student, activity); else actions.openIcons(activity); }} />}
      {notable && (feedback || isEditing) && (
        // Observació: una «i» en un cercle al costat de la nota si n'hi ha; si no, un llapis
        // només a la cel·la on s'és (amb el teclat, Maj+F2). Abans el llapis era a TOTES
        // les cel·les, amagat fins passar-hi el ratolí: ~2.000 icones i una regla :hover
        // que alentien la graella un 30-70 % (v1.47-v1.57).
        <button
          type="button"
          tabIndex={-1}
          onClick={e => { e.stopPropagation(); actions.openNote(student, activity); }}
          aria-label={feedback ? `Observació: ${feedback}` : `Afegir una observació o icones a ${studentName}`}
          title={feedback ? `Observació: ${feedback}\n(Maj+F2 per canviar-la)` : 'Observació i icones (Maj+F2)'}
          data-testid={feedback ? 'grade-note-flag' : undefined}
          className={feedback
            ? `absolute top-1/2 -translate-y-1/2 z-10 w-5 h-5 flex items-center justify-center rounded-full ${mark === 'EXEMPT' || value == null ? 'right-1' : 'left-[calc(50%+18px)]'}`
            : 'absolute top-0 right-0 z-10 w-4 h-4 flex items-start justify-end'}
        >
          {feedback ? (
            <span aria-hidden="true" className="w-4 h-4 rounded-full bg-amber-100 border border-amber-400 text-amber-800 text-[10px] font-bold leading-[14px] font-serif italic text-center hover:bg-amber-200">i</span>
          ) : (
            <svg aria-hidden="true" className="w-3 h-3 mt-0.5 mr-0.5 text-slate-400 hover:text-sky-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          )}
        </button>
      )}
    </td>
  );
};

export const GradeCell = React.memo(GradeCellImpl);
