/**
 * src/components/gestib/GestibImportModal.tsx
 * Modal for uploading CSV or pasting student roster text directly from GestIB
 */

import React, { useState, useRef } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, UserPlus, RefreshCw, Clipboard } from '../icons/Icons';
import { decodeListFile, parseGestibTextContent, MAX_IMPORT_BYTES } from '../../services/gestib/native-parser';
import { upsertGestibStudents } from '../../db/operations';
import { Student } from '../../types/models';
import { GestibParsedStudent } from '../../types/gestib';

interface GestibImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  groupId: string;
  groupName: string;
  existingStudents: Student[];
  onImportSuccess: (result: { added: number; updated: number }) => void;
}

export const GestibImportModal: React.FC<GestibImportModalProps> = ({
  isOpen,
  onClose,
  groupId,
  groupName,
  existingStudents,
  onImportSuccess,
}) => {
  const [activeTab, setActiveTab] = useState<'FILE' | 'PASTE'>('FILE');
  const [pasteText, setPasteText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [parsedList, setParsedList] = useState<GestibParsedStudent[]>([]);
  /** Files de la llista que no s'han d'importar. */
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const showList = (results: GestibParsedStudent[]) => {
    setParsedList(results);
    setSkipped(new Set(results.flatMap((s, i) => (s.isRepeated ? [i] : []))));
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;

    setError(null);
    setFileName(file.name);
    setIsProcessing(true);

    try {
      if (file.size > MAX_IMPORT_BYTES) {
        throw new Error(
          `El fitxer és massa gran (${(file.size / 1024 / 1024).toFixed(1)} MB). ` +
          `Una llista d'alumnat de GestIB no hauria de passar de ${MAX_IMPORT_BYTES / 1024 / 1024} MB. ` +
          `Comprova que has exportat la llista correcta.`
        );
      }
      const results = parseGestibTextContent(decodeListFile(await file.arrayBuffer()), existingStudents);
      if (results.length === 0) {
        setError('No s\'han trobat línies vàlides amb dades d\'alumnes al fitxer.');
      }
      showList(results);
    } catch (err: any) {
      console.error('Error reading file:', err);
      setError('No s\'ha pogut llegir el fitxer: ' + (err.message || 'format no suportat'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleParsePastedText = () => {
    if (!pasteText.trim()) return;
    setError(null);
    setIsProcessing(true);
    try {
      const results = parseGestibTextContent(pasteText, existingStudents);
      if (results.length === 0) {
        setError('No s\'han pogut detectar alumnes en el text enganxat. Assegura\'t d\'incloure la llista de noms.');
      }
      showList(results);
    } catch (err: any) {
      setError('Error en analitzar el text: ' + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (chosen.length === 0) return;
    setIsProcessing(true);
    try {
      const result = await upsertGestibStudents(groupId, chosen);
      onImportSuccess(result);
      handleClose();
    } catch (err: any) {
      setError('Error en desar els alumnes a la base de dades local: ' + err.message);
      setIsProcessing(false);
    }
  };

  const handleClose = () => {
    setFileName(null);
    setPasteText('');
    showList([]);
    setError(null);
    setIsProcessing(false);
    onClose();
  };

  const chosen = parsedList.filter((_, i) => !skipped.has(i));
  const newCount = chosen.filter(s => !s.isExisting).length;
  const existingCount = chosen.filter(s => s.isExisting).length;
  const toggle = (i: number) => setSkipped(prev => {
    const next = new Set(prev);
    if (!next.delete(i)) next.add(i);
    return next;
  });

  return (
    <ModalOverlay onClose={handleClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <ModalHeader title="Importar l'alumnat del GestIB" subtitle={<>Classe: <span className="font-semibold text-slate-700">{groupName}</span></>} icon={FileSpreadsheet} onClose={handleClose} />

        {/* Tab Selection */}
        {parsedList.length === 0 && (
          <div className="flex border-b border-slate-200 bg-slate-100/60 px-6 pt-2">
            <button
              type="button"
              onClick={() => setActiveTab('FILE')}
              className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition flex items-center space-x-1.5 cursor-pointer ${
                activeTab === 'FILE'
                  ? 'border-sky-600 text-sky-700 bg-white rounded-t-lg border-t border-l border-r'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Triar un fitxer CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('PASTE')}
              className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition flex items-center space-x-1.5 cursor-pointer ${
                activeTab === 'PASTE'
                  ? 'border-sky-600 text-sky-700 bg-white rounded-t-lg border-t border-l border-r'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <Clipboard className="w-3.5 h-3.5" />
              <span>Enganxar una llista</span>
            </button>
          </div>
        )}

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {parsedList.length === 0 && (
            <>
              {activeTab === 'FILE' ? (
                <>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={e => { e.preventDefault(); setIsDragging(false); void readFile(e.dataTransfer.files?.[0]); }}
                    className={`w-full border-2 border-dashed hover:border-sky-500 hover:bg-sky-50/30 rounded-xl p-8 text-center cursor-pointer transition flex flex-col items-center justify-center space-y-3 group ${
                      isDragging ? 'border-sky-500 bg-sky-50' : 'border-slate-300 bg-slate-50/70'
                    }`}
                  >
                    <Upload className="w-12 h-12 text-slate-500 group-hover:text-sky-600" />
                    <span className="font-semibold text-slate-700">Tria el fitxer CSV o arrossega'l aquí</span>
                    <span className="text-xs text-slate-500">La llista de classe exportada del GestIB, o un full de càlcul desat com a CSV</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt,.tsv,text/csv,text/plain"
                    className="hidden"
                    onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; void readFile(file); }}
                  />
                </>
              ) : (
                <div className="space-y-3">
                  <label htmlFor="gestib-paste" className="block text-xs text-slate-600">
                    Copia la taula o la llista d'alumnes de la pantalla del GestIB (o d'un full de càlcul) i enganxa-la aquí:
                  </label>
                  <textarea
                    id="gestib-paste"
                    rows={6}
                    value={pasteText}
                    onChange={e => setPasteText(e.target.value)}
                    placeholder="Exemple:&#10;PONS COLL, MIQUEL ÀNGEL&#10;GARCÍA VIDAL, LAURA&#10;DE LA TORRE MAS, AINA"
                    className="w-full p-3 border border-slate-300 rounded-xl tabular-nums text-xs focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={handleParsePastedText}
                    disabled={!pasteText.trim()}
                    className="btn btn-primary btn-sm"
                  >
                    Llegir la llista
                  </button>
                </div>
              )}
              <p className="text-xs text-slate-500">
                Si el nom i els llinatges van en columnes separades, posa-hi una primera fila amb els títols: «Nom», «Llinatge 1», «Llinatge 2».
              </p>
            </>
          )}

          {error && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start space-x-3 text-rose-800 text-sm">
              <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Preview Table */}
          {parsedList.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 bg-slate-100 p-3 rounded-xl">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium">
                  <span className="text-slate-700">Total: <strong className="text-slate-900">{chosen.length}</strong></span>
                  {fileName && <span className="text-slate-500 font-medium text-xs truncate max-w-[140px]" title={fileName}>({fileName})</span>}
                  <span className="flex items-center text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                    <UserPlus className="w-3.5 h-3.5 mr-1" /> {newCount} {newCount === 1 ? 'nou' : 'nous'}
                  </span>
                  <span className="flex items-center text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200">
                    <RefreshCw className="w-3.5 h-3.5 mr-1" /> {existingCount} que ja hi {existingCount === 1 ? 'és' : 'són'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFileName(null);
                    showList([]);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 underline"
                >
                  Tornar a començar
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl max-h-60 overflow-auto" tabIndex={0} role="group" aria-label="Alumnes de la llista">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200 font-semibold">
                    <tr>
                      <th className="py-2.5 pl-3 pr-1"><span className="sr-only">Importar</span></th>
                      <th className="py-2.5 px-2 sm:px-3">Estat</th>
                      <th className="py-2.5 px-3 hidden sm:table-cell">Codi GestIB</th>
                      <th className="py-2.5 px-2 sm:px-3">Llinatges</th>
                      <th className="py-2.5 px-2 sm:px-3">Nom</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedList.map((s, idx) => (
                      <tr key={idx} className={`${s.isExisting ? 'bg-blue-50/30' : 'hover:bg-slate-50'} ${skipped.has(idx) ? 'opacity-60' : ''}`}>
                        <td className="py-2 pl-3 pr-1">
                          <input type="checkbox" checked={!skipped.has(idx)} onChange={() => toggle(idx)} aria-label={`Importar ${s.fullName}`} className="rounded border-slate-300" />
                        </td>
                        <td className="py-2 px-2 sm:px-3 whitespace-nowrap">
                          {s.isRepeated ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800" title="Ja surt més amunt a la mateixa llista">
                              Repetit
                            </span>
                          ) : s.isExisting ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800">
                              Ja hi és
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800">
                              Nou
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 tabular-nums text-slate-500 hidden sm:table-cell">{s.gestibId || '-'}</td>
                        <td className="py-2 px-2 sm:px-3 font-medium text-slate-800">
                          {s.firstSurname} {s.secondSurname || ''}
                        </td>
                        <td className="py-2 px-2 sm:px-3 text-slate-700">{s.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsedList.some(s => s.wasShouting) && (
                <p className="text-xs text-slate-600" data-testid="names-tidied">
                  Els noms que venien en majúscules s'han escrit amb minúscules. Si algun no ha quedat bé, el pots corregir a «Gestió de l'alumnat».
                  {parsedList.some(s => s.wasShouting && s.isExisting) && ' Els alumnes que ja hi són conserven el nom que tenen.'}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end space-x-3">
          <button
            onClick={handleClose}
            className="btn btn-secondary"
          >
            Cancel·lar
          </button>
          <button
            type="button"
            disabled={chosen.length === 0 || isProcessing}
            onClick={handleConfirmImport}
            className="btn btn-primary"
          >
            {isProcessing ? (
              <span>Un moment…</span>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Importar{chosen.length > 0 ? ` (${chosen.length})` : ''}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
};
