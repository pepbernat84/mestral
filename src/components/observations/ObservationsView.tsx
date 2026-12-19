/**
 * src/components/observations/ObservationsView.tsx
 *
 * «Diari d'aula»: el registre d'observacions de tota la classe en ordre
 * cronològic (la més nova a dalt). Abans era un quadre de text per alumne,
 * sense dates: costava saber quan havia passat cada cosa.
 *
 *  - Escriure: es trien un o més alumnes (p. ex. els tres que no han portat
 *    els deures), l'etiqueta, la data i el text.
 *  - Llegir: filtres per alumne, etiqueta i text.
 *  - Les notes d'abans (el quadre únic) es mostren a part i es poden passar al registre.
 */

import React, { useMemo, useState } from 'react';
import type { ObservationTag, Student, StudentObservation } from '../../types/models';
import { useStudentNaming } from '../common/StudentNaming';
import { StudentAvatar } from '../common/StudentAvatar';
import { FileText } from '../icons/Icons';
import {
  OBSERVATION_TAGS, classObservations, createObservation, removeObservation, upsertObservation,
} from '../../services/students/observations';
import {
  LegacyNotes, ObservationComposer, ObservationItem, confirmDeleteObservation, updateStudentObservations,
} from './StudentObservations';
import { useToast } from '../common/Toast';
import { SupportBadge } from '../students/SupportBadge';
import { isNese } from '../../services/students/student-support';

interface ObservationsViewProps {
  students: Student[];
  userEmail?: string;
}

export const ObservationsView: React.FC<ObservationsViewProps> = ({ students, userEmail }) => {
  const { display: nameOf } = useStudentNaming();
  const { toast } = useToast();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filterStudent, setFilterStudent] = useState('');
  const [filterTag, setFilterTag] = useState<ObservationTag | ''>('');
  const [search, setSearch] = useState('');

  const entries = useMemo(
    () => classObservations(students, { studentId: filterStudent || undefined, tag: filterTag || undefined, text: search }),
    [students, filterStudent, filterTag, search]
  );
  const withLegacy = students.filter(s => s.notes?.trim() && (!filterStudent || s.id === filterStudent));

  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const addForSelected = async (input: { date: string; tag: ObservationTag; text: string }) => {
    const ids = [...selected];
    for (const id of ids) {
      await updateStudentObservations(id, current => ({
        observations: upsertObservation(current.observations, createObservation(input, userEmail)),
      }));
    }
    toast({ variant: 'success', title: ids.length === 1 ? 'Observació desada' : `Observació desada a ${ids.length} alumnes`, key: 'observation-saved' });
    setSelected(new Set());
  };

  const save = (studentId: string) => (obs: StudentObservation) =>
    updateStudentObservations(studentId, current => ({ observations: upsertObservation(current.observations, obs) }));
  const remove = (studentId: string) => async (obs: StudentObservation) => {
    if (!(await confirmDeleteObservation(obs))) return;
    await updateStudentObservations(studentId, current => ({ observations: removeObservation(current.observations, obs.id) }));
  };

  const filtering = !!(filterStudent || filterTag || search.trim());

  return (
    <div className="space-y-4 max-w-4xl mx-auto pb-24 pt-2" data-testid="observations-view">
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex items-start gap-3">
          <FileText className="w-6 h-6 mt-0.5 text-amber-700 shrink-0" />
          <div>
            <h2 className="text-slate-900 font-bold text-base">Diari d'aula</h2>
            <p className="text-slate-600 text-sm">Incidències, feina, comportament, entrevistes o coses que van bé, amb la data. Ús intern: no surt al butlletí.</p>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-slate-700">
              {selected.size === 0 ? 'Tria per a qui és' : `${selected.size} ${selected.size === 1 ? 'alumne triat' : 'alumnes triats'}`}
            </span>
            <span className="flex gap-3">
              {students.some(isNese) && (
                <button type="button" onClick={() => setSelected(new Set(students.filter(isNese).map(s => s.id)))} className="text-xs font-semibold text-violet-700 hover:underline">
                  Alumnat NESE
                </button>
              )}
              {selected.size > 0 && (
                <button type="button" onClick={() => setSelected(new Set())} className="text-xs font-semibold text-sky-700 hover:underline">Treure'ls</button>
              )}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Alumnes de l'observació">
            {students.map(s => {
              const on = selected.has(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(s.id)}
                  className={`h-9 pl-1 pr-2.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 transition ${on ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
                >
                  <StudentAvatar student={s} size="xs" />
                  {nameOf(s)}
                  <SupportBadge student={s} />
                </button>
              );
            })}
          </div>
        </div>

        <ObservationComposer
          onSave={addForSelected}
          disabled={selected.size === 0}
          saveLabel={selected.size > 1 ? `Desar a ${selected.size} alumnes` : 'Desar'}
          placeholder={selected.size === 0 ? 'Primer tria un o més alumnes a dalt' : 'Què ha passat? (Ctrl+Retorn per desar)'}
        />
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={filterStudent}
          onChange={e => setFilterStudent(e.target.value)}
          aria-label="Filtrar per alumne"
          className="h-9 px-2 rounded-lg border border-slate-200 bg-white text-sm"
        >
          <option value="">Tots els alumnes</option>
          {students.map(s => <option key={s.id} value={s.id}>{nameOf(s)}</option>)}
        </select>
        <select
          value={filterTag}
          onChange={e => setFilterTag(e.target.value as ObservationTag | '')}
          aria-label="Filtrar per etiqueta"
          className="h-9 px-2 rounded-lg border border-slate-200 bg-white text-sm"
        >
          <option value="">Totes les etiquetes</option>
          {OBSERVATION_TAGS.map(t => <option key={t.code} value={t.code}>{t.label}</option>)}
        </select>
        <input
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Cercar"
          aria-label="Cercar a les observacions"
          className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm flex-1 min-w-[8rem]"
        />
        <span className="text-xs text-slate-600 tabular-nums">{entries.length} {entries.length === 1 ? 'observació' : 'observacions'}</span>
      </div>

      {entries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-600">
          {filtering ? 'Cap observació amb aquests filtres.' : 'Encara no hi ha cap observació. Tria un alumne a dalt i escriu la primera.'}
        </div>
      ) : (
        <ul className="space-y-2" data-testid="observations-feed">
          {entries.map(({ student, observation }) => (
            <ObservationItem
              key={observation.id}
              observation={observation}
              studentName={filterStudent ? undefined : nameOf(student)}
              me={userEmail}
              onSave={save(student.id)}
              onDelete={remove(student.id)}
            />
          ))}
        </ul>
      )}

      {withLegacy.length > 0 && !filterTag && !search.trim() && (
        <details className="bg-white rounded-2xl border border-slate-200 p-4" open={!!filterStudent}>
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">
            Notes d'abans, sense data ({withLegacy.length} {withLegacy.length === 1 ? 'alumne' : 'alumnes'})
          </summary>
          <div className="mt-3 space-y-3">
            {withLegacy.map(s => (
              <div key={s.id} className="space-y-1">
                <span className="text-xs font-semibold text-slate-900">{nameOf(s)}</span>
                <LegacyNotes student={s} me={userEmail} />
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
};
