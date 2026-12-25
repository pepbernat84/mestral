/**
 * src/components/grading/mobile/ActivityRollView.tsx
 *
 * «Per activitat»: es tria una activitat i es posa la nota a tota la classe en
 * una llista vertical, amb botons grossos. Pensada per al mòbil (abans calia
 * anar alumne per alumne a la fitxa o fer servir una graella massa estreta),
 * però també serveix a l'ordinador.
 *
 *  - Numèrica: un camp per alumne; Enter (o «Següent» al teclat del mòbil) desa
 *    i passa al següent. Accepta NP i EX.
 *  - Qualitativa / Sí-No: un botó per nivell, i NP / Exempt. Tocar el nivell que
 *    ja té l'esborra.
 *  - Rúbrica: un botó que obre la rúbrica de l'alumne.
 *  - Qualsevol tipus: una observació curta de la nota («ha fet la prova amb més temps»).
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Activity, GradeValue, Group, QualitativeLevelOption, Student } from '../../../types/models';
import { useStudentNaming } from '../../common/StudentNaming';
import { formatNota } from '../../../services/calculations/format';
import { gradeMark, markLabel, markValue } from '../../../services/grades/grade-marks';
import { parseGradeInput } from '../../../services/grades/parse-grade-input';
import { numberText } from '../../../services/calculations/parse-number';
import { normalizeGradeScore } from '../../../services/calculations/grade-normalization';
import { Check, CheckSquare, Paperclip, PenLine } from '../../icons/Icons';
import { GradeIconCode } from '../../../services/grades/grade-icons';
import { GradeIconChip } from '../GradeIcon';
import { describePartial, studentsFor } from '../../../services/activities/activity-students';

interface ActivityRollViewProps {
  group: Group;
  students: Student[];
  /** Activitats que es poden avaluar a la vista (les del filtre, sense calculades ni assistència). */
  activities: Activity[];
  activityCode: (activityId: string) => string;
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined;
  onSaveGrade: (studentId: string, activityId: string, value: GradeValue | null) => void;
  onOpenRubric: (student: Student, activity: Activity) => void;
  levelsFor: (activity: Activity) => QualitativeLevelOption[];
  savingKeys: Set<string>;
  /** Observació de la nota (camp `feedback`). */
  noteOf: (studentId: string, activityId: string) => string | undefined;
  onEditNote: (student: Student, activity: Activity) => void;
  /** Icones de seguiment de la cel·la, i la finestra per posar-les a tota la classe. */
  iconsFor: (studentId: string, activityId: string) => GradeIconCode[];
  onOpenIcons: (activity: Activity) => void;
  /** Quants adjunts té la nota. */
  filesOf: (studentId: string, activityId: string) => number;
}

const storageKey = (groupId: string) => `mestral_activity_view_${groupId}`;

