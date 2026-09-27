/**
 * src/components/gestib/GestibPhotoImportModal.tsx
 *
 * Importar les fotos de l'alumnat des del PDF «Fotos alumnat» del GestIB.
 *
 * 1. El docent tria el PDF. Es llegeix en aquest dispositiu (photo-pdf.ts).
 * 2. Cada foto s'assigna a un alumne pel número d'expedient o pel nom
 *    (photo-matching.ts). El docent ho revisa i ho pot corregir.
 * 3. Es desen com a foto de l'alumne (la mateixa que es posa a mà).
 *
 * Les fotos no surten del dispositiu: la sincronització amb Drive les treu
 * abans de pujar res (vegeu synchronizer.ts).
 */

import React, { useMemo, useRef, useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { X, Camera, Upload, AlertTriangle, Check } from '../icons/Icons';
import { Student } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { extractPhotosFromPdf, ExtractedPhoto } from '../../services/gestib/photo-pdf';
import { matchPhotosToStudents, MatchKind } from '../../services/gestib/photo-matching';

interface GestibPhotoImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  onImported: (count: number) => void;
}

interface Row {
  photo: ExtractedPhoto;
  studentId: string | null;
  kind: MatchKind | null;
  include: boolean;
}

const KIND_LABEL: Record<MatchKind, { text: string; cls: string }> = {
  exp: { text: "Per número d'expedient", cls: 'text-emerald-700' },
  name: { text: 'Pel nom', cls: 'text-emerald-700' },
  approx: { text: 'Nom semblant: revisa-ho', cls: 'text-amber-700' },
};

