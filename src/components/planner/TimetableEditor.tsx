/**
 * src/components/planner/TimetableEditor.tsx
 *
 * Horari setmanal d'una classe: afegir una hora (a un o més dies alhora), canviar-la i treure-la.
 */

import React, { useRef, useState } from 'react';
import type { Group, TimetableSlot } from '../../types/models';
import { getGroupSubjects, getSelectableSubjects } from '../../types/models';
import { generateUUID } from '../../db/operations';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { requestConfirm } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';
import { Clock, Edit, Trash2 } from '../icons/Icons';
import { DAY_NAMES, LABEL_MAX, showTime, slotProblem, timetableOf } from '../../services/planner/planner';
import { updatePlanner } from '../../services/planner/planner-service';

interface Props { group: Group; userEmail?: string; onClose: () => void }

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export const TimetableEditor: React.FC<Props> = ({ group, userEmail, onClose }) => {
  const { error } = useToast();
  const slots = timetableOf(group);
  const [editId, setEditId] = useState<string | null>(null);
  const [days, setDays] = useState<number[]>([1]);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [subject, setSubject] = useState('');
  const [label, setLabel] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const subjects = getSelectableSubjects(group, subject ? [subject] : []);
  const nameOf = (s: TimetableSlot) =>
    [s.subject ? getGroupSubjects(group).find(o => o.code === s.subject)?.label ?? s.subject : '', s.label].filter(Boolean).join(' · ') || 'Sessió';

  const write = async (change: (list: TimetableSlot[]) => TimetableSlot[]): Promise<boolean> => {
    setBusy(true);
    try {
      await updatePlanner(group.id, g => ({ timetable: change(Array.isArray(g.timetable) ? g.timetable : []) }), userEmail);
      return true;
    } catch (err: any) {
      error('No s\'ha pogut desar l\'horari', err?.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const wrong = slotProblem(days, start, end);
    setProblem(wrong);
    if (wrong) return;
    const data = { start, end, ...(subject ? { subject } : {}), ...(label.trim() ? { label: label.trim() } : {}) };
    const ok = await write(list => (editId
      ? list.map(s => (s.id === editId ? { id: s.id, day: days[0], ...data } : s))
      : [...list, ...days.map(day => ({ id: generateUUID(), day, ...data }))]));
    if (!ok) return;
    if (!editId) {
      // L'hora següent sol començar on acaba aquesta i durar el mateix
      const length = minutes(end) - minutes(start);
      if (minutes(end) + length < 24 * 60) { setStart(end); setEnd(toTime(minutes(end) + length)); }
    }
    setEditId(null);
    setLabel('');
  };

  const edit = (s: TimetableSlot) => {
    setEditId(s.id); setDays([s.day]); setStart(s.start); setEnd(s.end); setSubject(s.subject ?? ''); setLabel(s.label ?? ''); setProblem(null);
    // El formulari és a dalt: amb un horari llarg no es veia que s'hagués obert res
    formRef.current?.scrollIntoView({ block: 'nearest' });
    formRef.current?.querySelector<HTMLInputElement>('input[type="time"]')?.focus();
  };

  const remove = async (s: TimetableSlot) => {
    const written = Object.keys(group.sessionPlans ?? {}).filter(k => k.endsWith(`|${s.id}`)).length;
    if (written > 0 && !(await requestConfirm({
      title: 'Treure aquesta hora de l\'horari?',
      message: `Hi ha ${written === 1 ? '1 sessió escrita' : `${written} sessions escrites`} en aquesta hora. No s'esborren: es continuaran veient els seus dies com a «fora de l'horari».`,
      confirmLabel: 'Treure l\'hora',
    }))) return;
    if (await write(list => list.filter(x => x.id !== s.id)) && editId === s.id) setEditId(null);
  };

  const field = 'h-9 px-2 border border-slate-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500';

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="timetable-editor" className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <ModalHeader icon={Clock} title={`Horari de ${group.name}`} subtitle="Les hores que fas cada setmana amb aquesta classe" onClose={onClose} />
        <div className="p-5 space-y-5 overflow-y-auto">
          <form ref={formRef} onSubmit={submit} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
            <div role="group" aria-label={editId ? 'Dia' : 'Dies'} className="flex flex-wrap gap-1.5">
              {DAY_NAMES.map((name, i) => {
                const on = days.includes(i + 1);
                return (
                  <button key={name} type="button" aria-pressed={on}
                    onClick={() => setDays(list => (editId ? [i + 1] : on ? list.filter(d => d !== i + 1) : [...list, i + 1].sort()))}
                    className={`h-9 px-3 rounded-lg border text-sm font-semibold ${on ? 'border-sky-600 bg-sky-50 text-sky-950 ring-1 ring-sky-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
                    {name}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs font-semibold text-slate-700">Comença<input type="time" value={start} onChange={e => setStart(e.target.value)} required className={`${field} block mt-1`} /></label>
              <label className="text-xs font-semibold text-slate-700">Acaba<input type="time" value={end} onChange={e => setEnd(e.target.value)} required className={`${field} block mt-1`} /></label>
              <label className="text-xs font-semibold text-slate-700 flex-1 min-w-[10rem]">Àrea
                <select value={subject} onChange={e => setSubject(e.target.value)} className={`${field} block mt-1 w-full`}>
                  <option value="">Cap (tutoria, suport…)</option>
                  {subjects.map(s => <option key={s.code} value={s.code}>{s.label}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-700 flex-1 min-w-[9rem]">Text (opcional)
                <input value={label} onChange={e => setLabel(e.target.value)} maxLength={LABEL_MAX} placeholder="Tutoria, grup A, biblioteca…" className={`${field} block mt-1 w-full`} />
              </label>
            </div>
            {problem && <p role="alert" className="text-sm text-rose-700">{problem}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="btn btn-primary btn-sm">{editId ? 'Desar el canvi' : days.length > 1 ? `Afegir a ${days.length} dies` : 'Afegir'}</button>
              {editId && <button type="button" onClick={() => setEditId(null)} className="btn btn-ghost btn-sm">Deixar-ho com estava</button>}
            </div>
          </form>

          {slots.length === 0 ? (
            <p className="text-sm text-slate-600">Encara no hi ha cap hora.</p>
          ) : DAY_NAMES.map((name, i) => {
            const list = slots.filter(s => s.day === i + 1);
            if (list.length === 0) return null;
            return (
              <section key={name}>
                <h3 className="text-sm font-semibold text-slate-800 mb-1">{name}</h3>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {list.map(s => {
                    const what = `${nameOf(s)}, ${name.toLowerCase()} a les ${showTime(s.start)}`;
                    return (
                      <li key={s.id} data-testid="timetable-slot" className={`flex items-center gap-3 px-3 py-1.5 text-sm ${editId === s.id ? 'bg-sky-50' : ''}`}>
                        <span className="tabular-nums text-slate-600 w-24 shrink-0">{showTime(s.start)}–{showTime(s.end)}</span>
                        <span className="flex-1 min-w-0 text-slate-900">{nameOf(s)}</span>
                        <button type="button" onClick={() => edit(s)} aria-label={`Canviar ${what}`} className="icon-btn"><Edit size={16} /></button>
                        <button type="button" onClick={() => void remove(s)} aria-label={`Treure ${what}`} className="icon-btn"><Trash2 size={16} /></button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
        <div className="flex justify-end px-5 py-4 border-t border-slate-200 bg-slate-50">
          <button type="button" onClick={onClose} className="btn btn-primary">Fet</button>
        </div>
      </div>
    </ModalOverlay>
  );
};
