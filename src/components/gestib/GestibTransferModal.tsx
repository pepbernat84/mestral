/**
 * src/components/gestib/GestibTransferModal.tsx
 *
 * «Passar al GestIB pas a pas»: una àrea rere l'altra, alumne per alumne en
 * l'ordre del GestIB, amb el nivell ben gros i una marca de «fet» que es recorda.
 * El que ha canviat després d'haver-ho passat surt primer, amb el que hi ha al GestIB.
 * Vegeu services/gestib/gestib-transfer.ts.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { useToast } from '../common/Toast';
import { AlertTriangle, Check, ChevronLeft, ChevronRight } from '../icons/Icons';
import { GestibMark, Group, Student, getGroupQualitativeLevels, showsQualitativeLevels } from '../../types/models';
import { Term, TERM_LABEL, TERMS, termAreaKey } from '../../services/calculations/term-area';
import { withEntry } from '../../services/students/student-entries';
import { formatNota } from '../../services/calculations/format';
import { GestibTransfer, describeChange, firstToDo, gestibName, gestibOrder, nextToDo } from '../../services/gestib/gestib-transfer';
import { describeNear, nearNext } from '../../services/grades/adjusted-grades';
import { saveGestibMarks } from '../../db/operations';
import { stableStringify } from '../../services/gdrive/stable-json';
import type { TransferStart } from './useGestibChanges';

const TERM_TAB: Record<Term, string> = { T1: '1r trim.', T2: '2n trim.', T3: '3r trim.', ALL: 'Tot el curs' };

interface GestibTransferModalProps {
  onClose: () => void;
  group: Group;
  /** Tot l'alumnat de la classe, encara que la graella el tengui filtrat. */
  students: Student[];
  transfer: GestibTransfer;
  start: TransferStart;
  userEmail?: string;
  /** Obre «D'on surt la nota?» d'aquest alumne, on es pot ajustar. */
  onAdjust: (studentId: string, term: Term, area: string) => void;
}

type PendingMark = { studentId: string; key: string; mark: GestibMark | null };

/**
 * L'alumnat amb el que s'acaba d'apuntar, sense esperar que torni de la base de dades:
 * prement Retorn de pressa, el següent alumne s'ha de triar sabent que aquest ja està fet.
 */
function useMarks(students: Student[], userEmail?: string) {
  const { error: toastError } = useToast();
  const [pending, setPending] = useState<PendingMark[]>([]);
  // El que ja hi és no ha de tapar el que un altre docent hi pugui canviar després
  useEffect(() => {
    const byId = new Map(students.map(s => [s.id, s]));
    setPending(list => {
      const waiting = list.filter(p => stableStringify(byId.get(p.studentId)?.gestibMarks?.[p.key] ?? null) !== stableStringify(p.mark));
      return waiting.length === list.length ? list : waiting;
    });
  }, [students]);
  const view = useMemo(
    () => (pending.length === 0 ? students : students.map(s => pending.reduce((out, p) => (p.studentId === s.id ? withEntry(out, 'gestibMarks', p.key, p.mark) : out), s))),
    [students, pending]
  );
  const save = (key: string, marks: Map<string, GestibMark | null>) => {
    const mine = (p: PendingMark) => p.key === key && marks.has(p.studentId);
    setPending(list => [...list.filter(p => !mine(p)), ...[...marks].map(([studentId, mark]) => ({ studentId, key, mark }))]);
    return saveGestibMarks(key, marks, userEmail).catch(err => {
      setPending(list => list.filter(p => !mine(p)));
      toastError('No s\'ha pogut apuntar', `${err?.message ?? 'Error desconegut'}. Torna-ho a provar.`);
    });
  };
  return { view, save };
}

