/**
 * src/components/grading/final-grade/AdjustedMark.tsx
 *
 * El llapis al costat d'una nota final que ha ajustat el docent. En ambre, el càlcul ha
 * canviat des d'aleshores i val la pena tornar-s'ho a mirar.
 */

import React from 'react';
import { PenLine } from '../../icons/Icons';

export const AdjustedMark: React.FC<{ outdated: boolean }> = ({ outdated }) => (
  <span className="inline-flex shrink-0" data-testid="adjusted-mark" data-outdated={outdated || undefined}>
    <PenLine size={13} aria-hidden="true" className={outdated ? 'text-amber-700' : 'text-sky-700'} />
    <span className="sr-only"> ajustada{outdated ? ', per revisar' : ''}</span>
  </span>
);
