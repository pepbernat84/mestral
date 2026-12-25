import React, { useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { Edit, Zap, Hash, Tag, ChevronLeft, ChevronRight, Clipboard, Users, BarChart2, CheckSquare } from '../icons/Icons';
import { Activity, GradeValue, QualitativeLevelOption, Group, getActivityLevels } from '../../types/models';
import type { BulkGradeMode } from '../../services/grades/bulk-grade';
import { parseGradeInput } from '../../services/grades/parse-grade-input';
import { numberText } from '../../services/calculations/parse-number';

interface ActivityActionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  activity: Activity | null;
  group: Group;
  onOpenEdit: (activity: Activity) => void;
  /** Posar la mateixa nota a tota la classe (EMPTY: només als que no en tenen). */
  onBulkGrade: (activityId: string, value: GradeValue, mode: BulkGradeMode) => void;
  /** Alumnes de la classe i quants ja tenen nota en aquesta activitat. */
  studentCount?: number;
  gradedCount?: number;
  /** Posició de la columna entre les visibles (per a «Moure a l'esquerra/dreta»). */
  columnIndex?: number;
  columnCount?: number;
  onMoveColumn?: (delta: -1 | 1) => void;
  /** Les columnes tenen un ordre manual: es pot tornar a l'ordre per data. */
  hasManualOrder?: boolean;
  onResetOrder?: () => void;
  /** Copiar aquesta activitat a altres classes (només si n'hi ha més d'una). */
  onCopyToClasses?: (activity: Activity) => void;
  /** «Qui la fa»: tota la classe o només alguns alumnes. */
  onAssignStudents?: (activity: Activity) => void;
  /** «Només 3 alumnes», o null si la fa tota la classe. */
  partialLabel?: string | null;
  /** Estadístiques de la columna (distribució, mediana, aprovats). */
  onShowStats?: (activity: Activity) => void;
  /** Bloquejar o desbloquejar la columna. */
  onToggleLocked?: (activity: Activity) => void;
  /** Icones de seguiment a tota la classe. */
  onOpenIcons?: (activity: Activity) => void;
}

