/**
 * src/components/students/SupportBadge.tsx
 *
 * Marca petita d'alumnat NESE («ACS», «PI», «NEE»…), amb el detall en passar-hi
 * el ratolí. Es fa servir a la graella, la fitxa, el mòbil i el diari.
 */

import React from 'react';
import type { Student } from '../../types/models';
import { describeSupport, supportBadge } from '../../services/students/student-support';

export const SupportBadge: React.FC<{ student: Pick<Student, 'support'>; areaLabel?: (code: string) => string; className?: string }> = ({ student, areaLabel, className = '' }) => {
  const text = supportBadge(student);
  if (!text) return null;
  const detail = describeSupport(student, areaLabel);
  return (
    <span
      role="img"
      aria-label={`Suport educatiu: ${detail}`}
      title={`Suport educatiu (NESE): ${detail}`}
      data-testid="support-badge"
      className={`shrink-0 inline-flex items-center px-1.5 h-5 rounded-md bg-violet-100 text-violet-900 border border-violet-300 text-[11px] font-bold leading-none ${className}`}
    >
      {text}
    </span>
  );
};
