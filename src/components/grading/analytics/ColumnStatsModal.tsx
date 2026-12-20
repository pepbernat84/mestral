/**
 * src/components/grading/analytics/ColumnStatsModal.tsx
 *
 * Estadístiques d'una activitat: amb nota, mitjana, mediana, mínim i màxim,
 * aprovats i suspesos, i la distribució de les notes (histograma de 0 a 10).
 * A les qualitatives, també quants n'hi ha de cada nivell. Tocar una barra
 * diu quins alumnes hi ha.
 *
 * Colors: sky-600 (aprovat) i rose-600 (suspès), validats per contrast i
 * daltonisme; el color no va mai sol (llegenda i text).
 */

import React, { useMemo, useState } from 'react';
import type { Activity, QualitativeLevelOption, Student } from '../../../types/models';
import { ModalOverlay } from '../../common/ModalOverlay';
import { ModalHeader } from '../../common/ModalHeader';
import { BarChart2 } from '../../icons/Icons';
import { formatNota } from '../../../services/calculations/format';
import { PASS_MARK, binLabel, columnStats } from '../../../services/calculations/column-stats';

const PASS = '#0284c7';
const FAIL = '#e11d48';

interface Props {
  activity: Activity;
  code: string;
  /** Alumnes que fan l'activitat. */
  students: Student[];
  nameOf: (s: Student) => string;
  scoreOf: (studentId: string) => number | null;
  markOf: (studentId: string) => 'NP' | 'EXEMPT' | null;
  /** Nivell posat (qualitatives) i els nivells de l'activitat. */
  levelOf?: (studentId: string) => string | null;
  levels?: QualitativeLevelOption[];
  onClose: () => void;
}

