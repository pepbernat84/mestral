/**
 * src/components/modals/NewGroupModal.tsx
 * Modal to create a new class/group using native SVG icons
 */

import React, { useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { X, Users, Plus } from '../icons/Icons';
import { createGroup } from '../../db/operations';
import { Group, getStoredAppSettings, EducationStage, GradingMode, STAGE_OPTIONS, defaultGradingModeForStage } from '../../types/models';
import { currentAcademicYear } from '../../services/academic-year';

interface NewGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (group: Group) => void;
}

export const NewGroupModal: React.FC<NewGroupModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const [name, setName] = useState('');
  // El curs per defecte és el que el docent hagi fixat a Configuració; si no, el vigent.
  const [academicYear, setAcademicYear] = useState(
    () => getStoredAppSettings().defaultAcademicYear || currentAcademicYear()
  );
  const [description, setDescription] = useState('');
  const [stage, setStage] = useState<EducationStage>('EP');
  const [gradingMode, setGradingMode] = useState<GradingMode>('QUALITATIVE');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSubmitting(true);
    try {
      const group = await createGroup(name.trim(), academicYear.trim(), description.trim() || undefined, { stage, gradingMode });
      setName('');
      setDescription('');
      onCreated(group);
      onClose();
    } catch (err) {
      console.error('Error creating group:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-sky-100 text-sky-700 rounded-xl">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">Crear una classe nova</h3>
          </div>
          <button aria-label="Tancar" onClick={onClose} className="text-slate-500 hover:text-slate-600 transition cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Nom de la classe (Ex: 6è A, 5è B) *</label>
            <input
              type="text"
              required
              placeholder="Ex: 6è A"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Curs Acadèmic *</label>
            <input
              type="text"
              required
              value={academicYear}
              onChange={e => setAcademicYear(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Etapa</label>
              <select
                value={stage}
                onChange={e => {
                  const next = e.target.value as EducationStage;
                  setStage(next);
                  setGradingMode(defaultGradingModeForStage(next));
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
              >
                {STAGE_OPTIONS.map(o => (
                  <option key={o.code} value={o.code}>{o.label}</option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">Determina les matèries disponibles.</p>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Com es mostren les notes</label>
              <select
                value={gradingMode}
                onChange={e => setGradingMode(e.target.value as GradingMode)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
              >
                <option value="QUALITATIVE">Nombre i nivell (AE / AN / AS / NA)</option>
                <option value="NUMERIC">Només nombres (0-10)</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1">Es pot canviar després a «Ajustos de la classe».</p>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Descripció o observacions (opcional)</label>
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Tutor/a: ... / Aula: ..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
            />
          </div>

          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            >
              Cancel·lar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !name.trim()}
              className="px-5 py-2 text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 font-semibold rounded-lg shadow-xs flex items-center space-x-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Crear la classe</span>
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>
  );
};