export const ActivityRollView: React.FC<ActivityRollViewProps> = ({
  group, students, activities, activityCode, resolveGradeValue, onSaveGrade, onOpenRubric, levelsFor, savingKeys, noteOf, onEditNote, iconsFor, onOpenIcons, filesOf,
}) => {
  const { display: nameOf } = useStudentNaming();
  const usable = useMemo(
    () => activities.filter(a => !a.isDeleted && a.evaluationType !== 'CALCULATED' && a.evaluationType !== 'ATTENDANCE'),
    [activities]
  );
  // L'activitat triada es recorda per classe; si no, la darrera (la més nova)
  const [activityId, setActivityId] = useState<string | null>(() => {
    try { return localStorage.getItem(storageKey(group.id)); } catch { return null; }
  });
  const activity = usable.find(a => a.id === activityId) ?? usable[usable.length - 1];
  useEffect(() => {
    if (!activity) return;
    try { localStorage.setItem(storageKey(group.id), activity.id); } catch { /* només aquesta sessió */ }
  }, [activity, group.id]);

  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  if (!activity) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
        No hi ha cap activitat per avaluar amb aquests filtres. Crea'n una o canvia el trimestre o l'àrea.
      </div>
    );
  }

  // Una recuperació: només els que la fan
  const allStudents = students;
  students = studentsFor(activity, allStudents);
  const partial = describePartial(activity, allStudents.map(s => s.id));
  const graded = students.filter(s => {
    const v = resolveGradeValue(s.id, activity.id);
    return v !== null && v !== undefined;
  }).length;
  const scores = students.map(s => normalizeGradeScore(resolveGradeValue(s.id, activity.id), activity)).filter((x): x is number => x !== null);
  const average = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;

  return (
    <div className="space-y-3 pb-24" data-testid="activity-roll" data-activity={activity.title}>
      {/* Activitat triada: fixa a dalt al mòbil */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-3 sm:p-4 space-y-2 sticky top-0 z-20 sm:static">
        <div className="flex gap-2">
        <label className="block flex-1 min-w-0">
          <span className="sr-only">Activitat</span>
          <select
            value={activity.id}
            onChange={e => setActivityId(e.target.value)}
            aria-label="Activitat que s'avalua"
            className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900"
          >
            {[...usable].reverse().map(a => (
              <option key={a.id} value={a.id}>{activityCode(a.id)} · {a.title}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => onOpenIcons(activity)} className="h-11 px-3 shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50">
          <CheckSquare size={16} /> Icones
        </button>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span><strong className="font-semibold text-slate-800 tabular-nums">{graded} de {students.length}</strong> amb nota{partial && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-violet-100 text-violet-900 text-xs font-semibold">{partial}</span>}</span>
          {average !== null && <span>Mitjana <strong className="font-semibold text-slate-800 tabular-nums">{formatNota(average, 2)}</strong></span>}
        </div>
        {activity.locked && (
          <p className="text-xs text-slate-700 bg-slate-100 rounded-lg px-2.5 py-1.5" data-testid="activity-roll-locked">
            Columna bloquejada: les notes es veuen però no es poden canviar (es desbloqueja al menú de la columna, a la graella).
          </p>
        )}
        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
          <div className="h-full bg-sky-500 transition-all" style={{ width: `${students.length ? (graded / students.length) * 100 : 0}%` }} />
        </div>
      </div>

      <ul className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
        {students.map((student, i) => {
          const value = resolveGradeValue(student.id, activity.id);
          const mark = gradeMark(value);
          const saving = savingKeys.has(`${student.id}_${activity.id}`);
          const note = noteOf(student.id, activity.id);
          return (
            <li key={student.id} className="p-3 space-y-2" data-testid="activity-roll-row">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-slate-900">
                  <span className="text-slate-500 font-normal tabular-nums mr-1.5">{i + 1}</span>{nameOf(student)}
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  {saving && <Check className="w-4 h-4 text-emerald-600" aria-label="Desat" />}
                  {activity.evaluationType !== 'RUBRIC' && (
                    <button
                      type="button"
                      onClick={() => onEditNote(student, activity)}
                      aria-label={note ? `Canviar l'observació de ${nameOf(student)}` : `Afegir una observació o icones a ${nameOf(student)}`}
                      title={note ? 'Canviar l\'observació' : 'Observació, icones i adjunts'}
                      className={`icon-btn ${note ? 'text-amber-700' : 'text-slate-500'}`}
                    >
                      <PenLine size={16} />
                    </button>
                  )}
                </span>
              </div>
              {note && (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-2 py-1" data-testid="activity-roll-note">
                  {note}
                </p>
              )}

              {(iconsFor(student.id, activity.id).length > 0 || filesOf(student.id, activity.id) > 0) && (
                <div className="flex flex-wrap gap-x-3 gap-y-1" data-testid="activity-roll-icons">
                  {iconsFor(student.id, activity.id).map(c => <GradeIconChip key={c} code={c} />)}
                  {filesOf(student.id, activity.id) > 0 && <span className="inline-flex items-center gap-1 text-xs text-slate-700"><Paperclip size={14} />{filesOf(student.id, activity.id) === 1 ? '1 adjunt' : `${filesOf(student.id, activity.id)} adjunts`}</span>}
                </div>
              )}

              {activity.evaluationType === 'NUMERIC' && (
                <NumericRow
                  key={activity.id}
                  value={value}
                  maxScore={activity.config?.numericConfig?.maxScore || 10}
                  label={`Nota de ${nameOf(student)}`}
                  inputRef={el => { inputs.current[i] = el; }}
                  onSave={v => onSaveGrade(student.id, activity.id, v)}
                  onNext={() => inputs.current[i + 1]?.focus()}
                  disabled={!!activity.locked}
                />
              )}

              {activity.evaluationType === 'QUALITATIVE' && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Nivell de ${nameOf(student)}`}>
                  {levelsFor(activity).map(lvl => {
                    const on = !mark && value?.type === 'QUALITATIVE' && value.level === lvl.code;
                    return (
                      <button
                        key={lvl.code}
                        type="button"
                        aria-pressed={on}
                        title={lvl.label}
                        onClick={() => onSaveGrade(student.id, activity.id, on ? null : { type: 'QUALITATIVE', level: lvl.code, label: lvl.label })}
                        disabled={!!activity.locked}
                        className={`min-w-[3.25rem] h-11 px-3 rounded-lg border text-sm font-semibold transition ${on ? `${lvl.color} ring-2 ring-sky-500/40` : 'bg-slate-50 border-slate-200 text-slate-700'}`}
                      >
                        {lvl.shortLabel || lvl.code}
                      </button>
                    );
                  })}
                  {!mark && value?.type === 'QUALITATIVE' && !levelsFor(activity).some(l => l.code === value.level) && (
                    <span className="h-11 px-3 inline-flex items-center rounded-lg border border-dashed border-slate-400 bg-slate-50 text-sm font-semibold text-slate-600" title="Aquesta categoria ja no és a l'escala de l'activitat">
                      {value.level}
                    </span>
                  )}
                  {(['NP', 'EXEMPT'] as const).map(m => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={mark === m}
                      onClick={() => onSaveGrade(student.id, activity.id, mark === m ? null : markValue(m))}
                      disabled={!!activity.locked}
                      className={`h-11 px-3 rounded-lg border text-xs font-semibold ${mark === m ? 'bg-slate-700 text-white border-slate-700' : 'bg-white border-slate-200 text-slate-600'}`}
                    >
                      {markLabel(m)}
                    </button>
                  ))}
                </div>
              )}

              {activity.evaluationType === 'RUBRIC' && (
                <button type="button" onClick={() => onOpenRubric(student, activity)} className="btn btn-secondary w-full justify-between">
                  <span>{mark ? markLabel(mark) : value?.type === 'RUBRIC' ? `${formatNota(value.maxTotalScore > 0 ? (value.totalScore / value.maxTotalScore) * 10 : value.percentage / 10, 2)} · ${Math.round(value.percentage)} %` : 'Avaluar amb la rúbrica'}</span>
                  <span className="text-sky-700 text-xs">{value ? 'Canviar' : 'Obrir'}</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/** Camp de nota numèrica d'una fila: desa en sortir o amb Enter (i passa al següent). */
const NumericRow: React.FC<{
  value: GradeValue | null | undefined;
  maxScore: number;
  label: string;
  inputRef: (el: HTMLInputElement | null) => void;
  onSave: (v: GradeValue | null) => void;
  onNext: () => void;
  disabled?: boolean;
}> = ({ value, maxScore, label, inputRef, onSave, onNext, disabled }) => {
  const mark = gradeMark(value);
  const initial = mark ? (mark === 'NP' ? 'NP' : 'EX') : value?.type === 'NUMERIC' ? numberText(value.score) : '';
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  /** S'hi està escrivint: un canvi que arribi del co-tutor no ho ha d'esborrar. */
  const typing = useRef(false);
  useEffect(() => { if (!typing.current) setText(initial); }, [initial]);

  const commit = (): boolean => {
    typing.current = false;
    if (text.trim() === initial) return true;
    const typed = parseGradeInput(text, maxScore);
    if (typed.kind === 'INVALID') { setError(typed.message); return false; }
    onSave(typed.kind === 'EMPTY' ? null : typed.value);
    setError(null);
    return true;
  };

  return (
    <div>
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          enterKeyHint="next"
          value={text}
          readOnly={disabled}
          onChange={e => { typing.current = true; setText(e.target.value); if (error) setError(null); }}
          onBlur={() => { if (!commit()) setText(initial); }}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (commit()) onNext(); } }}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          placeholder="—"
          className={`w-24 h-11 px-3 rounded-lg border text-lg font-semibold text-center tabular-nums ${error ? 'border-rose-500 bg-rose-50' : 'border-slate-300'}`}
        />
        <span className="text-xs text-slate-600">sobre {numberText(maxScore)} · NP o EX</span>
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-rose-700">{error}</p>}
    </div>
  );
};