export const ActivityActionsModal: React.FC<ActivityActionsModalProps> = ({
  isOpen,
  onClose,
  activity,
  group,
  onOpenEdit,
  onBulkGrade,
  studentCount = 0,
  gradedCount = 0,
  columnIndex = -1,
  columnCount = 0,
  onMoveColumn,
  hasManualOrder = false,
  onCopyToClasses,
  onResetOrder,
  onAssignStudents,
  partialLabel,
  onShowStats,
  onToggleLocked,
  onOpenIcons,
}) => {
  const [mode, setMode] = useState<'MENU' | 'BULK_GRADE'>('MENU');
  
  // Form states for bulk grading
  const [numericValue, setNumericValue] = useState<string>('');
  const [numericError, setNumericError] = useState<string | null>(null);
  const [selectedQualitative, setSelectedQualitative] = useState<string>('');
  const [overrideExisting, setOverrideExisting] = useState<boolean>(false);

  // Reset state when opening
  React.useEffect(() => {
    if (isOpen) {
      setMode('MENU');
      setNumericValue('');
      setNumericError(null);
      setSelectedQualitative('');
      setOverrideExisting(false);
    }
  }, [isOpen]);

  if (!isOpen || !activity) return null;

  const isQualitative = activity.evaluationType === 'QUALITATIVE';
  const isNumeric = activity.evaluationType === 'NUMERIC';
  const isRubric = activity.evaluationType === 'RUBRIC';
  const isCalculated = activity.evaluationType === 'CALCULATED';
  
  const qualitativeLevels = getActivityLevels(activity, group);
  const maxScore = activity.config?.numericConfig?.maxScore || 10;

  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let val: GradeValue | null = null;
    
    if (isNumeric) {
      const typed = parseGradeInput(numericValue, maxScore);
      if (typed.kind !== 'VALUE') { setNumericError(typed.kind === 'INVALID' ? typed.message : 'Escriu una nota.'); return; }
      val = typed.value;
    } else if (isQualitative) {
      if (!selectedQualitative) return;
      const lvl = qualitativeLevels.find((l: QualitativeLevelOption) => l.code === selectedQualitative);
      if (!lvl) return;
      val = { type: 'QUALITATIVE', level: lvl.code, label: lvl.label };
    }
    
    if (val) {
      onBulkGrade(activity.id, val, overrideExisting ? 'ALL' : 'EMPTY');
      onClose();
    }
  };

  const emptyCount = Math.max(0, studentCount - gradedCount);

  /** Un clic: aquest nivell a tots els que encara no tenen nota. */
  const quickLevel = (lvl: QualitativeLevelOption) => {
    onBulkGrade(activity.id, { type: 'QUALITATIVE', level: lvl.code, label: lvl.label }, 'EMPTY');
    onClose();
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full border border-slate-200 overflow-hidden flex flex-col">
        
        {/* Header */}
        <ModalHeader title={<><span className="truncate max-w-[200px]" title={activity.title}>{activity.title}</span></>} subtitle="Opcions de la columna" titleId="action-modal-title" onClose={onClose} />

        {/* Body */}
        <div className="p-5 overflow-y-auto max-h-[80vh]">
          {mode === 'MENU' ? (
            <div className="space-y-3">
              {/* Posar a tothom (Sí, AE…) en un clic; després es canvien només els diferents */}
              {isQualitative && studentCount > 0 && (
                <div className="p-3.5 rounded-xl border border-sky-200 bg-sky-50/60 space-y-2" data-testid="quick-all">
                  <div className="flex items-center gap-1.5 font-bold text-sm text-sky-950">
                    <Zap className="w-4 h-4 text-sky-600" />
                    <span>Posar a tothom</span>
                  </div>
                  <p className="text-xs text-sky-900 leading-relaxed">
                    {emptyCount === 0
                      ? 'Tothom ja té nota. Per substituir-les totes, fes servir «Posar la mateixa nota a tothom».'
                      : emptyCount === studentCount
                        ? `Als ${studentCount} alumnes. Després canvia només els que siguin diferents.`
                        : `${emptyCount === 1 ? "A l'alumne que encara no en té" : `Als ${emptyCount} alumnes que encara no en tenen`} (${gradedCount === 1 ? '1 ja en té i no es tocarà' : `${gradedCount} ja en tenen i no es tocaran`}).`}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {qualitativeLevels.map((lvl: QualitativeLevelOption) => (
                      <button
                        key={lvl.code}
                        type="button"
                        disabled={emptyCount === 0}
                        onClick={() => quickLevel(lvl)}
                        className={`flex-1 min-w-[4.5rem] px-2 py-2 rounded-lg border text-xs font-bold transition cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${lvl.color}`}
                        title={`${lvl.label} a tots els que no tenen nota`}
                      >
                        {lvl.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEdit(activity);
                }}
                className="w-full flex items-center p-4 bg-white border border-slate-200 hover:border-sky-300 hover:bg-sky-50 hover:shadow-2xs rounded-xl transition cursor-pointer space-x-3 text-left group"
              >
                <div className="p-2 bg-sky-100 text-sky-700 rounded-lg group-hover:bg-white transition">
                  <Edit className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold text-sm text-slate-800">Editar configuració</div>
                  <div className="text-xs text-slate-500">Modificar títol, tipus, rúbrica o pes</div>
                </div>
              </button>

              <button
                type="button"
                disabled={isCalculated || isRubric || !!activity.locked}
                onClick={() => setMode('BULK_GRADE')}
                className="w-full flex items-center p-4 bg-white border border-slate-200 hover:border-amber-300 hover:bg-amber-50 hover:shadow-2xs rounded-xl transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed space-x-3 text-left group"
                title={activity.locked ? 'La columna està bloquejada' : isCalculated || isRubric ? "No disponible per rúbriques o columnes calculades" : "Posar la mateixa nota a tothom"}
              >
                <div className="p-2 bg-amber-100 text-amber-700 rounded-lg group-hover:bg-white transition">
                  <Zap className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold text-sm text-slate-800">Posar la mateixa nota a tothom</div>
                  <div className="text-xs text-slate-500">Als que no en tenen, o a tots substituint-les</div>
                </div>
              </button>

              {onOpenIcons && !isCalculated && (
                <button
                  type="button"
                  onClick={() => { onClose(); onOpenIcons(activity); }}
                  className="w-full flex items-center p-4 bg-white border border-slate-200 hover:border-rose-300 hover:bg-rose-50 hover:shadow-2xs rounded-xl transition cursor-pointer space-x-3 text-left group"
                >
                  <div className="p-2 bg-rose-100 text-rose-700 rounded-lg group-hover:bg-white transition">
                    <CheckSquare className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-800">Posar icones</div>
                    <div className="text-xs text-slate-500">Deures no fets, sense material, lliurat… No compten per a la nota</div>
                  </div>
                </button>
              )}

              {onToggleLocked && !isCalculated && (
                <button
                  type="button"
                  onClick={() => { onClose(); onToggleLocked(activity); }}
                  data-testid="toggle-locked"
                  className="w-full flex items-center p-4 bg-white border border-slate-200 hover:border-slate-400 hover:bg-slate-50 hover:shadow-2xs rounded-xl transition cursor-pointer space-x-3 text-left group"
                >
                  <div className="p-2 bg-slate-100 text-slate-700 rounded-lg group-hover:bg-white transition">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d={activity.locked ? 'M8 11V7a4 4 0 0 1 7.5-2' : 'M8 11V7a4 4 0 0 1 8 0v4'} /></svg>
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-800">{activity.locked ? 'Desbloquejar la columna' : 'Bloquejar la columna'}</div>
                    <div className="text-xs text-slate-500">{activity.locked ? 'Tornar a poder canviar-hi notes' : 'Que les notes no es puguin canviar ni esborrar per error'}</div>
                  </div>
                </button>
              )}

              {onShowStats && (gradedCount > 0 || activity.evaluationType === 'CALCULATED') && (
                <button
                  type="button"
                  onClick={() => { onClose(); onShowStats(activity); }}
                  className="w-full flex items-center p-4 bg-white border border-slate-200 hover:border-sky-300 hover:bg-sky-50 hover:shadow-2xs rounded-xl transition cursor-pointer space-x-3 text-left group"
                >
                  <div className="p-2 bg-sky-100 text-sky-700 rounded-lg group-hover:bg-white transition">
                    <BarChart2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-800">Estadístiques</div>
                    <div className="text-xs text-slate-500">Distribució de les notes, mediana, aprovats i suspesos</div>
                  </div>
                </button>
              )}

              {onAssignStudents && (
                <button
                  type="button"
                  onClick={() => { onClose(); onAssignStudents(activity); }}
                  className="w-full flex items-center p-4 bg-white border border-slate-200 hover:border-violet-300 hover:bg-violet-50 hover:shadow-2xs rounded-xl transition cursor-pointer space-x-3 text-left group"
                >
                  <div className="p-2 bg-violet-100 text-violet-700 rounded-lg group-hover:bg-white transition">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-800">Qui la fa</div>
                    <div className="text-xs text-slate-500">{partialLabel ? `${partialLabel}. Canviar-ho` : 'Tota la classe. Per a una recuperació o una prova adaptada, tria només alguns alumnes'}</div>
                  </div>
                </button>
              )}

              {onCopyToClasses && (
                <button
                  type="button"
                  onClick={() => { onClose(); onCopyToClasses(activity); }}
                  className="w-full flex items-center p-4 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50 hover:shadow-2xs rounded-xl transition cursor-pointer space-x-3 text-left group"
                >
                  <div className="p-2 bg-emerald-100 text-emerald-700 rounded-lg group-hover:bg-white transition">
                    <Clipboard className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-800">Copiar a altres classes</div>
                    <div className="text-xs text-slate-500">La mateixa activitat, sense notes, a un o més grups</div>
                  </div>
                </button>
              )}

              {/* Moure la columna (alternativa a arrossegar: mòbil i teclat) */}
              {onMoveColumn && columnIndex >= 0 && columnCount > 1 && (
                <div className="pt-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">Moure la columna</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={columnIndex <= 0}
                      onClick={() => onMoveColumn(-1)}
                      className="flex-1 flex items-center justify-center gap-1 py-2.5 bg-white border border-slate-200 hover:border-sky-300 hover:bg-sky-50 rounded-xl text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft size={14} /> A l'esquerra
                    </button>
                    <button
                      type="button"
                      disabled={columnIndex >= columnCount - 1}
                      onClick={() => onMoveColumn(1)}
                      className="flex-1 flex items-center justify-center gap-1 py-2.5 bg-white border border-slate-200 hover:border-sky-300 hover:bg-sky-50 rounded-xl text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      A la dreta <ChevronRight size={14} />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5">A l'ordinador també pots arrossegar la capçalera de la columna.</p>
                  {hasManualOrder && onResetOrder && (
                    <button
                      type="button"
                      onClick={onResetOrder}
                      className="mt-1 text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
                    >
                      Tornar a l'ordre per data
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleBulkSubmit} className="space-y-4">
              <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200/60 mb-4">
                <p className="text-xs text-amber-900 font-medium leading-relaxed">
                  {overrideExisting
                    ? `S'aplicarà als ${studentCount} alumnes${gradedCount === 1 ? ' i se substituirà la nota que ja hi ha' : gradedCount > 1 ? ` i se substituiran les ${gradedCount} notes que ja hi ha` : ''}. Es pot desfer.`
                    : `S'aplicarà ${emptyCount === 1 ? "a l'alumne que no té nota" : `als ${emptyCount} alumnes que no tenen nota`}${gradedCount === 1 ? "; el que ja en té no es tocarà" : gradedCount > 1 ? `; els ${gradedCount} que ja en tenen no es tocaran` : ''}. Es pot desfer.`}
                </p>
              </div>

              {isNumeric && (
                <div>
                  <label htmlFor="bulk-grade-value" className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center space-x-1.5">
                    <Hash className="w-3.5 h-3.5 text-blue-600" />
                    <span>Nota a aplicar (sobre {numberText(maxScore)}; també NP o EX):</span>
                  </label>
                  <input
                    id="bulk-grade-value"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    autoFocus
                    value={numericValue}
                    onChange={(e) => { setNumericValue(e.target.value); setNumericError(null); }}
                    aria-invalid={numericError ? true : undefined}
                    className={`w-full px-3 py-2 border rounded-xl text-sm font-bold focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition ${numericError ? 'border-rose-500 bg-rose-50' : 'border-slate-300'}`}
                    placeholder="Ex: 8,5"
                  />
                  {numericError && <p role="alert" className="mt-1 text-xs text-rose-700">{numericError}</p>}
                </div>
              )}

              {isQualitative && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center space-x-1.5">
                    <Tag className="w-3.5 h-3.5 text-sky-600" />
                    <span>Nivell a aplicar:</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {qualitativeLevels.map((lvl: QualitativeLevelOption) => (
                      <button
                        key={lvl.code}
                        type="button"
                        onClick={() => setSelectedQualitative(lvl.code)}
                        className={`p-2 rounded-xl border text-center transition cursor-pointer active:scale-95 ${
                          selectedQualitative === lvl.code
                            ? `${lvl.color} ring-2 ring-sky-500/40 font-bold`
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <div className="text-xs font-bold">{lvl.shortLabel}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2">
                <label className="flex items-start space-x-2.5 cursor-pointer p-2 rounded-lg hover:bg-slate-50 transition border border-transparent hover:border-slate-200">
                  <input
                    type="checkbox"
                    checked={overrideExisting}
                    onChange={(e) => setOverrideExisting(e.target.checked)}
                    className="w-4 h-4 mt-0.5 text-amber-600 rounded border-slate-300 focus:ring-amber-500"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-700">
                      Sobreescriure notes existents
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Si ho marques, totes les notes d'aquesta activitat seran la mateixa (es pot desfer). Si no, només s'ompliran les cel·les buides.
                    </div>
                  </div>
                </label>
              </div>

              <div className="flex items-center space-x-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMode('MENU')}
                  className="flex-1 py-2.5 text-slate-600 bg-slate-100 hover:bg-slate-200 font-semibold rounded-xl text-xs transition cursor-pointer"
                >
                  Enrere
                </button>
                <button
                  type="submit"
                  disabled={(isNumeric && !numericValue) || (isQualitative && !selectedQualitative)}
                  className="flex-2 flex justify-center items-center space-x-1.5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-xs shadow-xs disabled:opacity-50 transition cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Aplicar a tots</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </ModalOverlay>
  );
};
