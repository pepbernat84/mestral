/**
 * src/components/grading/cells/RubricModal.tsx
 * Interactive modal for multi-criteria rubrics using pure SVG icons
 */

import React, { useState } from 'react';
import { showNotice } from '../../common/ConfirmDialog';
import { ModalOverlay } from '../../common/ModalOverlay';
import { X, Award, Check, Trash2 } from '../../icons/Icons';
import { GradeValue, RubricGradeValue, RubricCriterionConfig, RubricCriterionScore } from '../../../types/models';
import { GradeMark, markHint, markLabel, markValue } from '../../../services/grades/grade-marks';
import { formatNota } from '../../../services/calculations/format';

interface RubricModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentName: string;
  activityTitle: string;
  criteria: RubricCriterionConfig[];
  currentGrade: RubricGradeValue | null;
  /** Observació desada amb la nota (camp `feedback` de Grade). */
  currentFeedback?: string;
  /** `feedback`: observació del docent (buida = cap). */
  onSave: (val: GradeValue | null, feedback: string) => void;
  /** L'alumne ja té NP o Exempt en aquesta activitat. */
  currentMark?: GradeMark | null;
}

/** Límit de l'esquema de còpies de seguretat (backup-schema.ts). */
const FEEDBACK_MAX = 1000;

const DEFAULT_CRITERIA: RubricCriterionConfig[] = [
  {
    id: 'crit-1',
    title: 'Comprensió dels continguts',
    weight: 1,
    levels: [
      { title: 'Excel·lent (4p)', points: 4, description: 'Demostra un domini complet i profund dels conceptes.' },
      { title: 'Notable (3p)', points: 3, description: 'Comprèn la major part dels conceptes amb pocs errors.' },
      { title: 'Satisfactori (2p)', points: 2, description: 'Comprèn els conceptes bàsics amb ajuda del mestre/a.' },
      { title: 'No Assolit (1p)', points: 1, description: 'Presenta dificultats significatives en la comprensió.' },
    ],
  },
  {
    id: 'crit-2',
    title: 'Aplicació pràctica i procediments',
    weight: 1,
    levels: [
      { title: 'Excel·lent (4p)', points: 4, description: 'Aplica els procediments de manera autònoma i creativa.' },
      { title: 'Notable (3p)', points: 3, description: 'Aplica els procediments correctament amb supervisió mínima.' },
      { title: 'Satisfactori (2p)', points: 2, description: 'Segueix procediments guiats pas a pas.' },
      { title: 'No Assolit (1p)', points: 1, description: 'No assoleix l\'aplicació del procediment requerit.' },
    ],
  },
  {
    id: 'crit-3',
    title: 'Presentació, ordre i autonomia',
    weight: 1,
    levels: [
      { title: 'Excel·lent (4p)', points: 4, description: 'Feina impecable, endreçada i lliurada a temps.' },
      { title: 'Notable (3p)', points: 3, description: 'Bona presentació i cura dels materials.' },
      { title: 'Satisfactori (2p)', points: 2, description: 'Presentació millorable però acceptable.' },
      { title: 'No Assolit (1p)', points: 1, description: 'Feina descurada o incompleta.' },
    ],
  },
];

