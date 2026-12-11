/**
 * src/components/gestib/GestibImportModal.tsx
 * Modal for uploading CSV or pasting student roster text directly from GestIB
 */

import React, { useState, useRef } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, UserPlus, RefreshCw, X, Clipboard } from '../icons/Icons';
import { parseGestibTextContent, MAX_IMPORT_BYTES } from '../../services/gestib/native-parser';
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
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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
      const text = await file.text();
      const results = parseGestibTextContent(text, existingStudents);
      if (results.length === 0) {
        setError('No s\'han trobat línies vàlides amb dades d\'alumnes al fitxer.');
      }
      setParsedList(results);
    } catch (err: any) {
      console.error('Error reading file:', err);
      setError('Error en llegir el fitxer: ' + (err.message || 'Format no suportat'));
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
      setParsedList(results);
    } catch (err: any) {
      setError('Error en analitzar el text: ' + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (parsedList.length === 0) return;
    setIsProcessing(true);
    try {
      const result = await upsertGestibStudents(groupId, parsedList);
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
    setParsedList([]);
    setError(null);
    setIsProcessing(false);
    onClose();
  };

  const newCount = parsedList.filter(s => !s.isExisting).length;
  const existingCount = parsedList.filter(s => s.isExisting).length;

  return (
    <ModalOverlay onClose={handleClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-sky-100 text-sky-700 rounded-xl">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">Importar Alumnes des de GestIB</h3>
              <p className="text-xs text-slate-500">Classe: <span className="font-semibold text-slate-700">{groupName}</span></p>
            </div>
          </div>
          <button aria-label="Tancar"
            onClick={handleClose}
            className="p-1 text-slate-500 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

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
              <span>Pujar fitxer CSV</span>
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
              <span>Enganxar text de GestIB</span>
            </button>
          </div>
        )}

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {parsedList.length === 0 && (
            <>
              {activeTab === 'FILE' ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 hover:border-sky-500 bg-slate-50/70 hover:bg-sky-50/30 rounded-xl p-8 text-center cursor-pointer transition flex flex-col items-center justify-center space-y-3 group"
                >
                  <Upload className="w-12 h-12 text-slate-500 group-hover:text-sky-600" />
                  <div>
                    <p className="font-semibold text-slate-700">Fes clic per seleccionar o arrossega el fitxer CSV</p>
                    <p className="text-xs text-slate-500 mt-1">Exportació de llista de classe de GestIB (format CSV / Text separat per comes o punts i comes)</p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    Copia la taula o llista d'alumnes directament de la pantalla de GestIB i enganxa-la aquí:
                  </p>
                  <textarea
                    rows={6}
                    value={pasteText}
                    onChange={e => setPasteText(e.target.value)}
                    placeholder="Exemple:&#10;PONS COLL, MIQUEL ÀNGEL&#10;GARCÍA VIDAL, LAURA&#10;DE LA TORRE MAS, AINA"
                    className="w-full p-3 border border-slate-300 rounded-xl font-mono text-xs focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={handleParsePastedText}
                    disabled={!pasteText.trim()}
                    className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold disabled:opacity-50 transition cursor-pointer shadow-xs"
                  >
                    Processar Text
                  </button>
                </div>
              )}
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
              <div className="flex items-center justify-between bg-slate-100 p-3 rounded-xl">
                <div className="flex items-center space-x-4 text-xs font-medium">
                  <span className="text-slate-700">Total: <strong className="text-slate-900">{parsedList.length}</strong></span>
                  {fileName && <span className="text-slate-500 font-medium text-[11px] truncate max-w-[140px]" title={fileName}>({fileName})</span>}
                  <span className="flex items-center text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                    <UserPlus className="w-3.5 h-3.5 mr-1" /> {newCount} Nous
                  </span>
                  <span className="flex items-center text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200">
                    <RefreshCw className="w-3.5 h-3.5 mr-1" /> {existingCount} Existents
                  </span>
                </div>
                <button
                  onClick={() => {
                    setFileName(null);
                    setParsedList([]);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 underline"
                >
                  Tornar a començar
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Estat</th>
                      <th className="py-2.5 px-3">GestIB ID</th>
                      <th className="py-2.5 px-3">Cognoms</th>
                      <th className="py-2.5 px-3">Nom</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedList.map((s, idx) => (
                      <tr key={idx} className={s.isExisting ? 'bg-blue-50/30' : 'hover:bg-slate-50'}>
                        <td className="py-2 px-3">
                          {s.isExisting ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-100 text-blue-800">
                              Existent
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                              Nou
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-500">{s.gestibId || '-'}</td>
                        <td className="py-2 px-3 font-medium text-slate-800">
                          {s.firstSurname} {s.secondSurname || ''}
                        </td>
                        <td className="py-2 px-3 text-slate-700">{s.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end space-x-3">
          <button
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 rounded-lg hover:bg-slate-200/50 transition"
          >
            Cancel·lar
          </button>
          <button
            disabled={parsedList.length === 0 || isProcessing}
            onClick={handleConfirmImport}
            className="px-5 py-2 text-sm font-medium text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-xs transition flex items-center space-x-2 cursor-pointer"
          >
            {isProcessing ? (
              <span>Processant...</span>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirmar i Importar ({parsedList.length})</span>
              </>
            )}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
};
