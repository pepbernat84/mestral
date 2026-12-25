import React, { useState, useEffect, useRef } from 'react';
import { resolveRiskRules } from '../../services/students/student-risk';
import { prepareSchoolLogo, isValidLogo, LogoError } from '../../services/reports/school-logo';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { NumberField } from '../common/NumberField';
import { numberText, parseDecimal } from '../../services/calculations/parse-number';
import { newLevel, scaleProblem, tidyScale, withCode } from '../../services/grades/level-scale';
import { applyEdits } from '../../services/forms/apply-edits';
import { Group, SubjectOption, Activity, DEFAULT_QUALITATIVE_LEVELS, QualitativeLevelOption, EducationStage, GradingMode, STAGE_OPTIONS, defaultSubjectsForStage, defaultGradingModeForStage, showsGlobalAverageInReport } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { useToast } from '../common/Toast';
import { Check, Plus, Trash2, Eye, EyeOff } from '../icons/Icons';
import { showNotice, requestConfirm } from '../common/ConfirmDialog';
import { isInArea } from '../../services/calculations/activity-areas';
import { v4 as uuidv4 } from 'uuid';

import { ColumnColorPicker } from '../common/ColumnColorPicker';
import { ClassSafetyModal } from '../sync/ClassSafetyModal';
import { GradeCategoriesEditor } from './GradeCategoriesEditor';
import { activeCategories, areasWithCategories, GradeCategory, percentTotal } from '../../services/calculations/grade-categories';
import { activityAreas } from '../../services/calculations/activity-areas';
import { Shield } from '../icons/Icons';
import { fileInfos } from '../../services/attachments/attachment-store';
interface GroupSettingsModalProps {
  onClose: () => void;
  group: Group;
  /** Obrir directament a una secció (p. ex. des del filtre de la graella). */
  focusSection?: 'subjects';
}

/** Matèries de l'etapa, amb els noms propis de la classe, i les que hi ha afegit el docent. */
function subjectsOf(group: Group): SubjectOption[] {
  const defaults = defaultSubjectsForStage(group.stage);
  const custom = group.customSubjects || [];
  return [
    ...defaults.map(def => custom.find(c => c.code === def.code) || def),
    ...custom.filter(c => !defaults.some(def => def.code === c.code)),
  ];
}

type Assignment = Record<string, Record<string, string>>;

/**
 * (Es munta en obrir-se. Abans l'estat es refeia cada vegada que arribava un canvi de la
 * classe —el co-tutor posa una entrevista, es desa l'horari— i s'esborrava el que s'hi
 * estava escrivint.)
 */