export const GestibPhotoImportModal: React.FC<GestibPhotoImportModalProps> = ({ isOpen, onClose, students, onImported }) => {
  const [step, setStep] = useState<'pick' | 'reading' | 'review' | 'saving'>('pick');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const sortedStudents = useMemo(
    () => [...students].sort((a, b) => a.fullName.localeCompare(b.fullName, 'ca')),
    [students]
  );

  if (!isOpen) return null;

  const reset = () => {
    setStep('pick');
    setRows([]);
    setError(null);
    setProgress('');
  };
  const close = () => {
    if (step === 'saving') return;
    reset();
    onClose();
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setStep('reading');
    try {
      const photos = await extractPhotosFromPdf(file, (n, total) => setProgress(`Llegint la pàgina ${n} de ${total}…`));
      const matches = matchPhotosToStudents(photos, students);
      setRows(photos.map((photo, i) => ({
        photo,
        studentId: matches[i].studentId,
        kind: matches[i].kind,
        include: matches[i].studentId !== null,
      })));
      setStep('review');
    } catch (err: any) {
      setError(err?.message ?? 'Error desconegut en llegir el PDF.');
      setStep('pick');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  /** Triar un alumne a mà. Si ja el tenia una altra foto, aquella queda sense alumne. */
  const assign = (index: number, studentId: string | null) => {
    setRows(prev => prev.map((r, i) => {
      if (i === index) return { ...r, studentId, kind: null, include: studentId !== null };
      if (studentId && r.studentId === studentId) return { ...r, studentId: null, kind: null, include: false };
      return r;
    }));
  };

  const toSave = rows.filter(r => r.include && r.studentId);
  const assignedIds = new Set(rows.filter(r => r.studentId).map(r => r.studentId!));
  const withoutPhoto = sortedStudents.filter(s => !assignedIds.has(s.id));
  const replacing = toSave.filter(r => students.find(s => s.id === r.studentId)?.avatarUrl).length;

  const handleSave = async () => {
    setStep('saving');
    try {
      const now = new Date().toISOString();
      const updated = toSave.map(r => {
        const s = students.find(st => st.id === r.studentId)!;
        return { ...s, avatarUrl: r.photo.dataUrl, updatedAt: now };
      });
      await nativeDb.bulkPut('students', updated);
      onImported(updated.length);
      reset();
      onClose();
    } catch (err: any) {
      setError(err?.message ?? 'Error desconegut en desar les fotos.');
      setStep('review');
    }
  };

  return (
    <ModalOverlay onClose={step === 'saving' ? undefined : close}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full border border-slate-200 flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-slate-100 p-5 pb-3">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 bg-sky-100 text-sky-700 rounded-xl shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-800">Fotos de l'alumnat des del GestIB</h3>
              <p className="text-xs text-slate-500">Les fotos es llegeixen i es desen només en aquest dispositiu.</p>
            </div>
          </div>
          <button type="button" onClick={close} disabled={step === 'saving'} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer" aria-label="Tancar">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {(step === 'pick' || step === 'reading') && (
            <div className="space-y-4">
              <ol className="text-sm text-slate-700 space-y-1.5 list-decimal pl-5">
                <li>Al GestIB, obre el llistat de <strong>fotos de l'alumnat</strong> del grup.</li>
                <li>Imprimeix-lo i tria <strong>«Desar com a PDF»</strong>.</li>
                <li>Tria aquí aquest PDF. Cada foto s'assignarà al seu alumne pel número d'expedient o pel nom, i ho podràs revisar abans de desar.</li>
              </ol>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                El PDF no s'envia enlloc: es llegeix en aquest dispositiu. Les fotos tampoc no es pugen al Google Drive quan sincronitzes.
              </div>
              <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={e => handleFile(e.target.files?.[0])} />
              <button
                type="button"
                data-autofocus
                disabled={step === 'reading'}
                onClick={() => fileRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
              >
                <Upload size={16} />
                {step === 'reading' ? (progress || 'Obrint el PDF…') : 'Triar el PDF de fotos'}
              </button>
              {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            </div>
          )}

          {(step === 'review' || step === 'saving') && (
            <>
              <p className="text-sm text-slate-700">
                S'han trobat <strong>{rows.length}</strong> fotos. Revisa que cada una vagi amb el seu alumne; pots canviar-lo o desmarcar-la.
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {rows.map((r, i) => {
                  const current = students.find(s => s.id === r.studentId);
                  return (
                    <li key={i} className={`flex gap-3 p-2.5 rounded-xl border ${r.include && r.studentId ? 'border-sky-200 bg-sky-50/40' : 'border-slate-200'}`}>
                      <img src={r.photo.dataUrl} alt="" className="w-14 h-[75px] object-cover rounded-lg border border-slate-200 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[11px] text-slate-500 truncate" title={r.photo.name}>
                          Al PDF: {r.photo.name}{r.photo.exp ? ` · Exp. ${r.photo.exp}` : ''}
                        </div>
                        <select
                          value={r.studentId ?? ''}
                          onChange={e => assign(i, e.target.value || null)}
                          aria-label={`Alumne de la foto ${i + 1}`}
                          className="w-full text-xs px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="">— Cap alumne —</option>
                          {sortedStudents.map(s => (
                            <option key={s.id} value={s.id}>{s.fullName}</option>
                          ))}
                        </select>
                        <div className="flex items-center justify-between gap-2">
                          {r.studentId ? (
                            <span className={`text-[11px] font-semibold ${r.kind ? KIND_LABEL[r.kind].cls : 'text-slate-600'}`}>
                              {r.kind ? KIND_LABEL[r.kind].text : 'Triat a mà'}
                              {current?.avatarUrl ? ' · substituirà la foto actual' : ''}
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-500">No s'ha trobat l'alumne</span>
                          )}
                          <label className="flex items-center gap-1 text-[11px] text-slate-600 shrink-0">
                            <input
                              type="checkbox"
                              checked={r.include && !!r.studentId}
                              disabled={!r.studentId}
                              onChange={e => setRows(prev => prev.map((x, j) => (j === i ? { ...x, include: e.target.checked } : x)))}
                              className="accent-sky-600"
                            />
                            Desar
                          </label>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {withoutPhoto.length > 0 && (
                <div className="flex gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <span>
                    {withoutPhoto.length === 1 ? 'Aquest alumne no té' : `Aquests ${withoutPhoto.length} alumnes no tenen`} foto al PDF:{' '}
                    {withoutPhoto.map(s => s.fullName).join('; ')}.
                  </span>
                </div>
              )}
              {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            </>
          )}
        </div>

        {(step === 'review' || step === 'saving') && (
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-4">
            <button type="button" onClick={reset} disabled={step === 'saving'} className="text-xs font-semibold text-slate-600 hover:underline cursor-pointer">
              Triar un altre PDF
            </button>
            <div className="flex items-center gap-2">
              {replacing > 0 && <span className="hidden sm:inline text-[11px] text-slate-500">{replacing} ja en tenien</span>}
              <button
                type="button"
                onClick={handleSave}
                disabled={toSave.length === 0 || step === 'saving'}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Check size={16} />
                {step === 'saving' ? 'Desant…' : toSave.length === 1 ? 'Desar 1 foto' : `Desar ${toSave.length} fotos`}
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalOverlay>
  );
};
