/**
 * src/components/observations/StudentObservations.tsx
 *
 * Peces del registre d'observacions (data, etiqueta, autor, text), compartides
 * per la fitxa de l'alumne i la vista «Diari d'aula».
 */

import React, { useState } from 'react';
import type { ObservationTag, Student, StudentObservation } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import {
  OBSERVATION_TAGS, OBSERVATION_TEXT_MAX, authorLabel, createObservation, observationTag,
  observationsOf, removeObservation, todayISO, upsertObservation,
} from '../../services/students/observations';
import { requestConfirm } from '../common/ConfirmDialog';
import { Edit, Plus, Trash2 } from '../icons/Icons';

export const formatObservationDate = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * Desa les observacions d'un alumne a partir de la versió de la base de dades
 * (no la de la pantalla): així no es trepitgen altres camps ni un canvi recent.
 */
export async function updateStudentObservations(
  studentId: string,
  change: (current: Student) => Partial<Student>
): Promise<void> {
  const current = await nativeDb.get<Student>('students', studentId);
  if (!current) throw new Error("No s'ha trobat l'alumne.");
  await nativeDb.put('students', { ...current, ...change(current), updatedAt: new Date().toISOString() });
}

export const TagChip: React.FC<{ tag: string | undefined; className?: string }> = ({ tag, className = '' }) => {
  const t = observationTag(tag);
  return <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-xs font-semibold ${t.color} ${className}`}>{t.label}</span>;
};

interface ComposerProps {
  initial?: Pick<StudentObservation, 'date' | 'tag' | 'text'>;
  onSave: (input: { date: string; tag: ObservationTag; text: string }) => Promise<void> | void;
  onCancel?: () => void;
  saveLabel?: string;
  /** Text de l'ajuda del quadre (p. ex. per a qui s'escriu). */
  placeholder?: string;
  /** Desactiva el botó (p. ex. sense cap alumne triat). */
  disabled?: boolean;
  autoFocus?: boolean;
}

/** Formulari d'una observació: data, etiqueta i text. Ctrl+Enter desa. */
export const ObservationComposer: React.FC<ComposerProps> = ({
  initial, onSave, onCancel, saveLabel = 'Desar', placeholder, disabled, autoFocus,
}) => {
  const [date, setDate] = useState(initial?.date ?? todayISO());
  const [tag, setTag] = useState<ObservationTag>(initial ? observationTag(initial.tag).code : 'OTHER');
  const [text, setText] = useState(initial?.text ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!text.trim() || !date || disabled || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSave({ date, tag, text: text.trim() });
      if (!initial) setText(''); // a punt per a la següent; la data i l'etiqueta es queden
    } catch (err: any) {
      setError(err?.message ?? "No s'ha pogut desar l'observació.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2" data-testid="observation-composer">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Etiqueta">
        {OBSERVATION_TAGS.map(t => (
          <button
            key={t.code}
            type="button"
            role="radio"
            aria-checked={tag === t.code}
            onClick={() => setTag(t.code)}
            className={`h-8 px-2.5 rounded-full border text-xs font-semibold transition ${tag === t.code ? `${t.color} ring-2 ring-sky-500/40` : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <textarea
        value={text}
        onChange={e => setText(e.target.value.slice(0, OBSERVATION_TEXT_MAX))}
        onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(); }}
        rows={3}
        autoFocus={autoFocus}
        aria-label="Text de l'observació"
        placeholder={placeholder ?? 'Què ha passat? (Ctrl+Retorn per desar)'}
        className="w-full text-sm p-2.5 rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none resize-y"
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs text-slate-600 flex items-center gap-1.5">
          Data
          <input
            type="date"
            required
            value={date}
            max={todayISO()}
            onChange={e => setDate(e.target.value)}
            className="h-9 px-2 rounded-lg border border-slate-200 text-sm"
          />
        </label>
        <div className="ml-auto flex gap-2">
          {onCancel && <button type="button" onClick={onCancel} className="btn btn-secondary btn-sm">Cancel·lar</button>}
          <button type="submit" disabled={!text.trim() || disabled || busy} className="btn btn-primary btn-sm">{saveLabel}</button>
        </div>
      </div>
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
    </form>
  );
};

interface ItemProps {
  observation: StudentObservation;
  me?: string;
  /** Nom de l'alumne (al diari de la classe, on es barregen). */
  studentName?: string;
  onSave: (obs: StudentObservation) => Promise<void>;
  onDelete: (obs: StudentObservation) => Promise<void>;
}