export const GestibTransferModal: React.FC<GestibTransferModalProps> = ({ onClose, group, students, transfer, start, userEmail, onAdjust }) => {
  const { toast, clear } = useToast();
  const { view, save } = useMarks(students, userEmail);
  const ordered = useMemo(() => gestibOrder(view), [view]);

  /** On es comença a cada trimestre i àrea: pel que ha canviat i, si no, pel que falta. */
  const placeFor = ({ term, area, studentId }: TransferStart) => {
    const subjects = transfer.subjects(ordered, term);
    const statusesOf = (code: string) => ordered.map(s => transfer.status(s, term, code));
    const code = subjects.find(s => s.code === area)?.code
      ?? subjects.find(s => statusesOf(s.code).includes('CHANGED'))?.code
      ?? subjects.find(s => statusesOf(s.code).includes('PENDING'))?.code
      ?? subjects[0]?.code ?? '';
    return { term, area: code as string, studentId: studentId ?? ordered[Math.max(0, firstToDo(statusesOf(code)))]?.id };
  };
  // (l'alumne, i no el número de fila: si mentrestant n'arriba un de nou d'un altre docent, no s'ha de moure)
  const [{ term, area, studentId }, setPlace] = useState(() => placeFor(start));

  const subjects = useMemo(() => transfer.subjects(ordered, term), [transfer, ordered, term]);
  const statuses = useMemo(() => ordered.map(s => transfer.status(s, term, area)), [transfer, ordered, term, area]);
  const progress = useMemo(() => subjects.map(subject => {
    const list = ordered.map(s => transfer.status(s, term, subject.code));
    return { subject, done: list.filter(s => s === 'DONE').length, changed: list.filter(s => s === 'CHANGED').length };
  }), [transfer, ordered, term, subjects]);
  const changes = useMemo(() => transfer.changes(ordered), [transfer, ordered]);
  /** Trimestres i àrees amb canvis, amb quants n'hi ha. */
  const changedPlaces = useMemo(() => {
    const out = new Map<string, { term: Term; area: string; count: number }>();
    for (const c of changes) {
      const key = termAreaKey(c.term, c.area);
      out.set(key, { term: c.term, area: c.area, count: (out.get(key)?.count ?? 0) + 1 });
    }
    return [...out.values()];
  }, [changes]);

  const total = ordered.length;
  const index = Math.max(0, ordered.findIndex(s => s.id === studentId));
  const student: Student | undefined = ordered[index];
  const status = statuses[index];
  const subject = subjects.find(s => s.code === area);
  const key = termAreaKey(term, area);
  const grade = student ? transfer.grade(student.id, term, area) : null;
  const mark = student ? transfer.mark(student.id, term, area) : '';
  const passed = student?.gestibMarks?.[key];
  const adjustment = student ? transfer.adjustment(student.id, term, area) : null;
  const isReceived = !!student && transfer.isReceived(student.id, term, area);
  /** A poques dècimes del nivell següent: és el moment de mirar-s'ho. */
  const near = grade && !adjustment && !isReceived ? nearNext(grade.score, showsQualitativeLevels(group) ? getGroupQualitativeLevels(group) : null) : null;
  const doneCount = statuses.filter(s => s === 'DONE').length;
  const changedCount = statuses.filter(s => s === 'CHANGED').length;
  const allDone = total > 0 && doneCount === total;
  const nextArea = allDone ? progress.find(p => p.changed > 0) ?? progress.find(p => p.done < total) : undefined;

  /**
   * El focus torna a la finestra, perquè Retorn marqui l'alumne que es veu. Si es quedava al
   * botó que s'acabava de clicar («Següent»), Retorn el tornava a prémer; i si el botó
   * desapareixia, Esc i Retorn deixaven d'anar.
   */
  const panelRef = useRef<HTMLDivElement>(null);
  const refocus = () => panelRef.current?.focus({ preventScroll: true });

  const goTo = (to: TransferStart) => { setPlace(placeFor(to)); refocus(); };
  const goToStudent = (i: number) => {
    const target = ordered[Math.min(total - 1, Math.max(0, i))];
    if (target) setPlace(place => ({ ...place, studentId: target.id }));
  };
  /** «Anterior» i «Següent»: amb el teclat, el focus es queda al botó per tornar-lo a prémer. */
  const step = (e: React.MouseEvent, i: number) => {
    goToStudent(i);
    if (e.detail > 0 || i <= 0 || i >= total - 1) refocus();
  };

  /** Apunta el que hi ha al GestIB d'aquest alumne i passa al següent que toqui mirar. */
  const saveAndNext = (value: GestibMark) => {
    if (!student || !subject) return; // (un trimestre sense activitats: no es veu cap alumne)
    refocus();
    void save(key, new Map([[student.id, value]]));
    const next = nextToDo(statuses, index);
    if (next >= 0) goToStudent(next);
  };
  const markAndNext = () => {
    if (status === 'DONE') { const next = nextToDo(statuses, index); if (next >= 0) goToStudent(next); return; }
    if (status) saveAndNext({ mark });
  };
  const unmark = () => {
    if (!student) return;
    refocus();
    void save(key, new Map([[student.id, null]]));
  };
  const startOver = () => {
    const previous = new Map(ordered.flatMap(s => (s.gestibMarks?.[key] ? [[s.id, s.gestibMarks[key]] as const] : [])));
    refocus();
    void save(key, new Map([...previous.keys()].map(id => [id, null])));
    if (ordered[0]) goToStudent(0);
    toast({
      variant: 'info',
      key: 'gestib-start-over',
      title: `${subject?.shortLabel}: tornes a començar`,
      action: { label: 'Desfer', onClick: () => { void save(key, previous); refocus(); } },
    });
  };
  // (en tancar la finestra, aquell «Desfer» ja no hi és per veure què fa)
  useEffect(() => () => clear('gestib-start-over'), [clear]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      if ((e.target as HTMLElement).closest('button')) return; // el botó fa la seva feina
      e.preventDefault();
      if (!e.repeat) markAndNext(); // (mantenir la tecla premuda marcava mitja classe)
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); goToStudent(index + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); goToStudent(index - 1); }
  };

  const showMark = (value: string) => value || 'sense nota';

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-sm">
      <div ref={panelRef} tabIndex={-1} data-autofocus onKeyDown={onKey} className="outline-none bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden border border-slate-200">
        <ModalHeader
          title={<>Passar les notes al GestIB · {TERM_LABEL[term]}</>}
          subtitle={subject && <>
            Al GestIB, obre l'avaluació de <strong>{group.name}</strong> i la matèria <strong>{subject.label}</strong>.
            <span className="hidden sm:inline"> Aquí tens l'alumnat en el mateix ordre (per llinatges). Posa la nota i prem <kbd className="px-1 border rounded bg-slate-50">Retorn</kbd> per marcar-la com a feta.</span>
          </>}
          onClose={onClose}
        />

        <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden md:flex">
          {/* Trimestre i àrees */}
          <div className="md:w-60 shrink-0 md:overflow-y-auto border-b md:border-b-0 md:border-r border-slate-100 p-3 space-y-3">
            <div role="group" aria-label="Trimestre" className="grid grid-cols-4 md:grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl">
              {TERMS.map(t => {
                const n = changes.filter(c => c.term === t).length;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={t === term}
                    onClick={() => goTo({ term: t, area })}
                    className={`flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap border transition ${
                      t === term ? 'bg-white text-sky-900 border-sky-100 shadow-2xs' : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {TERM_TAB[t]}
                    {n > 0 && <><span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" /><span className="sr-only">({n} per canviar)</span></>}
                  </button>
                );
              })}
            </div>
            {subjects.length > 0 && (
              <nav aria-label="Àrees">
                <ul className="flex md:flex-col gap-1.5 overflow-x-auto">
                  {progress.map(({ subject: s, done, changed }) => {
                    const current = s.code === area;
                    return (
                      <li key={s.code}>
                        <button
                          type="button"
                          onClick={() => goTo({ term, area: s.code })}
                          aria-current={current ? 'true' : undefined}
                          className={`w-full text-left px-3 py-2 rounded-xl text-sm whitespace-nowrap transition ${
                            current ? 'bg-sky-600 text-white font-semibold' : 'hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          <span className="block truncate">{s.shortLabel}</span>
                          <span className={`text-xs ${current ? 'text-white' : changed > 0 ? 'text-amber-800 font-semibold' : done === total ? 'text-emerald-700 font-semibold' : 'text-slate-500'}`}>
                            {changed > 0 ? (changed === 1 ? '1 ha canviat' : `${changed} han canviat`) : done === total ? '✓ Feta' : `${done} de ${total}`}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            )}
          </div>

          {/* Alumne actual */}
          <div className="flex-1 min-w-0 p-4 sm:p-5 md:overflow-y-auto grid grid-cols-1 content-start gap-4">
            {/* Si l'única que ha canviat és la que es veu, ja ho diu la seva targeta. Al mòbil no hi cap: ho diuen els botons de dalt */}
            {changes.some(c => c.term !== term || c.area !== area || c.studentId !== student?.id) && (
              <div className="hidden sm:block p-3 rounded-xl bg-amber-50 border border-amber-300 text-sm text-amber-900 space-y-2" data-testid="gestib-changes-notice">
                <p>
                  {changes.length === 1
                    ? <><strong>1 nota que ja havies passat ha canviat.</strong> Al GestIB encara hi ha la d'abans.</>
                    : <><strong>{changes.length} notes que ja havies passat han canviat.</strong> Al GestIB encara hi ha les d'abans.</>}
                </p>
                {changedPlaces.some(p => p.term !== term || p.area !== area) && (
                  <div className="flex flex-wrap gap-1.5">
                    {changedPlaces.map(p => {
                      const current = p.term === term && p.area === area;
                      return (
                        <button key={termAreaKey(p.term, p.area)} type="button" onClick={() => goTo(p)} aria-current={current ? 'true' : undefined}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${current ? 'bg-amber-200 border-amber-500 text-amber-950' : 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100'}`}>
                          {transfer.areaName(p.area)} · {TERM_TAB[p.term]} ({p.count})
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {subjects.length === 0 || !student ? (
              <p className="p-6 text-center text-sm text-slate-600">
                {term === 'ALL' ? 'Encara no hi ha cap activitat.' : `Encara no hi ha cap activitat del ${TERM_LABEL[term]}.`}
              </p>
            ) : (
              <>
                {term === 'ALL' && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
                    Aquesta és la nota de <strong>tot el curs</strong>, la de l'avaluació final. Si passes un trimestre, tria'l abans de començar.
                  </div>
                )}
                {allDone && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                    <span>✓ Ja has passat totes les notes de {subject?.shortLabel}{nextArea ? '.' : ` i les de les altres àrees (${TERM_LABEL[term]}).`}</span>
                    {nextArea && (
                      <button type="button" onClick={() => goTo({ term, area: nextArea.subject.code })} className="btn btn-secondary">
                        Continuar amb {nextArea.subject.shortLabel} <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 p-4 sm:p-6 text-center space-y-3" aria-live="polite">
                  <div className="text-xs font-semibold text-slate-500">
                    Alumne {index + 1} de {total}
                    {student.gestibId && <span className="ml-2 tabular-nums text-slate-500">{student.gestibId}</span>}
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-slate-900">{gestibName(student)}</div>
                  {/* Sempre la mateixa alçada: els botons no s'han de moure de lloc d'un alumne a l'altre */}
                  <div className="min-h-24 flex flex-col items-center justify-center gap-1">
                    {!grade ? (
                      <span className="text-sm font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                        Sense nota de {subject?.shortLabel}{term === 'ALL' ? '' : ' aquest trimestre'}
                      </span>
                    ) : mark === grade.levelCode ? (
                      <>
                        <span className={`text-4xl sm:text-5xl font-bold px-6 py-2 rounded-2xl border-2 ${grade.color}`}>{mark}</span>
                        <span className="text-sm text-slate-600">{grade.levelLabel} · {formatNota(grade.score, 2)}</span>
                      </>
                    ) : (
                      <>
                        <span className="text-5xl font-bold text-slate-900 tabular-nums">{mark}</span>
                        <span className="text-sm text-slate-600">Mitjana {formatNota(grade.score, 2)} (arrodonida a l'enter)</span>
                      </>
                    )}
                    {near && <span className="text-sm font-semibold text-sky-800">{describeNear(near)}</span>}
                    {adjustment && (
                      <span className={`text-sm ${adjustment.outdated ? 'font-semibold text-amber-800' : 'text-slate-600'}`} data-testid="gestib-adjusted">
                        Ajustada: {adjustment.outdated ? 'ara el càlcul' : 'el càlcul'} {adjustment.calculated ? `dona ${formatNota(adjustment.calculated.score, 2)}` : 'no en dona cap'}
                      </span>
                    )}
                  </div>
                  {status === 'CHANGED' && passed && (
                    <div>
                      <span className="inline-flex items-start gap-2 text-left text-sm text-amber-950 bg-amber-100 border border-amber-400 rounded-xl px-3 py-2" data-testid="gestib-changed">
                        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                        <span><strong>Ha canviat des que la vas passar.</strong> Al GestIB {describeChange({ passed: passed.mark, now: mark })}.</span>
                      </span>
                    </div>
                  )}
                  {status === 'DONE' && passed && passed.mark !== mark && (
                    <p className="text-sm text-slate-600">Al GestIB hi {passed.mark ? `ha ${passed.mark}` : 'és sense nota'}{passed.keptFor === mark ? ', i has triat deixar-ho així' : ''}.</p>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button type="button" onClick={e => step(e, index - 1)} disabled={index === 0} className="btn btn-secondary">
                      <ChevronLeft size={16} aria-hidden="true" /> <span className="sr-only sm:not-sr-only">Anterior</span>
                    </button>
                    {status === 'DONE' ? (
                      <button key="undo" type="button" onClick={unmark} className="btn bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100">
                        <Check size={16} aria-hidden="true" /> Fet (desfer)
                      </button>
                    ) : (
                      <button key="mark" type="button" onClick={markAndNext} className="btn btn-primary">
                        <Check size={16} aria-hidden="true" /> {status === 'CHANGED' ? 'Ja l\'he canviada' : 'Fet, el següent'}
                      </button>
                    )}
                    <button type="button" onClick={e => step(e, index + 1)} disabled={index >= total - 1} className="btn btn-secondary">
                      <span className="sr-only sm:not-sr-only">Següent</span> <ChevronRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                  {status === 'CHANGED' && passed && (
                    <button type="button" onClick={() => saveAndNext({ mark: passed.mark, keptFor: mark })} className="text-sm text-slate-600 hover:text-slate-900 underline"
                      title="Per exemple, si l'avaluació ja està tancada. No se't tornarà a avisar si no torna a canviar.">
                      {passed.mark ? `Deixar-hi ${passed.mark}` : 'Deixar-ho sense nota'} al GestIB
                    </button>
                  )}
                  {!isReceived && (
                    // (el focus torna a la finestra i no a aquest botó: després, Retorn ha de marcar l'alumne)
                    <button type="button" onClick={() => { refocus(); onAdjust(student.id, term, area); }} className="block mx-auto text-sm text-sky-700 hover:text-sky-900 underline">
                      {adjustment ? 'Canviar l\'ajust' : 'Ajustar la nota'}
                    </button>
                  )}
                </div>

                {/* Llista: per saltar a qualsevol alumne */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-1.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {subject?.label} · {doneCount > 0 ? `${doneCount} de ${total} fets` : 'cap de fet'}{changedCount > 0 ? ` · ${changedCount} per canviar` : ''}
                    </h4>
                    {doneCount + changedCount > 0 && (
                      <button type="button" onClick={startOver} className="text-xs text-slate-500 hover:text-slate-800 underline">
                        Tornar a començar aquesta àrea
                      </button>
                    )}
                  </div>
                  <ol className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {ordered.map((s, i) => {
                      const st = statuses[i];
                      const value = transfer.mark(s.id, term, area);
                      return (
                        <li key={s.id}>
                          <button type="button" onClick={() => { goToStudent(i); refocus(); }} aria-current={i === index ? 'true' : undefined}
                            className={`w-full flex items-center gap-3 px-3 py-2 text-left text-sm ${i === index ? 'bg-sky-50' : 'hover:bg-slate-50'}`}>
                            <span className="w-6 text-right text-xs text-slate-500 tabular-nums">{i + 1}</span>
                            <span className="flex-1 truncate text-slate-800">{gestibName(s)}</span>
                            <span className={`text-xs font-semibold tabular-nums whitespace-nowrap ${st === 'CHANGED' || !value ? 'text-amber-800' : 'text-slate-700'}`}>
                              {st === 'CHANGED' && <>{showMark(s.gestibMarks?.[key]?.mark ?? '')} <span aria-hidden="true">→</span><span className="sr-only"> al GestIB, ara </span> </>}
                              {showMark(value)}
                            </span>
                            <span className={`w-5 text-center font-bold ${st === 'DONE' ? 'text-emerald-600' : st === 'CHANGED' ? 'text-amber-700' : 'text-slate-300'}`} role="img"
                              aria-label={st === 'DONE' ? 'fet' : st === 'CHANGED' ? 'ha canviat' : 'pendent'}>
                              {st === 'DONE' ? '✓' : st === 'CHANGED' ? '!' : '·'}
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
