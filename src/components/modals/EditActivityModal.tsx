/**
 * src/components/modals/EditActivityModal.tsx
 * Modal to edit an existing assessment activity: Title, Subject / Area, Date, Term, Weight, Evaluation Type, Rubric, and Formulas
 */

import React, { useState, useMemo, useEffect } from 'react';
import { showNotice, requestConfirm } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { Check, Trash2, Hash, Tag, Award, Edit, Calculator, Plus, CheckSquare } from '../icons/Icons';
import { Activity, EvaluationType, RubricCriterionConfig, SubjectType, Group, getSelectableSubjects, QualitativeLevelOption, getGroupQualitativeLevels } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { RubricBuilder } from '../rubrics/RubricBuilder';
import { confirmUntitledCriteria } from '../rubrics/confirm-untitled-criteria';
import { offerSaveRubricToBank } from '../rubrics/offer-save-to-bank';
import { blankRubric, isRubricInBank } from '../../services/rubrics/rubric-levels';
import { yesNoLevels, isYesNoScale } from '../../services/activities/yes-no-scale';
import { YesNoConfigPanel } from './YesNoConfigPanel';
import { AreaGradeToggle } from '../grading/formula/AreaGradeToggle';
import { FormulaBuilder, AvailableActivityToken } from '../grading/formula/FormulaBuilder';
import { resolveActivityCodes } from '../../services/calculations/activity-codes';
import { ActivityCategorySelect } from './ActivityCategorySelect';
import { AreaWeightsEditor } from './AreaWeightsEditor';
import { activityAreas, withAreas } from '../../services/calculations/activity-areas';

import { ColumnColorPicker } from '../common/ColumnColorPicker';
interface EditActivityModalProps {
  isOpen: boolean;
  group: Group;
  onClose: () => void;
  activity: Activity;
  existingActivities?: Activity[];
  onUpdated?: () => void;
  onDeleted?: () => void;
}

