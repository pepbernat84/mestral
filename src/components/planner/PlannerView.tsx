/**
 * src/components/planner/PlannerView.tsx
 *
 * «Horari i programació»: la setmana, de dilluns a divendres, amb les sessions de la
 * classe (o de totes) i què es fa a cada una. Al mòbil, un dia cada vegada.
 */

import React, { useEffect, useMemo, useState } from 'react';
import type { Group } from '../../types/models';
import { getGroupSubjects } from '../../types/models';
import { useNativeLiveQuery } from '../../db/native-db';
import { getActiveGroups } from '../../db/operations';
import { todayISO } from '../../services/students/observations';
import {
  DAY_NAMES, SESSION_STATUSES, Session, addDays, dayOffName, dayOffOn, mondayOf, pendingSessions, sessionsBetween, shortDate, showTime, timetableOf, weekToShow, weekday,
} from '../../services/planner/planner';
import { Calendar, ChevronLeft, ChevronRight, Clock, Edit, Plus, Printer } from '../icons/Icons';
import { TimetableEditor } from './TimetableEditor';
import { DaysOffDialog } from './DaysOffDialog';
import { PlannerPrint } from './PlannerPrint';
import { printCurrentPage } from '../../services/native/platform';
import { SessionDialog } from './SessionDialog';

const SCOPE_KEY = 'mestral_planner_scope';
const readScope = (): 'ALL' | 'ONE' => {
  try { return localStorage.getItem(SCOPE_KEY) === 'ONE' ? 'ONE' : 'ALL'; } catch { return 'ALL'; }
};

const STATUS_STYLE = {
  DONE: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  PARTIAL: 'bg-amber-50 text-amber-900 border-amber-300',
  CANCELLED: 'bg-slate-100 text-slate-700 border-slate-300',
} as const;

/** Nom de la sessió: l'àrea i el text lliure. */
export function sessionTitle(group: Group | undefined, s: Pick<Session, 'subject' | 'label'>): string {
  const subject = s.subject ? getGroupSubjects(group).find(o => o.code === s.subject)?.shortLabel ?? s.subject : '';
  return [subject, s.label].filter(Boolean).join(' · ') || 'Sessió';
}

interface Place { monday: string; day: number }
interface Props {
  group: Group;
  userEmail?: string;
  /** Setmana i dia que es miraven (es conserven en canviar de classe). */
  at?: Place;
  onMove?: (place: Place) => void;
}