export const RubricModal: React.FC<RubricModalProps> = ({
  isOpen,
  onClose,
  studentName,
  activityTitle,
  criteria = DEFAULT_CRITERIA,
  currentGrade,
  currentMark = null,
  currentFeedback,
  onSave,
}) => {
  const activeCriteria = criteria.length > 0 ? criteria : DEFAULT_CRITERIA;

  const [selectedCriteria, setSelectedCriteria] = useState<Record<string, RubricCriterionScore>>(
    currentGrade?.criteria || {}
  );
  const [feedback, setFeedback] = useState(currentFeedback ?? '');

  if (!isOpen) return null;

  const handleSelectLevel = (crit: RubricCriterionConfig, levelIndex: number) => {
    const level = crit.levels[levelIndex];
    const maxPoints = Math.max(...crit.levels.map(l => l.points));

    setSelectedCriteria(prev => ({
      ...prev,
      [crit.id]: {
        criterionId: crit.id,
        criterionTitle: crit.title,
        selectedLevelIndex: levelIndex,
        points: level.points,
        maxPoints,
      },
    }));
  };

  let totalScore = 0;
  let maxTotalScore = 0;

  activeCriteria.forEach(crit => {
    const w = (crit.weight !== undefined && crit.weight !== null && crit.weight > 0) ? crit.weight : 1;
    const max = Math.max(...crit.levels.map(l => l.points));
    maxTotalScore += max * w;
    if (selectedCriteria[crit.id]) {
      totalScore += selectedCriteria[crit.id].points * w;
    }
  });

  const percentage = maxTotalScore > 0 ? Math.round((totalScore / maxTotalScore) * 100) : 0;
  const isFullyEvaluated = activeCriteria.every(crit => selectedCriteria[crit.id] !== undefined);
  const pendingCount = activeCriteria.filter(crit => selectedCriteria[crit.id] === undefined).length;

  const handleSave = () => {
    if (!isFullyEvaluated) {
      showNotice({
        title: pendingCount === 1 ? 'Queda 1 criteri per avaluar' : `Queden ${pendingCount} criteris per avaluar`,
        message: 'Tria un nivell a cada fila abans de desar la rúbrica.',
        tone: 'warning',
      });
      return;
    }
    const rubricValue: RubricGradeValue = {
      type: 'RUBRIC',
      criteria: selectedCriteria,
      totalScore: Math.round(totalScore * 10) / 10,
      maxTotalScore: Math.round(maxTotalScore * 10) / 10,
      percentage,
    };
    onSave(rubricValue, feedback.trim());
    onClose();
  };

  // NP o Exempt en lloc de la rúbrica (l'observació escrita es conserva)
  const handleMark = (m: GradeMark) => {
    onSave(markValue(m), feedback.trim());
    onClose();
  };

  // Esborrar la rúbrica també n'esborra l'observació
  const handleClear = () => {
    onSave(null, '');
    onClose();
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-sky-100 text-sky-800 rounded-lg">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h3 id="rubric-modal-title" className="text-lg font-bold text-slate-800">{activityTitle}</h3>
              <p className="text-xs text-slate-500">Alumne/a: <span className="font-semibold text-slate-800">{studentName}</span></p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Tancar"
            className="p-1 text-slate-500 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 focus-visible:ring-2 focus-visible:ring-sky-600 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Criteria Matrix */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {activeCriteria.map((crit, cIdx) => {
            const selected = selectedCriteria[crit.id];
            return (
              <div key={crit.id} className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-slate-800">
                    {cIdx + 1}. {crit.title.trim() || `Criteri ${cIdx + 1}`}
                  </h4>
                  {selected && (
                    <span className="text-xs font-semibold text-sky-800 bg-sky-100 px-2.5 py-0.5 rounded-full">
                      {selected.points} / {selected.maxPoints} punts
                    </span>
                  )}
                </div>

                {/* Tantes columnes com nivells (3, 4, 5…) */}
                <div
                  className="grid grid-cols-1 md:[grid-template-columns:repeat(var(--levels),minmax(0,1fr))] gap-2"
                  style={{ '--levels': crit.levels.length } as React.CSSProperties}
                >
                  {crit.levels.map((lvl, lIdx) => {
                    const isSelected = selected?.selectedLevelIndex === lIdx;
                    return (
                      <button
                        key={lIdx}
                        type="button"
                        onClick={() => handleSelectLevel(crit, lIdx)}
                        className={`p-3 rounded-lg text-left text-xs border transition flex flex-col justify-between ${
                          isSelected
                            ? 'border-sky-600 bg-sky-50/80 ring-2 ring-sky-500/40 text-sky-950 font-medium shadow-sm'
                            : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/20 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-bold text-xs">{lvl.title.trim() || `${lvl.points} ${lvl.points === 1 ? 'punt' : 'punts'}`}</span>
                          {isSelected && <Check className="w-4 h-4 text-sky-700 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-600 leading-snug">{lvl.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Observació del docent sobre aquesta avaluació */}
        <div className="px-6 py-3 border-t border-slate-200 bg-white">
          <label className="block">
            <span className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
              <span>Observació <span className="font-normal text-slate-500">(opcional)</span></span>
              {feedback.length > FEEDBACK_MAX * 0.8 && (
                <span className="font-normal text-slate-500 tabular-nums">{feedback.length}/{FEEDBACK_MAX}</span>
              )}
            </span>
            <textarea
              value={feedback}
              onChange={e => setFeedback(e.target.value.slice(0, FEEDBACK_MAX))}
              rows={2}
              placeholder={`Què ha fet bé ${studentName.split(', ')[1] ?? studentName}, què ha de millorar…`}
              className="w-full text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 resize-y"
            />
          </label>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="text-sm">
              <span className="text-slate-500">Puntuació total: </span>
              <strong className="text-slate-900 text-base font-bold">
                {Math.round(totalScore * 10) / 10} / {Math.round(maxTotalScore * 10) / 10} pts
              </strong>
              <span className="ml-2 text-xs font-semibold px-2 py-0.5 rounded bg-slate-200 text-slate-800">
                {percentage}%
              </span>
              <span className="ml-2 text-xs font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-900 tabular-nums">
                Nota: {formatNota(maxTotalScore > 0 ? (totalScore / maxTotalScore) * 10 : 0, 2)} / 10
              </span>
            </div>
            {!isFullyEvaluated && (
              <span className="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 font-medium whitespace-nowrap">
                {pendingCount === 1 ? 'Queda 1 criteri' : `Queden ${pendingCount} criteris`} per seleccionar
              </span>
            )}
          </div>

          <div className="flex items-center space-x-3">
            {(['NP', 'EXEMPT'] as GradeMark[]).map(m => (
              <button
                key={m}
                type="button"
                onClick={() => handleMark(m)}
                title={markHint(m)}
                aria-pressed={currentMark === m}
                className={`px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
                  currentMark === m
                    ? (m === 'NP' ? 'bg-rose-50 text-rose-700 border-rose-300' : 'bg-slate-200 text-slate-700 border-slate-400')
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {markLabel(m)}
              </button>
            ))}
            {(currentGrade || currentMark) && (
              <button
                type="button"
                onClick={handleClear}
                className="px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 rounded-lg transition flex items-center space-x-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Esborrar rúbrica</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 rounded-lg hover:bg-slate-200/50 transition cursor-pointer"
            >
              Cancel·lar
            </button>
            <button
              onClick={handleSave}
              disabled={!isFullyEvaluated}
              className={`px-5 py-2 text-sm font-medium rounded-lg shadow-sm transition flex items-center space-x-2 ${
                isFullyEvaluated
                  ? 'text-white bg-sky-700 hover:bg-sky-800 cursor-pointer'
                  : 'text-slate-500 bg-slate-200 cursor-not-allowed'
              }`}
              title={isFullyEvaluated ? "Desar valoració de la rúbrica" : `Queden ${pendingCount} criteris per seleccionar`}
            >
              <Check className="w-4 h-4" />
              <span>Desar Valoració</span>
            </button>
          </div>
        </div>
      </div>
    </ModalOverlay>
  );
};
