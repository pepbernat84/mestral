/**
 * src/components/modals/NewActivityModal.tsx
 * Modal to create a new assessment activity with Subject / Area, Term, Weight, Rubric Builder, and Custom Formulas
 */

import React, { useState, useMemo } from 'react';
import { showNotice } from '../common/ConfirmDialog';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { NumberField } from '../common/NumberField';
import { numberText } from '../../services/calculations/parse-number';
import { Plus, Hash, Tag, Award, Calculator, CheckSquare } from '../icons/Icons';
import { EvaluationType, RubricCriterionConfig, SubjectType, Group, getSelectableSubjects, Activity, QualitativeLevelOption, getGroupQualitativeLevels, getStoredAppSettings } from '../../types/models';
import { termForDate } from '../../services/academic-year';
import { todayISO } from '../../services/students/observations';
import { useToast } from '../common/Toast';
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
import { ActivityLevelsEditor, groupScaleCopy } from './ActivityLevelsEditor';
import { scaleProblem, tidyScale } from '../../services/grades/level-scale';
import { AreaGradeToggle } from '../grading/formula/AreaGradeToggle';
import { FormulaBuilder, AvailableActivityToken } from '../grading/formula/FormulaBuilder';
import { resolveActivityCodes } from '../../services/calculations/activity-codes';

import { ColumnColorPicker } from '../common/ColumnColorPicker';
interface NewActivityModalProps {
  onClose: () => void;
  group: Group;
  /** Trimestre i àrea que es miren a la graella: la columna nova ha de sortir a la vista. */
  defaultTerm?: 'T1' | 'T2' | 'T3';
  defaultSubject?: SubjectType;
  existingActivities?: Activity[];
  onCreated: () => void;
}

/** (Es munta en obrir-se: cada activitat nova comença de zero, i un canvi que arribi amb el formulari obert no l'esborra.) */
export const NewActivityModal: React.FC<NewActivityModalProps> = ({
  onClose,
  group,
  defaultTerm,
  defaultSubject,
  existingActivities = [],
  onCreated,
}) => {
  const { error: toastError } = useToast();
  const [title, setTitle] = useState('');
  const [shortTitle, setShortTitle] = useState('');
  const [color, setColor] = useState<string | undefined>(undefined);
  // Sempre una àrea de la llista: abans era «MATES» encara que la classe no en tingués, i el
  // desplegable n'ensenyava una altra (la primera) mentre es desava MATES
  const [subject, setSubject] = useState<SubjectType>(() => {
    const codes = getSelectableSubjects(group).map(s => s.code);
    return defaultSubject && codes.includes(defaultSubject) ? defaultSubject : codes.includes('MATES') ? 'MATES' : codes[0] ?? 'MATES';
  });
  const [date, setDate] = useState(todayISO);
  const [term, setTerm] = useState<'T1' | 'T2' | 'T3'>(defaultTerm ?? termForDate());
  const [categoryByArea, setCategoryByArea] = useState<Record<string, string>>({});
  const [weight, setWeight] = useState<number>(1);
  const [extraAreas, setExtraAreas] = useState<string[]>([]);
  const [areaWeights, setAreaWeights] = useState<Record<string, number>>({});
  // El tipus que el docent ha triat a Configuració
  const [evaluationType, setEvaluationType] = useState<EvaluationType>(() => {
    const preferred = getStoredAppSettings().defaultEvaluationType;
    return preferred === 'QUALITATIVE' || preferred === 'RUBRIC' ? preferred : 'NUMERIC';
  });
  const [maxScore, setMaxScore] = useState<number>(10);
  const [qualitativeLevels, setQualitativeLevels] = useState<QualitativeLevelOption[]>(() => groupScaleCopy(group));
  const [formula, setFormula] = useState('');
  const [decimalPlaces, setDecimalPlaces] = useState<number>(2);
  const [isAreaGrade, setIsAreaGrade] = useState(false);
  const [rubricCriteria, setRubricCriteria] = useState<RubricCriterionConfig[]>(blankRubric);
  const [isSubmitting, setIsSubmitting] = useState(false);
  /** «Sí / No / A vegades»: és una qualitativa amb aquests tres nivells. */
  const [isYesNo, setIsYesNo] = useState(false);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isSubmitting) return;

    if (evaluationType === 'CALCULATED' && !formula.trim()) {
      showNotice({ title: 'Falta la fórmula', message: 'Una nota combinada necessita una fórmula (p. ex. MITJANA(A1; A2)).', tone: 'warning' });
      return;
    }
    const badScale = evaluationType === 'QUALITATIVE' ? scaleProblem(qualitativeLevels) : null;
    if (badScale) {
      showNotice({ title: 'Revisa les categories', message: badScale, tone: 'warning' });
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
      await createActivity(group.id, withAreas({
        title: title.trim(),
        shortTitle: shortTitle.trim() || undefined,
        color,
        subject,
        date: date || todayISO(),
        term,
        weight,
        categoryByArea: (() => {
          // Només les àrees de l'activitat, i sense «sense categoria»
          const areas = new Set<string>([subject, ...extraAreas]);
          const kept = Object.fromEntries(Object.entries(categoryByArea).filter(([area, id]) => areas.has(area) && !!id));
          return Object.keys(kept).length > 0 ? kept : undefined;
        })(),
        evaluationType,
        isAreaGrade: evaluationType === 'CALCULATED' && isAreaGrade ? true : undefined,
        config: {
          numericConfig: evaluationType === 'NUMERIC' ? { minScore: 0, maxScore, step: 0.1 } : undefined,
          qualitativeConfig: evaluationType === 'QUALITATIVE' ? { allowedLevels: tidyScale(qualitativeLevels) } : undefined,
          rubricConfig: evaluationType === 'RUBRIC' ? { criteria: criteriaToSave } : undefined,
          calculatedConfig: evaluationType === 'CALCULATED' ? { formula: formula.trim(), decimalPlaces } : undefined,
        },
      }, [subject, ...extraAreas], areaWeights));
      if (evaluationType === 'RUBRIC') {
        await offerSaveRubricToBank(criteriaToSave, title.trim()).catch(err => console.warn('[Rubrics] No s\'ha pogut desar al banc:', err));
      }
      onCreated();
      onClose();
    } catch (err: any) {
      // (abans només sortia a la consola: el formulari es quedava obert sense dir res)
      console.error('Error creating activity:', err);
      toastError('L\'activitat NO s\'ha creat', err?.message ?? 'Error desconegut. Torna-ho a provar.');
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
              <label htmlFor="activity-weight" className="block font-semibold text-slate-700 mb-1">Pes (quant compta a la nota final)</label>
              <div className="flex items-center space-x-1.5">
                <NumberField
                  id="activity-weight"
                  min={0}
                  step={0.5}
                  value={weight}
                  onChange={setWeight}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition"
                />
                <span className="text-xs text-slate-500 font-semibold shrink-0">x{numberText(weight)}</span>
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
              <label htmlFor="activity-date" className="block font-semibold text-slate-700 mb-1">Data d'avaluació</label>
              <input
                id="activity-date"
                type="date"
                required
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
                  if (evaluationType === 'QUALITATIVE' && isYesNo) setQualitativeLevels(groupScaleCopy(group));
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
                  <label htmlFor="activity-max-score" className="text-xs font-bold text-slate-600">Puntuació màxima:</label>
                  <NumberField
                    id="activity-max-score"
                    min={1}
                    max={100}
                    value={maxScore}
                    onChange={setMaxScore}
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
            <ActivityLevelsEditor group={group} levels={qualitativeLevels} onChange={setQualitativeLevels} />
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
