/**
 * src/components/rubrics/RubricBuilder.tsx
 * Visual Interactive Rubric Builder with integrated Rubric Repository & Save to Library functionality
 */

import React, { useState } from 'react';
import { requestText } from '../common/ConfirmDialog';
import { Plus, Trash2, Award, Check, BookOpen, Save } from '../icons/Icons';
import { RubricCriterionConfig, RubricTemplate } from '../../types/models';
import { RubricRepositoryModal } from './RubricRepositoryModal';
import { nativeDb } from '../../db/native-db';

interface RubricBuilderProps {
  criteria: RubricCriterionConfig[];
  onChange: (updatedCriteria: RubricCriterionConfig[]) => void;
}

export { DEFAULT_RUBRIC_TEMPLATES as RUBRIC_PRESETS } from '../../services/rubrics/default-templates';

export const RubricBuilder: React.FC<RubricBuilderProps> = ({ criteria, onChange }) => {
  const [activeCriterionIndex, setActiveCriterionIndex] = useState<number>(0);
  const [isRepoModalOpen, setIsRepoModalOpen] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  const handleAddCriterion = () => {
    const newCrit: RubricCriterionConfig = {
      id: 'crit-' + Math.random().toString(36).substring(2, 9),
      title: 'Nou Criteri d\'Avaluació',
      weight: 1,
      levels: [
        { title: 'Excel·lent (4p)', points: 4, description: 'Demostra un domini complet del criteri.' },
        { title: 'Notable (3p)', points: 3, description: 'Assoleix la major part dels aspectes del criteri.' },
        { title: 'Satisfactori (2p)', points: 2, description: 'Assoleix els aspectes bàsics amb suport.' },
        { title: 'No Assolit (1p)', points: 1, description: 'Presenta mancances significatives.' },
      ],
    };
    const updated = [...criteria, newCrit];
    onChange(updated);
    setActiveCriterionIndex(updated.length - 1);
  };

  const handleRemoveCriterion = (index: number) => {
    if (criteria.length <= 1) return;
    const updated = criteria.filter((_, i) => i !== index);
    onChange(updated);
    setActiveCriterionIndex(Math.max(0, index - 1));
  };

  const handleUpdateCriterionTitle = (index: number, newTitle: string) => {
    const updated = [...criteria];
    updated[index] = { ...updated[index], title: newTitle };
    onChange(updated);
  };

  const handleUpdateLevel = (
    cIndex: number,
    lIndex: number,
    field: 'title' | 'description' | 'points',
    val: any
  ) => {
    const updated = [...criteria];
    const crit = { ...updated[cIndex] };
    const levels = [...crit.levels];
    levels[lIndex] = { ...levels[lIndex], [field]: val };
    crit.levels = levels;
    updated[cIndex] = crit;
    onChange(updated);
  };

  const handleSaveToRepository = async () => {
    const title = await requestText({
      title: 'Desar la rúbrica al banc',
      message: 'Posa-li un nom per trobar-la després.',
      placeholder: 'Ex: Rúbrica d\'exposició oral 6è',
      confirmLabel: 'Desar al banc',
    });
    if (!title) return;

    const newTemplate: RubricTemplate = {
      id: 'tmpl-user-' + Math.random().toString(36).substring(2, 9),
      title: title.trim(),
      category: 'PERSONAL',
      description: 'Plantilla personal desada pel mestre/a',
      isDefault: false,
      criteria: JSON.parse(JSON.stringify(criteria)),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDeleted: false,
    };

    await nativeDb.put('rubric_templates', newTemplate);
    setSaveSuccessMsg(`Desada com a "${newTemplate.title}" al teu banc!`);
    setTimeout(() => setSaveSuccessMsg(null), 3500);
  };

  const currentCriterion = criteria[activeCriterionIndex] || criteria[0];

  return (
    <div className="space-y-4 border border-sky-200 bg-sky-50/30 rounded-2xl p-4">
      {/* Header & Repository Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-sky-100">
        <div className="flex items-center space-x-2">
          <div className="p-1.5 bg-sky-100 text-sky-800 rounded-lg">
            <Award className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-xs text-sky-950">Dissenyador de Rúbrica</h4>
            <p className="text-[11px] text-slate-500">{criteria.length} criteris configurats</p>
          </div>
        </div>

        {/* Repository Buttons */}
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => setIsRepoModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs shadow-2xs transition"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <BookOpen className="w-3.5 h-3.5" /><span>Obrir el banc de rúbriques</span>
          </button>

          <button
            type="button"
            onClick={handleSaveToRepository}
            className="flex items-center space-x-1 px-2.5 py-1.5 rounded-xl bg-white border border-sky-200 hover:bg-sky-50 text-sky-900 font-semibold text-xs shadow-2xs transition"
            title="Desar aquesta rúbrica al meu repositori per reutilitzar-la"
          >
            <Save className="w-3.5 h-3.5" /><span>Desar al banc</span>
          </button>
        </div>
      </div>

      {saveSuccessMsg && (
        <div className="p-2.5 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-bold flex items-center space-x-1.5 animate-fadeIn">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{saveSuccessMsg}</span>
        </div>
      )}

      {/* Criteria Tabs */}
      <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
        {criteria.map((c, idx) => (
          <button
            key={c.id || idx}
            type="button"
            onClick={() => setActiveCriterionIndex(idx)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition flex items-center space-x-1.5 ${
              activeCriterionIndex === idx
                ? 'bg-sky-700 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-sky-100/60 border border-sky-100'
            }`}
          >
            <span>{idx + 1}. {c.title.substring(0, 16)}{c.title.length > 16 ? '...' : ''}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={handleAddCriterion}
          className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-sky-100 text-sky-900 hover:bg-sky-200 transition flex items-center space-x-1 shrink-0"
          title="Afegir nou criteri"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Afegir Criteri</span>
        </button>
      </div>

      {/* Active Criterion Editor Box */}
      {currentCriterion && (
        <div className="bg-white rounded-xl p-4 border border-sky-200/80 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex-1">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Títol del Criteri #{activeCriterionIndex + 1}
              </label>
              <input
                type="text"
                value={currentCriterion.title}
                onChange={e => handleUpdateCriterionTitle(activeCriterionIndex, e.target.value)}
                placeholder="Ex: Comprensió dels continguts"
                className="w-full px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-600 outline-none"
              />
            </div>

            {criteria.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemoveCriterion(activeCriterionIndex)}
                className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg transition mt-4"
                title="Eliminar aquest criteri"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* 4 Performance Level Descriptors */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
              Nivells d'Assoliment i Descriptors
            </label>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              {currentCriterion.levels.map((lvl, lIdx) => (
                <div key={lIdx} className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 space-y-2 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <input
                      type="text"
                      value={lvl.title}
                      onChange={e => handleUpdateLevel(activeCriterionIndex, lIdx, 'title', e.target.value)}
                      className="font-bold text-[11px] text-slate-800 bg-transparent border-b border-dashed border-slate-300 focus:border-sky-600 outline-none w-28"
                    />
                    <div className="flex items-center space-x-1">
                      <input
                        type="number"
                        value={lvl.points}
                        onChange={e => handleUpdateLevel(activeCriterionIndex, lIdx, 'points', parseFloat(e.target.value) || 0)}
                        className="w-8 text-center text-xs font-bold bg-white border border-slate-300 rounded py-0.5"
                      />
                      <span className="text-[11px] text-slate-500 font-bold">p</span>
                    </div>
                  </div>

                  <textarea
                    rows={3}
                    value={lvl.description}
                    onChange={e => handleUpdateLevel(activeCriterionIndex, lIdx, 'description', e.target.value)}
                    placeholder="Descripció del nivell..."
                    className="w-full p-2 text-[11px] border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-sky-500 outline-none text-slate-700 leading-snug"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Rubric Repository Selector Modal */}
      {isRepoModalOpen && (
        <RubricRepositoryModal
          isOpen={true}
          onClose={() => setIsRepoModalOpen(false)}
          onSelectRubric={newCriteria => {
            onChange(newCriteria);
            setActiveCriterionIndex(0);
            setIsRepoModalOpen(false);
          }}
        />
      )}
    </div>
  );
};
