/**
 * src/components/grading/ActivityStudentsModal.tsx
 *
 * «Qui fa aquesta activitat»: tota la classe o només alguns alumnes (una
 * recuperació, una prova adaptada). Dreceres per triar els que han suspès
 * l'àrea o una activitat concreta, o l'alumnat amb ACS o PI a l'àrea (NESE).
 */

import React, { useMemo, useState } from 'react';
import type { Activity, Student } from '../../types/models';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { StudentAvatar } from '../common/StudentAvatar';
import { Users } from '../icons/Icons';
import { formatNota } from '../../services/calculations/format';
import { appliesTo } from '../../services/activities/activity-students';

export interface FailingOption {
  key: string;
  label: string;
  /** Alumnes que tria la drecera, amb la nota (els suspesos) o sense (ACS, PI…). */
  failing: Map<string, number | null>;
}

interface ActivityStudentsModalProps {
  activity: Activity;
  students: Student[];
  nameOf: (s: Student) => string;
  /** Dreceres (suspesos a l'àrea o a una activitat, ACS, PI…), ja calculades. */
  failingOptions: FailingOption[];
  onSave: (selected: string[]) => Promise<void> | void;
  onClose: () => void;
}

export const ActivityStudentsModal: React.FC<ActivityStudentsModalProps> = ({
  activity, students, nameOf, failingOptions, onSave, onClose,
}) => {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(students.filter(s => appliesTo(activity, s.id)).map(s => s.id)));
  const [optionKey, setOptionKey] = useState(failingOptions[0]?.key ?? '');
  const [busy, setBusy] = useState(false);
  const option = failingOptions.find(o => o.key === optionKey);
  const all = selected.size === students.length;

  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const save = async () => {
    if (selected.size === 0) return;
    setBusy(true);
    try {
      await onSave([...selected]);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const scoreOf = useMemo(() => option?.failing ?? new Map<string, number | null>(), [option]);

  return (
    <ModalOverlay onClose={busy ? undefined : onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="activity-students" className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <ModalHeader icon={Users} title="Qui fa aquesta activitat" subtitle={activity.title} onClose={onClose} closeDisabled={busy} />
        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setSelected(new Set(students.map(s => s.id)))} className={`btn btn-sm ${all ? 'btn-primary' : 'btn-secondary'}`}>
              Tota la classe
            </button>
            <button type="button" onClick={() => setSelected(new Set())} className="btn btn-sm btn-secondary">Cap</button>
          </div>

          {failingOptions.length > 0 && (
            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/60 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Triar ràpidament
                <select
                  value={optionKey}
                  onChange={e => setOptionKey(e.target.value)}
                  aria-label="Drecera"
                  className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-sm font-normal"
                >
                  {failingOptions.map(o => <option key={o.key} value={o.key}>{o.label} ({o.failing.size})</option>)}
                </select>
              </label>
              <button
                type="button"
                disabled={!option || option.failing.size === 0}
                onClick={() => option && setSelected(new Set(option.failing.keys()))}
                className="btn btn-sm btn-secondary"
              >
                {option && option.failing.size === 0 ? 'No n\'hi ha cap' : `Triar-los (${option?.failing.size ?? 0})`}
              </button>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold text-slate-700 mb-1.5">
              {all ? 'La fa tota la classe' : `La fan ${selected.size} de ${students.length} alumnes`}
            </p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Alumnes que la fan">
              {students.map(s => {
                const on = selected.has(s.id);
                const sc = scoreOf.get(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(s.id)}
                    className={`h-9 pl-1 pr-2.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 ${on ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
                  >
                    <StudentAvatar student={s} size="xs" />
                    {nameOf(s)}
                    {sc !== undefined && sc !== null && <span className={`tabular-nums ${on ? 'text-white/90' : 'text-rose-700'}`}>{formatNota(sc, 2)}</span>}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-xs text-slate-600">
            Als que no la fan, la casella queda tancada i no compta com a nota que falta (tampoc a les fórmules: MAX(A1; A5) fa servir només l'examen).
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
          <button type="button" onClick={onClose} disabled={busy} className="btn btn-secondary">Cancel·lar</button>
          <button type="button" onClick={save} disabled={busy || selected.size === 0} className="btn btn-primary">
            {selected.size === 0 ? 'Tria almenys un alumne' : 'Desar'}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
};
