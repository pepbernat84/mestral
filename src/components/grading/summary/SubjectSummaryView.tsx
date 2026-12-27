/**
 * src/components/grading/summary/SubjectSummaryView.tsx
 *
 * Nota final per àrea i trimestre: alumnes × matèries.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: la columna «Nota final» de la graella fa la
 * mitjana de TOTES les activitats del filtre, barrejant Mates amb Català. El
 * que el docent ha de traslladar al GestIB és una nota per àrea i trimestre.
 * Aquesta vista la calcula amb el mateix motor (GroupScorer) i la deixa
 * copiar en format de full de càlcul.
 */

import React, { useMemo, useState } from 'react';
import { printCurrentPage } from '../../../services/native/platform';
import { Activity, Group, Student, getGroupQualitativeLevels, getGroupSubjects, showsQualitativeLevels } from '../../../types/models';
import { GroupScorer } from '../../../services/calculations/group-scoring';
import { formatNota } from '../../../services/calculations/format';
import { isPass } from '../../../services/calculations/round';
import { Clipboard, Check, Printer } from '../../icons/Icons';
import { StudentAvatar } from '../../common/StudentAvatar';
import { activityAreas } from '../../../services/calculations/activity-areas';
import { describeNear, nearNext } from '../../../services/grades/adjusted-grades';
import { AdjustedMark } from '../final-grade/AdjustedMark';

import { useStudentNaming } from '../../common/StudentNaming';
import { useToast } from '../../common/Toast';
import type { GestibChange } from '../../../services/gestib/gestib-transfer';
import { SendAreaGradesModal } from '../../area-grades/SendAreaGradesModal';
import { ReceiveAreaGradesModal } from '../../area-grades/ReceiveAreaGradesModal';
import type { TermKey } from '../../../services/area-grades/area-grades-file';
interface SubjectSummaryViewProps {
  group: Group;
  students: Student[];
  /** Activitats del trimestre seleccionat (sense filtrar per matèria). */
  activities: Activity[];
  scorer: GroupScorer;
  termLabel: string;
  /** Trimestre que es mira (T1, T2, T3, ALL). */
  term: string;
  /** Tot l'alumnat (sense el filtre de cerca), per enviar i rebre notes d'àrea. */
  allStudents?: Student[];
  /** Obre «D'on surt la nota?» d'un alumne i una àrea, on també es pot ajustar. */
  onExplain: (studentId: string, area: string) => void;
  /** Obre «Passar al GestIB pas a pas». */
  onOpenTransfer: () => void;
  /** Notes que ja s'havien passat al GestIB i han canviat. */
  gestibChanges: GestibChange[];
  /** Correu de la sessió de Google (per enviar i rebre per Drive). */
  currentUserEmail?: string;
}

