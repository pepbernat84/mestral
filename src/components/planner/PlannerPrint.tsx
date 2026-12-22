/**
 * src/components/planner/PlannerPrint.tsx
 *
 * El full de la setmana per imprimir (A4 apaïsat): una fila per hora i una columna per dia.
 * Només es veu en paper (vegeu «printing-planner» a index.css).
 */

import React from 'react';
import { createPortal } from 'react-dom';
import { SESSION_STATUSES, Session, shortDate, showTime } from '../../services/planner/planner';

interface Props {
  title: string;
  subtitle: string;
  days: { name: string; date: string; sessions: Session[]; offText: string }[];
  describe: (s: Session) => { title: string; className?: string };
}

export const PlannerPrint: React.FC<Props> = ({ title, subtitle, days, describe }) => {
  const hours = [...new Set(days.flatMap(d => d.sessions.map(s => `${s.start}|${s.end}`)))].sort();
  return createPortal(
    <div className="planner-print hidden text-slate-900" data-theme="light">
      <style>{'@page { size: A4 landscape; margin: 10mm; }'}</style>
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="text-sm mb-2">{subtitle}</p>
      <table className="w-full border-collapse table-fixed text-xs">
        <thead>
          <tr>
            <th className="w-24 border border-slate-400 p-1.5 text-left">Hora</th>
            {days.map(d => (
              <th key={d.date} className="border border-slate-400 p-1.5 text-left align-top">
                {d.name} {shortDate(d.date)}
                {d.offText && <span className="block font-normal">{d.offText}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {hours.map(hour => {
            const [start, end] = hour.split('|');
            return (
              <tr key={hour}>
                <th className="border border-slate-400 p-1.5 text-left align-top font-semibold tabular-nums whitespace-nowrap">{showTime(start)}–{showTime(end)}</th>
                {days.map(d => (
                  <td key={d.date} className="border border-slate-400 p-1.5 align-top space-y-2">
                    {d.sessions.filter(s => s.start === start && s.end === end).map(s => {
                      const about = describe(s);
                      const status = SESSION_STATUSES.find(x => x.code === s.plan?.status);
                      return (
                        <div key={`${s.groupId}_${s.key}`}>
                          <div className="font-semibold">{about.title}{about.className ? ` · ${about.className}` : ''}{status ? ` (${status.label.toLowerCase()})` : ''}</div>
                          {s.plan?.text.trim() && <div className="whitespace-pre-line break-words">{s.plan.text}</div>}
                        </div>
                      );
                    })}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>,
    document.body
  );
};