export const PlannerView: React.FC<Props> = ({ group, userEmail, at, onMove }) => {
  const today = todayISO();
  const [monday, setMonday] = useState(() => at?.monday ?? weekToShow(today));
  const [day, setDay] = useState(() => at?.day ?? (weekday(today) <= 5 ? weekday(today) : 1));
  useEffect(() => { onMove?.({ monday, day }); }, [monday, day]); // eslint-disable-line react-hooks/exhaustive-deps
  const [scope, setScopeState] = useState(readScope);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<Session | null>(null);
  const [editingDaysOff, setEditingDaysOff] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [showPending, setShowPending] = useState(false);

  const allGroups = useNativeLiveQuery(() => getActiveGroups(), []);
  const several = (allGroups?.length ?? 0) > 1;
  const groups = useMemo(
    () => (several && scope === 'ALL' ? allGroups! : [allGroups?.find(g => g.id === group.id) ?? group]),
    [several, scope, allGroups, group]
  );
  const byId = useMemo(() => new Map(groups.map(g => [g.id, g])), [groups]);
  const setScope = (s: 'ALL' | 'ONE') => {
    setScopeState(s);
    try { localStorage.setItem(SCOPE_KEY, s); } catch { /* només aquesta sessió */ }
  };

  const friday = addDays(monday, 4);
  const days = useMemo(() => {
    const sessions = groups.flatMap(g => sessionsBetween(g, monday, friday)).sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    return DAY_NAMES.map((name, i) => {
      const date = addDays(monday, i);
      // «No lectiu» per a tots, o el nom de les classes que no en tenen
      const off = groups.flatMap(g => { const d = dayOffOn(g, date); return d ? [{ group: g, name: dayOffName(d) }] : []; });
      const names = [...new Set(off.map(o => o.name))].join(', ');
      const offText = off.length === 0 ? '' : off.length === groups.length ? names : `${names} (${off.map(o => o.group.name).join(', ')})`;
      return { name, date, sessions: sessions.filter(s => s.date === date), offText, allOff: off.length > 0 && off.length === groups.length };
    });
  }, [groups, monday, friday]);
  const pending = useMemo(() => groups.flatMap(pendingSessions).sort((a, b) => a.date.localeCompare(b.date)), [groups]);
  const hasTimetable = groups.some(g => timetableOf(g).length > 0);
  const hasSessions = days.some(d => d.sessions.length > 0);

  // El full només hi és mentre s'imprimeix (a Safari, `print()` no espera: es treu quan ha acabat)
  useEffect(() => {
    if (!printing) return;
    document.body.classList.add('printing-planner');
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    void printCurrentPage().catch(done);
    return () => {
      document.body.classList.remove('printing-planner');
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);

  const goTo = (date: string) => { setMonday(mondayOf(date)); setDay(Math.min(5, weekday(date))); };

  const card = (s: Session) => {
    const g = byId.get(s.groupId);
    const status = SESSION_STATUSES.find(x => x.code === s.plan?.status);
    const color = getGroupSubjects(g).find(o => o.code === s.subject)?.color ?? 'bg-slate-50 text-slate-800 border-slate-200';
    return (
      <li key={`${s.groupId}_${s.key}`}>
        <button
          type="button"
          data-testid="planner-session"
          onClick={() => setOpen(s)}
          className="w-full text-left rounded-xl border border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40 p-2.5 space-y-1.5 transition"
        >
          <span className="flex items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
            <span>{showTime(s.start)}–{showTime(s.end)}</span>
            {status && <span className={`px-1.5 py-0.5 rounded border font-semibold ${STATUS_STYLE[status.code]}`}>{status.label}</span>}
          </span>
          <span className="flex flex-wrap items-center gap-1.5">
            <span className={`px-1.5 py-0.5 rounded border text-xs font-semibold ${color}`}>{sessionTitle(g, s)}</span>
            {groups.length > 1 && <span className="text-xs font-semibold text-slate-800">{g?.name}</span>}
          </span>
          {s.plan?.text.trim()
            ? <span className="block text-sm text-slate-800 whitespace-pre-line break-words line-clamp-6">{s.plan.text}</span>
            : <span className="block text-xs text-slate-500">Sense programar</span>}
          {s.dayOff && <span className="block text-xs text-amber-800">Escrit en un dia no lectiu</span>}
          {s.outOfTimetable && <span className="block text-xs text-amber-800">Fora de l'horari d'ara</span>}
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-3 pb-24" data-testid="planner-view">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setMonday(m => addDays(m, -7))} aria-label="Setmana anterior" className="icon-btn border border-slate-200 bg-white"><ChevronLeft size={18} /></button>
          <h2 className="text-base font-semibold text-slate-900 tabular-nums px-1" aria-live="polite">
            Setmana del {shortDate(monday)} al {shortDate(friday)}
          </h2>
          <button type="button" onClick={() => setMonday(m => addDays(m, 7))} aria-label="Setmana següent" className="icon-btn border border-slate-200 bg-white"><ChevronRight size={18} /></button>
          {monday !== weekToShow(today) && (
            <button type="button" onClick={() => { setMonday(weekToShow(today)); setDay(weekday(today) <= 5 ? weekday(today) : 1); }} className="btn btn-ghost btn-sm">Avui</button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {several && (
            <select value={scope} onChange={e => setScope(e.target.value as 'ALL' | 'ONE')} aria-label="Quines classes es veuen" className="h-9 px-2 rounded-lg border border-slate-300 bg-white text-sm">
              <option value="ALL">Totes les classes</option>
              <option value="ONE">Només {group.name}</option>
            </select>
          )}
          <button type="button" onClick={() => setPrinting(true)} className="btn btn-secondary"><Printer size={15} /> Imprimir</button>
          <button type="button" onClick={() => setEditingDaysOff(true)} className="btn btn-secondary"><Calendar size={15} /> Dies no lectius</button>
          <button type="button" onClick={() => setEditing(true)} className="btn btn-secondary">
            <Edit size={15} /> Horari de {group.name}
          </button>
        </div>
      </div>

      {pending.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-sm" data-testid="planner-pending">
          <button type="button" aria-expanded={showPending} onClick={() => setShowPending(v => !v)} className="w-full text-left px-3 py-2 font-semibold">
            {pending.length === 1 ? '1 sessió ha quedat a mitges' : `${pending.length} sessions han quedat a mitges`} · {showPending ? 'amagar' : 'veure'}
          </button>
          {showPending && (
            <ul className="px-3 pb-2 space-y-1">
              {pending.map(s => (
                <li key={`${s.groupId}_${s.key}`}>
                  <button type="button" onClick={() => { goTo(s.date); setOpen(s); }} className="text-left hover:underline">
                    {shortDate(s.date)} · {sessionTitle(byId.get(s.groupId), s)}{groups.length > 1 ? ` · ${byId.get(s.groupId)?.name}` : ''}{s.plan?.text ? `: ${s.plan.text.split('\n')[0].slice(0, 80)}` : ''}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!hasTimetable && !hasSessions ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <Clock size={32} className="mx-auto text-sky-700" />
          <h3 className="text-base font-semibold text-slate-900">Encara no hi ha horari</h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">Posa les hores que fas amb aquesta classe. Després podràs escriure què faràs a cada sessió i marcar què ha quedat a mitges.</p>
          <button type="button" onClick={() => setEditing(true)} className="btn btn-primary"><Plus size={16} /> Posar l'horari</button>
        </div>
      ) : (
        <>
          <div className="md:hidden grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200" role="group" aria-label="Dia">
            {days.map((d, i) => (
              <button
                key={d.date}
                type="button"
                aria-pressed={day === i + 1}
                onClick={() => setDay(i + 1)}
                className={`rounded-lg py-1.5 text-xs font-semibold tabular-nums ${day === i + 1 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
              >
                {['Dl.', 'Dt.', 'Dc.', 'Dj.', 'Dv.'][i]}{' '}<br />{shortDate(d.date)}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-start">
            {days.map((d, i) => (
              <section key={d.date} aria-label={`${d.name} ${shortDate(d.date)}`} className={`min-w-0 space-y-2 ${day === i + 1 ? '' : 'max-md:hidden'}`}>
                <h3 className={`text-sm font-semibold px-1 pb-1 border-b-2 ${d.date === today ? 'text-sky-800 border-sky-600' : 'text-slate-700 border-slate-200'}`}>
                  {d.name} <span className="font-normal tabular-nums">{shortDate(d.date)}</span>{d.date === today && <span className="font-normal"> · avui</span>}
                </h3>
                {d.offText && <p data-testid="planner-day-off" className="rounded-lg bg-slate-100 border border-slate-200 px-2 py-1.5 text-xs font-semibold text-slate-700">{d.offText}</p>}
                {d.sessions.length > 0 ? <ul className="space-y-2">{d.sessions.map(card)}</ul> : !d.allOff && <p className="px-1 text-xs text-slate-500">Cap sessió</p>}
              </section>
            ))}
          </div>
        </>
      )}

      {editing && <TimetableEditor group={allGroups?.find(g => g.id === group.id) ?? group} userEmail={userEmail} onClose={() => setEditing(false)} />}
      {editingDaysOff && (
        <DaysOffDialog group={allGroups?.find(g => g.id === group.id) ?? group} allGroups={allGroups ?? [group]} userEmail={userEmail} onClose={() => setEditingDaysOff(false)} />
      )}
      {printing && (
        <PlannerPrint
          title={`Setmana del ${shortDate(monday)} al ${shortDate(friday)}`}
          subtitle={groups.length === 1 ? `${groups[0].name} · ${groups[0].academicYear}` : groups.map(g => g.name).join(', ')}
          days={days}
          describe={s => ({ title: sessionTitle(byId.get(s.groupId), s), className: groups.length > 1 ? byId.get(s.groupId)?.name : undefined })}
        />
      )}
      {open && byId.get(open.groupId) && (
        <SessionDialog key={open.key} group={byId.get(open.groupId)!} session={open} userEmail={userEmail} onClose={() => setOpen(null)} />
      )}
    </div>
  );
};