export const ColumnStatsModal: React.FC<Props> = ({ activity, code, students, nameOf, scoreOf, markOf, levelOf, levels, onClose }) => {
  const stats = useMemo(
    () => columnStats(students.map(s => ({ id: s.id, score: scoreOf(s.id), mark: markOf(s.id) }))),
    [students, scoreOf, markOf]
  );
  const [picked, setPicked] = useState<{ title: string; ids: string[] } | null>(null);
  const byId = useMemo(() => new Map(students.map(s => [s.id, s])), [students]);
  const maxBin = Math.max(1, ...stats.bins.map(b => b.length));
  const pending = stats.total - stats.graded - stats.exempt;

  const levelCounts = useMemo(() => {
    if (!levelOf || !levels?.length) return null;
    return levels.map(l => ({ level: l, ids: students.filter(s => levelOf(s.id) === l.code).map(s => s.id) }));
  }, [levelOf, levels, students]);

  const tile = (label: string, value: string, hint?: string) => (
    <div className="rounded-xl border border-slate-200 px-3 py-2">
      <div className="text-xs text-slate-600">{label}</div>
      <div className="text-lg font-semibold text-slate-900 tabular-nums leading-tight">{value}</div>
      {hint && <div className="text-xs text-slate-500">{hint}</div>}
    </div>
  );
  const fmt = (n: number | null) => (n === null ? '—' : formatNota(n, 2));

  return (
    <ModalOverlay onClose={onClose} closeOnBackdrop className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="column-stats" className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <ModalHeader icon={BarChart2} title="Estadístiques" subtitle={`${code} · ${activity.title}`} onClose={onClose} />
        <div className="p-5 space-y-4 overflow-y-auto">
          {stats.graded === 0 ? (
            <p className="text-sm text-slate-600">Encara no hi ha cap nota en aquesta activitat.</p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="column-stats-tiles">
                {tile('Amb nota', `${stats.graded} de ${stats.total - stats.exempt}`, pending > 0 ? `${pending} sense nota` : undefined)}
                {tile('Mitjana', fmt(stats.mean))}
                {tile('Mediana', fmt(stats.median))}
                {tile('Mínim – màxim', `${fmt(stats.min)} – ${fmt(stats.max)}`)}
              </div>

              {/* Aprovats i suspesos: una barra partida, amb el text al costat */}
              <div>
                <div className="flex justify-between text-xs text-slate-700 mb-1" data-testid="column-stats-pass">
                  <span><span className="inline-block w-2.5 h-2.5 rounded-sm align-middle mr-1" style={{ background: PASS }} />Aproven (≥ {PASS_MARK}): <strong className="tabular-nums">{stats.passed}</strong> ({Math.round((stats.passed / stats.graded) * 100)} %)</span>
                  <span><span className="inline-block w-2.5 h-2.5 rounded-sm align-middle mr-1" style={{ background: FAIL }} />Suspenen: <strong className="tabular-nums">{stats.failed}</strong>{stats.np > 0 ? ` (${stats.np} NP)` : ''}</span>
                </div>
                <div className="flex h-2.5 gap-0.5 rounded-full overflow-hidden" aria-hidden="true">
                  {stats.passed > 0 && <div style={{ flexGrow: stats.passed, background: PASS }} />}
                  {stats.failed > 0 && <div style={{ flexGrow: stats.failed, background: FAIL }} />}
                </div>
              </div>

              {/* Histograma */}
              <figure>
                <figcaption className="text-xs font-semibold text-slate-700 mb-2">Distribució de les notes</figcaption>
                <div className="flex items-end gap-1 h-36 border-b border-slate-300" role="group" aria-label="Distribució de les notes per trams d'un punt">
                  {stats.bins.map((ids, i) => {
                    const h = (ids.length / maxBin) * 100;
                    const isPicked = picked?.title === binLabel(i);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setPicked(isPicked ? null : { title: binLabel(i), ids })}
                        disabled={ids.length === 0}
                        title={`De ${binLabel(i).replace('–', ' a ')}: ${ids.length} ${ids.length === 1 ? 'alumne' : 'alumnes'}`}
                        aria-label={`De ${binLabel(i).replace('–', ' a ')}: ${ids.length} ${ids.length === 1 ? 'alumne' : 'alumnes'}`}
                        data-testid="histogram-bar"
                        data-count={ids.length}
                        className="flex-1 h-full flex flex-col justify-end items-center group disabled:cursor-default"
                      >
                        {ids.length > 0 && <span className="text-[11px] tabular-nums text-slate-700 mb-0.5">{ids.length}</span>}
                        <span
                          className={`w-full rounded-t ${isPicked ? 'ring-2 ring-offset-1 ring-slate-800' : ''} group-hover:opacity-80`}
                          style={{ height: `${h}%`, minHeight: ids.length ? 3 : 0, background: i < PASS_MARK ? FAIL : PASS }}
                        />
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-1 mt-1" aria-hidden="true">
                  {stats.bins.map((_, i) => <span key={i} className="flex-1 text-center text-[10px] text-slate-500 tabular-nums">{i}</span>)}
                </div>
              </figure>

              {levelCounts && (
                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-1.5">Per nivells</p>
                  <div className="flex flex-wrap gap-1.5" data-testid="column-stats-levels">
                    {levelCounts.map(({ level, ids }) => (
                      <button
                        key={level.code}
                        type="button"
                        disabled={ids.length === 0}
                        onClick={() => setPicked(picked?.title === level.code ? null : { title: level.code, ids })}
                        className={`h-8 px-2.5 rounded-lg border text-xs font-semibold tabular-nums ${level.color || 'bg-slate-50 border-slate-200'} disabled:opacity-50`}
                        title={level.label}
                      >
                        {level.shortLabel || level.code}: {ids.length}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="text-xs text-slate-700 min-h-[2.5rem]" aria-live="polite" data-testid="column-stats-picked">
                {picked ? (
                  <><strong>{picked.title}</strong>: {picked.ids.map(id => byId.get(id)).filter(Boolean).map(s => `${nameOf(s!)} (${fmt(scoreOf(s!.id))})`).join(' · ')}</>
                ) : (
                  <span className="text-slate-500">Toca una barra per veure quins alumnes hi ha.</span>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </ModalOverlay>
  );
};
