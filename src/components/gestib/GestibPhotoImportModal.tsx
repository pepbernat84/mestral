/**
 * src/components/gestib/GestibPhotoImportModal.tsx
 *
 * Importar les fotos de l'alumnat des del PDF «Fotos alumnat» del GestIB.
 *
 * 1. El docent tria el PDF. Es llegeix en aquest dispositiu (photo-pdf.ts).
 * 2. Mestral proposa l'alumne de cada foto pel número d'expedient o pel nom
 *    (photo-matching.ts).
 * 3. El docent VALIDA les fotos una a una: «És correcte», un altre alumne o
 *    «No desar». Cap foto no es desa sense haver-la validada: una foto al lloc
 *    d'un altre alumne és un error que es veu a tota la graella.
 * 4. Resum de les decisions i desar.
 *
 * Les fotos no surten del dispositiu: la sincronització amb Drive les treu
 * abans de pujar res (vegeu synchronizer.ts).
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { requestConfirm } from '../common/ConfirmDialog';
import { X, Camera, Upload, AlertTriangle, Check, ChevronLeft } from '../icons/Icons';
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

/** pending: encara no validada · ok: el docent diu que és correcte · skip: no es desa */
type Decision = 'pending' | 'ok' | 'skip';

interface Row {
  photo: ExtractedPhoto;
  studentId: string | null;
  kind: MatchKind | null;
  decision: Decision;
}

