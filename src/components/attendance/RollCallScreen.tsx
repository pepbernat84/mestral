/**
 * src/components/attendance/RollCallScreen.tsx
 *
 * Passar llista a pantalla completa: una fitxa grossa per alumne.
 *   - Toc: falta (un altre toc: present).
 *   - Toc llarg (mig segon): retard (un altre: present).
 *   - Teclat: Retorn o Espai = falta; R = retard.
 * Tothom comença present; les justificades es marquen a la taula.
 *
 * Per sobre dels avisos (z-[10000]): abans l'avís «Mode local» tapava les
 * fitxes de baix i un toc no hi arribava.
 */

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { AttendanceGradeValue, Student } from '../../types/models';
import { StudentAvatar } from '../common/StudentAvatar';
import { X } from '../icons/Icons';
import { nextStatus } from '../../services/attendance/attendance-summary';

type Status = AttendanceGradeValue['status'];

interface RollCallScreenProps {
  dateLabel: string;
  students: Student[];
  nameOf: (s: Student) => string;
  statusOf: (studentId: string) => Status;
  onSet: (studentId: string, status: Status) => void;
  onClose: () => void;
}

const LONG_PRESS_MS = 500;

const TILE: Record<Status, { box: string; label: string }> = {
  PRESENT: { box: 'bg-white border-slate-200 text-slate-900', label: '' },
  ABSENT: { box: 'bg-rose-600 border-rose-700 text-white', label: 'Falta' },
  LATE: { box: 'bg-amber-400 border-amber-500 text-amber-950', label: 'Retard' },
  EXCUSED: { box: 'bg-sky-600 border-sky-700 text-white', label: 'Justificada' },
};

const Tile: React.FC<{ student: Student; name: string; status: Status; onGesture: (g: 'tap' | 'long') => void }> = ({ student, name, status, onGesture }) => {
  const timer = useRef<number | null>(null);
  const longFired = useRef(false);
  const start = () => {
    longFired.current = false;
    timer.current = window.setTimeout(() => {
      longFired.current = true;
      timer.current = null;
      try { navigator.vibrate?.(30); } catch { /* sense vibració */ }
      onGesture('long');
    }, LONG_PRESS_MS);
  };
  const cancel = () => {
    if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; }
  };
  useEffect(() => cancel, []);
  const look = TILE[status];
  return (
    <button
      type="button"
      data-testid="roll-tile"
      data-status={status}
      onPointerDown={e => { if (e.button === 0) start(); }}
      onPointerUp={() => {
        const wasPending = timer.current !== null;
        cancel();
        if (wasPending && !longFired.current) onGesture('tap');
      }}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={e => e.preventDefault()}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onGesture('tap'); }
        else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); onGesture('long'); }
      }}
      className={`relative select-none touch-manipulation rounded-2xl border-2 p-3 flex flex-col items-center justify-center gap-2 min-h-[7.5rem] text-center transition-colors ${look.box}`}
      style={{ WebkitTouchCallout: 'none' } as React.CSSProperties}
    >
      <span aria-hidden="true"><StudentAvatar student={student} size="lg" /></span>
      <span className="text-sm font-semibold leading-tight line-clamp-2">{name}</span>
      <span className="text-xs font-bold uppercase tracking-wide h-4">{look.label}</span>
      <span className="sr-only">{look.label ? '' : 'present'}. Toc: falta. Toc llarg o R: retard</span>
    </button>
  );
};

export const RollCallScreen: React.FC<RollCallScreenProps> = ({ dateLabel, students, nameOf, statusOf, onSet, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const statuses = students.map(s => statusOf(s.id));
  const absent = statuses.filter(s => s === 'ABSENT' || s === 'EXCUSED').length;
  const late = statuses.filter(s => s === 'LATE').length;
  const present = students.length - absent;

  // Al <body>: dins la vista, la barra de dalt del mòbil li quedava per sobre
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Passar llista, ${dateLabel}`} data-testid="roll-call" className="app-page fixed inset-0 z-[10000] bg-slate-100 flex flex-col">
      <div className="bg-[#0c2440] text-white px-4 py-3 flex items-center gap-3 shrink-0" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-base leading-tight">Passar llista</div>
          <div className="text-xs text-sky-200 truncate">{dateLabel}</div>
        </div>
        <div className="text-xs tabular-nums text-right leading-tight" data-testid="roll-counts">
          <div><span className="font-semibold">{present}</span> hi són</div>
          <div className="text-slate-300">{absent} {absent === 1 ? 'falta' : 'faltes'} · {late} {late === 1 ? 'retard' : 'retards'}</div>
        </div>
        <button type="button" onClick={onClose} className="btn btn-primary" data-autofocus>Fet</button>
        <button type="button" onClick={onClose} aria-label="Tancar" className="icon-btn text-slate-300 hover:text-white hover:bg-slate-800 hidden sm:inline-flex"><X size={18} /></button>
      </div>
      <p className="px-4 py-2 text-xs text-slate-600 text-center shrink-0">
        <strong>Toc</strong>: falta · <strong>Toc llarg</strong>: retard · un altre toc ho treu. Les justificades, a la taula.
      </p>
      <div className="flex-1 overflow-y-auto px-3 pb-6" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 0px))' }}>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 max-w-6xl mx-auto">
          {students.map((s, i) => (
            <Tile key={s.id} student={s} name={nameOf(s)} status={statuses[i]} onGesture={g => onSet(s.id, nextStatus(statuses[i], g))} />
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
};
