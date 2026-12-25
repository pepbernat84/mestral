/**
 * src/components/grading/QuickGradeForm.tsx
 *
 * Posar una nota des del plànol de l'aula (a un alumne) o des d'un equip (a tots els
 * membres): els nivells de l'activitat o un camp per escriure el número, i NP / Exempt.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: cada una d'aquestes finestretes tenia el seu formulari,
 * sense comprovar res (s'hi podia desar un 85 sobre 10), sense NP ni Exempt, i amb els
 * nivells AE-AN-AS-NA encara que la classe en tingués uns altres. Ara el número es llegeix
 * igual que a la graella (parse-grade-input.ts).
 */

import React, { useState } from 'react';
import type { Activity, GradeValue, QualitativeLevelOption } from '../../types/models';
import { parseGradeInput } from '../../services/grades/parse-grade-input';
import { GradeMark, gradeMark, markLabel, markValue } from '../../services/grades/grade-marks';
import { numberText } from '../../services/calculations/parse-number';

interface QuickGradeFormProps {
  activity: Activity;
  levels: QualitativeLevelOption[];
  /** La nota que ja hi ha (per marcar-la i per poder-la esborrar). */
  value?: GradeValue | null;
  /** De qui és la nota, per a qui no veu la pantalla. */
  who: string;
  onSave: (value: GradeValue | null) => void;
  /** Sense: no es pot deixar en blanc (equips). */
  canClear?: boolean;
  busy?: boolean;
}

export const QuickGradeForm: React.FC<QuickGradeFormProps> = ({ activity, levels, value, who, onSave, canClear = false, busy = false }) => {
  const mark = gradeMark(value);
  const maxScore = activity.config?.numericConfig?.maxScore || 10;
  const [text, setText] = useState(mark ? (mark === 'NP' ? 'NP' : 'EX') : value?.type === 'NUMERIC' ? numberText(value.score) : '');
  const [error, setError] = useState<string | null>(null);
  const hasValue = value !== null && value !== undefined;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const typed = parseGradeInput(text, maxScore);
    if (typed.kind === 'INVALID') { setError(typed.message); return; }
    if (typed.kind === 'EMPTY') {
      if (canClear && hasValue) onSave(null);
      else setError('Escriu una nota.');
      return;
    }
    onSave(typed.value);
  };

  const marks = (
    <div className="flex gap-1">
      {(['NP', 'EXEMPT'] as GradeMark[]).map(m => (
        <button
          key={m}
          type="button"
          disabled={busy}
          aria-pressed={mark === m}
          onClick={() => onSave(markValue(m))}
          className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition ${mark === m ? 'bg-slate-700 text-white border-slate-700' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
        >
          {markLabel(m)}
        </button>
      ))}
    </div>
  );
  const clear = canClear && hasValue && (
    <button type="button" disabled={busy} onClick={() => onSave(null)} className="w-full py-1 text-xs text-slate-500 hover:text-rose-600 transition text-center">
      Esborrar la nota
    </button>
  );

  if (activity.evaluationType === 'QUALITATIVE') {
    return (
      <div className="space-y-1.5" role="group" aria-label={`Nivell de ${who}`}>
        <div className="grid grid-cols-2 gap-1">
          {levels.map(lvl => {
            const on = !mark && value?.type === 'QUALITATIVE' && value.level === lvl.code;
            return (
              <button
                key={lvl.code}
                type="button"
                disabled={busy}
                aria-pressed={on}
                title={lvl.label}
                onClick={() => onSave({ type: 'QUALITATIVE', level: lvl.code, label: lvl.label })}
                className={`py-1.5 px-2 rounded-lg font-bold text-xs border transition active:scale-95 touch-manipulation ${lvl.color} ${on ? 'ring-2 ring-sky-500' : ''}`}
              >
                {lvl.shortLabel || lvl.code}
              </button>
            );
          })}
        </div>
        {marks}
        {clear}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-1.5" noValidate>
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          inputMode="decimal"
          autoFocus
          value={text}
          onChange={e => { setText(e.target.value); setError(null); }}
          aria-label={`Nota de ${who}, de 0 a ${numberText(maxScore)}`}
          aria-invalid={error ? true : undefined}
          placeholder={`0 – ${numberText(maxScore)}`}
          className={`flex-1 min-w-0 text-center font-bold text-sm py-1.5 border rounded-lg outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 ${error ? 'bg-rose-50 border-rose-500 text-rose-900' : 'bg-slate-50 border-slate-300'}`}
        />
        <button type="submit" disabled={busy} className="btn btn-primary btn-sm">Desar</button>
      </div>
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      {marks}
      {clear}
    </form>
  );
};
