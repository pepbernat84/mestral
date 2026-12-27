/**
 * src/components/grading/final-grade/AdjustGradeSection.tsx
 *
 * Ajustar la nota final d'una àrea: es tria el nivell (o l'enter, si la classe no fa servir
 * nivells), s'hi posa el motiu si es vol, i es desa. El càlcul continua a la vista i sempre
 * s'hi pot tornar. Vegeu services/grades/adjusted-grades.ts.
 */

import React, { useState } from 'react';
import type { AdjustedGrade, QualitativeLevelOption } from '../../../types/models';
import type { Adjustment, FinalScore } from '../../../services/calculations/group-scoring';
import { Term, TERM_LABEL } from '../../../services/calculations/term-area';
import { formatDateCa, formatNota } from '../../../services/calculations/format';
import { levelsByThreshold } from '../../../services/calculations/grade-normalization';
import { roundTo } from '../../../services/calculations/round';
import { scoreForLevel } from '../../../services/grades/adjusted-grades';
import { AlertTriangle, PenLine } from '../../icons/Icons';
import { NumberField } from '../../common/NumberField';

interface AdjustGradeSectionProps {
  term: Term;
  /** Nivells de la classe; null si fa servir notes numèriques. */
  levels: QualitativeLevelOption[] | null;
  /** Nivell i color d'una nota amb els llindars de la classe. */
  tone: (score: number) => FinalScore;
  /** El que dona el càlcul ara. */
  calculated: number | null;
  adjustment: Adjustment | null;
  userEmail?: string;
  /** Hi ha un ajust a mig fer (o ja no). */
  onEditing: (editing: boolean) => void;
  /** Desa la nota decidida (`null`: torna a la calculada). */
  onSave: (adjusted: AdjustedGrade | null) => Promise<boolean>;
}

