/**
 * src/components/seating/CustomTemplateModal.tsx
 * Visual Classroom Layout Builder & Custom Template Manager
 */

import React, { useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { ClassroomTemplate } from '../../types/models';
import {
  getCustomClassroomTemplates,
  saveCustomClassroomTemplate,
  deleteCustomClassroomTemplate,
  generatePresetDesks,
} from '../../services/seating/seating-templates';
import { X, Check, Trash2, FolderPlus, Armchair } from '../icons/Icons';
import { EmptyState } from '../common/EmptyState';

interface CustomTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyTemplate: (template: ClassroomTemplate) => void;
  initialRows?: number;
  initialCols?: number;
  initialActiveDesks?: string[];
}

export const CustomTemplateModal: React.FC<CustomTemplateModalProps> = ({
  isOpen,
  onClose,
  onApplyTemplate,
  initialRows = 5,
  initialCols = 6,
  initialActiveDesks,
}) => {
  const [rows, setRows] = useState(initialRows);
  const [cols, setCols] = useState(initialCols);
  const [activeDesks, setActiveDesks] = useState<Set<string>>(() => {
    if (initialActiveDesks && initialActiveDesks.length > 0) {
      return new Set(initialActiveDesks);
    }
    return new Set(generatePresetDesks('GRID', initialRows, initialCols));
  });
  const [templateName, setTemplateName] = useState('');
  const [savedTemplates, setSavedTemplates] = useState<ClassroomTemplate[]>(getCustomClassroomTemplates());
  const [activeTab, setActiveTab] = useState<'BUILDER' | 'SAVED'>('BUILDER');

  if (!isOpen) return null;

  const toggleDesk = (r: number, c: number) => {
    const key = `${r}_${c}`;
    setActiveDesks(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleApplyPreset = (preset: 'GRID' | 'PAIRS' | 'GROUPS' | 'U_SHAPE') => {
    const generated = generatePresetDesks(preset, rows, cols);
    setActiveDesks(new Set(generated));
  };

  const handleSaveAndApply = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = templateName.trim() || `Aula Personalitzada (${activeDesks.size} taules)`;
    const newTemplate: ClassroomTemplate = {
      id: `custom_${Date.now()}`,
      name: cleanName,
      rows,
      cols,
      activeDesks: Array.from(activeDesks),
      createdAt: new Date().toISOString(),
    };

    saveCustomClassroomTemplate(newTemplate);
    setSavedTemplates(getCustomClassroomTemplates());
    onApplyTemplate(newTemplate);
    onClose();
  };

  const handleApplyWithoutSaving = () => {
    const tempTemplate: ClassroomTemplate = {
      id: `temp_${Date.now()}`,
      name: `Aula (${rows}x${cols} · ${activeDesks.size} taules)`,
      rows,
      cols,
      activeDesks: Array.from(activeDesks),
      createdAt: new Date().toISOString(),
    };
    onApplyTemplate(tempTemplate);
    onClose();
  };

  const handleDeleteTemplate = (id: string) => {
    deleteCustomClassroomTemplate(id);
    setSavedTemplates(getCustomClassroomTemplates());
  };

  const handleLoadSaved = (t: ClassroomTemplate) => {
    setRows(t.rows);
    setCols(t.cols);
    setActiveDesks(new Set(t.activeDesks));
    setTemplateName(t.name);
    setActiveTab('BUILDER');
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fadeIn font-sans text-slate-800">
      <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-sky-50 text-sky-700 rounded-xl">
              <FolderPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-black text-lg text-slate-900">Editor de la Disposició de l'Aula</h2>
              <p className="text-xs text-slate-500">Dissenya i desa la teva plantilla de taules a mida</p>
            </div>
          </div>
          <button aria-label="Tancar"
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-200/50 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center px-6 pt-3 border-b border-slate-100 space-x-4 bg-white text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('BUILDER')}
            className={`pb-2.5 border-b-2 transition cursor-pointer ${
              activeTab === 'BUILDER'
                ? 'border-sky-600 text-sky-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Dissenyar Taules
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('SAVED')}
            className={`pb-2.5 border-b-2 transition cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'SAVED'
                ? 'border-sky-600 text-sky-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>Les Meves Plantilles</span>
            <span className="px-1.5 py-0.2 bg-slate-100 rounded-full text-[11px] text-slate-600">
              {savedTemplates.length}
            </span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {activeTab === 'BUILDER' ? (
            <>
              {/* Controls: Rows & Cols */}
              <div className="flex items-center justify-between flex-wrap gap-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                <div className="flex items-center space-x-3 text-xs font-bold text-slate-700">
                  <div className="flex items-center space-x-1.5">
                    <span>Files:</span>
                    <select
                      value={rows}
                      onChange={e => {
                        const newR = Number(e.target.value);
                        setRows(newR);
                        setActiveDesks(new Set(generatePresetDesks('GRID', newR, cols)));
                      }}
                      className="bg-white border border-slate-300 rounded-lg px-2 py-1 outline-none text-xs font-bold cursor-pointer"
                    >
                      {[2, 3, 4, 5, 6, 7, 8].map(n => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center space-x-1.5">
                    <span>Columnes:</span>
                    <select
                      value={cols}
                      onChange={e => {
                        const newC = Number(e.target.value);
                        setCols(newC);
                        setActiveDesks(new Set(generatePresetDesks('GRID', rows, newC)));
                      }}
                      className="bg-white border border-slate-300 rounded-lg px-2 py-1 outline-none text-xs font-bold cursor-pointer"
                    >
                      {[2, 3, 4, 5, 6, 7, 8].map(n => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Preset quick buttons */}
                <div className="flex items-center space-x-1 text-[11px] font-semibold">
                  <span className="text-slate-500 mr-1">Plantilles ràpides:</span>
                  <button
                    type="button"
                    onClick={() => handleApplyPreset('GRID')}
                    className="px-2 py-1 bg-white hover:bg-slate-200 border border-slate-200 rounded-lg transition"
                    title="Totes les taules actives"
                  >
                    Totes
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPreset('PAIRS')}
                    className="px-2 py-1 bg-white hover:bg-slate-200 border border-slate-200 rounded-lg transition"
                    title="Taules en parelles"
                  >
                    Parelles
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPreset('GROUPS')}
                    className="px-2 py-1 bg-white hover:bg-slate-200 border border-slate-200 rounded-lg transition"
                    title="Illes de 4 taules"
                  >
                    Illes de 4
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPreset('U_SHAPE')}
                    className="px-2 py-1 bg-white hover:bg-slate-200 border border-slate-200 rounded-lg transition"
                    title="Forma d'U"
                  >
                    Forma d'U
                  </button>
                </div>
              </div>

              {/* Classroom Layout Canvas */}
              <div className="space-y-2">
                <div className="w-full py-1.5 bg-slate-800 text-slate-200 text-[11px] font-bold uppercase tracking-widest text-center rounded-xl shadow-xs flex items-center justify-center space-x-2 select-none">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
                  <span>Pissarra Digital / Taula del Mestre</span>
                </div>

                <div
                  className="p-4 bg-slate-100/70 border border-slate-200 rounded-2xl grid gap-2 overflow-x-auto justify-center"
                  style={{
                    gridTemplateColumns: `repeat(${cols}, minmax(46px, 60px))`,
                  }}
                >
                  {Array.from({ length: rows }).map((_, r) =>
                    Array.from({ length: cols }).map((_, c) => {
                      const key = `${r}_${c}`;
                      const isActive = activeDesks.has(key);

                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => toggleDesk(r, c)}
                          className={`h-12 rounded-xl flex flex-col items-center justify-center font-bold text-xs transition cursor-pointer active:scale-95 touch-manipulation select-none border-2 ${
                            isActive
                              ? 'bg-sky-50 text-sky-900 border-sky-400 shadow-xs'
                              : 'bg-white/40 text-slate-400 border-dashed border-slate-300 hover:border-slate-400 hover:text-slate-500'
                          }`}
                          title={`Posició Fila ${r + 1}, Col ${c + 1}: Clic per activar/desactivar`}
                        >
                          {isActive ? (
                            <>
                              <Armchair className="w-3 h-3" />
                              <span className="text-[11px] font-mono leading-none">T{r + 1}.{c + 1}</span>
                            </>
                          ) : (
                            <span className="text-xs font-mono">·</span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 px-1 pt-1">
                  <span className="italic">Toca qualsevol casella per afegir o treure una taula (passadís).</span>
                  <span className="font-bold text-sky-900 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
                    {activeDesks.size} taules actives
                  </span>
                </div>
              </div>

              {/* Template Name & Save Form */}
              <div className="pt-2 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nom de la plantilla (opcional per desar-la):
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    value={templateName}
                    onChange={e => setTemplateName(e.target.value)}
                    placeholder="Ex: Aula 6è A - Illes de 4 taules, Laboratori..."
                    className="flex-1 text-xs font-medium px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 focus:bg-white outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={handleSaveAndApply}
                    className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer flex items-center space-x-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Desar i Aplicar</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* Saved Templates Tab */
            <div className="space-y-3">
              {savedTemplates.length === 0 ? (
                <EmptyState
                  badgeText="Sense plantilles"
                  title="Encara no has desat cap distribució d'aula"
                  description="Dissenya la disposició física de les taules a la pestanya «Dissenyar Taules» i desa-la per reutilitzar-la ràpidament sempre que vulguis."
                />
              ) : (
                savedTemplates.map(tmpl => (
                  <div
                    key={tmpl.id}
                    className="p-3.5 bg-white rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between hover:border-slate-300 transition"
                  >
                    <div>
                      <div className="font-bold text-sm text-slate-900">{tmpl.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {tmpl.rows} files × {tmpl.cols} columnes · {tmpl.activeDesks.length} taules actives
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => handleLoadSaved(tmpl)}
                        className="px-3 py-1.5 text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-xl transition cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onApplyTemplate(tmpl);
                          onClose();
                        }}
                        className="px-3.5 py-1.5 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs transition cursor-pointer"
                      >
                        Aplicar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tmpl.id)}
                        className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                        title="Esborrar plantilla"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        {activeTab === 'BUILDER' && (
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:text-slate-800 font-semibold rounded-xl hover:bg-slate-200/60 transition cursor-pointer"
            >
              Cancel·lar
            </button>
            <button
              type="button"
              onClick={handleApplyWithoutSaving}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              Aplicar a aquesta classe
            </button>
          </div>
        )}
      </div>
    </ModalOverlay>
  );
};
