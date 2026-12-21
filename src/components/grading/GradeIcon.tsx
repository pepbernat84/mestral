/** Una icona de seguiment (vegeu services/grades/grade-icons.ts). */
import React from 'react';
import { GradeIconCode, iconInfo } from '../../services/grades/grade-icons';

export const GradeIcon: React.FC<{ code: GradeIconCode; size?: number }> = ({ code, size = 16 }) => {
  const info = iconInfo(code);
  return (
    <span aria-hidden="true" className={`inline-flex items-center justify-center shrink-0 rounded border ${info.color}`} style={{ width: size, height: size }}>
      <svg width={size - 4} height={size - 4} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d={info.path} /></svg>
    </span>
  );
};

/** Icona amb el nom, i el recompte si se'n dona. */
export const GradeIconChip: React.FC<{ code: GradeIconCode; count?: number }> = ({ code, count }) => (
  <span className="inline-flex items-center gap-1 text-xs text-slate-800">
    <GradeIcon code={code} size={18} />
    {iconInfo(code).label}
    {count !== undefined && <strong className="tabular-nums">{count}</strong>}
  </span>
);
