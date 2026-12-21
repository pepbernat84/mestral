/**
 * src/components/grading/ColumnIconsModal.tsx
 *
 * Icones d'una activitat per a tota la classe: es tria la icona («Deures no
 * fets») i es toca cada alumne que la té. Cada toc es desa tot sol. Al costat,
 * quantes vegades la té en total aquell alumne.
 */

import React, { useState } from 'react';
import type { Activity, Student } from '../../types/models';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { CheckSquare } from '../icons/Icons';
import { GradeIconCode, IconCount, iconInfo } from '../../services/grades/grade-icons';
import { GradeIcon, useGradeIcons } from './GradeIcon';

interface Props {
  activity: Activity;
  /** Alumnes que fan l'activitat. */
  students: Student[];
  nameOf: (s: Student) => string;
  has: (studentId: string, code: GradeIconCode) => boolean;
  counts: IconCount[];
  /** Vegades que l'alumne té la icona, en totes les activitats. */
  totalOf: (studentId: string, code: GradeIconCode) => number;
  onToggle: (studentId: string, code: GradeIconCode, on: boolean) => void;
  /** Afegir icones pròpies, canviar-les o amagar-ne. */
  onCustomize: () => void;
  onClose: () => void;
}

export const ColumnIconsModal: React.FC<Props> = ({ activity, students, nameOf, has, counts, totalOf, onToggle, onCustomize, onClose }) => {
  const all = useGradeIcons();
  const countOf = (c: GradeIconCode) => counts.find(x => x.code === c)?.count ?? 0;
  // Les amagades només surten si aquesta activitat ja en té (per poder-les treure)
  const offered = all.filter(i => !i.hidden || countOf(i.code) > 0);
  const [picked, setCode] = useState<GradeIconCode>(counts[0]?.code ?? '');
  const code = offered.some(i => i.code === picked) ? picked : offered[0]?.code ?? '';
  const label = iconInfo(code, all).label;

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="column-icons" className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <ModalHeader icon={CheckSquare} title="Icones" subtitle={activity.title} onClose={onClose} />
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 space-y-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Icona que es posa">
            {offered.map(i => (
              <button
                key={i.code}
                type="button"
                aria-pressed={code === i.code}
                onClick={() => setCode(i.code)}
                className={`h-10 px-2.5 inline-flex items-center gap-1.5 rounded-lg border text-xs font-semibold ${code === i.code ? 'border-sky-600 bg-sky-50 text-sky-950 ring-1 ring-sky-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                <GradeIcon code={i.code} size={20} />
                {i.label}
                {countOf(i.code) > 0 && <span className="tabular-nums">{countOf(i.code)}</span>}
              </button>
            ))}
            <button type="button" onClick={onCustomize} className="h-10 px-2.5 inline-flex items-center rounded-lg border border-dashed border-slate-300 text-xs font-semibold text-sky-800 hover:bg-sky-50">Personalitzar</button>
          </div>
          <p className="text-xs text-slate-600">Toca els alumnes que la tenen. Es desa sol i no compta per a la nota.</p>
        </div>
        <ul className="overflow-y-auto divide-y divide-slate-100">
          {code && students.map(s => {
            const on = has(s.id, code);
            const total = totalOf(s.id, code);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`${nameOf(s)}: ${label}`}
                  onClick={() => onToggle(s.id, code, !on)}
                  className={`w-full min-h-[44px] px-5 py-2 flex items-center justify-between gap-3 text-left ${on ? 'bg-sky-50' : 'hover:bg-slate-50'}`}
                >
                  <span className={`text-sm ${on ? 'font-semibold text-slate-900' : 'text-slate-800'}`}>{nameOf(s)}</span>
                  <span className="flex items-center gap-2.5 shrink-0">
                    {total > 0 && <span className="text-xs text-slate-600 tabular-nums">{total === 1 ? '1 vegada' : `${total} vegades`}</span>}
                    {on ? <GradeIcon code={code} size={24} /> : <span aria-hidden="true" className="w-6 h-6 rounded border border-dashed border-slate-300" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 bg-slate-50">
          <span className="text-xs text-slate-600" aria-live="polite">{label}: <strong className="tabular-nums">{countOf(code)}</strong> de {students.length}</span>
          <button type="button" onClick={onClose} className="btn btn-primary">Fet</button>
        </div>
      </div>
    </ModalOverlay>
  );
};