export const EditActivityModal: React.FC<EditActivityModalProps> = ({
  group,
  isOpen,
  onClose,
  activity,
  existingActivities = [],
  onUpdated,
  onDeleted,
}) => {
  const { success } = useToast();
  const [title, setTitle] = useState(activity.title);
  const [shortTitle, setShortTitle] = useState(activity.shortTitle ?? '');
  const [color, setColor] = useState<string | undefined>(activity.color);
  const [subject, setSubject] = useState<SubjectType>(activity.subject || 'MATES');
  const [date, setDate] = useState(activity.date);
  const [term, setTerm] = useState<'T1' | 'T2' | 'T3'>(activity.term || 'T1');
  const [categoryByArea, setCategoryByArea] = useState<Record<string, string>>(() => ({ ...(activity.categoryByArea ?? {}) }));
  const [weight, setWeight] = useState<number>(activity.weight ?? 1); // `??`: un pes 0 (columna calculada) no ha de tornar a 1 en editar
  const [extraAreas, setExtraAreas] = useState<string[]>(() => activityAreas(activity).slice(1));
  const [areaWeights, setAreaWeights] = useState<Record<string, number>>(() => ({ ...(activity.subjectWeights ?? {}) }));
  const [evaluationType, setEvaluationType] = useState<EvaluationType>(activity.evaluationType || 'NUMERIC');
  const [maxScore, setMaxScore] = useState<number>(activity.config?.numericConfig?.maxScore || 10);
  const [qualitativeLevels, setQualitativeLevels] = useState<QualitativeLevelOption[]>(() =>
    activity.config?.qualitativeConfig?.allowedLevels && activity.config.qualitativeConfig.allowedLevels.length > 0
      ? JSON.parse(JSON.stringify(activity.config.qualitativeConfig.allowedLevels))
      : JSON.parse(JSON.stringify(getGroupQualitativeLevels(group)))
  );
  const [formula, setFormula] = useState(activity.config?.calculatedConfig?.formula || '');
  const [decimalPlaces, setDecimalPlaces] = useState<number>(activity.config?.calculatedConfig?.decimalPlaces ?? 2);
  const [isAreaGrade, setIsAreaGrade] = useState<boolean>(!!activity.isAreaGrade);
  const [rubricCriteria, setRubricCriteria] = useState<RubricCriterionConfig[]>(
    activity.config?.rubricConfig?.criteria && activity.config.rubricConfig.criteria.length > 0
      ? activity.config.rubricConfig.criteria
      : blankRubric()
  );
  const [isSaving, setIsSaving] = useState(false);
  /** «Sí / No / A vegades»: és una qualitativa amb aquests tres nivells. */
  const [isYesNo, setIsYesNo] = useState(() =>
    activity.evaluationType === 'QUALITATIVE' && isYesNoScale(activity.config?.qualitativeConfig?.allowedLevels)
  );

  useEffect(() => {
    if (isOpen && activity) {
      setTitle(activity.title);
      setShortTitle(activity.shortTitle ?? '');
      setColor(activity.color);
      setSubject((activityAreas(activity)[0] as SubjectType) || activity.subject || 'MATES');
      setExtraAreas(activityAreas(activity).slice(1));
      setAreaWeights({ ...(activity.subjectWeights ?? {}) });
      setDate(activity.date);
      setTerm(activity.term || 'T1');
      setCategoryByArea({ ...(activity.categoryByArea ?? {}) });
      setWeight(activity.weight ?? 1);
      setEvaluationType(activity.evaluationType || 'NUMERIC');
      setIsYesNo(activity.evaluationType === 'QUALITATIVE' && isYesNoScale(activity.config?.qualitativeConfig?.allowedLevels));
      setMaxScore(activity.config?.numericConfig?.maxScore || 10);
      setFormula(activity.config?.calculatedConfig?.formula || '');
      setDecimalPlaces(activity.config?.calculatedConfig?.decimalPlaces ?? 2);
      setIsAreaGrade(!!activity.isAreaGrade);
      setRubricCriteria(
        activity.config?.rubricConfig?.criteria && activity.config.rubricConfig.criteria.length > 0
          ? activity.config.rubricConfig.criteria
          : blankRubric()
      );
      setQualitativeLevels(
        activity.config?.qualitativeConfig?.allowedLevels && activity.config.qualitativeConfig.allowedLevels.length > 0
          ? JSON.parse(JSON.stringify(activity.config.qualitativeConfig.allowedLevels))
          : JSON.parse(JSON.stringify(getGroupQualitativeLevels(group)))
      );
    }
  }, [isOpen, activity, group]);

  // Tokens per a les fórmules, excloent l'activitat actual per evitar referències
  // cícliques. Els codis surten del mapa estable compartit: abans es numeraven per
  // posició DESPRÉS d'excloure l'activitat actual, així que el xip "A2" inseria una
  // variable que a la graella apuntava a una activitat diferent.
  const availableTokens: AvailableActivityToken[] = useMemo(() => {
    const codes = resolveActivityCodes(existingActivities);
    return existingActivities
      .filter(a => !a.isDeleted && a.id !== activity.id && codes.has(a.id))
      .map(a => ({
        code: codes.get(a.id)!,
        title: a.title,
        weight: a.weight,
        term: a.term,
      }));
  }, [existingActivities, activity.id]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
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

    setIsSaving(true);
    try {
      const parsedWeight = parseFloat(String(weight));
      const updated: Activity = withAreas({
        ...activity,
        title: title.trim(),
        shortTitle: shortTitle.trim() || undefined,
        color,
        subject,
        date,
        term,
        weight: !isNaN(parsedWeight) && parsedWeight >= 0 ? parsedWeight : 1,
        categoryByArea: (() => {
          // Només les àrees de l'activitat, i sense «sense categoria»
          const areas = new Set([subject, ...extraAreas]);
          const kept = Object.fromEntries(Object.entries(categoryByArea).filter(([area, id]) => areas.has(area as any) && !!id));
          return Object.keys(kept).length > 0 ? kept : undefined;
        })(),
        evaluationType,
        isAreaGrade: evaluationType === 'CALCULATED' && isAreaGrade ? true : undefined,
        config: {
          ...activity.config,
          numericConfig: evaluationType === 'NUMERIC' ? { minScore: 0, maxScore: Number(maxScore) || 10, step: 0.1 } : undefined,
          qualitativeConfig: evaluationType === 'QUALITATIVE' ? { allowedLevels: qualitativeLevels } : undefined,
          rubricConfig: evaluationType === 'RUBRIC' ? { criteria: criteriaToSave } : undefined,
          calculatedConfig: evaluationType === 'CALCULATED' ? { formula: formula.trim(), decimalPlaces } : undefined,
        },
        updatedAt: new Date().toISOString(),
      }, [subject, ...extraAreas], areaWeights);

      await nativeDb.put('activities', updated);
      // Només si la rúbrica és nova o ha canviat (si no, ja s'havia preguntat)
      const original = activity.evaluationType === 'RUBRIC' ? activity.config?.rubricConfig?.criteria ?? [] : [];
      if (evaluationType === 'RUBRIC' && !isRubricInBank(criteriaToSave, [{ criteria: original }])) {
        await offerSaveRubricToBank(criteriaToSave, title.trim()).catch(err => console.warn('[Rubrics] No s\'ha pogut desar al banc:', err));
      }
      if (onUpdated) onUpdated();
      onClose();
    } catch (err) {
      console.error('Error updating activity:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    const ok = await requestConfirm({
      title: `Eliminar l'activitat «${activity.title}»?`,
      message: 'La columna i les seves notes deixaran de sortir a la graella i als butlletins. Just després ho podràs desfer.',
      confirmLabel: "Eliminar l'activitat",
      danger: true,
    });
    if (!ok) return;

    try {
      const softDeleted: Activity = {
        ...activity,
        isDeleted: true,
        updatedAt: new Date().toISOString(),
      };
      await nativeDb.put('activities', softDeleted);
      // Només es marca com a esborrada: es pot recuperar tal qual (amb les notes)
      success('Activitat eliminada', `«${activity.title}» ja no surt a la graella.`, {
        label: 'Desfer',
        onClick: () => {
          void nativeDb.get<Activity>('activities', activity.id).then(current =>
            nativeDb.put('activities', { ...(current ?? activity), isDeleted: false, updatedAt: new Date().toISOString() })
          );
        },
      });
      if (onDeleted) onDeleted();
      onClose();
    } catch (err) {
      console.error('Error deleting activity:', err);
    }
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Modal Header */}
        <ModalHeader title="Editar l'activitat d'avaluació" subtitle="Modifica matèria, títol, tipus de nota, pesos, rúbrica o fórmules" icon={Edit} titleId="edit-activity-title" onClose={onClose} />

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {/* Title and Subject */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="activity-title" className="block font-bold text-slate-700 mb-1">Títol de l'activitat *</label>
              <input
                id="activity-title"
                type="text"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Ex: Control de Fraccions, Projecte Medi, Nota Mitjana..."
                className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
              />
            </div>

            <div>
              <label htmlFor="activity-subject" className="block font-bold text-slate-700 mb-1">Àrea o matèria</label>
              <select
                id="activity-subject"
                value={subject}
                onChange={e => {
                  const next = e.target.value as SubjectType;
                  setSubject(next);
                  setExtraAreas(prev => prev.filter(a => a !== next));
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white font-bold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition"
              >
                {getSelectableSubjects(group, [subject]).map(s => (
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

          {/* Term, Weight, and Date */}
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

          {/* Type of Evaluation Switcher */}
          <div>
            <label className="block font-bold text-slate-700 mb-1.5">Tipus d'avaluació</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => setEvaluationType('NUMERIC')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between space-y-1.5 transition ${
                  evaluationType === 'NUMERIC'
                    ? 'border-blue-500 bg-blue-50/70 text-blue-900 ring-2 ring-blue-400/30 font-bold shadow-2xs'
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
                  setEvaluationType('QUALITATIVE');
                }}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between space-y-1.5 transition ${
                  evaluationType === 'QUALITATIVE' && !isYesNo
                    ? 'border-sky-500 bg-sky-50/70 text-sky-900 ring-2 ring-sky-400/30 font-bold shadow-2xs'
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
                  setEvaluationType('QUALITATIVE');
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
                onClick={() => setEvaluationType('RUBRIC')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between space-y-1.5 transition ${
                  evaluationType === 'RUBRIC'
                    ? 'border-sky-600 bg-sky-50/70 text-sky-900 ring-2 ring-sky-500/30 font-bold shadow-2xs'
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
                onClick={() => setEvaluationType('CALCULATED')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between space-y-1.5 transition ${
                  evaluationType === 'CALCULATED'
                    ? 'border-cyan-500 bg-cyan-50/70 text-cyan-900 ring-2 ring-cyan-400/30 font-bold shadow-2xs'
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

          {/* Extra configuration according to selected evaluation type */}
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
                    onChange={e => setMaxScore(parseFloat(e.target.value) || 10)}
                    className="w-16 px-2 py-1 text-xs font-bold text-center bg-white border border-slate-300 rounded-lg outline-none"
                  />
                </div>
              </div>
              <p className="text-xs text-blue-800/80 leading-relaxed">
                Aquesta nota s'introdueix de 0 a {maxScore}. Als butlletins i informes de les famílies, es classificarà automàticament segons les categories de la classe ({getGroupQualitativeLevels(group).map(l => `${l.shortLabel} ≥ ${l.minScoreThreshold ?? (l.code === 'AE' ? 9 : l.code === 'AN' ? 7 : l.code === 'AS' ? 5 : 0)}`).join(', ')}).
              </p>
            </div>
          )}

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

          {evaluationType === 'RUBRIC' && (
            <RubricBuilder
              criteria={rubricCriteria}
              onChange={setRubricCriteria}
            />
          )}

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

          {/* Footer Actions */}
          {/* Sempre visible: abans, en pantalles de 768 px d'alçada, el botó de crear quedava tallat */}
          <div className="flex items-center justify-between sticky -bottom-6 -mx-6 px-6 py-4 bg-white border-t border-slate-200 z-10">
            <button
              type="button"
              onClick={handleDelete}
              disabled={!!activity.locked}
              title={activity.locked ? 'La columna està bloquejada: desbloqueja-la al menú de la columna per eliminar-la' : undefined}
              className="px-3.5 py-2 text-rose-600 hover:bg-rose-50 rounded-xl font-bold flex items-center space-x-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-4 h-4" />
              <span>Eliminar activitat</span>
            </button>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="btn btn-secondary"
              >
                Cancel·lar
              </button>
              <button
                type="submit"
                disabled={isSaving || !title.trim()}
                className="btn btn-primary"
              >
                <Check className="w-4 h-4" />
                <span>Desar els canvis</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </ModalOverlay>
  );
};
