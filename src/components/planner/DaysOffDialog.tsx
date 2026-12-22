/**
 * src/components/planner/DaysOffDialog.tsx
 *
 * Dies no lectius: un dia o un període, a aquesta classe o a totes de cop. El mateix
 * període té el mateix identificador a totes les classes, i es pot treure de totes alhora.
 */

import React, { useState } from 'react';
import type { DayOff, Group } from '../../types/models';
import { generateUUID } from '../../db/operations';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { useToast } from '../common/Toast';
import { Calendar, Trash2 } from '../icons/Icons';
import { LABEL_MAX, dayOffName, dayOffProblem, daysOffOf } from '../../services/planner/planner';
import { updatePlanner } from '../../services/planner/planner-service';

interface Props { group: Group; allGroups: Group[]; userEmail?: string; onClose: () => void }

const longDate = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}/${iso.slice(0, 4)}`;

export const DaysOffDialog: React.FC<Props> = ({ group, allGroups, userEmail, onClose }) => {
  const { error } = useToast();
  const several = allGroups.length > 1;
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [label, setLabel] = useState('');
  const [everywhere, setEverywhere] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = daysOffOf(group);
  const targets = several && everywhere ? allGroups : [group];

  const write = async (groups: Group[], change: (current: DayOff[]) => DayOff[]): Promise<boolean> => {
    setBusy(true);
    try {
      for (const g of groups) await updatePlanner(g.id, x => ({ daysOff: change(Array.isArray(x.daysOff) ? x.daysOff : []) }), userEmail);
      return true;
    } catch (err: any) {
      error('No s\'han pogut desar els dies no lectius', err?.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const last = to || from; // un sol dia
    const wrong = dayOffProblem(from, last);
    setProblem(wrong);
    if (wrong) return;
    const day: DayOff = { id: generateUUID(), from, to: last, ...(label.trim() ? { label: label.trim() } : {}) };
    if (await write(targets, current => [...current, day])) { setFrom(''); setTo(''); setLabel(''); }
  };

  const field = 'h-9 px-2 border border-slate-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500';

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="days-off" className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <ModalHeader icon={Calendar} title="Dies no lectius" subtitle="Festius, vacances o dies que no fas classe" onClose={onClose} />
        <div className="p-5 space-y-4 overflow-y-auto">
          {several && (
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
              <input type="checkbox" checked={everywhere} onChange={e => setEverywhere(e.target.checked)} className="h-4 w-4 accent-sky-600" />
              Afegir i treure a totes les meves classes ({allGroups.length})
            </label>
          )}
          <form onSubmit={submit} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs font-semibold text-slate-700">Primer dia<input type="date" value={from} onChange={e => setFrom(e.target.value)} required className={`${field} block mt-1`} /></label>
              <label className="text-xs font-semibold text-slate-700">Darrer dia (si són més d'un)<input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} className={`${field} block mt-1`} /></label>
              <label className="text-xs font-semibold text-slate-700 flex-1 min-w-[10rem]">Nom (opcional)
                <input value={label} onChange={e => setLabel(e.target.value)} maxLength={LABEL_MAX} placeholder="Nadal, festa local…" className={`${field} block mt-1 w-full`} />
              </label>
            </div>
            {problem && <p role="alert" className="text-sm text-rose-700">{problem}</p>}
            <button type="submit" disabled={busy} className="btn btn-primary btn-sm">Afegir</button>
          </form>

          {list.length === 0 ? <p className="text-sm text-slate-600">{group.name} no en té cap.</p> : (
            <section>
              <h3 className="text-sm font-semibold text-slate-800 mb-1">{group.name}</h3>
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {list.map(d => {
                  const when = d.from === d.to ? longDate(d.from) : `${longDate(d.from)} – ${longDate(d.to)}`;
                  return (
                    <li key={d.id} data-testid="day-off" className="flex items-center gap-3 px-3 py-1.5 text-sm">
                      <span className="tabular-nums text-slate-600 shrink-0">{when}</span>
                      <span className="flex-1 min-w-0 text-slate-900">{dayOffName(d)}</span>
                      <button type="button" disabled={busy} onClick={() => void write(targets.filter(g => daysOffOf(g).some(x => x.id === d.id)), current => current.filter(x => x.id !== d.id))} aria-label={`Treure ${dayOffName(d)}, ${when}`} className="icon-btn"><Trash2 size={16} /></button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <p className="text-xs text-slate-500">En aquests dies no surten sessions, i el que queda pendent passa al primer dia de classe. Si hi havies escrit alguna cosa, no s'esborra.</p>
        </div>
        <div className="flex justify-end px-5 py-4 border-t border-slate-200 bg-slate-50">
          <button type="button" onClick={onClose} className="btn btn-secondary">Fet</button>
        </div>
      </div>
    </ModalOverlay>
  );
};
