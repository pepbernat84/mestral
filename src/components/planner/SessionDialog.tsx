/**
 * src/components/planner/SessionDialog.tsx
 *
 * Una sessió: què s'hi fa, com ha anat (feta, a mitges, no s'ha fet) i, si ha quedat
 * feina, passar-la a la sessió següent de la mateixa àrea.
 */

import React, { useMemo, useState } from 'react';
import type { Group, SessionStatus } from '../../types/models';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { useToast } from '../common/Toast';
import { Clock } from '../icons/Icons';
import { DAY_NAMES, PLAN_TEXT_MAX, SESSION_STATUSES, Session, nextSession, shortDate, showTime, weekday, withSession } from '../../services/planner/planner';
import { updatePlanner } from '../../services/planner/planner-service';
import { sessionTitle } from './PlannerView';

interface Props { group: Group; session: Session; userEmail?: string; onClose: () => void }

const dayText = (date: string) => `${DAY_NAMES[weekday(date) - 1]?.toLowerCase() ?? ''} ${shortDate(date)}`.trim();

export const SessionDialog: React.FC<Props> = ({ group, session, userEmail, onClose }) => {
  const { toast, error } = useToast();
  const [text, setText] = useState(session.plan?.text ?? '');
  const [status, setStatus] = useState<SessionStatus | undefined>(session.plan?.status);
  const [carryOn, setCarryOn] = useState(false);
  const [carry, setCarry] = useState('');
  const [busy, setBusy] = useState(false);
  const next = useMemo(() => nextSession(group, session), [group, session]);
  const carriedTo = session.plan?.carriedTo;
  const canCarry = status === 'PARTIAL' || status === 'CANCELLED';
  const carrying = canCarry && carryOn && !!next;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await updatePlanner(group.id, g => ({ sessionPlans: withSession(g, session, { text, status, carry: carrying ? carry : undefined }) }), userEmail);
      if (carrying && carry.trim()) toast({ variant: 'success', title: `Passat a la sessió de ${dayText(next!.date)}`, key: 'planner-saved' });
      onClose();
    } catch (err: any) {
      error('No s\'ha pogut desar la sessió', err?.message);
      setBusy(false);
    }
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="session-dialog" className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
        <ModalHeader
          icon={Clock}
          title={sessionTitle(group, session)}
          subtitle={`${group.name} · ${dayText(session.date)} · ${showTime(session.start)}–${showTime(session.end)}`}
          onClose={onClose}
        />
        <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto">
          <div>
            <label htmlFor="session-text" className="block text-sm font-semibold text-slate-700 mb-1">Què es fa</label>
            <textarea
              id="session-text"
              value={text}
              onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void save(); } }}
              rows={6}
              maxLength={PLAN_TEXT_MAX}
              data-autofocus
              placeholder={'Ex.: fraccions equivalents, pàg. 42\nExercicis 3, 4 i 5'}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 outline-none"
            />
            <p className="mt-1 text-xs text-slate-500">Per a la classe sencera. El que és d'un alumne concret, al Diari d'aula.</p>
          </div>

          <div role="group" aria-label="Com ha anat">
            <div className="text-sm font-semibold text-slate-700 mb-1">Com ha anat</div>
            <div className="flex flex-wrap gap-1.5">
              {SESSION_STATUSES.map(s => {
                const on = status === s.code;
                return (
                  <button key={s.code} type="button" aria-pressed={on} onClick={() => { setStatus(on ? undefined : s.code); if (s.code === 'CANCELLED' && !on && !carry) setCarry(text.trim()); }}
                    className={`h-9 px-3 rounded-lg border text-sm font-semibold ${on ? 'border-sky-600 bg-sky-50 text-sky-950 ring-1 ring-sky-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          {canCarry && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2 text-sm">
              {carriedTo && <p className="text-slate-700">Ja se'n va passar a la sessió de {dayText(carriedTo.slice(0, 10))}.</p>}
              {next ? (
                <>
                  <label className="flex items-start gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input type="checkbox" checked={carryOn} onChange={e => setCarryOn(e.target.checked)} className="mt-0.5 h-4 w-4 accent-sky-600" />
                    Passar el que queda a la sessió següent ({dayText(next.date)}, {showTime(next.start)})
                  </label>
                  {carryOn && (
                    <textarea value={carry} onChange={e => setCarry(e.target.value)} rows={2} maxLength={PLAN_TEXT_MAX} aria-label="Què queda pendent" placeholder="Què queda pendent"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500" />
                  )}
                </>
              ) : (
                <p className="text-slate-600">No hi ha cap sessió següent d'aquesta àrea a l'horari.</p>
              )}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-slate-200 bg-slate-50">
          <button type="button" onClick={onClose} className="btn btn-secondary">Cancel·lar</button>
          <button type="button" onClick={() => void save()} disabled={busy || (carrying && !carry.trim())} className="btn btn-primary">Desar</button>
        </div>
      </div>
    </ModalOverlay>
  );
};
