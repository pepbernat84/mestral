/**
 * src/components/grading/analytics/ClassKpiBar.tsx
 *
 * Resum de la classe damunt la graella: mitjana del grup i distribució
 * d'assoliment. Tota la resta (nombre d'alumnes, activitats, pesos) és una
 * línia de metadades.
 *
 * PER QUÈ AQUESTA FORMA: la versió anterior tenia quatre targetes del mateix
 * pes visual («Cens d'alumnat», «Activitats & càrrega · 3x pes»...) que a
 * mòbil ocupaven 900 px abans d'arribar a la graella. Els docents del panell
 * de revisió van coincidir que no les feien servir. A mòbil el resum queda
 * plegat en una sola línia.
 */

import React, { useMemo, useState } from 'react';
import { Student, Activity } from '../../../types/models';
import { ChevronDown } from '../../icons/Icons';
import { formatNota } from '../../../services/calculations/format';

export interface ClassKpiBarProps {
  students: Student[];
  filteredActivities: Activity[];
  getStudentScore: (studentId: string) => { score: number; levelCode: string; levelLabel: string } | null;
  getActivityAverage: (activity: Activity) => number | null;
  /** false en grups numèrics: es mostra «aprovats» en lloc de la distribució AE/AN/AS/NA */
  withLevels?: boolean;
  className?: string;
}

const LEVELS: Array<{ code: 'AE' | 'AN' | 'AS' | 'NA'; bar: string; text: string }> = [
  { code: 'AE', bar: 'bg-emerald-500', text: 'text-emerald-700' },
  { code: 'AN', bar: 'bg-sky-500', text: 'text-sky-700' },
  { code: 'AS', bar: 'bg-amber-400', text: 'text-amber-700' },
  { code: 'NA', bar: 'bg-rose-500', text: 'text-rose-700' },
];

export const ClassKpiBar: React.FC<ClassKpiBarProps> = ({
  students,
  filteredActivities,
  getStudentScore,
  getActivityAverage,
  withLevels = true,
  className = '',
}) => {
  // Plegat per defecte a mòbil (el docent hi va a posar notes, no a mirar estadístiques).
  const [isOpenOnMobile, setIsOpenOnMobile] = useState(false);

  const stats = useMemo(() => {
    let totalScore = 0;
    let graded = 0;
    const counts = { AE: 0, AN: 0, AS: 0, NA: 0 };

    let passedNumeric = 0;

    students.forEach(s => {
      const res = getStudentScore(s.id);
      if (res !== null && !isNaN(res.score)) {
        totalScore += res.score;
        graded++;
        if (res.score >= 5) passedNumeric++;
        const code = (['AE', 'AN', 'AS'].includes(res.levelCode) ? res.levelCode : 'NA') as keyof typeof counts;
        counts[code]++;
      }
    });

    const average = graded > 0 ? totalScore / graded : null;
    const passed = withLevels ? counts.AE + counts.AN + counts.AS : passedNumeric;
    return { average, graded, counts, passed };
  }, [students, getStudentScore, withLevels]);

  const sparkline = useMemo(() => {
    const points = filteredActivities
      .map(getActivityAverage)
      .filter((v): v is number => v !== null && !isNaN(v));
    if (points.length < 2) return null;
    const width = 120, height = 32, pad = 3;
    const coords = points.map((val, idx) => ({
      x: pad + (idx / (points.length - 1)) * (width - 2 * pad),
      y: height - pad - (val / 10) * (height - 2 * pad),
    }));
    const pathD = coords.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
    return { pathD, last: coords[coords.length - 1] };
  }, [filteredActivities, getActivityAverage]);

  const totalWeight = filteredActivities.reduce((acc, a) => acc + (a.weight ?? 1), 0);

  return (
    <div className={className}>
      {/* Línia de resum: sempre visible. A mòbil és l'únic que es veu fins que es desplega. */}
      <button
        type="button"
        onClick={() => setIsOpenOnMobile(v => !v)}
        className="w-full flex items-center justify-between gap-3 text-[11px] text-slate-600 sm:cursor-default"
        aria-expanded={isOpenOnMobile}
        aria-controls="class-kpi-cards"
      >
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span><strong className="text-slate-800">{students.length}</strong> alumnes</span>
          <span className="text-slate-400">·</span>
          <span><strong className="text-slate-800">{filteredActivities.length}</strong> activitats al filtre</span>
          <span className="text-slate-400">·</span>
          <span>suma de pesos <strong className="text-slate-800">{formatNota(totalWeight, 2)}</strong></span>
          <span className="text-slate-400">·</span>
          <span>avaluats <strong className="text-slate-800">{stats.graded} de {students.length}</strong></span>
          <span className="sm:hidden text-slate-400">·</span>
          <span className="sm:hidden">mitjana <strong className="text-slate-800">{formatNota(stats.average)}</strong></span>
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-500 shrink-0 sm:hidden transition-transform ${isOpenOnMobile ? 'rotate-180' : ''}`} />
      </button>

      <div
        id="class-kpi-cards"
        className={`${isOpenOnMobile ? 'grid' : 'hidden'} sm:grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2`}
      >
        {/* Mitjana del grup */}
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs flex items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Mitjana de la classe</div>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">{formatNota(stats.average)}</span>
              <span className="text-xs text-slate-500">/10</span>
            </div>
          </div>
          {sparkline && (
            <svg width="120" height="32" className="overflow-visible shrink-0" aria-label="Evolució de la mitjana per activitat" role="img">
              <path d={sparkline.pathD} fill="none" stroke="#0369a1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={sparkline.last.x} cy={sparkline.last.y} r="2.5" fill="#0369a1" />
            </svg>
          )}
        </div>

        {/* Assoliment */}
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-center gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{withLevels ? 'Assoliment' : 'Aprovats'}</span>
            <span className="text-[11px] font-semibold text-slate-700">
              {stats.graded > 0 ? `${stats.passed} de ${stats.graded} ${withLevels ? 'assoleixen' : 'aproven'}` : 'Sense notes'}
            </span>
          </div>
          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex" role="img" aria-label={withLevels ? 'Distribució AE/AN/AS/NA' : 'Proporció d\'aprovats'}>
            {stats.graded > 0 && !withLevels && (
              <div style={{ width: `${(stats.passed / stats.graded) * 100}%` }} className="bg-sky-500 transition-all duration-500" />
            )}
            {stats.graded > 0 && withLevels &&
              LEVELS.map(l => (
                <div
                  key={l.code}
                  style={{ width: `${(stats.counts[l.code] / stats.graded) * 100}%` }}
                  className={`${l.bar} transition-all duration-500`}
                  title={`${l.code}: ${stats.counts[l.code]}`}
                />
              ))}
          </div>
          {withLevels && <div className="flex items-center justify-between text-[11px] font-semibold">
            {LEVELS.map(l => (
              <span key={l.code} className={`${l.text} flex items-center gap-1`}>
                <span className={`w-1.5 h-1.5 rounded-full ${l.bar}`} /> {l.code} {stats.counts[l.code]}
              </span>
            ))}
          </div>}
        </div>
      </div>
    </div>
  );
};
