/**
 * src/components/grading/inspector/FamilyMeetingsSection.tsx
 *
 * Registre d'entrevistes amb la família, dins la fitxa de l'alumne.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: era l'única cosa que la mestra del panell de
 * revisió encara portava en paper: «data, qui ha vingut, acords». Es desa a
 * l'alumne (Student.familyMeetings), així entra a les còpies de seguretat i a
 * la sincronització amb el co-tutor.
 */

import React, { useState } from 'react';
import { FamilyMeeting, Student } from '../../../types/models';
import { nativeDb } from '../../../db/native-db';
import { Users, Plus, Edit, Trash2, Check, X } from '../../icons/Icons';
import { requestConfirm } from '../../common/ConfirmDialog';

interface FamilyMeetingsSectionProps {
  student: Student;
}

const today = () => new Date().toISOString().split('T')[0];

const formatDate = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'long', year: 'numeric' });
};

const emptyDraft = (): FamilyMeeting => ({
  id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `fm_${Date.now()}`,
  date: today(),
  attendees: '',
  summary: '',
  agreements: '',
});

export const FamilyMeetingsSection: React.FC<FamilyMeetingsSectionProps> = ({ student }) => {
  const [draft, setDraft] = useState<FamilyMeeting | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const meetings = [...(student.familyMeetings ?? [])].sort((a, b) => b.date.localeCompare(a.date));

  const persist = async (next: FamilyMeeting[]) => {
    setIsSaving(true);
    setError(null);
    try {
      await nativeDb.put('students', { ...student, familyMeetings: next, updatedAt: new Date().toISOString() });
      setDraft(null);
    } catch (err: any) {
      setError(err?.message ?? "No s'ha pogut desar l'entrevista.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.summary.trim()) return;
    const clean: FamilyMeeting = {
      ...draft,
      attendees: draft.attendees?.trim() || undefined,
      summary: draft.summary.trim(),
      agreements: draft.agreements?.trim() || undefined,
    };
    const rest = (student.familyMeetings ?? []).filter(m => m.id !== clean.id);
    await persist([...rest, clean]);
  };

  const handleDelete = async (meeting: FamilyMeeting) => {
    const ok = await requestConfirm({
      title: `Esborrar l'entrevista del ${formatDate(meeting.date)}?`,
      confirmLabel: 'Esborrar',
      danger: true,
    });
    if (!ok) return;
    await persist((student.familyMeetings ?? []).filter(m => m.id !== meeting.id));
  };

  const inputClass =
    'w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none transition';

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <Users size={14} className="text-sky-700" />
          <span>Entrevistes amb la família</span>
          {meetings.length > 0 && <span className="text-slate-500 font-semibold">({meetings.length})</span>}
        </h4>
        {!draft && (
          <button
            type="button"
            onClick={() => setDraft(emptyDraft())}
            className="flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900 hover:bg-sky-50 px-2 py-1 rounded-lg transition"
          >
            <Plus size={13} /> Nova entrevista
          </button>
        )}
      </div>

      {draft && (
        <form onSubmit={handleSave} className="space-y-2 p-3 rounded-xl border border-sky-200 bg-sky-50/40 mb-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] font-semibold text-slate-600">
              Data
              <input
                type="date"
                required
                value={draft.date}
                onChange={e => setDraft({ ...draft, date: e.target.value })}
                className={`${inputClass} mt-1`}
              />
            </label>
            <label className="text-[11px] font-semibold text-slate-600">
              Qui hi assisteix
              <input
                type="text"
                value={draft.attendees ?? ''}
                onChange={e => setDraft({ ...draft, attendees: e.target.value })}
                placeholder="Mare i pare"
                className={`${inputClass} mt-1`}
              />
            </label>
          </div>
          <label className="block text-[11px] font-semibold text-slate-600">
            De què s'ha parlat *
            <textarea
              required
              data-autofocus
              rows={3}
              value={draft.summary}
              onChange={e => setDraft({ ...draft, summary: e.target.value })}
              placeholder="Motiu de la reunió i punts tractats"
              className={`${inputClass} mt-1 resize-none`}
            />
          </label>
          <label className="block text-[11px] font-semibold text-slate-600">
            Acords i seguiment
            <textarea
              rows={2}
              value={draft.agreements ?? ''}
              onChange={e => setDraft({ ...draft, agreements: e.target.value })}
              placeholder="Compromisos de la família i de l'escola, propera revisió..."
              className={`${inputClass} mt-1 resize-none`}
            />
          </label>
          {error && <p className="text-[11px] text-rose-700">{error}</p>}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="flex items-center gap-1 px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
            >
              <X size={12} /> Cancel·lar
            </button>
            <button
              type="submit"
              disabled={isSaving || !draft.summary.trim()}
              className="flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-50 rounded-lg transition"
            >
              <Check size={12} /> Desar
            </button>
          </div>
        </form>
      )}

      {meetings.length === 0 && !draft ? (
        <p className="text-[11px] text-slate-500 italic">Encara no hi ha cap entrevista registrada.</p>
      ) : (
        <ul className="space-y-2">
          {meetings.map(m => (
            <li key={m.id} className="p-3 rounded-xl border border-slate-200 bg-white shadow-2xs text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800">{formatDate(m.date)}</div>
                  {m.attendees && <div className="text-[11px] text-slate-500">{m.attendees}</div>}
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setDraft({ ...m, attendees: m.attendees ?? '', agreements: m.agreements ?? '' })}
                    className="p-1.5 text-slate-500 hover:text-sky-700 hover:bg-sky-50 rounded-lg transition"
                    aria-label="Editar l'entrevista"
                    title="Editar"
                  >
                    <Edit size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(m)}
                    className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
                    aria-label="Esborrar l'entrevista"
                    title="Esborrar"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <p className="mt-1.5 text-slate-700 leading-relaxed whitespace-pre-line">{m.summary}</p>
              {m.agreements && (
                <p className="mt-1.5 text-slate-700 leading-relaxed whitespace-pre-line">
                  <span className="font-semibold text-slate-800">Acords: </span>
                  {m.agreements}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