export const GroupSettingsModal: React.FC<GroupSettingsModalProps> = ({ onClose, group, focusSection }) => {
  const { success, error } = useToast();

  const [name, setName] = useState(group.name);
  const [academicYear, setAcademicYear] = useState(group.academicYear);
  const [schoolName, setSchoolName] = useState(group.schoolName || '');
  const [reportHeader, setReportHeader] = useState(group.reportHeader || '');
  const [schoolLogo, setSchoolLogo] = useState<string | undefined>(isValidLogo(group.schoolLogo) ? group.schoolLogo : undefined);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  /** Llindars dels avisos d'alumnes (student-risk.ts). Text als camps: un camp buit = el valor per defecte. */
  const [initialRisk] = useState(() => resolveRiskRules(group.riskRules));
  const [riskEnabled, setRiskEnabled] = useState(initialRisk.enabled);
  const [riskPass, setRiskPass] = useState(numberText(initialRisk.passScore));
  const [riskAbsences, setRiskAbsences] = useState(numberText(initialRisk.unexcusedAbsences));
  const [riskPercent, setRiskPercent] = useState(numberText(Math.round(initialRisk.absenceRate * 100)));
  const [riskLates, setRiskLates] = useState(numberText(initialRisk.lates));
  const [stage, setStage] = useState<EducationStage>(group.stage ?? 'EP');
  const [gradingMode, setGradingMode] = useState<GradingMode>(group.gradingMode ?? defaultGradingModeForStage(group.stage));

  // Combine default subjects and custom ones for editing
  const [subjects, setSubjects] = useState<SubjectOption[]>(() => subjectsOf(group));
  /** Matèries amagades: no s'ofereixen en crear activitats ni al filtre. */
  const [hidden, setHidden] = useState<string[]>(group.hiddenSubjects ?? []);
  const subjectsRef = useRef<HTMLDivElement>(null);

  // Qualitative levels & evaluation scale
  const [qualitativeLevels, setQualitativeLevels] = useState<QualitativeLevelOption[]>(() =>
    JSON.parse(JSON.stringify(group.customQualitativeLevels || DEFAULT_QUALITATIVE_LEVELS)));
  // Llista d'alumnes: format del nom i ordre; i color de la columna de mitjana
  const [nameFormat, setNameFormat] = useState<'SURNAME_FIRST' | 'NAME_FIRST'>(group.studentNameFormat === 'NAME_FIRST' ? 'NAME_FIRST' : 'SURNAME_FIRST');
  const [sortBy, setSortBy] = useState<'SURNAME' | 'NAME'>(group.studentSortBy === 'NAME' ? 'NAME' : 'SURNAME');
  const [averageColor, setAverageColor] = useState<string | undefined>(group.averageColumnColor);
  const [showGlobalAvg, setShowGlobalAvg] = useState(showsGlobalAverageInReport(group));
  const [safetyOpen, setSafetyOpen] = useState(false);
  // Nota final per categories (grade-categories.ts)
  const [categories, setCategories] = useState<GradeCategory[]>(() => activeCategories(group));
  const [classActivities, setClassActivities] = useState<Activity[]>([]);
  const [assignment, setAssignment] = useState<Assignment>({});
  /** La categoria de cada activitat tal com era en obrir: en desar, només es canvien les que s'han tocat. */
  const openedAssignment = useRef<Assignment>({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (focusSection !== 'subjects') return;
    const t = setTimeout(() => subjectsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    return () => clearTimeout(t);
  }, [focusSection]);

  useEffect(() => {
    let alive = true;
    nativeDb.queryByIndex<Activity>('activities', 'groupId', group.id).then(list => {
      if (!alive) return;
      const shown = list
        .filter(a => !a.isDeleted && a.evaluationType !== 'ATTENDANCE')
        .sort((a, b) => (a.term || '').localeCompare(b.term || '') || (a.date || '').localeCompare(b.date || '') || a.title.localeCompare(b.title));
      const map: Assignment = Object.fromEntries(shown.map(a => [a.id, { ...(a.categoryByArea ?? {}) }]));
      openedAssignment.current = map;
      setClassActivities(shown);
      setAssignment(map);
    }).catch(err => error('No s\'han pogut llegir les activitats', err?.message));
    return () => { alive = false; };
  }, [group.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Categories a punt de desar (les de 0 % no hi són). */
  const cleanCategories = categories.map(c => ({ ...c, name: c.name.trim() })).filter(c => c.percent > 0);

  /** La classe tal com la desaria el formulari ara mateix. */
  const formGroup = (): Group => {
    const defaults = defaultSubjectsForStage(stage);
    const customSubjects = subjects.filter(s => {
      const def = defaults.find(d => d.code === s.code);
      return !def || def.label !== s.label || def.shortLabel !== s.shortLabel || def.icon !== s.icon;
    });
    const hiddenSubjects = hidden.filter(code => subjects.some(s => s.code === code));
    const scale = tidyScale(qualitativeLevels);
    const n = (t: string) => parseDecimal(t) ?? undefined;
    return {
      ...group,
      name: name.trim(),
      academicYear: academicYear.trim(),
      stage,
      gradingMode,
      schoolName: schoolName.trim() || undefined,
      reportHeader: reportHeader.trim() || undefined,
      schoolLogo: schoolLogo || undefined,
      riskRules: { enabled: riskEnabled, passScore: n(riskPass), unexcusedAbsences: n(riskAbsences), absencePercent: n(riskPercent), lates: n(riskLates) },
      customSubjects: customSubjects.length > 0 ? customSubjects : undefined,
      hiddenSubjects: hiddenSubjects.length > 0 ? hiddenSubjects : undefined,
      customQualitativeLevels: JSON.stringify(scale) !== JSON.stringify(DEFAULT_QUALITATIVE_LEVELS) ? scale : undefined,
      // Els valors per defecte no es desen (la classe queda com abans)
      studentNameFormat: nameFormat === 'NAME_FIRST' ? 'NAME_FIRST' : undefined,
      studentSortBy: sortBy === 'NAME' ? 'NAME' : undefined,
      averageColumnColor: averageColor,
      showGlobalAverageInReport: showGlobalAvg,
      gradeCategories: cleanCategories.length > 0 ? cleanCategories : undefined,
    };
  };
  /** El que hauria desat sense tocar res (apply-edits.ts). */
  const [opened] = useState(formGroup);

  /** Es marca com a esborrada (es pot desfer just després) i surt de la llista de classes. */
  const handleDeleteGroup = async () => {
    // Els adjunts que ja són a Drive s'hi queden, com el fitxer de la classe: s'ha de dir
    const inDrive = (await fileInfos(group.id).catch(() => [])).filter(f => !f.deleteFrom && (f.uploadedTo?.length ?? 0) > 0).length;
    const ok = await requestConfirm({
      title: `Eliminar la classe «${group.name}»?`,
      message:
        'Deixarà de sortir en aquest ordinador, amb el seu alumnat, les activitats i les notes. ' +
        'Si la vols conservar, fes abans una còpia de seguretat. Si té còpia a Google Drive, el fitxer de Drive no s\'esborra ' +
        '(el pots esborrar des de Drive).' +
        (inDrive > 0
          ? ` Tampoc ${inDrive === 1 ? 's\'esborra l\'adjunt (foto o PDF) que té' : `s'esborren els ${inDrive} adjunts (fotos i PDF) que té`} a Drive: ` +
            'són a la carpeta «Mestral_Data», amb noms que comencen per «Adjunt_». Si no els vols, treu-los de les notes i les fitxes abans d\'eliminar la classe.'
          : ''),
      confirmLabel: 'Eliminar la classe',
      danger: true,
    });
    if (!ok) return;
    const setDeleted = (isDeleted: boolean) => nativeDb.update<Group>('groups', group.id, g => ({ ...g, isDeleted }));
    try {
      await setDeleted(true);
      success('Classe eliminada', `«${group.name}» ja no surt en aquest ordinador.`, {
        label: 'Desfer',
        onClick: () => { setDeleted(false).catch(err => error('No s\'ha pogut desfer', err?.message)); },
      });
      onClose();
    } catch (err: any) {
      error('No s\'ha pogut eliminar la classe', err?.message);
    }
  };

  const handleSave = async () => {
    if (!name.trim() || isSaving) return;

    const labelOf = (code: string) => subjects.find(x => x.code === code)?.label ?? code;
    if (cleanCategories.some(c => !c.name)) {
      const area = cleanCategories.find(c => !c.name)!.area;
      await showNotice({ title: 'Falta el nom d\'una categoria', message: `A ${labelOf(area)}, posa un nom a cada categoria (o treu la que sobra).`, tone: 'warning' });
      return;
    }
    for (const area of areasWithCategories(cleanCategories)) {
      const total = percentTotal(cleanCategories.filter(c => c.area === area));
      if (total !== 100) {
        await showNotice({ title: 'Els percentatges han de fer 100 %', message: `A ${labelOf(area)} fan ${total.toLocaleString('ca-ES')} %. Ajusta'ls abans de desar.`, tone: 'warning' });
        return;
      }
    }
    const badScale = scaleProblem(qualitativeLevels);
    if (badScale) {
      await showNotice({ title: 'Revisa el barem', message: badScale, tone: 'warning' });
      return;
    }
    if (subjects.some(s => !s.label.trim())) {
      await showNotice({ title: 'Falta el nom d\'una matèria', message: 'Posa-li un nom o treu-la abans de desar.', tone: 'warning' });
      return;
    }

    setIsSaving(true);
    try {
      const edited = formGroup();
      const saved = await nativeDb.update<Group>('groups', group.id, latest => {
        const next = applyEdits(latest, opened, edited);
        // Sense dir-ho, aquests dos depenen de l'etapa: en canviar-la, queden com es veuen aquí
        return edited.stage === opened.stage ? next : { ...next, gradingMode, showGlobalAverageInReport: showGlobalAvg };
      });

      // La categoria de cada activitat que s'ha canviat aquí (només a categories que existeixen)
      const kept = new Set(activeCategories(saved).map(c => c.id));
      const clean = (m: Record<string, string> | undefined) => Object.fromEntries(Object.entries(m ?? {}).filter(([, id]) => kept.has(id)));
      const key = (m: Record<string, string>) => JSON.stringify(Object.entries(m).sort());
      const before = openedAssignment.current;
      const touched = classActivities.filter(a => key(clean(assignment[a.id])) !== key(clean(before[a.id]))).map(a => a.id);
      await nativeDb.updateMany<Activity>('activities', touched, latest => {
        const next: Record<string, string> = { ...(latest.categoryByArea ?? {}) };
        for (const area of new Set([...Object.keys(before[latest.id] ?? {}), ...Object.keys(assignment[latest.id] ?? {})])) {
          const chosen = assignment[latest.id]?.[area];
          if (chosen === before[latest.id]?.[area]) continue;
          if (chosen) next[area] = chosen; else delete next[area];
        }
        const { categoryByArea, ...rest } = latest;
        const map = clean(next);
        return Object.keys(map).length > 0 ? { ...rest, categoryByArea: map } : rest;
      });
      success('Configuració desada', 'Els ajustos de la classe s\'han desat.');
      onClose();
    } catch (err: any) {
      error('Error en desar', err?.message);
    } finally {
      setIsSaving(false);
    }
  };

  const changeLevel = (index: number, change: (level: QualitativeLevelOption) => QualitativeLevelOption) =>
    setQualitativeLevels(prev => prev.map((l, i) => (i === index ? change(l) : l)));

  const addQualitativeLevel = () => setQualitativeLevels(prev => [...prev, newLevel(prev)]);

  const removeQualitativeLevel = (index: number) => {
    if (qualitativeLevels.length <= 1) {
      error('Atenció', 'Hi ha d\'haver almenys una categoria d\'avaluació.');
      return;
    }
    setQualitativeLevels(qualitativeLevels.filter((_, i) => i !== index));
  };

  const resetQualitativeLevels = () => {
    setQualitativeLevels(JSON.parse(JSON.stringify(DEFAULT_QUALITATIVE_LEVELS)));
    success('Barems restablerts', 'S\'ha restablert el barem estàndard d\'assoliment (AE, AN, AS, NA).');
  };

  const updateSubject = (index: number, field: keyof SubjectOption, value: string) => {
    const newSubjects = [...subjects];
    newSubjects[index] = { ...newSubjects[index], [field]: value };
    setSubjects(newSubjects);
  };

  const addSubject = () => {
    const newSub: SubjectOption = {
      code: `CUSTOM_${uuidv4().substring(0,6).toUpperCase()}`,
      label: 'Nova matèria',
      shortLabel: 'Nova',
      icon: 'folder',
      color: 'bg-slate-50 text-slate-800 border-slate-200'
    };
    setSubjects([...subjects, newSub]);
  };

  const removeSubject = async (index: number) => {
    // We only allow removing completely new custom subjects (not defaults)
    const sub = subjects[index];
    const isDefault = defaultSubjectsForStage(stage).some(d => d.code === sub.code);
    if (!isDefault) {
      // Esborrar una matèria amb activitats les deixaria sense àrea: millor amagar-la.
      const acts = await nativeDb.queryByIndex<Activity>('activities', 'groupId', group.id);
      const used = acts.filter(a => !a.isDeleted && isInArea(a, sub.code)).length;
      if (used > 0) {
        await showNotice({
          title: `«${sub.label}» té ${used} ${used === 1 ? 'activitat' : 'activitats'}`,
          message: 'No es pot esborrar sense deixar-les sense àrea. Amaga-la (icona de l\'ull): no sortirà en crear activitats, però les notes que ja té es mantenen.',
          tone: 'warning',
        });
        return;
      }
    }
    if (defaultSubjectsForStage(stage).some(d => d.code === sub.code)) {
      // It's a default subject, just reset it to default
      const def = defaultSubjectsForStage(stage).find(d => d.code === sub.code)!;
      const newSubjects = [...subjects];
      newSubjects[index] = { ...def };
      setSubjects(newSubjects);
      return;
    }
    // Delete it
    setSubjects(subjects.filter((_, i) => i !== index));
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <ModalHeader title="Ajustos de la classe" subtitle={<>{group.name} ({group.academicYear})</>} onClose={onClose} />

        {/* Content (Scrollable) */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">

          {/* Còpies automàtiques i estat de la sincronització (components/sync/ClassSafetyModal) */}
          <button
            type="button"
            onClick={() => setSafetyOpen(true)}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-left transition cursor-pointer"
          >
            <Shield className="w-5 h-5 text-sky-700 shrink-0" />
            <span className="flex-1">
              <span className="block text-sm font-bold text-sky-900">Seguretat i sincronització</span>
              <span className="block text-xs text-sky-800">Còpies automàtiques de la classe (recuperar com estava un altre dia) i estat de la còpia a Drive.</span>
            </span>
          </button>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Nom de la classe *</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Curs acadèmic</label>
              <input
                type="text"
                value={academicYear}
                onChange={e => setAcademicYear(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Etapa</label>
              <select
                value={stage}
                onChange={e => {
                  const next = e.target.value as EducationStage;
                  setStage(next);
                  // Les matèries per defecte canvien amb l'etapa; les personalitzades es conserven.
                  const custom = subjects.filter(s => !defaultSubjectsForStage(stage).some(d => d.code === s.code && d.label === s.label));
                  setSubjects([...defaultSubjectsForStage(next), ...custom.filter(c => !defaultSubjectsForStage(next).some(d => d.code === c.code))]);
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
              >
                {STAGE_OPTIONS.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Com es mostren les notes</label>
              <select
                value={gradingMode}
                onChange={e => setGradingMode(e.target.value as GradingMode)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
              >
                <option value="QUALITATIVE">Nombre i nivell (AE / AN / AS / NA)</option>
                <option value="NUMERIC">Només nombres (0-10)</option>
              </select>
            </div>
          </div>

          {/* Llista d'alumnes: com es mostra el nom i en quin ordre (graella, fitxes, plànol, butlletins…) */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Llista d'alumnes</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <fieldset>
                <legend className="block text-sm font-semibold text-slate-700 mb-1.5">Com es mostra el nom</legend>
                <div className="space-y-1.5">
                  {([['SURNAME_FIRST', 'Llinatges, Nom', 'Ferrer Vidal, Aina'], ['NAME_FIRST', 'Nom Llinatges', 'Aina Ferrer Vidal']] as const).map(([v, label, example]) => (
                    <label key={v} className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer ${nameFormat === v ? 'border-sky-500 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                      <input type="radio" name="name-format" checked={nameFormat === v} onChange={() => setNameFormat(v)} className="accent-sky-600" />
                      <span className="text-sm font-semibold text-slate-800">{label}</span>
                      <span className="text-xs text-slate-500 ml-auto">{example}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="block text-sm font-semibold text-slate-700 mb-1.5">Ordre de la llista</legend>
                <div className="space-y-1.5">
                  {([['SURNAME', 'Per llinatges'], ['NAME', 'Per nom']] as const).map(([v, label]) => (
                    <label key={v} className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer ${sortBy === v ? 'border-sky-500 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                      <input type="radio" name="sort-by" checked={sortBy === v} onChange={() => setSortBy(v)} className="accent-sky-600" />
                      <span className="text-sm font-semibold text-slate-800">{label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            <p className="text-xs text-slate-500">S'aplica a la graella, la fitxa, el plànol, l'assistència i els butlletins d'aquesta classe, també per als co-tutors.</p>
          </div>

          {/* Color de la columna de mitjana de la graella */}
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Graella</h3>
            <ColumnColorPicker
              label="Color de la columna de mitjana"
              value={averageColor}
              onChange={setAverageColor}
              noneLabel="Per defecte"
            />
            <p className="text-xs text-slate-500">El color de cada activitat es tria al seu formulari (crear o editar l'activitat).</p>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Nota per categories</h3>
            <GradeCategoriesEditor
              areas={subjects
                .filter(x => categories.some(c => c.area === x.code) || classActivities.some(a => activityAreas(a).includes(x.code)))
                .map(x => ({ code: x.code, label: x.label }))}
              categories={categories}
              onChange={setCategories}
              activities={classActivities}
              assignment={assignment}
              onAssign={(activityId, area, categoryId) =>
                setAssignment(prev => ({ ...prev, [activityId]: { ...(prev[activityId] ?? {}), [area]: categoryId } }))}
              newId={() => uuidv4()}
            />
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Informes i butlletins</h3>
            <label className="flex items-start gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showGlobalAvg}
                onChange={e => setShowGlobalAvg(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-sky-600"
              />
              <span>
                Mostrar la «Mitjana global» al butlletí
                <span className="block text-xs text-slate-500">A primària no és una nota oficial (per defecte no surt). Les notes per àrea surten sempre.</span>
              </span>
            </label>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Nom del centre (CEIP / CC)</label>
              <input
                type="text"
                value={schoolName}
                onChange={e => setSchoolName(e.target.value)}
                placeholder="Ex: CEIP Pompeu Fabra"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
              />
            </div>
            <div>
              <span className="block text-sm font-semibold text-slate-700 mb-1">Logotip del centre</span>
              <div className="flex flex-wrap items-center gap-3" data-testid="school-logo-setting">
                <div className="flex items-center justify-center w-40 h-16 rounded-lg border border-dashed border-slate-300 bg-slate-50 overflow-hidden">
                  {schoolLogo
                    ? <img src={schoolLogo} alt="Logotip del centre" className="max-w-full max-h-full object-contain" />
                    : <span className="text-xs text-slate-500">Sense logotip</span>}
                </div>
                <label className={`btn btn-secondary btn-sm ${logoBusy ? 'opacity-50 pointer-events-none' : ''}`}>
                  {schoolLogo ? 'Canviar' : 'Triar una imatge'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                    className="sr-only"
                    aria-label="Triar el logotip del centre"
                    onChange={async e => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setLogoBusy(true);
                      setLogoError(null);
                      try {
                        setSchoolLogo(await prepareSchoolLogo(file));
                      } catch (err) {
                        setLogoError(err instanceof LogoError ? err.message : 'No s\'ha pogut llegir la imatge.');
                      } finally {
                        setLogoBusy(false);
                      }
                    }}
                  />
                </label>
                {schoolLogo && (
                  <button type="button" onClick={() => setSchoolLogo(undefined)} className="btn btn-ghost btn-sm">Treure'l</button>
                )}
              </div>
              {logoError
                ? <p role="alert" className="mt-1 text-xs text-rose-700">{logoError}</p>
                : <p className="mt-1 text-xs text-slate-500">Surt a dalt de cada butlletí en lloc del de Mestral. Es redueix sol i es comparteix amb els co-tutors de la classe.</p>}
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Capçalera personalitzada</label>
              <textarea
                value={reportHeader}
                onChange={e => setReportHeader(e.target.value)}
                rows={2}
                placeholder="Ex: Butlletí de notes"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none resize-none"
              />
            </div>
          </div>

          <div className="space-y-3" data-testid="risk-settings">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Avisos d'alumnes</h3>
            <label className="flex items-start gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={riskEnabled} onChange={e => setRiskEnabled(e.target.checked)} className="mt-0.5 h-4 w-4 accent-sky-600" />
              <span>
                Avisar dels alumnes que necessiten atenció
                <span className="block text-xs text-slate-500">Una icona a la graella i a la fitxa. Només és un avís: no canvia cap nota. Un 0 desactiva aquella regla.</span>
              </span>
            </label>
            <div className="space-y-2 pl-6">
                <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
                  <span>Una àrea per sota de</span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <input type="text" inputMode="decimal" value={riskPass} onChange={e => setRiskPass(e.target.value)} disabled={!riskEnabled}
                      aria-label="Nota mínima per àrea" className="w-20 h-9 px-2 border border-slate-300 rounded-lg text-right tabular-nums disabled:bg-slate-100" />
                    <span className="w-20 text-xs text-slate-600">de nota</span>
                  </span>
                </label>
                <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
                  <span>Faltes sense justificar</span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <input type="text" inputMode="decimal" value={riskAbsences} onChange={e => setRiskAbsences(e.target.value)} disabled={!riskEnabled}
                      aria-label="Faltes sense justificar" className="w-20 h-9 px-2 border border-slate-300 rounded-lg text-right tabular-nums disabled:bg-slate-100" />
                    <span className="w-20 text-xs text-slate-600">o més</span>
                  </span>
                </label>
                <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
                  <span>Faltes (justificades o no)</span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <input type="text" inputMode="decimal" value={riskPercent} onChange={e => setRiskPercent(e.target.value)} disabled={!riskEnabled}
                      aria-label="Percentatge de faltes" className="w-20 h-9 px-2 border border-slate-300 rounded-lg text-right tabular-nums disabled:bg-slate-100" />
                    <span className="w-20 text-xs text-slate-600">% dels dies o més</span>
                  </span>
                </label>
                <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
                  <span>Retards</span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <input type="text" inputMode="decimal" value={riskLates} onChange={e => setRiskLates(e.target.value)} disabled={!riskEnabled}
                      aria-label="Retards" className="w-20 h-9 px-2 border border-slate-300 rounded-lg text-right tabular-nums disabled:bg-slate-100" />
                    <span className="w-20 text-xs text-slate-600">o més</span>
                  </span>
                </label>
              <button type="button" onClick={() => { setRiskEnabled(true); setRiskPass('5'); setRiskAbsences('3'); setRiskPercent('20'); setRiskLates('5'); }}
                className="text-xs font-semibold text-sky-700 hover:text-sky-900">Tornar als valors per defecte</button>
            </div>
          </div>

          <div className="space-y-4 scroll-mt-4" ref={subjectsRef}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Matèries i àrees</h3>
                <p className="text-xs text-slate-500 mt-0.5 normal-case">
                  Canvia'n el nom, afegeix-ne o amaga les que no fas en aquesta classe (l'ull). Amagar-ne una no esborra cap nota.
                </p>
              </div>
              <button
                onClick={addSubject}
                className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg transition cursor-pointer"
              >
                <Plus size={14} />
                <span>Afegir matèria</span>
              </button>
            </div>
            <div className="space-y-2">
              {subjects.map((sub, idx) => (
                <div key={idx} className={`flex items-center space-x-2 p-2 rounded-lg border transition ${hidden.includes(sub.code) ? 'bg-slate-100/60 border-slate-100 opacity-60' : 'bg-slate-50 border-slate-100'}`}>
                  <button
                    type="button"
                    onClick={() => setHidden(prev => prev.includes(sub.code) ? prev.filter(c => c !== sub.code) : [...prev, sub.code])}
                    className="p-1.5 text-slate-500 hover:text-sky-700 hover:bg-sky-50 rounded-md transition shrink-0"
                    title={hidden.includes(sub.code) ? 'Amagada: no surt en crear activitats. Fes clic per mostrar-la.' : 'Visible. Fes clic per amagar-la en aquesta classe.'}
                    aria-label={hidden.includes(sub.code) ? `Mostrar ${sub.label}` : `Amagar ${sub.label}`}
                    aria-pressed={!hidden.includes(sub.code)}
                  >
                    {hidden.includes(sub.code) ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                  <input
                    type="text"
                    value={sub.label}
                    onChange={e => updateSubject(idx, 'label', e.target.value)}
                    className="flex-1 bg-white px-3 py-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
                    placeholder="Nom complet de la matèria"
                  />
                  <input
                    type="text"
                    value={sub.shortLabel}
                    onChange={e => updateSubject(idx, 'shortLabel', e.target.value)}
                    className="w-32 bg-white px-3 py-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
                    placeholder="Nom curt"
                  />
                  <button
                    onClick={() => removeSubject(idx)}
                    className="p-2 text-slate-500 hover:text-rose-500 rounded-md hover:bg-rose-50 transition"
                    title={defaultSubjectsForStage(stage).some(d => d.code === sub.code) ? "Restablir valor per defecte" : "Eliminar matèria"}
                  >
                    {defaultSubjectsForStage(stage).some(d => d.code === sub.code) ? <RefreshCwIcon /> : <Trash2 size={16} />}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Barems d'Avaluació i categories qualitatives */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Barems d'avaluació i categories qualitatives
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Personalitza el nom de cada categoria i la puntuació numèrica a la que correspon (per a mitjanes i per a classificar notes numèriques).
                </p>
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={resetQualitativeLevels}
                  className="flex items-center space-x-1 px-2.5 py-1 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
                  title="Restablir barem per defecte de 4 nivells (AE, AN, AS, NA)"
                >
                  <RefreshCwIcon />
                  <span className="hidden sm:inline">Restablir barem</span>
                </button>
                <button
                  type="button"
                  onClick={addQualitativeLevel}
                  className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg transition"
                >
                  <Plus size={14} />
                  <span>Afegir categoria</span>
                </button>
              </div>
            </div>

            {/* Table of levels */}
            <div className="space-y-2">
              <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
                <div className="col-span-2">Codi</div>
                <div className="col-span-5">Nom de la Categoria</div>
                <div className="col-span-2 text-center" title="Puntuació que computa en mitjanes quan s'usa aquesta categoria">Pt. Càlcul</div>
                <div className="col-span-2 text-center" title="Puntuació numèrica mínima (0-10) a partir de la qual s'assoleix aquest nivell">Llindar mínim (≥)</div>
                <div className="col-span-1 text-right">Accions</div>
              </div>

              {qualitativeLevels.map((lvl, idx) => (
                <div
                  key={idx}
                  className="flex flex-col sm:grid sm:grid-cols-12 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 items-center"
                >
                  {/* Codi */}
                  <div className="w-full sm:col-span-2">
                    <label className="sm:hidden text-xs font-bold text-slate-500 block mb-0.5">Codi:</label>
                    <input
                      type="text"
                      value={lvl.code}
                      onChange={e => changeLevel(idx, l => withCode(l, e.target.value))}
                      aria-label={`Codi de la categoria ${idx + 1}`}
                      className="w-full bg-white px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono font-bold text-xs text-slate-800 text-center uppercase outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                      placeholder="Codi"
                    />
                  </div>

                  {/* Nom complet */}
                  <div className="w-full sm:col-span-5">
                    <label className="sm:hidden text-xs font-bold text-slate-500 block mb-0.5">Nom de la categoria:</label>
                    <input
                      type="text"
                      value={lvl.label}
                      onChange={e => changeLevel(idx, l => ({ ...l, label: e.target.value }))}
                      aria-label={`Nom de la categoria ${idx + 1}`}
                      className="w-full bg-white px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                      placeholder="Ex: Assoliment excel·lent"
                    />
                  </div>

                  {/* Puntuació equivalent per càlculs */}
                  <div className="w-full sm:col-span-2">
                    <label className="sm:hidden text-xs font-bold text-slate-500 block mb-0.5">Puntuació per a mitjanes:</label>
                    <NumberField
                      min={0}
                      max={10}
                      step={0.5}
                      value={lvl.numericalEquivalent}
                      onChange={n => changeLevel(idx, l => ({ ...l, numericalEquivalent: n }))}
                      aria-label={`Puntuació de ${lvl.shortLabel || lvl.code} per a les mitjanes`}
                      className="w-full bg-white px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-bold text-center text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                      title="Puntuació numèrica (0-10) que computa en fer mitjanes"
                    />
                  </div>

                  {/* Llindar mínim per a notes numèriques */}
                  <div className="w-full sm:col-span-2">
                    <label className="sm:hidden text-xs font-bold text-slate-500 block mb-0.5">Llindar mínim (≥):</label>
                    <NumberField
                      min={0}
                      max={10}
                      step={0.5}
                      value={lvl.minScoreThreshold}
                      onChange={n => changeLevel(idx, l => ({ ...l, minScoreThreshold: n }))}
                      aria-label={`Llindar mínim de ${lvl.shortLabel || lvl.code}`}
                      className="w-full bg-white px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-bold text-center text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                      title="Puntuació numèrica mínima a partir de la qual s'assigna aquesta categoria"
                    />
                  </div>

                  {/* Botó eliminar */}
                  <div className="w-full sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeQualitativeLevel(idx)}
                      disabled={qualitativeLevels.length <= 1}
                      className="p-1.5 text-slate-500 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Eliminar aquesta categoria"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 sm:p-6 bg-slate-50 rounded-b-2xl border-t border-slate-100 flex flex-wrap justify-end gap-3 shrink-0">
          {/* La Guia ho explicava, però no hi era: només es podia esborrar tot l'ordinador */}
          <button
            type="button"
            onClick={handleDeleteGroup}
            className="mr-auto flex items-center gap-1.5 px-3 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 rounded-xl transition cursor-pointer"
          >
            <Trash2 size={16} />
            <span>Eliminar aquesta classe</span>
          </button>
          <button
            onClick={onClose}
            className="btn btn-secondary"
          >
            Cancel·lar
          </button>
          <button
            onClick={handleSave}
            disabled={!name.trim() || isSaving}
            className="btn btn-primary"
          >
            <Check size={18} />
            <span>Desar els canvis</span>
          </button>
        </div>
      </div>
      {safetyOpen && <ClassSafetyModal groupId={group.id} groupName={group.name} onClose={() => setSafetyOpen(false)} />}
    </ModalOverlay>
  );
};

const RefreshCwIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
    <path d="M16 21h5v-5" />
  </svg>
);
