/**
 * src/components/gestib/GestibTransferModal.tsx
 *
 * «Passar al GestIB pas a pas»: una àrea rere l'altra, alumne per alumne en
 * l'ordre del GestIB, amb el nivell ben gros i una marca de «fet» que es recorda.
 * Vegeu services/gestib/gestib-transfer.ts.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { X, Check } from '../icons/Icons';
import { Activity, Group, Student, SubjectOption, showsQualitativeLevels } from '../../types/models';
import { GroupScorer } from '../../services/calculations/group-scoring';
import { formatNota } from '../../services/calculations/format';
import { gestibName, gestibOrder, nextPending, readDone, roundForGestib, toggleDone, writeDone } from '../../services/gestib/gestib-transfer';

interface GestibTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  group: Group;
  students: Student[];
  /** Activitats del trimestre triat. */
  activities: Activity[];
  subjects: SubjectOption[];
  scorer: GroupScorer;
  /** Clau del trimestre (T1, T2, T3, ALL) per recordar el progrés. */
  term: string;
  termLabel: string;
}

export const GestibTransferModal: React.FC<GestibTransferModalProps> = ({
  isOpen, onClose, group, students, activities, subjects, scorer, term, termLabel,
}) => {
  const ordered = useMemo(() => gestibOrder(students.filter(s => !s.isDeleted)), [students]);
  const ids = useMemo(() => ordered.map(s => s.id), [ordered]);
  const withLevels = showsQualitativeLevels(group);
  const [area, setArea] = useState<string>(subjects[0]?.code ?? '');
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState<Set<string>>(() => readDone(group.id, term, subjects[0]?.code ?? ''));
  const [doneByArea, setDoneByArea] = useState<Record<string, number>>({});
  // Si el botó que tenia el focus desapareix («Tornar a començar», «Fet»), el focus
  // tornaria al document i Esc i Retorn deixarien de funcionar: es retorna aquí.
  const panelRef = useRef<HTMLDivElement>(null);
  const keepFocus = () => {
    // Ara mateix (abans que el botó desaparegui) i, per si de cas, després de pintar
    const active = document.activeElement as HTMLElement | null;
    if (active?.tagName === 'BUTTON' && panelRef.current?.contains(active)) panelRef.current.focus();
    setTimeout(() => {
      if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus();
    }, 0);
  };

  // Progrés de cada àrea (per a la llista de l'esquerra)
  const refreshCounts = () =>
    setDoneByArea(Object.fromEntries(subjects.map(s => [s.code, [...readDone(group.id, term, s.code)].filter(id => ids.includes(id)).length])));

  useEffect(() => {
    if (!isOpen) return;
    const d = readDone(group.id, term, area);
    setDone(d);
    const first = ids.findIndex(id => !d.has(id));
    setIndex(first >= 0 ? first : 0);
    refreshCounts();
  }, [isOpen, area, term, group.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const finals = useMemo(
    () => Object.fromEntries(ordered.map(s => [s.id, scorer.areaScore(s.id, activities, area)])),
    [ordered, scorer, activities, area]
  );

  if (!isOpen) return null;

  const student = ordered[index];
  const final = student ? finals[student.id] : null;
  const subject = subjects.find(s => s.code === area);
  const allDone = ids.length > 0 && ids.every(id => done.has(id));

  const setStudentDone = (id: string, value: boolean) => {
    keepFocus();
    const next = toggleDone(done, id, value);
    setDone(next);
    writeDone(group.id, term, area, next);
    refreshCounts();
    return next;
  };

  const markAndNext = () => {
    if (!student) return;
    const next = setStudentDone(student.id, true);
    const n = nextPending(ids, next, index);
    if (n >= 0) setIndex(n);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('select, input, textarea')) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); markAndNext(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => Math.min(ordered.length - 1, i + 1)); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => Math.max(0, i - 1)); }
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-sm">
      <div ref={panelRef} tabIndex={-1} onKeyDown={onKey} className="outline-none bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col border border-slate-200">
        {/* Capçalera */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-800">Passar les notes al GestIB · {termLabel}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Al GestIB, obre l'avaluació de <strong>{group.name}</strong> i la matèria <strong>{subject?.label ?? '—'}</strong>.
              Aquí tens l'alumnat en el mateix ordre (per llinatges). Posa la nota i prem <kbd className="px-1 border rounded bg-slate-50">Retorn</kbd> per marcar-la com a feta.
            </p>
          </div>
          <button aria-label="Tancar" onClick={onClose} className="p-2 text-slate-500 hover:text-slate-700 rounded-full hover:bg-slate-50 shrink-0">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Àrees */}
          <nav aria-label="Àrees" className="md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-slate-100 p-3 overflow-y-auto">
            <ul className="flex md:flex-col gap-1.5 overflow-x-auto">
              {subjects.map(s => {
                const n = doneByArea[s.code] ?? 0;
                const complete = n >= ids.length && ids.length > 0;
                return (
                  <li key={s.code}>
                    <button
                      type="button"
                      onClick={() => setArea(s.code)}
                      aria-current={s.code === area ? 'true' : undefined}
                      className={`w-full text-left px-3 py-2 rounded-xl text-sm whitespace-nowrap transition ${
                        s.code === area ? 'bg-sky-600 text-white font-semibold' : 'hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <span className="block truncate">{s.shortLabel}</span>
                      <span className={`text-[11px] ${s.code === area ? 'text-sky-100' : complete ? 'text-emerald-700 font-semibold' : 'text-slate-500'}`}>
                        {complete ? '✓ Feta' : `${n} de ${ids.length}`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Alumne actual */}
          <div className="flex-1 min-w-0 p-5 overflow-y-auto space-y-5">
            {ordered.length === 0 ? (
              <p className="text-sm text-slate-500">Aquesta classe no té alumnat.</p>
            ) : (
              <>
                {term === 'ALL' && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
                    Ara es mostra la nota de <strong>tot el curs</strong>. Per a una avaluació trimestral, tanca i tria el
                    trimestre (1r, 2n o 3r) a la barra de filtres abans d'obrir aquest recorregut.
                  </div>
                )}
                {allDone && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                    ✓ Ja has passat totes les notes de {subject?.shortLabel}. Tria una altra àrea a l'esquerra.
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 p-5 sm:p-6 text-center space-y-3" aria-live="polite">
                  <div className="text-xs font-semibold text-slate-500">
                    Alumne {index + 1} de {ordered.length}
                    {student?.gestibId && <span className="ml-2 font-mono text-slate-400">{student.gestibId}</span>}
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-slate-900">{student && gestibName(student)}</div>
                  {final ? (
                    <div className="flex flex-col items-center gap-1">
                      {withLevels && final.levelCode ? (
                        <>
                          <span className={`text-4xl sm:text-5xl font-black px-6 py-2 rounded-2xl border-2 ${final.color}`}>{final.levelCode}</span>
                          <span className="text-sm text-slate-600">{final.levelLabel} · {formatNota(final.score, 2)}</span>
                        </>
                      ) : (
                        <>
                          <span className="text-5xl font-black text-slate-900 tabular-nums">{roundForGestib(final.score)}</span>
                          <span className="text-sm text-slate-600">Mitjana {formatNota(final.score, 2)} (arrodonida a l'enter)</span>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="text-sm font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 inline-block">
                      Sense nota de {subject?.shortLabel} aquest trimestre
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button type="button" onClick={() => setIndex(i => Math.max(0, i - 1))} disabled={index === 0}
                      className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 disabled:opacity-40">
                      ◀ Anterior
                    </button>
                    {student && done.has(student.id) ? (
                      <button type="button" onClick={() => setStudentDone(student.id, false)}
                        className="px-4 py-2.5 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-xl hover:bg-emerald-100">
                        ✓ Fet (desfer)
                      </button>
                    ) : (
                      <button type="button" onClick={markAndNext} data-autofocus
                        className="flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-sky-600 rounded-xl hover:bg-sky-700">
                        <Check size={16} /> Fet, el següent
                      </button>
                    )}
                    <button type="button" onClick={() => setIndex(i => Math.min(ordered.length - 1, i + 1))} disabled={index >= ordered.length - 1}
                      className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 disabled:opacity-40">
                      Següent ▶
                    </button>
                  </div>
                </div>

                {/* Llista: per saltar a qualsevol alumne */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {subject?.label} · {done.size > 0 ? `${[...done].filter(id => ids.includes(id)).length} de ${ids.length} fets` : 'cap de fet'}
                    </h4>
                    {done.size > 0 && (
                      <button type="button" onClick={() => { keepFocus(); setDone(new Set()); writeDone(group.id, term, area, new Set()); refreshCounts(); setIndex(0); }}
                        className="text-[11px] text-slate-500 hover:text-slate-800 underline">
                        Tornar a començar aquesta àrea
                      </button>
                    )}
                  </div>
                  <ol className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {ordered.map((s, i) => {
                      const f = finals[s.id];
                      return (
                        <li key={s.id}>
                          <button type="button" onClick={() => setIndex(i)}
                            className={`w-full flex items-center gap-3 px-3 py-2 text-left text-sm ${i === index ? 'bg-sky-50' : 'hover:bg-slate-50'}`}>
                            <span className="w-6 text-right text-xs text-slate-400 tabular-nums">{i + 1}</span>
                            <span className="flex-1 truncate text-slate-800">{gestibName(s)}</span>
                            <span className="text-xs font-semibold tabular-nums text-slate-700">
                              {f ? (withLevels && f.levelCode ? f.levelCode : roundForGestib(f.score)) : <span className="text-amber-700">sense nota</span>}
                            </span>
                            <span className={`w-5 text-center ${done.has(s.id) ? 'text-emerald-600' : 'text-slate-300'}`} aria-label={done.has(s.id) ? 'fet' : 'pendent'}>
                              {done.has(s.id) ? '✓' : '·'}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </ModalOverlay>
  );
};
