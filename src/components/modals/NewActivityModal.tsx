/**
 * src/components/modals/NewActivityModal.tsx
 * Modal to create a new assessment activity with Subject / Area, Term, Weight, Rubric Builder, and Custom Formulas
 */

import React, { useState, useMemo, useEffect } from 'react';
import { showNotice } from '../common/ConfirmDialog';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { Plus, Hash, Tag, Award, Calculator, Trash2, CheckSquare } from '../icons/Icons';
import { EvaluationType, RubricCriterionConfig, SubjectType, Group, getSelectableSubjects, Activity, QualitativeLevelOption, getGroupQualitativeLevels } from '../../types/models';
import { createActivity } from '../../db/operations';
import { ActivityCategorySelect } from './ActivityCategorySelect';
import { AreaWeightsEditor } from './AreaWeightsEditor';
import { withAreas } from '../../services/calculations/activity-areas';
import { RubricBuilder } from '../rubrics/RubricBuilder';
import { confirmUntitledCriteria } from '../rubrics/confirm-untitled-criteria';
import { offerSaveRubricToBank } from '../rubrics/offer-save-to-bank';
import { blankRubric } from '../../services/rubrics/rubric-levels';
import { yesNoLevels, isYesNoScale } from '../../services/activities/yes-no-scale';
import { YesNoConfigPanel } from './YesNoConfigPanel';
import { AreaGradeToggle } from '../grading/formula/AreaGradeToggle';
import { FormulaBuilder, AvailableActivityToken } from '../grading/formula/FormulaBuilder';
import { resolveActivityCodes } from '../../services/calculations/activity-codes';

import { ColumnColorPicker } from '../common/ColumnColorPicker';
interface NewActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
  group: Group;
  /** Si no es passa, es dedueix de la data d'avui (setembre-desembre T1, gener-març T2, abril-agost T3). */
  defaultTerm?: 'T1' | 'T2' | 'T3';
  defaultSubject?: SubjectType;
  existingActivities?: Activity[];
  onCreated: () => void;
}

