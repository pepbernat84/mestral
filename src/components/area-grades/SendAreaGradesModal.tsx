/**
 * src/components/area-grades/SendAreaGradesModal.tsx
 *
 * L'especialista envia al tutor la nota de les seves àrees (la de «Per àrea»),
 * sense obrir-li tota la classe: per Google Drive o com a fitxer.
 */

import React, { useMemo, useState } from 'react';
import { getStoredAppSettings, type Group, type Student, type SubjectOption } from '../../types/models';
import type { GroupScorer } from '../../services/calculations/group-scoring';
import type { Activity } from '../../types/models';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { useToast } from '../common/Toast';
import { Download, Upload } from '../icons/Icons';
import { buildAreaGradesFile, TermKey } from '../../services/area-grades/area-grades-file';
import { TERM_LABEL } from '../../services/calculations/term-area';
import { downloadAreaGrades, shareAreaGrades } from '../../services/area-grades/area-grades-share';
import { isValidEmail } from '../../services/rubrics/rubric-share-format';
import { errorInWords } from '../../services/gdrive/sync-errors';
import { formatNota } from '../../services/calculations/format';

const NAME_KEY = 'mestral_teacher_name';

interface Props {
  group: Group;
  students: Student[];
  activities: Activity[];
  subjects: SubjectOption[];
  scorer: GroupScorer;
  term: TermKey;
  currentUserEmail?: string;
  onClose: () => void;
}

export const SendAreaGradesModal: React.FC<Props> = ({ group, students, activities, subjects, scorer, term, currentUserEmail, onClose }) => {
  const { success } = useToast();
  const [areas, setAreas] = useState<Set<string>>(() => new Set(subjects.map(s => s.code)));
  const [teacherName, setTeacherName] = useState(() => {
    const mine = getStoredAppSettings().teacherName;
    try { return localStorage.getItem(NAME_KEY) || mine; } catch { return mine; }
  });
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<'drive' | 'file' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const file = useMemo(() => buildAreaGradesFile({
    group,
    students,
    areas: subjects.filter(s => areas.has(s.code)).map(s => ({ code: s.code, label: s.label })),
    term,
    teacherName,
    areaScore: (studentId, area) => {
      const f = scorer.areaScore(studentId, activities, area);
      return f ? { score: f.score, levelCode: f.levelCode || undefined } : null;
    },
    now: new Date().toISOString(),
  }), [group, students, subjects, areas, term, teacherName, scorer, activities]);

  const graded = file.students.filter(s => Object.keys(s.grades).length > 0).length;
  const ready = areas.size > 0 && teacherName.trim().length > 0;

  const remember = () => { try { localStorage.setItem(NAME_KEY, teacherName.trim()); } catch { /* només ara */ } };

  const send = async () => {
    if (!isValidEmail(email)) { setError(`«${email.trim()}» no té forma de correu.`); return; }
    setBusy('drive'); setError(null);
    try {
      await shareAreaGrades(file, email);
      remember();
      success('Notes enviades', `${email.trim()} les pot rebre a la seva classe («Per àrea» → «Rebre notes»). Google li enviarà un correu.`);
      onClose();
    } catch (err) {
      setError(errorInWords(err, 'No s\'han pogut enviar les notes.'));
    } finally { setBusy(null); }
  };
  const download = async () => {
    setBusy('file'); setError(null);
    try {
      await downloadAreaGrades(file);
      remember();
      success('Fitxer desat', 'Envia\'l al tutor o la tutora (correu, Drive…): el rebrà a «Per àrea» → «Rebre notes».');
      onClose();
    } catch (err) {
      setError((err as Error)?.message ?? 'No s\'ha pogut desar el fitxer.');
    } finally { setBusy(null); }
  };

  return (
    <ModalOverlay onClose={busy ? undefined : onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="send-area-grades" className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <ModalHeader icon={Upload} title="Enviar les notes d'àrea al tutor" subtitle={`${group.name} · ${TERM_LABEL[term]}`} onClose={onClose} closeDisabled={!!busy} />
        <div className="p-5 space-y-4 overflow-y-auto text-sm">
          <p className="text-xs text-slate-600">
            Només la nota de cada alumne a les àrees triades (la de «Per àrea»), sense activitats ni la resta de la classe.
            El tutor la veurà a «Per àrea», al butlletí i en passar notes al GestIB.
          </p>
          <fieldset>
            <legend className="text-xs font-semibold text-slate-700 mb-1.5">Àrees</legend>
            <div className="flex flex-wrap gap-1.5">
              {subjects.map(s => {
                const on = areas.has(s.code);
                return (
                  <button key={s.code} type="button" aria-pressed={on} onClick={() => setAreas(prev => { const n = new Set(prev); if (n.has(s.code)) n.delete(s.code); else n.add(s.code); return n; })}
                    className={`h-8 px-3 rounded-full border text-xs font-semibold ${on ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-200'}`}>
                    {s.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <label className="block">
            <span className="block text-xs font-semibold text-slate-700 mb-1">El teu nom (el veurà el tutor)</span>
            <input value={teacherName} onChange={e => setTeacherName(e.target.value)} placeholder="Ex.: Joana (Anglès)" aria-label="El teu nom"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm" />
          </label>
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 text-xs font-semibold text-slate-700" data-testid="send-summary">
              {graded} de {students.length} alumnes amb nota
            </div>
            <ul className="max-h-40 overflow-y-auto divide-y divide-slate-100 text-xs">
              {file.students.map((s, i) => (
                <li key={i} className="px-3 py-1.5 flex justify-between gap-2">
                  <span className="truncate">{s.fullName}</span>
                  <span className="tabular-nums text-slate-700 shrink-0">
                    {file.areas.map(a => s.grades[a.code] ? `${formatNota(s.grades[a.code].score, 2)}${s.grades[a.code].level ? ` ${s.grades[a.code].level}` : ''}` : '—').join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {currentUserEmail && (
            <div className="space-y-1.5">
              <label htmlFor="send-area-email" className="block text-xs font-semibold text-slate-700">Enviar per Google Drive</label>
              <div className="flex gap-2">
                <input id="send-area-email" type="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="correu del tutor o la tutora"
                  className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-slate-300 text-sm" />
                <button type="button" onClick={send} disabled={!ready || !email.trim() || !!busy} className="btn btn-primary">{busy === 'drive' ? 'Enviant…' : 'Enviar'}</button>
              </div>
            </div>
          )}
          {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
          <p className="text-xs text-slate-500">Hi ha els noms de l'alumnat: envia-ho només a docents del centre.</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
          <button type="button" onClick={onClose} disabled={!!busy} className="btn btn-secondary">Cancel·lar</button>
          <button type="button" onClick={download} disabled={!ready || !!busy} className={currentUserEmail ? 'btn btn-secondary' : 'btn btn-primary'}>
            <Download size={14} /> {busy === 'file' ? 'Desant…' : 'Descarregar el fitxer'}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
};
