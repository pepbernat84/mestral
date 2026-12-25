/**
 * src/components/rubrics/RubricBuilder.tsx
 * Visual Interactive Rubric Builder with integrated Rubric Repository & Save to Library functionality
 */

import React, { useState } from 'react';
import { requestText, requestConfirm } from '../common/ConfirmDialog';
import { Plus, Trash2, Award, Check, BookOpen, Save } from '../icons/Icons';
import { RubricCriterionConfig, RubricTemplate } from '../../types/models';
import { RubricRepositoryModal } from './RubricRepositoryModal';
import { NumberField } from '../common/NumberField';
import { nativeDb } from '../../db/native-db';
import {
  blankCriterion,
  fillUntitledCriteria,
  blankRubric,
  rubricLevelCount,
  rubricHasContent,
  levelsToDropHaveContent,
  resizeRubricLevels,
  MIN_RUBRIC_LEVELS,
  MAX_RUBRIC_LEVELS,
} from '../../services/rubrics/rubric-levels';

interface RubricBuilderProps {
  criteria: RubricCriterionConfig[];
  onChange: (updatedCriteria: RubricCriterionConfig[]) => void;
}

export { DEFAULT_RUBRIC_TEMPLATES as RUBRIC_PRESETS } from '../../services/rubrics/default-templates';

export const RubricBuilder: React.FC<RubricBuilderProps> = ({ criteria, onChange }) => {
  const [activeCriterionIndex, setActiveCriterionIndex] = useState<number>(0);
  const [isRepoModalOpen, setIsRepoModalOpen] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  const levelCount = rubricLevelCount(criteria);

  // Criteri nou: en blanc i amb els mateixos nivells que la resta
  const handleAddCriterion = () => {
    const updated = [...criteria, blankCriterion(levelCount)];
    onChange(updated);
    setActiveCriterionIndex(updated.length - 1);
  };

  const handleLevelCountChange = async (n: number) => {
    if (n === levelCount) return;
    if (n < levelCount && levelsToDropHaveContent(criteria, n)) {
      const ok = await requestConfirm({
        title: `Passar a ${n} nivells?`,
        message: `Es perdrà el que hagis escrit als últims ${levelCount - n === 1 ? 'nivell' : `${levelCount - n} nivells`} de cada criteri.`,
        confirmLabel: `Passar a ${n} nivells`,
        danger: true,
      });
      if (!ok) return;
    }
    onChange(resizeRubricLevels(criteria, n));
  };

  // Començar de zero: un sol criteri en blanc, amb els mateixos nivells
  const handleClearRubric = async () => {
    if (rubricHasContent(criteria) || criteria.length > 1) {
      const ok = await requestConfirm({
        title: 'Netejar la rúbrica?',
        message: "S'esborraran tots els criteris i els textos dels nivells. Les rúbriques desades al banc no es toquen.",
        confirmLabel: 'Netejar-ho tot',
        danger: true,
      });
      if (!ok) return;
    }
    onChange(blankRubric(levelCount));
    setActiveCriterionIndex(0);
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
      criteria: JSON.parse(JSON.stringify(fillUntitledCriteria(criteria))),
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
            <h4 className="font-bold text-xs text-sky-950">Dissenyador de rúbrica</h4>
            <p className="text-xs text-slate-500">{criteria.length} criteris configurats</p>
          </div>
        </div>

        {/* Repository Buttons */}
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => setIsRepoModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs shadow-2xs transition"
          >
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

      {/* Nombre de nivells (columnes) i netejar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Nivells</span>
          <div className="flex items-center bg-white border border-sky-200 rounded-xl p-0.5" role="radiogroup" aria-label="Nombre de nivells de la rúbrica">
            {Array.from({ length: MAX_RUBRIC_LEVELS - MIN_RUBRIC_LEVELS + 1 }, (_, i) => MIN_RUBRIC_LEVELS + i).map(n => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={n === levelCount}
                onClick={() => handleLevelCountChange(n)}
                className={`w-8 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  n === levelCount ? 'bg-sky-700 text-white shadow-2xs' : 'text-slate-600 hover:bg-sky-50'
                }`}
                title={`Rúbrica de ${n} nivells`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={handleClearRubric}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition cursor-pointer"
          title="Esborrar tots els criteris i textos per començar de zero"
        >
          <Trash2 className="w-3.5 h-3.5" /> Netejar rúbrica
        </button>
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
            <span>{idx + 1}. {c.title.trim() ? `${c.title.substring(0, 16)}${c.title.length > 16 ? '…' : ''}` : 'Sense títol'}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={handleAddCriterion}
          className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-sky-100 text-sky-900 hover:bg-sky-200 transition flex items-center space-x-1 shrink-0"
          title="Afegir nou criteri"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Afegir un criteri</span>
        </button>
      </div>

      {/* Active Criterion Editor Box */}
      {currentCriterion && (
        <div className="bg-white rounded-xl p-4 border border-sky-200/80 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                Títol del criteri #{activeCriterionIndex + 1}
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

          {/* Nivells d'assoliment: tantes columnes com nivells */}
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Nivells d'assoliment i descriptors
            </label>
            <div
              className="grid grid-cols-1 md:[grid-template-columns:repeat(var(--levels),minmax(0,1fr))] gap-2.5"
              style={{ '--levels': currentCriterion.levels.length } as React.CSSProperties}
            >
              {currentCriterion.levels.map((lvl, lIdx) => (
                <div key={`${currentCriterion.id}-${lIdx}`} className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 space-y-2 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <input
                      type="text"
                      value={lvl.title}
                      onChange={e => handleUpdateLevel(activeCriterionIndex, lIdx, 'title', e.target.value)}
                      placeholder={lIdx === 0 ? 'Nivell més alt' : lIdx === currentCriterion.levels.length - 1 ? 'Nivell més baix' : `Nivell ${lIdx + 1}`}
                      className="font-bold text-xs text-slate-800 bg-transparent border-b border-dashed border-slate-300 focus:border-sky-600 outline-none min-w-0 flex-1 mr-1 placeholder:font-normal placeholder:text-slate-500"
                    />
                    <div className="flex items-center space-x-1">
                      <NumberField
                        min={0}
                        step={0.5}
                        value={lvl.points}
                        onChange={n => handleUpdateLevel(activeCriterionIndex, lIdx, 'points', n)}
                        aria-label={`Punts de ${lvl.title || `el nivell ${lIdx + 1}`}`}
                        className="w-11 text-center text-xs font-bold bg-white border border-slate-300 rounded py-0.5"
                      />
                      <span className="text-xs text-slate-500 font-bold">p</span>
                    </div>
                  </div>

                  <textarea
                    rows={3}
                    value={lvl.description}
                    onChange={e => handleUpdateLevel(activeCriterionIndex, lIdx, 'description', e.target.value)}
                    placeholder="Descripció del nivell..."
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg bg-white focus:ring-1 focus:ring-sky-500 outline-none text-slate-700 leading-snug"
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