export const ObservationItem: React.FC<ItemProps> = ({ observation, me, studentName, onSave, onDelete }) => {
  const [editing, setEditing] = useState(false);
  const who = authorLabel(observation.author, me);
  if (editing) {
    return (
      <li className="p-3 rounded-xl border border-sky-200 bg-sky-50/40">
        <ObservationComposer
          initial={observation}
          autoFocus
          onCancel={() => setEditing(false)}
          onSave={async input => {
            await onSave({ ...observation, ...input, updatedAt: new Date().toISOString() });
            setEditing(false);
          }}
        />
      </li>
    );
  }
  return (
    <li className="group p-3 rounded-xl border border-slate-200 bg-white" data-testid="observation-item">
      <div className="flex items-center gap-2 flex-wrap text-xs text-slate-600">
        <time dateTime={observation.date} className="font-semibold text-slate-800 tabular-nums">{formatObservationDate(observation.date)}</time>
        <TagChip tag={observation.tag} />
        {studentName && <span className="font-semibold text-slate-900">{studentName}</span>}
        {who && <span className="text-slate-500">· {who}</span>}
        <span className="ml-auto flex gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition">
          <button type="button" className="icon-btn" aria-label="Editar l'observació" title="Editar" onClick={() => setEditing(true)}><Edit size={14} /></button>
          <button type="button" className="icon-btn text-rose-700" aria-label="Esborrar l'observació" title="Esborrar" onClick={() => onDelete(observation)}><Trash2 size={14} /></button>
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-800 whitespace-pre-line">{observation.text}</p>
    </li>
  );
};

export const confirmDeleteObservation = (obs: StudentObservation) =>
  requestConfirm({ title: `Esborrar l'observació del ${formatObservationDate(obs.date)}?`, confirmLabel: 'Esborrar', danger: true });

/** Text antic (un sol quadre): es mostra i es pot passar al registre. */
export const LegacyNotes: React.FC<{ student: Student; me?: string }> = ({ student, me }) => {
  const text = student.notes?.trim();
  if (!text) return null;
  const move = async () => {
    const ok = await requestConfirm({
      title: 'Passar les notes d\'abans al registre?',
      message: 'Es convertiran en una observació d\'avui amb l\'etiqueta «Altres», i el quadre d\'abans quedarà buit. Les pots editar després per posar-hi la data i l\'etiqueta bones.',
      confirmLabel: 'Passar-les',
    });
    if (!ok) return;
    await updateStudentObservations(student.id, current => ({
      observations: upsertObservation(current.observations, createObservation({ date: todayISO(), tag: 'OTHER', text: current.notes ?? '' }, me)),
      notes: '',
    }));
  };
  return (
    <div className="p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 space-y-1.5" data-testid="legacy-notes">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">Notes d'abans (sense data)</span>
        <button type="button" onClick={move} className="btn btn-ghost btn-sm">Passar-les al registre</button>
      </div>
      <p className="text-sm text-slate-700 whitespace-pre-line">{text}</p>
    </div>
  );
};

/** Registre d'un alumne: per a la fitxa. */
export const StudentObservationsPanel: React.FC<{ student: Student; userEmail?: string }> = ({ student, userEmail }) => {
  const [adding, setAdding] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const list = observationsOf(student);
  const visible = showAll ? list : list.slice(0, 5);

  const save = (obs: StudentObservation) =>
    updateStudentObservations(student.id, current => ({ observations: upsertObservation(current.observations, obs) }));
  const remove = async (obs: StudentObservation) => {
    if (!(await confirmDeleteObservation(obs))) return;
    await updateStudentObservations(student.id, current => ({ observations: removeObservation(current.observations, obs.id) }));
  };

  return (
    <div className="space-y-2" data-testid="student-observations">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <Edit size={14} className="text-amber-600" />
          <span>Observacions</span>
          {list.length > 0 && <span className="text-slate-500 font-semibold">({list.length})</span>}
        </h4>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 hover:bg-sky-50 px-2 py-1 rounded-lg transition">
            <Plus size={13} /> Nova observació
          </button>
        )}
      </div>
      {adding && (
        <div className="p-3 rounded-xl border border-sky-200 bg-sky-50/40">
          <ObservationComposer
            autoFocus
            onCancel={() => setAdding(false)}
            onSave={async input => { await save(createObservation(input, userEmail)); setAdding(false); }}
          />
        </div>
      )}
      {list.length === 0 && !adding && !student.notes?.trim() && (
        <p className="text-xs text-slate-600">Encara no n'hi ha cap. Apunta-hi incidències, feina, entrevistes o coses que vagin bé, amb la data.</p>
      )}
      <ul className="space-y-2">
        {visible.map(o => <ObservationItem key={o.id} observation={o} me={userEmail} onSave={save} onDelete={remove} />)}
      </ul>
      {list.length > 5 && (
        <button type="button" onClick={() => setShowAll(v => !v)} className="text-xs font-semibold text-sky-700 hover:underline">
          {showAll ? 'Mostrar-ne menys' : `Mostrar-les totes (${list.length})`}
        </button>
      )}
      <LegacyNotes student={student} me={userEmail} />
      <p className="text-xs text-slate-600 italic">Ús intern del docent: no surten al butlletí.</p>
    </div>
  );
};
