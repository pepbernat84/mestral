/**
 * src/components/students/StudentSupportSection.tsx
 *
 * «Suport educatiu (NESE)» a la fitxa de l'alumne: perfil, àrees amb ACS o PI
 * i una nota. Es desa en tocar (no cal botó). Dada sensible: no surt al
 * butlletí ni al full de càlcul, però sí al fitxer de Drive i a les còpies.
 */

import React, { useEffect, useState } from 'react';
import type { Student, StudentSupport, SubjectOption } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { SUPPORT_PROFILES, normalizeSupport } from '../../services/students/student-support';
import { AutosaveTextarea } from '../common/AutosaveTextarea';

interface Props {
  student: Student;
  areas: SubjectOption[];
}

export const StudentSupportSection: React.FC<Props> = ({ student, areas }) => {
  const support = student.support ?? {};
  const [open, setOpen] = useState(!!student.support);
  useEffect(() => { setOpen(!!student.support); }, [student.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (change: (s: StudentSupport) => StudentSupport) => {
    const current = (await nativeDb.get<Student>('students', student.id)) ?? student;
    const next = normalizeSupport(change(current.support ?? {}));
    await nativeDb.put('students', { ...current, support: next, updatedAt: new Date().toISOString() });
  };
  const toggleIn = (list: string[] | undefined, code: string) =>
    list?.includes(code) ? list.filter(x => x !== code) : [...(list ?? []), code];

  const chip = (on: boolean) =>
    `h-8 px-2.5 rounded-full border text-xs font-semibold transition ${on ? 'bg-violet-600 text-white border-violet-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`;

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-violet-700 hover:underline" data-testid="support-open">
        + Suport educatiu (NESE, ACS, PI)
      </button>
    );
  }

  return (
    <div className="space-y-3" data-testid="student-support">
      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">Suport educatiu (NESE)</h4>
      <div>
        <p className="text-xs text-slate-600 mb-1.5">Perfil</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Perfil NESE">
          {SUPPORT_PROFILES.map(p => {
            const on = !!support.profiles?.includes(p.code);
            return (
              <button key={p.code} type="button" aria-pressed={on} title={p.label} onClick={() => save(s => ({ ...s, profiles: toggleIn(s.profiles, p.code) }))} className={chip(on)}>
                {p.short}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <p className="text-xs text-slate-600 mb-1.5">Adaptacions per àrea</p>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {areas.map(a => {
            const acs = !!support.acsAreas?.includes(a.code);
            const pi = !!support.piAreas?.includes(a.code);
            return (
              <li key={a.code} className="flex items-center justify-between gap-2 px-3 py-1.5">
                <span className="text-sm text-slate-800 truncate">{a.label}</span>
                <span className="flex gap-1.5 shrink-0">
                  <button type="button" aria-pressed={acs} aria-label={`ACS a ${a.label}`} title="Adaptació curricular significativa" onClick={() => save(s => ({ ...s, acsAreas: toggleIn(s.acsAreas, a.code) }))} className={chip(acs)}>ACS</button>
                  <button type="button" aria-pressed={pi} aria-label={`PI a ${a.label}`} title="Pla individualitzat" onClick={() => save(s => ({ ...s, piAreas: toggleIn(s.piAreas, a.code) }))} className={chip(pi)}>PI</button>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <AutosaveTextarea
        key={student.id}
        value={support.note ?? ''}
        onSave={text => save(s => ({ ...s, note: text }))}
        rows={2}
        aria-label="Nota de suport"
        placeholder="Mesures, coordinació amb l'orientador/a, recursos…"
        className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none resize-y"
      />
      <p className="text-xs text-slate-600 italic">Dada sensible d'ús intern: no surt al butlletí ni al full de càlcul. Si la classe se sincronitza amb Drive, també hi és al fitxer i la veuen els co-tutors.</p>
    </div>
  );
};