export const SubjectSummaryView: React.FC<SubjectSummaryViewProps> = ({ group, students, activities, scorer, termLabel, term, allStudents, onExplain, onOpenTransfer, gestibChanges, currentUserEmail }) => {
  const [isSendOpen, setIsSendOpen] = useState(false);
  const [isReceiveOpen, setIsReceiveOpen] = useState(false);
  const { display: nameOf } = useStudentNaming();
  const [copied, setCopied] = useState(false);
  /** El que hi ha al GestIB de les notes que hi han canviat, per alumne i àrea. */
  const atGestib = useMemo(
    () => new Map(gestibChanges.filter(c => c.term === term).map(c => [`${c.studentId}|${c.area}`, c.passed])),
    [gestibChanges, term]
  );
  const withLevels = showsQualitativeLevels(group);
  /** Marcar els alumnes que són a poques dècimes del nivell següent (abans d'una avaluació, val la pena mirar-los). */
  const [showNear, setShowNear] = useState(false);

  // Només les matèries que tenen alguna activitat avaluable en aquest filtre.
  const subjects = useMemo(() => {
    const present = new Set([
      ...activities.filter(a => !a.isDeleted && a.evaluationType !== 'ATTENDANCE').flatMap(a => activityAreas(a)),
      // i les que ha enviat un especialista
      ...scorer.receivedAreas(),
    ]);
    return getGroupSubjects(group).filter(s => present.has(s.code));
  }, [activities, group, scorer]);

  const rows = useMemo(
    () =>
      students.map(student => ({
        student,
        bySubject: subjects.map(sub => scorer.areaScore(student.id, activities, sub.code)),
        adjusted: subjects.map(sub => scorer.adjustment(student.id, activities, sub.code)),
        global: scorer.finalScore(student.id, activities),
      })),
    [students, subjects, activities, scorer]
  );

  /** Què li falta per al nivell següent, per alumne i àrea (les ja ajustades i les d'un especialista, no). */
  const near = useMemo(() => {
    const levels = showsQualitativeLevels(group) ? getGroupQualitativeLevels(group) : null;
    const out = new Map<string, string>();
    for (const r of rows) r.bySubject.forEach((v, i) => {
      const area = subjects[i].code;
      const next = v && !r.adjusted[i] && !scorer.receivedFor(r.student.id, area) ? nearNext(v.score, levels) : null;
      if (next) out.set(`${r.student.id}|${area}`, describeNear(next));
    });
    return out;
  }, [rows, subjects, scorer, group]);

  const classAverage = (index: number | 'global') => {
    const values = rows
      .map(r => (index === 'global' ? r.global : r.bySubject[index]))
      .filter((v): v is NonNullable<typeof v> => v !== null)
      .map(v => v.score);
    if (values.length === 0) return null;
    return values.reduce((a, b) => a + b, 0) / values.length;
  };

  const { error: toastError } = useToast();
  const handleCopy = async () => {
    // TSV: s'enganxa directament a un full de càlcul (i al GestIB, cel·la a cel·la).
    const header = ['Alumne/a', ...subjects.map(s => s.label), 'Global'].join('\t');
    const lines = rows.map(r =>
      [
        nameOf(r.student),
        ...r.bySubject.map(v => (v ? formatNota(v.score, 2) + (withLevels && v.levelCode ? ` ${v.levelCode}` : '') : '')),
        r.global ? formatNota(r.global.score, 2) : '',
      ].join('\t')
    );
    try {
      await navigator.clipboard.writeText([header, ...lines].join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toastError('No s\'ha pogut copiar', 'El navegador no ha deixat copiar al porta-retalls. També pots exportar la graella a un full de càlcul.');
    }
  };

  const cell = (v: ReturnType<GroupScorer['finalScore']>) =>
    v ? (
      <span className="inline-flex items-center gap-1.5 tabular-nums">
        <span className={`font-semibold ${!isPass(v.score) ? 'text-rose-700' : 'text-slate-900'}`}>{formatNota(v.score, 2)}</span>
        {withLevels && v.levelCode && (
          <span className={`px-1.5 py-0.5 rounded text-xs font-bold border ${v.color}`}>{v.levelCode}</span>
        )}
      </span>
    ) : (
      <span className="text-slate-500">—</span>
    );

  if (subjects.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        No hi ha activitats avaluables en aquest trimestre.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden print:border-0 print:shadow-none">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">Nota final per àrea · {termLabel}</h2>
          <p className="text-xs text-slate-500">
            Mitjana ponderada de les activitats de cada matèria. És la nota que va al GestIB. Toca'n una per veure d'on surt o ajustar-la.
            {scorer.receivedAreas().length > 0 && <> Les marcades amb <span className="text-violet-700 font-semibold">●</span> les ha enviat un especialista.</>}
          </p>
          {near.size > 0 && (
            <button type="button" aria-pressed={showNear} onClick={() => setShowNear(v => !v)} data-testid="near-toggle"
              title="Notes a dues dècimes o menys del nivell següent"
              className={`mt-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${showNear ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'}`}>
              A la frontera ({near.size})
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <button
            type="button"
            onClick={() => setIsSendOpen(true)}
            disabled={subjects.length === 0}
            data-testid="send-area-grades-open"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition disabled:opacity-50"
            title="Especialistes: enviar la nota de les teves àrees al tutor, sense obrir-li la classe"
          >
            <span>Enviar al tutor</span>
          </button>
          <button
            type="button"
            onClick={() => setIsReceiveOpen(true)}
            data-testid="receive-area-grades-open"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition"
            title="Tutors: posar a la classe les notes que t'ha enviat un especialista"
          >
            <span>Rebre notes</span>
          </button>
          <button
            type="button"
            onClick={onOpenTransfer}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition"
            title="Alumne per alumne, en l'ordre del GestIB, amb una marca de «fet»"
          >
            <span>Passar al GestIB pas a pas</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition"
            title="Copiar la taula per enganxar-la a un full de càlcul"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Clipboard className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copiat' : 'Copiar taula'}</span>
          </button>
          <button
            type="button"
            onClick={() => { printCurrentPage().catch(err => console.error('[Per àrea] Error en imprimir:', err)); }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition"
            title="Imprimir"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir</span>
          </button>
        </div>
      </div>

      <h2 className="hidden print:block text-base font-bold px-4 pt-4">{group.name} · Nota final per àrea · {termLabel}</h2>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <caption className="sr-only">Nota final per àrea i alumne, {termLabel}</caption>
          <thead>
            <tr className="bg-slate-50 text-slate-600">
              <th scope="col" className="text-left px-4 py-2.5 font-semibold sticky left-0 bg-slate-50 z-10 min-w-[200px]">Alumne/a</th>
              {subjects.map(s => (
                <th key={s.code} scope="col" className="px-3 py-2.5 font-semibold text-center whitespace-nowrap">{s.shortLabel}</th>
              ))}
              <th scope="col" className="px-3 py-2.5 font-semibold text-center border-l border-slate-200">Global</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(r => (
              <tr key={r.student.id} className="hover:bg-slate-50/60">
                <th scope="row" className="text-left px-4 py-2 font-medium text-slate-800 sticky left-0 bg-white z-10">
                  <span className="flex items-center gap-2">
                    <StudentAvatar student={r.student} size="xs" />
                    {nameOf(r.student)}
                  </span>
                </th>
                {r.bySubject.map((v, i) => {
                  const rec = scorer.receivedFor(r.student.id, subjects[i].code);
                  const passed = atGestib.get(`${r.student.id}|${subjects[i].code}`);
                  const adjusted = r.adjusted[i];
                  const gap = showNear ? near.get(`${r.student.id}|${subjects[i].code}`) : undefined;
                  return (
                    <td key={subjects[i].code} className={`p-1 text-center ${gap ? 'bg-sky-50' : ''}`}>
                      <button type="button" onClick={() => onExplain(r.student.id, subjects[i].code)} data-testid="area-final"
                        className="w-full px-2 py-1 rounded-lg hover:bg-sky-100/70 print:p-0">
                      <span className="sr-only">{nameOf(r.student)}, {subjects[i].shortLabel}: </span>
                      <span className="inline-flex items-center gap-1">
                        {adjusted && <AdjustedMark outdated={adjusted.outdated} />}
                        {cell(v)}
                        {rec && <span className="text-violet-700 text-[10px]" title={`Enviada per ${rec.entry.teacherName} (${rec.entry.sourceGroupName})`} aria-label={`Nota enviada per ${rec.entry.teacherName}`} data-testid="received-mark">●</span>}
                      </span>
                      {passed !== undefined && (
                        <span className="block mt-0.5 font-semibold text-amber-800 whitespace-nowrap print:hidden" title="La nota ha canviat des que la vas passar al GestIB">
                          Al GestIB: {passed || 'sense nota'}
                        </span>
                      )}
                      {adjusted && (
                        <span className={`block mt-0.5 whitespace-nowrap print:hidden ${adjusted.outdated ? 'font-semibold text-amber-800' : 'text-slate-600'}`}>
                          {adjusted.outdated ? 'ara el càlcul' : 'el càlcul'} {adjusted.calculated ? `dona ${formatNota(adjusted.calculated.score, 2)}` : 'no en dona cap'}
                        </span>
                      )}
                      {gap && <span className="block mt-0.5 font-semibold text-sky-800 whitespace-nowrap print:hidden">{gap}</span>}
                      </button>
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-center border-l border-slate-200 bg-slate-50/50">{cell(r.global)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 text-slate-700 font-semibold border-t-2 border-slate-200">
              <th scope="row" className="text-left px-4 py-2 sticky left-0 bg-slate-50 z-10 uppercase tracking-wider text-xs">Mitjana de classe</th>
              {subjects.map((s, i) => (
                <td key={s.code} className="px-3 py-2 text-center tabular-nums">{formatNota(classAverage(i), 1)}</td>
              ))}
              <td className="px-3 py-2 text-center tabular-nums border-l border-slate-200">{formatNota(classAverage('global'), 1)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {isSendOpen && (
        <SendAreaGradesModal
          group={group}
          students={allStudents ?? students}
          activities={activities}
          subjects={subjects.filter(s => !scorer.receivedAreas().includes(s.code))}
          scorer={scorer}
          term={term as TermKey}
          currentUserEmail={currentUserEmail}
          onClose={() => setIsSendOpen(false)}
        />
      )}
      {isReceiveOpen && (
        <ReceiveAreaGradesModal group={group} students={allStudents ?? students} canUseDrive={!!currentUserEmail} onClose={() => setIsReceiveOpen(false)} />
      )}
    </div>
  );
};
