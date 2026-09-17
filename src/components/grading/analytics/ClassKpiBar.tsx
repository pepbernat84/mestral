/**
 * src/components/grading/analytics/ClassKpiBar.tsx
 * Executive KPI summary bar for Mestral teacher gradebook.
 * Displays group weighted average, attainment gauge, activity trend sparkline, and student census.
 */

import React, { useMemo } from 'react';
import { Student, Activity } from '../../../types/models';
import { TrendingUp, Users, Award, FileSpreadsheet, Check } from '../../icons/Icons';

export interface ClassKpiBarProps {
  students: Student[];
  filteredActivities: Activity[];
  getStudentScore: (studentId: string) => { score: number; levelCode: string; levelLabel: string } | null;
  getActivityAverage: (activity: Activity) => number | null;
  className?: string;
}

export const ClassKpiBar: React.FC<ClassKpiBarProps> = ({
  students,
  filteredActivities,
  getStudentScore,
  getActivityAverage,
  className = '',
}) => {
  // 1. Group Average and Distribution
  const stats = useMemo(() => {
    let totalScore = 0;
    let gradedStudents = 0;
    let countAE = 0;
    let countAN = 0;
    let countAS = 0;
    let countNA = 0;

    students.forEach(s => {
      const res = getStudentScore(s.id);
      if (res !== null && !isNaN(res.score)) {
        totalScore += res.score;
        gradedStudents++;
        if (res.levelCode === 'AE') countAE++;
        else if (res.levelCode === 'AN') countAN++;
        else if (res.levelCode === 'AS') countAS++;
        else countNA++;
      }
    });

    const average = gradedStudents > 0 ? totalScore / gradedStudents : null;
    const passedStudents = countAE + countAN + countAS;
    const successRate = gradedStudents > 0 ? Math.round((passedStudents / gradedStudents) * 100) : null;

    return {
      average,
      gradedStudents,
      countAE,
      countAN,
      countAS,
      countNA,
      successRate,
    };
  }, [students, getStudentScore]);

  // 2. Activity sparkline data points
  const sparklineData = useMemo(() => {
    const points: number[] = [];
    filteredActivities.forEach(act => {
      const avg = getActivityAverage(act);
      if (avg !== null && !isNaN(avg)) {
        points.push(avg);
      }
    });
    return points;
  }, [filteredActivities, getActivityAverage]);

  // Generate SVG path for sparkline
  const sparklineSvg = useMemo(() => {
    if (sparklineData.length < 2) return null;
    const width = 120;
    const height = 32;
    const min = 0;
    const max = 10;
    const padding = 3;

    const coords = sparklineData.map((val, idx) => {
      const x = padding + (idx / (sparklineData.length - 1)) * (width - 2 * padding);
      const y = height - padding - ((val - min) / (max - min)) * (height - 2 * padding);
      return { x, y };
    });

    const pathD = coords.reduce((acc, pt, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`, '');
    const areaD = `${pathD} L ${coords[coords.length - 1].x.toFixed(1)} ${height} L ${coords[0].x.toFixed(1)} ${height} Z`;

    return { pathD, areaD, lastPoint: coords[coords.length - 1] };
  }, [sparklineData]);

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 ${className}`}>
      {/* Card 1: Mitjana del Grup & Sparkline */}
      <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between transition-all hover:border-slate-300">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-500 inline-block" />
            Mitjana del Grup
          </span>
          <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
            {stats.gradedStudents}/{students.length} avaluats
          </span>
        </div>

        <div className="flex items-baseline justify-between">
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-slate-900 tracking-tight">
              {stats.average !== null ? stats.average.toFixed(2) : '—'}
            </span>
            <span className="text-xs text-slate-600 font-semibold">/10</span>
          </div>

          {/* Sparkline */}
          {sparklineSvg ? (
            <div className="w-[120px] h-[32px] relative" title="Evolució per activitats">
              <svg width="120" height="32" className="overflow-visible">
                <defs>
                  <linearGradient id="kpiSparkGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0284c7" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#0284c7" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                <path d={sparklineSvg.areaD} fill="url(#kpiSparkGrad)" />
                <path d={sparklineSvg.pathD} fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx={sparklineSvg.lastPoint.x} cy={sparklineSvg.lastPoint.y} r="2.5" fill="#0284c7" />
              </svg>
            </div>
          ) : (
            <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
              <TrendingUp size={14} />
              <span>Estable</span>
            </div>
          )}
        </div>

        <div className="mt-2 text-[11px] text-slate-600 flex items-center justify-between border-t border-slate-100 pt-1.5 font-medium">
          <span>Rendiment general</span>
          <span className="font-bold text-slate-700">
            {stats.average === null ? 'Pendent de notes' : stats.average >= 7 ? 'Notable / Òptim' : stats.average >= 5 ? 'Satisfactori' : 'A reforçar'}
          </span>
        </div>
      </div>

      {/* Card 2: Nivell d'Assoliment */}
      <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between transition-all hover:border-slate-300">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Award size={13} className="text-emerald-600" />
            Nivell d'Assoliment
          </span>
          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
            {stats.successRate !== null ? `${stats.successRate}% Assolit` : '—'}
          </span>
        </div>

        {/* Segmented Progress Bar */}
        <div className="my-1">
          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
            {stats.gradedStudents > 0 ? (
              <>
                <div
                  style={{ width: `${(stats.countAE / stats.gradedStudents) * 100}%` }}
                  className="bg-emerald-500 transition-all duration-500"
                  title={`AE: ${stats.countAE}`}
                />
                <div
                  style={{ width: `${(stats.countAN / stats.gradedStudents) * 100}%` }}
                  className="bg-sky-500 transition-all duration-500"
                  title={`AN: ${stats.countAN}`}
                />
                <div
                  style={{ width: `${(stats.countAS / stats.gradedStudents) * 100}%` }}
                  className="bg-amber-400 transition-all duration-500"
                  title={`AS: ${stats.countAS}`}
                />
                <div
                  style={{ width: `${(stats.countNA / stats.gradedStudents) * 100}%` }}
                  className="bg-rose-500 transition-all duration-500"
                  title={`NA: ${stats.countNA}`}
                />
              </>
            ) : (
              <div className="w-full bg-slate-200" />
            )}
          </div>
        </div>

        {/* Sub-pills: AE / AN / AS / NA */}
        <div className="mt-1 flex items-center justify-between text-[10px] font-bold">
          <span className="text-emerald-700 flex items-center gap-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> AE: {stats.countAE}
          </span>
          <span className="text-sky-700 flex items-center gap-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" /> AN: {stats.countAN}
          </span>
          <span className="text-amber-700 flex items-center gap-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> AS: {stats.countAS}
          </span>
          <span className="text-rose-700 flex items-center gap-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> NA: {stats.countNA}
          </span>
        </div>
      </div>

      {/* Card 3: Cens & Alumnat */}
      <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between transition-all hover:border-slate-300">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Users size={13} className="text-slate-600" />
            Cens d'Alumnat
          </span>
          <span className="text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
            Actiu
          </span>
        </div>

        <div className="flex items-baseline justify-between">
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-slate-900 tracking-tight">
              {students.length}
            </span>
            <span className="text-xs text-slate-600 font-semibold">matriculats</span>
          </div>
          <div className="text-[10px] font-semibold text-slate-600 bg-slate-50 px-2 py-1 rounded-lg border border-slate-100">
            100% GestIB
          </div>
        </div>

        <div className="mt-2 text-[11px] text-slate-600 flex items-center justify-between border-t border-slate-100 pt-1.5 font-medium">
          <span>Avaluats en el filtre</span>
          <span className="font-bold text-slate-700">
            {stats.gradedStudents} de {students.length}
          </span>
        </div>
      </div>

      {/* Card 4: Activitats & Càrrega */}
      <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between transition-all hover:border-slate-300">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <FileSpreadsheet size={13} className="text-purple-600" />
            Activitats & Càrrega
          </span>
          <span className="text-[10px] font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">
            {filteredActivities.reduce((acc, a) => acc + (a.weight || 1), 0)}x Pes
          </span>
        </div>

        <div className="flex items-baseline justify-between">
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-slate-900 tracking-tight">
              {filteredActivities.length}
            </span>
            <span className="text-xs text-slate-600 font-semibold">tasques visibles</span>
          </div>
          <div className="flex items-center gap-1 text-[10px] font-semibold text-purple-700 bg-purple-50 px-2 py-1 rounded-lg border border-purple-100">
            <Check size={11} className="text-purple-600" />
            <span>Ponderat</span>
          </div>
        </div>

        <div className="mt-2 text-[11px] text-slate-600 flex items-center justify-between border-t border-slate-100 pt-1.5 font-medium">
          <span>Instruments utilitzats</span>
          <span className="font-bold text-slate-700">
            {new Set(filteredActivities.map(a => a.evaluationType)).size} tipus
          </span>
        </div>
      </div>
    </div>
  );
};
