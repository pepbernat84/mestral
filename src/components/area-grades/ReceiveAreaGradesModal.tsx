/**
 * src/components/area-grades/ReceiveAreaGradesModal.tsx
 *
 * El tutor rep les notes d'àrea d'un especialista (Drive o fitxer): es veu
 * a quins alumnes s'aparellen, i en confirmar es desen a la classe. També
 * llista les notes ja rebudes i permet treure-les.
 */

import React, { useRef, useState } from 'react';
import type { Group, ReceivedAreaGrades, Student } from '../../types/models';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { useToast } from '../common/Toast';
import { requestConfirm } from '../common/ConfirmDialog';
import { Cloud, Download, Upload } from '../icons/Icons';
import { nativeDb } from '../../db/native-db';
import { pickSharedFiles } from '../../services/gdrive/picker';
import { AreaGradesFile, TERM_LABEL, matchStudents, mergeReceived, receivedFromFile } from '../../services/area-grades/area-grades-file';
import { readAreaGradesFromFile, readSharedAreaGrades } from '../../services/area-grades/area-grades-share';
import { formatNota } from '../../services/calculations/format';

interface Props {
  group: Group;
  students: Student[];
  canUseDrive: boolean;
  onClose: () => void;
}

export const ReceiveAreaGradesModal: React.FC<Props> = ({ group, students, canUseDrive, onClose }) => {
  const { success } = useToast();
  const [file, setFile] = useState<AreaGradesFile | null>(null);
  const [busy, setBusy] = useState<'read' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const match = file ? matchStudents(file, students) : null;
  const received = group.receivedAreaGrades ?? [];
  const replaces = file ? received.filter(r => file.areas.some(a => `${a.code}|${file.term}` === r.id)) : [];

  const load = async (fn: () => Promise<AreaGradesFile>) => {
    setBusy('read'); setError(null);
    try { setFile(await fn()); } catch (err) { setError((err as Error)?.message ?? 'No s\'ha pogut llegir.'); } finally { setBusy(null); }
  };
  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) load(() => readAreaGradesFromFile(f));
  };
  const handleDrive = async () => {
    setError(null);
    try {
      const picked = await pickSharedFiles('Tria les notes d\'àrea que t\'han enviat');
      if (picked.length) await load(() => readSharedAreaGrades(picked[0].id));
    } catch (err) { setError((err as Error)?.message ?? 'No s\'ha pogut obrir el Drive.'); }
  };

  const save = async () => {
    if (!file || !match) return;
    setBusy('save'); setError(null);
    try {
      const latest = (await nativeDb.get<Group>('groups', group.id)) ?? group;
      const incoming = receivedFromFile(file, match.matched, new Date().toISOString());
      await nativeDb.put('groups', { ...latest, receivedAreaGrades: mergeReceived(latest.receivedAreaGrades, incoming), updatedAt: new Date().toISOString() });
      success('Notes rebudes', `${file.areas.map(a => a.label).join(', ')} (${TERM_LABEL[file.term]}): ${match.matched.length} alumnes. Ja surten a «Per àrea» i al butlletí.`);
      onClose();
    } catch (err) {
      setError((err as Error)?.message ?? 'No s\'han pogut desar.');
    } finally { setBusy(null); }
  };

  const remove = async (r: ReceivedAreaGrades) => {
    const ok = await requestConfirm({ title: `Treure les notes de ${r.areaLabel} (${TERM_LABEL[r.term]})?`, message: 'La nota d\'aquesta àrea tornarà a ser la de les activitats de la classe (si n\'hi ha).', confirmLabel: 'Treure', danger: true });
    if (!ok) return;
    const latest = (await nativeDb.get<Group>('groups', group.id)) ?? group;
    await nativeDb.put('groups', { ...latest, receivedAreaGrades: (latest.receivedAreaGrades ?? []).filter(x => x.id !== r.id), updatedAt: new Date().toISOString() });
  };

  const nameOfFile = (i: number) => file!.students[i].fullName;

  return (
    <ModalOverlay onClose={busy ? undefined : onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="receive-area-grades" className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <ModalHeader icon={Download} title="Rebre notes d'un especialista" subtitle={group.name} onClose={onClose} closeDisabled={!!busy} />
        <div className="p-5 space-y-4 overflow-y-auto text-sm">
          {!file ? (
            <>
              <p className="text-xs text-slate-600">
                Quan un especialista t'envia les notes de la seva àrea (des de «Per àrea» → «Enviar al tutor»), aquí les poses a la teva classe.
                Mana la seva nota: substitueix la mitjana de les activitats d'aquella àrea.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={handleDrive} disabled={!canUseDrive || !!busy} title={canUseDrive ? undefined : 'Cal iniciar sessió amb Google'} className="p-3 rounded-xl border border-slate-200 hover:bg-slate-50 flex flex-col items-center gap-1 disabled:opacity-50">
                  <Cloud size={20} className="text-sky-700" /><span className="text-sm font-semibold">Des de Google Drive</span>
                </button>
                <button type="button" onClick={() => input.current?.click()} disabled={!!busy} className="p-3 rounded-xl border border-slate-200 hover:bg-slate-50 flex flex-col items-center gap-1">
                  <Upload size={20} className="text-sky-700" /><span className="text-sm font-semibold">D'un fitxer</span>
                </button>
              </div>
              <input ref={input} type="file" accept=".json,application/json" onChange={handleFile} className="hidden" aria-label="Fitxer de notes d'àrea" />
            </>
          ) : (
            <>
              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-xs text-slate-800 space-y-0.5" data-testid="receive-summary">
                <div><strong>{file.areas.map(a => a.label).join(', ')}</strong> · {TERM_LABEL[file.term]}</div>
                <div>De {file.teacherName || 'un especialista'} ({file.sourceGroupName})</div>
                <div><strong>{match!.matched.length}</strong> de {file.students.length} alumnes trobats a {group.name}</div>
              </div>
              {match!.unmatched.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <strong>No s'han trobat a la classe</strong> (no es desaran): {match!.unmatched.map(u => u.fullName).join(', ')}.
                  Comprova que el nom o el codi del GestIB coincideixin.
                </div>
              )}
              {replaces.length > 0 && (
                <p className="text-xs text-amber-800">Substituirà les notes que ja tenies de {replaces.map(r => `${r.areaLabel} (${r.teacherName})`).join(', ')}.</p>
              )}
              <ul className="max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs">
                {match!.matched.map(({ index, student }) => (
                  <li key={student.id} className="px-3 py-1.5 flex justify-between gap-2">
                    <span className="truncate">{student.fullName}{nameOfFile(index) !== student.fullName && <span className="text-slate-500"> ← {nameOfFile(index)}</span>}</span>
                    <span className="tabular-nums shrink-0">{file.areas.map(a => { const g = file.students[index].grades[a.code]; return g ? `${formatNota(g.score, 2)}${g.level ? ` ${g.level}` : ''}` : '—'; }).join(' · ')}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}

          {!file && received.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-700 mb-1.5">Ja rebudes</p>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs" data-testid="received-list">
                {received.map(r => (
                  <li key={r.id} className="px-3 py-2 flex items-center justify-between gap-2">
                    <span><strong>{r.areaLabel}</strong> · {TERM_LABEL[r.term]} · {r.teacherName} · {Object.keys(r.grades).length} alumnes</span>
                    <button type="button" onClick={() => remove(r)} className="btn btn-ghost btn-sm text-rose-700">Treure</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
          {file && <button type="button" onClick={() => setFile(null)} disabled={!!busy} className="btn btn-secondary">Un altre fitxer</button>}
          <button type="button" onClick={onClose} disabled={!!busy} className="btn btn-secondary">{file ? 'Cancel·lar' : 'Tancar'}</button>
          {file && (
            <button type="button" onClick={save} disabled={!!busy || match!.matched.length === 0} className="btn btn-primary">
              {busy === 'save' ? 'Desant…' : 'Desar les notes'}
            </button>
          )}
        </div>
      </div>
    </ModalOverlay>
  );
};