export const NewActivityModal: React.FC<NewActivityModalProps> = ({
  isOpen,
  onClose,
  group,
  defaultTerm,
  defaultSubject = 'MATES',
  existingActivities = [],
  onCreated,
}) => {
  const [title, setTitle] = useState('');
  const [shortTitle, setShortTitle] = useState('');
  const [color, setColor] = useState<string | undefined>(undefined);
  const [subject, setSubject] = useState<SubjectType>(defaultSubject);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [term, setTerm] = useState<'T1' | 'T2' | 'T3'>(defaultTerm ?? termForDate(new Date()));
  const [categoryByArea, setCategoryByArea] = useState<Record<string, string>>({});
  const [weight, setWeight] = useState<number>(1);
  const [extraAreas, setExtraAreas] = useState<string[]>([]);
  const [areaWeights, setAreaWeights] = useState<Record<string, number>>({});
  const [evaluationType, setEvaluationType] = useState<EvaluationType>('NUMERIC');
  const [maxScore, setMaxScore] = useState<number>(10);
  const [qualitativeLevels, setQualitativeLevels] = useState<QualitativeLevelOption[]>(() =>
    JSON.parse(JSON.stringify(getGroupQualitativeLevels(group)))
  );
  const [formula, setFormula] = useState('');
  const [decimalPlaces, setDecimalPlaces] = useState<number>(2);
  const [isAreaGrade, setIsAreaGrade] = useState(false);
  const [rubricCriteria, setRubricCriteria] = useState<RubricCriterionConfig[]>(
    blankRubric()
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  /** «Sí / No / A vegades»: és una qualitativa amb aquests tres nivells. */
  const [isYesNo, setIsYesNo] = useState(false);

  useEffect(() => {
    if (isOpen) {
      // Cada obertura comença de zero: abans el modal recordava el tipus «Rúbrica»
      // (i la seva configuració) de l'activitat anterior i confonia el docent.
      setQualitativeLevels(JSON.parse(JSON.stringify(getGroupQualitativeLevels(group))));
      setEvaluationType('NUMERIC');
      setShortTitle('');
      setColor(undefined);
      setIsYesNo(false);
      setRubricCriteria(blankRubric());
      setWeight(1);
      setExtraAreas([]);
      setAreaWeights({});
      setFormula('');
      // Abans es quedava el màxim de l'activitat anterior (p. ex. 20) i la següent
      // es comptava sobre 20 sense que el docent ho veiés
      setMaxScore(10);
      setDecimalPlaces(2);
      setIsAreaGrade(false);
      setDate(new Date().toISOString().split('T')[0]);
      setTerm(defaultTerm ?? termForDate(new Date()));
    }
  }, [isOpen, group, defaultTerm]);

  // Les columnes calculades no entren a la nota final per defecte: ja combinen
  // altres columnes, i amb pes 1 es comptaven dues vegades (la nota i les que
  // la formen). Les Sí/No tampoc: són de seguiment («Ha fet els deures?») i un
  // «No» de 0 enfonsava la mitjana. El docent hi pot posar pes si vol que compti.
  const handleTypeChange = (type: EvaluationType, yesNo = false) => {
    setEvaluationType(type);
    const zeroByDefault = type === 'CALCULATED' || yesNo;
    if (zeroByDefault && weight === 1) setWeight(0);
    if (!zeroByDefault && weight === 0) setWeight(1);
  };

  // Tokens per a les fórmules, amb els MATEIXOS codis estables que la graella.
  const availableTokens: AvailableActivityToken[] = useMemo(() => {
    const codes = resolveActivityCodes(existingActivities);
    return existingActivities
      .filter(a => !a.isDeleted && codes.has(a.id))
      .map(a => ({
        code: codes.get(a.id)!,
        title: a.title,
        weight: a.weight,
        term: a.term,
      }));
  }, [existingActivities]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (evaluationType === 'CALCULATED' && !formula.trim()) {
      showNotice({ title: 'Falta la fórmula', message: 'Una nota combinada necessita una fórmula (p. ex. MITJANA(A1, A2)).', tone: 'warning' });
      return;
    }

    let criteriaToSave = rubricCriteria;
    if (evaluationType === 'RUBRIC') {
      const checked = await confirmUntitledCriteria(rubricCriteria);
      if (!checked) return; // el docent hi posarà títol
      criteriaToSave = checked;
    }

    setIsSubmitting(true);
    try {
      const parsedWeight = parseFloat(String(weight));
      const baseWeight = !isNaN(parsedWeight) && parsedWeight >= 0 ? parsedWeight : 1;
      await createActivity(group.id, withAreas({
        title: title.trim(),
        shortTitle: shortTitle.trim() || undefined,
        color,
        subject,
        date,
        term,
        weight: baseWeight,
        categoryByArea: (() => {
          // Només les àrees de l'activitat, i sense «sense categoria»
          const areas = new Set([subject, ...extraAreas]);
          const kept = Object.fromEntries(Object.entries(categoryByArea).filter(([area, id]) => areas.has(area as any) && !!id));
          return Object.keys(kept).length > 0 ? kept : undefined;
        })(),
        evaluationType,
        isAreaGrade: evaluationType === 'CALCULATED' && isAreaGrade ? true : undefined,
        config: {
          numericConfig: evaluationType === 'NUMERIC' ? { minScore: 0, maxScore: Number(maxScore) || 10, step: 0.1 } : undefined,
          qualitativeConfig: evaluationType === 'QUALITATIVE' ? { allowedLevels: qualitativeLevels } : undefined,
          rubricConfig: evaluationType === 'RUBRIC' ? { criteria: criteriaToSave } : undefined,
          calculatedConfig: evaluationType === 'CALCULATED' ? { formula: formula.trim(), decimalPlaces } : undefined,
        },
      }, [subject, ...extraAreas], areaWeights));
      if (evaluationType === 'RUBRIC') {
        await offerSaveRubricToBank(criteriaToSave, title.trim()).catch(err => console.warn('[Rubrics] No s\'ha pogut desar al banc:', err));
      }
      setTitle('');
      setShortTitle('');
      setColor(undefined);
      setFormula('');
      setWeight(1);
      onCreated();
      onClose();
    } catch (err) {
      console.error('Error creating activity:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200"
      >
        {/* Header */}
        <ModalHeader title="Nova activitat d'avaluació" subtitle="Afegeix una nova columna al quadern de la classe" icon={Plus} titleId="modal-title" onClose={onClose} />

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Títol de l'activitat *</label>
              <input
                type="text"
                required
                data-autofocus
                placeholder="Ex: Control de Fraccions, Projecte Medi, Nota Mitjana..."
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm font-medium focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Àrea o matèria</label>
              <select
                value={subject}
                onChange={e => {
                  const next = e.target.value as SubjectType;
                  setSubject(next);
                  setExtraAreas(prev => prev.filter(a => a !== next));
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white font-bold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition"
              >
                {getSelectableSubjects(group).map(s => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Títol abreujat (capçalera de la columna) i color */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
            <div>
              <label htmlFor="activity-short-title" className="block font-bold text-slate-700 mb-1">Títol abreujat <span className="font-normal text-slate-500">(opcional)</span></label>
              <input
                id="activity-short-title"
                type="text"
                maxLength={24}
                value={shortTitle}
                onChange={e => setShortTitle(e.target.value)}
                placeholder={title.trim() ? title.trim().slice(0, 14) + (title.trim().length > 14 ? '…' : '') : 'Ex: Fraccions'}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
              />
              <p className="text-xs text-slate-500 mt-1">Es veu a la capçalera de la columna; el títol complet, en passar-hi el ratolí.</p>
            </div>
            <div className="sm:col-span-2">
              <ColumnColorPicker value={color} onChange={setColor} noneLabel="Sense color" />
            </div>
          </div>

          <AreaWeightsEditor
            group={group}
            mainArea={subject}
            extraAreas={extraAreas}
            weights={areaWeights}
            baseWeight={weight}
            onChange={(areas, weights) => { setExtraAreas(areas); setAreaWeights(weights); }}
          />

          <ActivityCategorySelect
            group={group}
            areas={[subject, ...extraAreas]}
            value={categoryByArea}
            onChange={(area, id) => setCategoryByArea(prev => ({ ...prev, [area]: id }))}
            countsForFinal={!(evaluationType === 'CALCULATED' && Number(weight) === 0)}
          />

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Trimestre</label>
              <select
                value={term}
                onChange={e => setTerm(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white font-bold outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition"
              >
                <option value="T1">1r Trimestre (T1)</option>
                <option value="T2">2n Trimestre (T2)</option>
                <option value="T3">3r Trimestre (T3)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Pes (quant compta a la nota final)</label>
              <div className="flex items-center space-x-1.5">
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={weight}
                  onChange={e => setWeight(e.target.value === '' ? 0 : (parseFloat(e.target.value) || 0))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition"
                />
                <span className="text-xs text-slate-500 font-semibold shrink-0">x{weight}</span>
              </div>
              {evaluationType === 'CALCULATED' && (
                <p className="text-xs text-slate-500 mt-1 leading-snug">
                  Pes 0: la columna es mostra però no entra a la nota final (les activitats que combina ja hi compten).
                </p>
              )}
              {evaluationType === 'QUALITATIVE' && isYesNo && (
                <p className="text-xs text-slate-500 mt-1 leading-snug" data-testid="yes-no-weight-hint">
                  {weight === 0
                    ? 'Pes 0: és de seguiment (deures, material…) i es veu a la graella, però no compta a la nota. Posa-hi 1 si vols que compti.'
                    : 'Compta a la nota: Sí = 10, A vegades = 5, No = 0. Amb pes 0 seria només de seguiment.'}
                </p>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Data d'avaluació</label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1.5">Tipus d'avaluació</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => handleTypeChange('NUMERIC')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between space-y-1.5 transition ${
                  evaluationType === 'NUMERIC'
                    ? 'border-blue-500 bg-blue-50/70 text-blue-900 ring-2 ring-blue-400/30 font-bold'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center space-x-1.5">
                  <Hash className="w-4 h-4 text-blue-600" />
                  <span className="font-bold text-xs">Numèrica</span>
                </div>
                <span className="text-xs text-slate-500">Nota estàndard (0-10)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  // Qualitativa «normal»: si venia de Sí/No, torna al barem del grup
                  if (evaluationType === 'QUALITATIVE' && isYesNo) setQualitativeLevels(JSON.parse(JSON.stringify(getGroupQualitativeLevels(group))));
                  setIsYesNo(false);
                  handleTypeChange('QUALITATIVE');
                }}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between space-y-1.5 transition ${
                  evaluationType === 'QUALITATIVE' && !isYesNo
                    ? 'border-sky-600 bg-sky-50/70 text-sky-900 ring-2 ring-sky-500/30 font-bold'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center space-x-1.5">
                  <Tag className="w-4 h-4 text-sky-600" />
                  <span className="font-bold text-xs">Qualitativa</span>
                </div>
                <span className="text-xs text-slate-500">Nivells AE, AN, AS, NA</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isYesNoScale(qualitativeLevels)) setQualitativeLevels(yesNoLevels());
                  setIsYesNo(true);
                  handleTypeChange('QUALITATIVE', true);
                }}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between space-y-1.5 transition ${
                  evaluationType === 'QUALITATIVE' && isYesNo
                    ? 'border-sky-600 bg-sky-50/70 text-sky-900 ring-2 ring-sky-500/30 font-bold'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center space-x-1.5">
                  <CheckSquare className="w-4 h-4 text-sky-600" />
                  <span className="font-bold text-xs">Sí / No</span>
                </div>
                <span className="text-xs text-slate-500">Sí, No o A vegades (p. ex. deures)</span>
              </button>

              <button
                type="button"
                onClick={() => handleTypeChange('RUBRIC')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between space-y-1.5 transition ${
                  evaluationType === 'RUBRIC'
                    ? 'border-sky-600 bg-sky-50/70 text-sky-900 ring-2 ring-sky-500/30 font-bold'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center space-x-1.5">
                  <Award className="w-4 h-4 text-sky-700" />
                  <span className="font-bold text-xs">Rúbrica</span>
                </div>
                <span className="text-xs text-slate-500">Matriu multicriteri a mida</span>
              </button>

              <button
                type="button"
                onClick={() => handleTypeChange('CALCULATED')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between space-y-1.5 transition ${
                  evaluationType === 'CALCULATED'
                    ? 'border-cyan-500 bg-cyan-50/70 text-cyan-900 ring-2 ring-cyan-400/30 font-bold'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center space-x-1.5">
                  <Calculator className="w-4 h-4 text-cyan-600" />
                  <span className="font-bold text-xs">Nota combinada</span>
                </div>
                <span className="text-xs text-slate-500">Calculada a partir d'altres activitats</span>
              </button>
            </div>
          </div>

          {/* Config panell quan NUMERIC seleccionat */}
          {evaluationType === 'NUMERIC' && (
            <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-2xl space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Hash className="w-4 h-4 text-blue-600" />
                  <span className="font-bold text-xs text-blue-950">Avaluació numèrica</span>
                </div>
                <div className="flex items-center space-x-1.5">
                  <label className="text-xs font-bold text-slate-600">Puntuació màxima:</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={maxScore}
                    onChange={e => setMaxScore(Number(e.target.value) || 10)}
                    className="w-16 px-2 py-1 text-xs font-bold text-center bg-white border border-slate-300 rounded-lg outline-none"
                  />
                </div>
              </div>
              <p className="text-xs text-blue-800/80 leading-relaxed">
                Aquesta nota s'introduirà de 0 a {maxScore}. Als butlletins i informes de les famílies, es classificarà automàticament segons les categories de la classe ({getGroupQualitativeLevels(group).map(l => `${l.shortLabel} ≥ ${l.minScoreThreshold ?? (l.code === 'AE' ? 9 : l.code === 'AN' ? 7 : l.code === 'AS' ? 5 : 0)}`).join(', ')}).
              </p>
            </div>
          )}

          {/* Config panell quan QUALITATIVE seleccionat */}
          {evaluationType === 'QUALITATIVE' && isYesNo && (
            <YesNoConfigPanel levels={qualitativeLevels} onChange={setQualitativeLevels} />
          )}
          {evaluationType === 'QUALITATIVE' && !isYesNo && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-xs text-slate-800">Categories d'Avaluació per a aquesta Activitat</h4>
                  <p className="text-xs text-slate-500">
                    Pots fer servir les categories del grup o ajustar els noms i la puntuació de càlcul (mitjanes).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setQualitativeLevels(JSON.parse(JSON.stringify(getGroupQualitativeLevels(group))))}
                  className="text-xs font-bold text-sky-700 hover:text-sky-900 underline"
                >
                  Reaplicar barem del grup
                </button>
              </div>

              <div className="space-y-2">
                {qualitativeLevels.map((lvl, idx) => (
                  <div key={idx} className="flex items-center gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-2xs">
                    <input
                      type="text"
                      value={lvl.code}
                      onChange={e => {
                        const next = [...qualitativeLevels];
                        next[idx] = { ...next[idx], code: e.target.value.toUpperCase() };
                        setQualitativeLevels(next);
                      }}
                      className="w-14 px-2 py-1 text-center tabular-nums font-bold text-xs bg-slate-50 border border-slate-200 rounded-lg outline-none"
                      placeholder="Codi"
                    />
                    <input
                      type="text"
                      value={lvl.label}
                      onChange={e => {
                        const next = [...qualitativeLevels];
                        next[idx] = { ...next[idx], label: e.target.value };
                        setQualitativeLevels(next);
                      }}
                      className="flex-1 px-3 py-1 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg outline-none"
                      placeholder="Nom de la categoria"
                    />
                    <div className="flex items-center space-x-1 shrink-0">
                      <span className="text-xs text-slate-500 font-bold">Pt. mitjana:</span>
                      <input
                        type="number"
                        min="0"
                        max="10"
                        step="any"
                        value={lvl.numericalEquivalent !== undefined ? lvl.numericalEquivalent : ''}
                        onChange={e => {
                          const next = [...qualitativeLevels];
                          next[idx] = { ...next[idx], numericalEquivalent: parseFloat(e.target.value) || 0 };
                          setQualitativeLevels(next);
                        }}
                        className="w-16 px-2 py-1 text-xs font-bold text-center text-slate-800 bg-slate-50 border border-slate-200 rounded-lg outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={qualitativeLevels.length <= 1}
                      onClick={() => setQualitativeLevels(qualitativeLevels.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-500 hover:text-rose-600 disabled:opacity-50"
                      title="Eliminar categoria"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  const nextCode = `N${qualitativeLevels.length + 1}`;
                  setQualitativeLevels([
                    ...qualitativeLevels,
                    {
                      code: nextCode,
                      label: 'Nou nivell',
                      shortLabel: nextCode,
                      color: 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100',
                      numericalEquivalent: 5.0,
                      minScoreThreshold: 5.0,
                    },
                  ]);
                }}
                className="text-xs font-bold text-sky-700 hover:text-sky-900 flex items-center space-x-1 pt-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Afegir categoria a aquesta activitat</span>
              </button>
            </div>
          )}

          {/* Embedded Rubric Builder when RUBRIC selected */}
          {evaluationType === 'RUBRIC' && (
            <RubricBuilder
              criteria={rubricCriteria}
              onChange={setRubricCriteria}
            />
          )}

          {/* Embedded Formula Builder when CALCULATED selected */}
          {evaluationType === 'CALCULATED' && (
            <FormulaBuilder
              formula={formula}
              onChange={setFormula}
              decimalPlaces={decimalPlaces}
              onDecimalPlacesChange={setDecimalPlaces}
              availableActivities={availableTokens}
            />
          )}
          {evaluationType === 'CALCULATED' && (
            <AreaGradeToggle checked={isAreaGrade} onChange={setIsAreaGrade} />
          )}

          {/* Sempre visible: abans, en pantalles de 768 px d'alçada, el botó de crear quedava tallat */}
          <div className="flex items-center justify-end space-x-3 sticky -bottom-6 -mx-6 px-6 py-4 bg-white border-t border-slate-200 z-10">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary"
            >
              Cancel·lar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !title.trim()}
              className="btn btn-primary"
            >
              <Plus className="w-4 h-4" />
              <span>Crear l'activitat</span>
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>
  );
};

/** Trimestre vigent segons la data (curs de setembre a juny). */
export function termForDate(d: Date): 'T1' | 'T2' | 'T3' {
  const m = d.getMonth(); // 0 = gener
  if (m >= 8 || m === 0) return 'T1';   // setembre-desembre (i primers dies de gener)
  if (m <= 2) return 'T2';              // febrer-març (gener ja és T1 fins a l'avaluació)
  return 'T3';                          // abril-agost
}