const KIND_LABEL: Record<MatchKind, { text: string; cls: string }> = {
  exp: { text: "Proposat pel número d'expedient", cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  name: { text: 'Proposat pel nom', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  approx: { text: 'Nom semblant: fixa-t\'hi bé', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
};

export const GestibPhotoImportModal: React.FC<GestibPhotoImportModalProps> = ({ isOpen, onClose, students, onImported }) => {
  const [step, setStep] = useState<'pick' | 'reading' | 'validate' | 'summary' | 'saving'>('pick');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [current, setCurrent] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);

  const sortedStudents = useMemo(
    () => [...students].sort((a, b) => a.fullName.localeCompare(b.fullName, 'ca')),
    [students]
  );

  // A cada foto, el focus va a «És correcte»: Intro valida i passa a la següent.
  // Si no hi ha alumne, a la llista (mai al botó de tancar: Intro ho perdria tot).
  const currentHasStudent = !!rows[current]?.studentId;
  useEffect(() => {
    if (step !== 'validate') return;
    setTimeout(() => (currentHasStudent ? confirmRef.current : selectRef.current)?.focus(), 0);
  }, [step, current, currentHasStudent]);

  if (!isOpen) return null;

  const reset = () => {
    setStep('pick');
    setRows([]);
    setCurrent(0);
    setError(null);
    setProgress('');
  };
  const close = async () => {
    if (step === 'saving') return;
    // Amb fotos ja revisades, tancar sense voler (Esc, ✕) faria perdre la feina
    if ((step === 'validate' || step === 'summary') && rows.some(r => r.decision !== 'pending')) {
      const ok = await requestConfirm({
        title: 'Tancar sense desar les fotos?',
        message: 'Es perdrà la revisió que has fet. Per desar-les, ves al resum i prem «Desar».',
        confirmLabel: 'Tancar sense desar',
        cancelLabel: 'Continuar revisant',
        danger: true,
      });
      if (!ok) return;
    }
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
        decision: 'pending' as Decision,
      })));
      setCurrent(0);
      setStep('validate');
    } catch (err: any) {
      setError(err?.message ?? 'Error desconegut en llegir el PDF.');
      setStep('pick');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  /**
   * Triar un alumne a mà. Si una altra foto el tenia, aquella queda sense
   * alumne i torna a estar pendent (s'haurà de tornar a validar).
   */
  const assign = (index: number, studentId: string | null) => {
    setRows(prev => prev.map((r, i) => {
      if (i === index) return { ...r, studentId, kind: null, decision: 'pending' };
      if (studentId && r.studentId === studentId) return { ...r, studentId: null, kind: null, decision: 'pending' };
      return r;
    }));
  };

  const decide = (index: number, decision: Decision) => {
    setRows(prev => prev.map((r, i) => (i === index ? { ...r, decision } : r)));
    // Següent foto pendent (endavant); si no n'hi ha cap, el resum
    const next = rows.findIndex((r, i) => i > index && r.decision === 'pending');
    const anyBefore = rows.findIndex((r, i) => i < index && r.decision === 'pending');
    if (next !== -1) setCurrent(next);
    else if (anyBefore !== -1) setCurrent(anyBefore);
    else setStep('summary');
  };

  const openPhoto = (index: number) => {
    setCurrent(index);
    setStep('validate');
  };

  const toSave = rows.filter(r => r.decision === 'ok' && r.studentId);
  const pendingCount = rows.filter(r => r.decision === 'pending').length;
  const validatedIds = new Set(toSave.map(r => r.studentId!));
  const withoutPhoto = sortedStudents.filter(s => !validatedIds.has(s.id));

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
      setStep('summary');
    }
  };

  const row = rows[current];
  const rowStudent = row ? students.find(s => s.id === row.studentId) : undefined;
  const doneCount = rows.length - pendingCount;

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
          {/* 1. Triar el PDF */}
          {(step === 'pick' || step === 'reading') && (
            <div className="space-y-4">
              <ol className="text-sm text-slate-700 space-y-1.5 list-decimal pl-5">
                <li>Al GestIB, obre el llistat de <strong>fotos de l'alumnat</strong> del grup.</li>
                <li>Imprimeix-lo i tria <strong>«Desar com a PDF»</strong>.</li>
                <li>Tria aquí aquest PDF. Mestral proposarà l'alumne de cada foto i tu les validaràs una a una abans de desar-les.</li>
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

          {/* 2. Validar una a una */}
          {step === 'validate' && row && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1.5">
                  <span>Foto {current + 1} de {rows.length}</span>
                  <span>{doneCount} revisades</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
                  <div className="h-full bg-sky-500 transition-all" style={{ width: `${(doneCount / rows.length) * 100}%` }} />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                <div className="text-center shrink-0">
                  <img src={row.photo.dataUrl} alt="Foto del PDF" className="w-[150px] h-[200px] object-cover rounded-xl border border-slate-200 shadow-sm" />
                  <div className="mt-1.5 text-[11px] text-slate-500 max-w-[150px]">
                    Al PDF: <strong className="text-slate-700">{row.photo.name}</strong>
                    {row.photo.exp && <> · Exp. {row.photo.exp}</>}
                  </div>
                </div>

                <div className="flex-1 w-full space-y-3">
                  <label className="block">
                    <span className="block text-xs font-semibold text-slate-700 mb-1">És aquest alumne?</span>
                    <select
                      ref={selectRef}
                      value={row.studentId ?? ''}
                      onChange={e => assign(current, e.target.value || null)}
                      className="w-full text-sm px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold"
                    >
                      <option value="">— Cap alumne —</option>
                      {sortedStudents.map(s => {
                        const other = rows.findIndex((r, i) => i !== current && r.studentId === s.id);
                        return (
                          <option key={s.id} value={s.id}>
                            {s.fullName}{other !== -1 ? ` (ara a la foto ${other + 1})` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </label>

                  {row.studentId && row.kind && (
                    <span className={`inline-block text-[11px] font-semibold px-2 py-1 rounded-lg border ${KIND_LABEL[row.kind].cls}`}>
                      {KIND_LABEL[row.kind].text}
                    </span>
                  )}
                  {!row.studentId && (
                    <p className="flex gap-1.5 text-xs text-amber-800">
                      <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                      No s'ha trobat l'alumne. Tria'l a la llista o no desis aquesta foto.
                    </p>
                  )}

                  {rowStudent?.avatarUrl && (
                    <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-200">
                      <img src={rowStudent.avatarUrl} alt="Foto actual" className="w-10 h-10 rounded-full object-cover border border-slate-200" />
                      <span className="text-[11px] text-slate-600">Ja té aquesta foto. Si valides la nova, la substituirà.</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      ref={confirmRef}
                      type="button"
                      disabled={!row.studentId}
                      onClick={() => decide(current, 'ok')}
                      className="flex-1 min-w-[140px] flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Check size={16} /> És correcte
                    </button>
                    <button
                      type="button"
                      onClick={() => decide(current, 'skip')}
                      className="flex-1 min-w-[140px] py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
                    >
                      No desar aquesta foto
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">Intro: és correcte.</p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={current === 0}
                  onClick={() => setCurrent(c => Math.max(0, c - 1))}
                  className="flex items-center gap-1 text-xs font-semibold text-slate-600 hover:underline disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft size={14} /> Anterior
                </button>
                {doneCount > 0 && (
                  <button type="button" onClick={() => setStep('summary')} className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer">
                    Veure el resum{pendingCount > 0 ? ` (${pendingCount} pendents)` : ''}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 3. Resum */}
          {(step === 'summary' || step === 'saving') && (
            <>
              <p className="text-sm text-slate-700">
                <strong>{toSave.length}</strong> fotos validades per desar
                {pendingCount > 0 && <>, <strong>{pendingCount}</strong> pendents de revisar</>}. Toca una foto per tornar-la a revisar.
              </p>
              <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {rows.map((r, i) => {
                  const s = students.find(st => st.id === r.studentId);
                  const badge =
                    r.decision === 'ok' && r.studentId ? { text: 'Es desa', cls: 'text-emerald-700' }
                    : r.decision === 'skip' ? { text: 'No es desa', cls: 'text-slate-500' }
                    : { text: 'Pendent', cls: 'text-amber-700' };
                  return (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => openPhoto(i)}
                        disabled={step === 'saving'}
                        className={`w-full flex gap-2 p-2 rounded-xl border text-left cursor-pointer hover:border-sky-300 ${r.decision === 'ok' ? 'border-emerald-200 bg-emerald-50/40' : r.decision === 'skip' ? 'border-slate-200 opacity-60' : 'border-amber-200 bg-amber-50/40'}`}
                      >
                        <img src={r.photo.dataUrl} alt="" className="w-9 h-12 object-cover rounded-md border border-slate-200 shrink-0" />
                        <span className="min-w-0">
                          <span className="block text-[11px] font-semibold text-slate-800 truncate">{s?.fullName ?? '— Cap alumne —'}</span>
                          <span className={`block text-[11px] font-bold ${badge.cls}`}>{badge.text}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {withoutPhoto.length > 0 && (
                <div className="flex gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <span>
                    {withoutPhoto.length === 1 ? 'Aquest alumne no rebrà' : `Aquests ${withoutPhoto.length} alumnes no rebran`} foto nova:{' '}
                    {withoutPhoto.map(s => s.fullName).join('; ')}.
                  </span>
                </div>
              )}
              {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            </>
          )}
        </div>

        {(step === 'summary' || step === 'saving') && (
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-4">
            <button type="button" onClick={reset} disabled={step === 'saving'} className="text-xs font-semibold text-slate-600 hover:underline cursor-pointer">
              Triar un altre PDF
            </button>
            <div className="flex items-center gap-2">
              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => openPhoto(rows.findIndex(r => r.decision === 'pending'))}
                  className="px-3 py-2 rounded-xl text-sm font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 cursor-pointer"
                >
                  Revisar les pendents
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={toSave.length === 0 || step === 'saving'}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Check size={16} />
                {step === 'saving' ? 'Desant…' : toSave.length === 1 ? 'Desar 1 foto validada' : `Desar ${toSave.length} fotos validades`}
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalOverlay>
  );
};
