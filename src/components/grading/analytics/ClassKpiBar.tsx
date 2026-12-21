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
 *
 * v1.39: una sola franja (mitjana · assoliment · comptadors) en lloc de dues
 * targetes: la capçalera ocupava ~415 px de 768 al portàtil del centre i només
 * es veien 5 alumnes (revisió visual de desembre de 2026).
 */

import React, { useMemo } from 'react';
import { Student, Activity } from '../../../types/models';
import { formatNota } from '../../../services/calculations/format';
import { AlertTriangle } from '../../icons/Icons';

export interface ClassKpiBarProps {
  students: Student[];
  filteredActivities: Activity[];
  getStudentScore: (studentId: string) => { score: number; levelCode: string; levelLabel: string } | null;
  getActivityAverage: (activity: Activity) => number | null;
  /** false en grups numèrics: es mostra «aprovats» en lloc de la distribució AE/AN/AS/NA */
  withLevels?: boolean;
  /** Alumnes amb algun avís (student-risk.ts) i què fer en clicar-hi. */
  riskCount?: number;
  onShowRisks?: () => void;
  className?: string;
}

const LEVELS: Array<{ code: 'AE' | 'AN' | 'AS' | 'NA'; bar: string; text: string }> = [
  { code: 'AE', bar: 'bg-emerald-500', text: 'text-emerald-700' },
  { code: 'AN', bar: 'bg-sky-500', text: 'text-sky-700' },
  { code: 'AS', bar: 'bg-[#fbbf24]', text: 'text-amber-700' },
  { code: 'NA', bar: 'bg-rose-500', text: 'text-rose-700' },
];

export const ClassKpiBar: React.FC<ClassKpiBarProps> = ({
  students,
  filteredActivities,
  getStudentScore,
  getActivityAverage,
  withLevels = true,
  riskCount = 0,
  onShowRisks,
  className = '',
}) => {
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
    <div
      className={`flex flex-wrap items-center gap-x-5 gap-y-2 bg-white rounded-2xl border border-slate-200/80 shadow-2xs px-4 py-2.5 ${className}`}
      data-testid="class-kpi"
    >
      {/* Mitjana de la classe (sempre visible: és el que es mira) */}
      <div className="flex items-baseline gap-1.5 shrink-0">
        <span className="text-xs text-slate-600">Mitjana de la classe</span>
        <span className="text-lg font-semibold text-slate-900 tabular-nums">{formatNota(stats.average)}</span>
        {sparkline && (
          <svg width="72" height="20" viewBox="0 0 120 32" preserveAspectRatio="none" className="overflow-visible self-center hidden sm:block" aria-label="Evolució de la mitjana per activitat" role="img">
            <path d={sparkline.pathD} fill="none" className="text-sky-700" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
      </div>

      {/* Assoliment: barra i recompte en una línia */}
      <div className="hidden sm:flex items-center gap-3 min-w-[18rem] flex-1">
        <span className="text-xs text-slate-600 shrink-0">{withLevels ? 'Assoliment' : 'Aprovats'}</span>
        <div className="h-2 flex-1 min-w-16 max-w-72 bg-slate-100 rounded-full overflow-hidden flex" role="img" aria-label={withLevels ? `Distribució: ${LEVELS.map(l => `${l.code} ${stats.counts[l.code]}`).join(', ')}` : `${stats.passed} de ${stats.graded} aproven`}>
          {stats.graded > 0 && !withLevels && (
            <div style={{ width: `${(stats.passed / stats.graded) * 100}%` }} className="bg-sky-500 transition-all duration-500" />
          )}
          {stats.graded > 0 && withLevels &&
            LEVELS.map(l => (
              <div key={l.code} style={{ width: `${(stats.counts[l.code] / stats.graded) * 100}%` }} className={`${l.bar} transition-all duration-500`} title={`${l.code}: ${stats.counts[l.code]}`} />
            ))}
        </div>
        {withLevels ? (
          <span className="flex items-center gap-2.5 text-xs font-medium shrink-0">
            {LEVELS.map(l => (
              <span key={l.code} className={`${l.text} flex items-center gap-1 tabular-nums`}>
                <span className={`w-1.5 h-1.5 rounded-full ${l.bar}`} aria-hidden="true" />{l.code} {stats.counts[l.code]}
              </span>
            ))}
          </span>
        ) : (
          <span className="text-xs font-medium text-slate-700 shrink-0 tabular-nums">{stats.graded > 0 ? `${stats.passed} de ${stats.graded}` : 'Sense notes'}</span>
        )}
      </div>

      {/* Alumnes que necessiten atenció: l'únic d'aquesta franja que es pot clicar */}
      {riskCount > 0 && onShowRisks && (
        <button
          type="button"
          onClick={onShowRisks}
          data-testid="risk-count"
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 shrink-0"
          title="Alumnes amb alguna àrea per sota de 5 o amb moltes faltes o retards"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />
          {riskCount === 1 ? '1 alumne necessita atenció' : `${riskCount} alumnes necessiten atenció`}
        </button>
      )}

      {/* Comptadors: menys importants, a la dreta (amagats al mòbil) */}
      <span className="hidden 2xl:flex items-center gap-x-2 text-xs text-slate-600 ml-auto">
        <span>avaluats <strong className="font-semibold text-slate-800 tabular-nums">{stats.graded} de {students.length}</strong></span>
        <span className="text-slate-300" aria-hidden="true">·</span>
        <span><strong className="font-semibold text-slate-800 tabular-nums">{filteredActivities.length}</strong> activitats</span>
        <span className="text-slate-300" aria-hidden="true">·</span>
        <span>pesos <strong className="font-semibold text-slate-800 tabular-nums">{formatNota(totalWeight, 2)}</strong></span>
      </span>
    </div>
  );
};