export const AdjustGradeSection: React.FC<AdjustGradeSectionProps> = ({ term, levels, tone, calculated, adjustment, userEmail, onEditing, onSave }) => {
  const adjusted = adjustment?.adjusted ?? null;
  const calc = calculated === null ? null : roundTo(calculated, 2);
  /** La nota que s'està triant (null: encara no se'n canvia cap). */
  const [draft, setDraftValue] = useState<number | null>(null);
  const setDraft = (score: number | null) => { setDraftValue(score); onEditing(score !== null); };
  const [reason, setReason] = useState(adjusted?.reason ?? '');
  const [saving, setSaving] = useState(false);

  const shown = draft ?? adjusted?.score ?? calc;
  const inWords = (score: number | null | undefined) => (typeof score === 'number' ? `${formatNota(score, 2)}${tone(score).levelCode ? ` (${tone(score).levelCode})` : ''}` : null);
  const choices = levels
    ? levelsByThreshold(levels).map(l => ({ label: l.code, title: l.label, color: l.color, score: scoreForLevel(levels, l.code, calc), on: shown !== null && tone(shown).levelCode === l.code }))
    // Sense nivells: l'enter que aniria al GestIB i els dels costats
    : calc === null ? [] : [-1, 0, 1].map(d => roundTo(calc, 0) + d).filter(n => n >= 0 && n <= 10)
      .map(n => ({ label: String(n), title: `Un ${n}`, color: '', score: roundTo(calc, 0) === n ? calc : n, on: shown !== null && roundTo(shown, 0) === n }));

  const isCalculated = draft !== null && calc !== null && roundTo(draft, 2) === calc;
  const isSame = draft !== null && adjusted !== null && !adjustment!.outdated && roundTo(draft, 2) === roundTo(adjusted.score, 2) && reason.trim() === (adjusted.reason ?? '');

  const save = async (adjusted: AdjustedGrade | null) => {
    setSaving(true);
    if (await onSave(adjusted)) return; // (es tanca)
    setSaving(false);
  };
  const decide = (score: number, why: string): AdjustedGrade => ({
    score: roundTo(score, 2),
    calculated: calc,
    ...(why.trim() ? { reason: why.trim() } : {}),
    at: new Date().toISOString(),
    ...(userEmail ? { by: userEmail } : {}),
  });

  return (
    <section className="space-y-3" data-testid="adjust-grade">
      {adjusted && (
        <div data-testid="adjusted-info" className={`rounded-xl border p-3 text-sm space-y-2 ${adjustment!.outdated ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-sky-50 border-sky-200 text-slate-800'}`}>
          <p className="flex items-start gap-2">
            {adjustment!.outdated
              ? <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
              : <PenLine className="w-4 h-4 mt-0.5 shrink-0 text-sky-700" aria-hidden="true" />}
            <span>
              <strong>Nota ajustada</strong> el {formatDateCa(adjusted.at)}{adjusted.by && adjusted.by !== userEmail ? ` per ${adjusted.by}` : ''}{adjusted.reason ? <>: «{adjusted.reason}»</> : ''}.{' '}
              {adjustment!.outdated
                ? <>El càlcul ha canviat: aleshores {inWords(adjusted.calculated) ? `donava ${inWords(adjusted.calculated)}` : 'no en donava cap'} i ara {inWords(calc) ? `dona ${inWords(calc)}` : 'no en dona cap'}.</>
                : <>El càlcul {inWords(calc) ? `dona ${inWords(calc)}` : 'no en dona cap'}.</>}
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            {adjustment!.outdated && (
              <button type="button" disabled={saving} onClick={() => void save({ ...adjusted, calculated: calc })} className="btn btn-primary btn-sm">Deixar-hi {inWords(adjusted.score)}</button>
            )}
            <button type="button" disabled={saving} onClick={() => void save(null)} className="btn btn-secondary btn-sm">Tornar al càlcul</button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-slate-800 mr-1">{adjusted ? 'Canviar l\'ajust' : 'Ajustar la nota'}</h3>
        {choices.map(c => (
          <button key={c.label} type="button" title={c.title} aria-pressed={c.on} onClick={() => setDraft(c.score)}
            className={`min-w-11 h-9 px-2.5 rounded-lg border text-sm font-bold tabular-nums transition ${c.color || 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'} ${c.on ? 'ring-2 ring-sky-600 ring-offset-1' : ''}`}>
            {c.label}
          </button>
        ))}
        {draft === null && (
          <button type="button" onClick={() => setDraft(shown ?? 5)} className="btn btn-ghost btn-sm">{choices.length > 0 ? 'Una altra…' : 'Posar-la a mà'}</button>
        )}
      </div>

      {draft !== null && (
        <form onSubmit={e => { e.preventDefault(); void save(isCalculated ? null : decide(draft, reason)); }} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 font-medium text-slate-800">
              Nota final
              <NumberField value={draft} onChange={setDraft} min={0} max={10} step={0.1} aria-label="Nota final ajustada" className="w-20 h-9 px-2 rounded-lg border border-slate-300 bg-white text-center font-bold tabular-nums" />
            </label>
            {tone(draft).levelCode && <span className={`px-2 py-0.5 rounded-lg border text-sm font-bold ${tone(draft).color}`}>{tone(draft).levelCode}</span>}
            {isCalculated && <span className="text-xs text-slate-600">És la que surt del càlcul.</span>}
          </div>
          <label className="block">
            <span className="block font-medium text-slate-800 mb-1">Per què <span className="font-normal text-slate-600">(opcional; no surt al butlletí)</span></span>
            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} maxLength={500} placeholder="Ex.: molta millora al final del trimestre" aria-label="Per què s'ajusta"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-sm" />
          </label>
          <p className={`text-xs ${term === 'ALL' ? 'text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5' : 'text-slate-600'}`}>
            {term === 'ALL'
              ? 'Estàs mirant tot el curs: això ajusta la nota de l\'avaluació final, no la de cap trimestre.'
              : `Ajusta només la nota del ${TERM_LABEL[term]}. Va a «Per àrea», al butlletí i al GestIB.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving || isSame || (isCalculated && !adjusted)} className="btn btn-primary btn-sm">{isCalculated && adjusted ? 'Tornar al càlcul' : 'Desar la nota'}</button>
            <button type="button" onClick={() => { setDraft(null); setReason(adjusted?.reason ?? ''); }} className="btn btn-ghost btn-sm">Cancel·lar</button>
          </div>
        </form>
      )}
    </section>
  );
};
