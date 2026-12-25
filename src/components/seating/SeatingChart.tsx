/**
 * src/components/seating/SeatingChart.tsx
 * Interactive Classroom Seating Chart Canvas with Custom Templates and In-Place Grading
 */

import React, { useMemo, useState } from 'react';
import { requestConfirm } from '../common/ConfirmDialog';
import {
  Student,
  Activity,
  Group,
  GradeValue,
  ClassroomTemplate,
  SeatingChartConfig,
  getActivityLevels,
} from '../../types/models';
import { DeskCard } from './DeskCard';
import { CustomTemplateModal } from './CustomTemplateModal';
import { ClassroomDecorModal } from './ClassroomDecorModal';
import { DEFAULT_SEATING, getAllClassroomTemplates } from '../../services/seating/seating-templates';
import { StudentAvatar } from '../common/StudentAvatar';
import { Settings, Edit, EyeOff, Eye, Shuffle, ArrowDownAZ, Eraser } from '../icons/Icons';
import { useToast } from '../common/Toast';
import { reseatOnTemplateChange } from '../../services/seating/team-placement';
import { liveAssignments, reseatAll, seatInOrder, shuffled } from '../../services/seating/seat-students';
import { numberText } from '../../services/calculations/parse-number';

import { useStudentNaming } from '../common/StudentNaming';
interface SeatingChartProps {
  group: Group;
  students: Student[];
  activities: Activity[];
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined;
  onSaveGrade: (studentId: string, activityId: string, val: GradeValue | null) => Promise<void>;
  onOpenRubric: (student: Student, activity: Activity) => void;
  savingKeys: Set<string>;
  calculateStudentFinalScore: (studentId: string) => { score: number; levelCode: string; color: string } | null;
  /** Canvia el plànol a partir de com és ara a la base de dades (el co-tutor el pot haver tocat). */
  onChangeSeating: (change: (current: SeatingChartConfig) => SeatingChartConfig) => Promise<boolean>;
}

export const SeatingChart: React.FC<SeatingChartProps> = ({
  group,
  students,
  activities,
  resolveGradeValue,
  onSaveGrade,
  onOpenRubric,
  savingKeys,
  calculateStudentFinalScore,
  onChangeSeating,
}) => {
  const { display: nameOf, compare: compareStudentNames } = useStudentNaming();
  const { success: toastSuccess } = useToast();

  const [selectedActivityId, setSelectedActivityId] = useState<string>('FINAL');
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [isDecorModalOpen, setIsDecorModalOpen] = useState(false);
  const [privacyMode, setPrivacyMode] = useState(false);
  const [availableTemplates, setAvailableTemplates] = useState<ClassroomTemplate[]>(getAllClassroomTemplates());

  // Student lookups
  const studentMap = useMemo(() => new Map(students.map(s => [s.id, s])), [students]);
  const inClass = useMemo(() => new Set(students.map(s => s.id)), [students]);
  /** El plànol tal com es veu: sense els alumnes que ja no són a la classe (la seva taula és lliure). */
  const withLiveDesks = (config: SeatingChartConfig | undefined): SeatingChartConfig => {
    const base = config ?? DEFAULT_SEATING;
    return { ...base, activeDesks: base.activeDesks ?? [], assignments: liveAssignments(base.assignments ?? {}, inClass) };
  };
  const seatingConfig = withLiveDesks(group.seatingChart);

  // (les notes combinades es calculen soles i la llista d'assistència no és cap nota)
  const gradable = activities.filter(a => a.evaluationType !== 'CALCULATED' && a.evaluationType !== 'ATTENDANCE');
  const selectedActivity = gradable.find(a => a.id === selectedActivityId);
  const levels = getActivityLevels(selectedActivity, group);

  const assignedStudentIds = new Set<string>(Object.values(seatingConfig.assignments));
  const unassignedStudents = students.filter(s => !assignedStudentIds.has(s.id));

  /** Desa un canvi al plànol; amb `undo`, es pot desfer (tornar a seure tothom on era). */
  const changeSeating = async (change: (current: SeatingChartConfig) => SeatingChartConfig, undo?: { title: string; description?: string }) => {
    const before = seatingConfig;
    const saved = await onChangeSeating(current => change(withLiveDesks(current)));
    if (!saved || !undo) return;
    toastSuccess(undo.title, undo.description, {
      label: 'Desfer',
      onClick: () => {
        void onChangeSeating(current => ({
          ...withLiveDesks(current),
          rows: before.rows, cols: before.cols, activeDesks: before.activeDesks,
          assignments: before.assignments, templateId: before.templateId, templateName: before.templateName,
        }));
      },
    });
  };
  const seatAll = (seated: { assignments: Record<string, string>; unseated: string[] }, title: string) =>
    changeSeating(
      current => ({ ...current, assignments: seated.assignments }),
      { title, description: seated.unseated.length > 0 ? leftOut(seated.unseated.length) : undefined }
    );
  const leftOut = (n: number) => `${n === 1 ? '1 alumne no té taula i queda' : `${n} alumnes no tenen taula i queden`} a la safata de pendents.`;

  // 1. Assign student to desk (via select). Si ja seia en un altre lloc, s'aixeca d'allà.
  const handleAssignStudent = (deskKey: string, studentId: string) => {
    void changeSeating(current => ({
      ...current,
      assignments: { ...Object.fromEntries(Object.entries(current.assignments).filter(([, id]) => id !== studentId)), [deskKey]: studentId },
    }));
  };

  // 1.b Drag & Drop student: si la taula és ocupada, es canvien els llocs
  const handleDropStudent = (sourceStudentId: string, targetDeskKey: string) => {
    if (!inClass.has(sourceStudentId) || seatingConfig.assignments[targetDeskKey] === sourceStudentId) return;
    void changeSeating(current => {
      const assignments = { ...current.assignments };
      const from = Object.keys(assignments).find(key => assignments[key] === sourceStudentId);
      const displaced = assignments[targetDeskKey];
      if (from) { if (displaced) assignments[from] = displaced; else delete assignments[from]; }
      assignments[targetDeskKey] = sourceStudentId;
      return { ...current, assignments };
    }, { title: 'Alumnes moguts', description: 'S\'han actualitzat les posicions a l\'aula.' });
  };

  // 2. Unassign desk
  const handleUnassignStudent = (deskKey: string) => {
    void changeSeating(current => {
      const { [deskKey]: _gone, ...assignments } = current.assignments;
      return { ...current, assignments };
    }, { title: 'Taula alliberada', description: 'L\'alumne ha tornat a la safata de pendents.' });
  };

  // 3. Clear all desks
  const handleClearAllDesks = async () => {
    const ok = await requestConfirm({ title: 'Buidar totes les taules?', message: 'Tots els alumnes passaran a la safata de pendents.', confirmLabel: 'Buidar', danger: true });
    if (ok) void changeSeating(current => ({ ...current, assignments: {} }), { title: 'Taules buides' });
  };

  // 4. Tothom de lloc, a l'atzar o per ordre. (Abans només s'asseien els pendents: amb tota la
  //    classe asseguda, «Barrejar» demanava confirmació i no feia res.)
  const handleShuffleRandom = async () => {
    if (!(await requestConfirm({ title: 'Canviar tothom de lloc a l\'atzar?', message: 'Després ho podràs desfer.', confirmLabel: 'Barrejar' }))) return;
    void seatAll(reseatAll(seatingConfig.activeDesks, seatingConfig.assignments, shuffled(students.map(s => s.id))), 'Classe barrejada');
  };
  const handleFillAlphabetical = async () => {
    if (!(await requestConfirm({ title: 'Asseure tothom per ordre alfabètic?', message: 'De davant cap enrere. Després ho podràs desfer.', confirmLabel: 'Ordenar' }))) return;
    void seatAll(seatInOrder(seatingConfig.activeDesks, {}, [...students].sort(compareStudentNames).map(s => s.id)), 'Classe ordenada');
  };
  // 5. Només els pendents, a les taules lliures
  const seatPending = (order: Student[]) =>
    void seatAll(seatInOrder(seatingConfig.activeDesks, seatingConfig.assignments, order.map(s => s.id)), order.length === 1 ? '1 alumne assegut' : 'Alumnes pendents asseguts');

  // 6. Apply a template
  const handleApplyTemplate = (tmpl: ClassroomTemplate) => {
    setAvailableTemplates(getAllClassroomTemplates());
    // Abans, qui seia en una taula que la plantilla nova no tenia desapareixia
    // del plànol sense avisar. Ara es reubica a les primeres taules lliures.
    const { assignments, unseated } = reseatOnTemplateChange(tmpl.activeDesks, seatingConfig.assignments);
    void changeSeating(current => ({
      ...current,
      rows: tmpl.rows,
      cols: tmpl.cols,
      activeDesks: tmpl.activeDesks,
      assignments,
      templateId: tmpl.id,
      templateName: tmpl.name,
    }), { title: 'Disposició canviada', description: unseated.length > 0 ? leftOut(unseated.length) : undefined });
  };
  const knownTemplate = availableTemplates.some(t => t.id === seatingConfig.templateId);

  return (
    <div className="flex flex-col space-y-4 pb-20 font-sans text-slate-800">
      {/* Top Controls & Toolbar */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-xs border border-slate-200/80 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        {/* Left: Template Selector & Layout Builder */}
        <div className="flex items-center space-x-2 flex-wrap gap-y-2">
          <div className="flex items-center space-x-1.5">
            <span className="text-xs font-bold text-slate-600">Plantilla:</span>
            <select
              aria-label="Plantilla de l'aula"
              value={knownTemplate ? seatingConfig.templateId : ''}
              onChange={e => {
                const tmpl = availableTemplates.find(t => t.id === e.target.value);
                if (tmpl) handleApplyTemplate(tmpl);
              }}
              className="text-xs font-bold bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl px-3 py-2 outline-none cursor-pointer max-w-[220px] truncate"
            >
              {/* (una disposició feta a mida: abans hi sortia el nom de la primera plantilla) */}
              {!knownTemplate && <option value="" disabled>{seatingConfig.templateName || 'Disposició feta a mida'}</option>}
              {availableTemplates.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setIsTemplateModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 rounded-xl text-xs font-bold transition cursor-pointer shadow-2xs"
            title="Dissenya una disposició d'aula nova o edita la forma actual"
          >
            <Settings className="w-3.5 h-3.5 text-sky-600" />
            <span className="hidden sm:inline">Forma Aula</span>
            <span className="sm:hidden">Taules</span>
          </button>
          
          <button
            type="button"
            onClick={() => setIsDecorModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 rounded-xl text-xs font-bold transition cursor-pointer shadow-2xs"
            title="Personalitza on són les portes i finestres de l'aula"
          >
            <Edit className="w-3.5 h-3.5 text-sky-700" />
            <span className="hidden sm:inline">Decoració</span>
            <span className="sm:hidden">Decor.</span>
          </button>

          <button
            type="button"
            onClick={() => setPrivacyMode(!privacyMode)}
            className={`flex items-center space-x-1.5 px-3 py-2 border rounded-xl text-xs font-bold transition cursor-pointer shadow-2xs ${
              privacyMode 
                ? 'bg-sky-50 hover:bg-sky-100 text-sky-900 border-sky-200' 
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
            title="Mode Privacitat / Passar llista (Amaga les notes i fa més grans les fotos)"
          >
            {privacyMode ? (
              <EyeOff className="w-3.5 h-3.5 text-sky-600" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span className="hidden sm:inline">Privacitat</span>
            <span className="sm:hidden">{privacyMode ? 'Amagat' : 'Notes'}</span>
          </button>
        </div>

        {/* Center: Live Evaluation Activity Selector */}
        <div className="flex items-center space-x-2">
          <span className="text-xs font-bold text-slate-600">Avaluar a l'aula:</span>
          <select
            aria-label="Activitat que s'avalua"
            value={selectedActivity ? selectedActivityId : 'FINAL'}
            onChange={e => setSelectedActivityId(e.target.value)}
            className="text-xs font-bold bg-sky-50 hover:bg-sky-100/80 text-sky-950 border border-sky-200 rounded-xl px-3 py-2 outline-none cursor-pointer max-w-[240px] truncate shadow-2xs focus:ring-2 focus:ring-sky-500/20"
          >
            <option value="FINAL">Nota final ponderada</option>
            {gradable.map(a => (
              <option key={a.id} value={a.id}>
                {a.title} ({a.term} · x{numberText(a.weight ?? 1)})
              </option>
            ))}
          </select>
        </div>

        {/* Right: Quick Action Buttons (Atzar, Alfabètic, Buidar) */}
        <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
          <button
            type="button"
            onClick={handleShuffleRandom}
            className="flex items-center space-x-1 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition cursor-pointer active:scale-95 shadow-2xs"
            title="Canviar de llocs la classe a l'atzar"
          >
            <Shuffle className="w-3.5 h-3.5" /><span>Barrejar</span>
          </button>

          <button
            type="button"
            onClick={handleFillAlphabetical}
            className="flex items-center space-x-1 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition cursor-pointer active:scale-95 shadow-2xs"
            title="Col·locar els alumnes per ordre alfabètic de davant cap enrere"
          >
            <ArrowDownAZ className="w-3.5 h-3.5" /><span>Alfabètic</span>
          </button>

          <button
            type="button"
            onClick={handleClearAllDesks}
            className="px-3 py-2 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 rounded-xl text-xs font-bold transition cursor-pointer shadow-2xs"
            title="Buidar totes les taules"
          >
            <Eraser className="w-3.5 h-3.5" /><span>Buidar</span>
          </button>
        </div>
      </div>

      {/* Classroom Canvas Card */}
      <div className="relative bg-slate-50/80 rounded-2xl p-6 sm:p-10 shadow-inner border-4 border-slate-200 flex flex-col space-y-10 overflow-hidden min-h-[600px]">
        {/* Background Floor Grid */}
        <div className="absolute inset-0 opacity-[0.04] pointer-events-none" style={{ backgroundImage: 'linear-gradient(#64748b 1.5px, transparent 1.5px), linear-gradient(90deg, #64748b 1.5px, transparent 1.5px)', backgroundSize: '40px 40px' }}></div>
        
        {/* Windows Rendering */}
        {(() => {
          const w = seatingConfig.decorations?.windowPosition || 'left';
          if (w === 'left') {
            return (
              <>
                <div className="absolute top-20 left-0 w-2.5 h-32 bg-sky-200/60 rounded-r-xl border-y-2 border-r-2 border-sky-300 shadow-[inset_2px_0_8px_rgba(255,255,255,0.8)]" title="Finestra"></div>
                <div className="absolute bottom-20 left-0 w-2.5 h-32 bg-sky-200/60 rounded-r-xl border-y-2 border-r-2 border-sky-300 shadow-[inset_2px_0_8px_rgba(255,255,255,0.8)]" title="Finestra"></div>
              </>
            );
          }
          if (w === 'right') {
            return (
              <>
                <div className="absolute top-20 right-0 w-2.5 h-32 bg-sky-200/60 rounded-l-xl border-y-2 border-l-2 border-sky-300 shadow-[inset_-2px_0_8px_rgba(255,255,255,0.8)]" title="Finestra"></div>
                <div className="absolute bottom-20 right-0 w-2.5 h-32 bg-sky-200/60 rounded-l-xl border-y-2 border-l-2 border-sky-300 shadow-[inset_-2px_0_8px_rgba(255,255,255,0.8)]" title="Finestra"></div>
              </>
            );
          }
          if (w === 'top') {
            return (
              <>
                <div className="absolute top-0 left-20 w-32 h-2.5 bg-sky-200/60 rounded-b-xl border-x-2 border-b-2 border-sky-300 shadow-[inset_0_2px_8px_rgba(255,255,255,0.8)]" title="Finestra"></div>
                <div className="absolute top-0 right-20 w-32 h-2.5 bg-sky-200/60 rounded-b-xl border-x-2 border-b-2 border-sky-300 shadow-[inset_0_2px_8px_rgba(255,255,255,0.8)]" title="Finestra"></div>
              </>
            );
          }
          if (w === 'bottom') {
            return (
              <>
                <div className="absolute bottom-0 left-20 w-32 h-2.5 bg-sky-200/60 rounded-t-xl border-x-2 border-t-2 border-sky-300 shadow-[inset_0_-2px_8px_rgba(255,255,255,0.8)]" title="Finestra"></div>
                <div className="absolute bottom-0 right-20 w-32 h-2.5 bg-sky-200/60 rounded-t-xl border-x-2 border-t-2 border-sky-300 shadow-[inset_0_-2px_8px_rgba(255,255,255,0.8)]" title="Finestra"></div>
              </>
            );
          }
          return null;
        })()}

        {/* Door Rendering */}
        {(() => {
          const d = seatingConfig.decorations?.doorPosition || 'right-bottom';
          let cls = "absolute bg-amber-700/80 shadow-md border-amber-900";
          if (d === 'left-top') cls += " top-16 left-0 w-2.5 h-24 rounded-r-xl border-y-2 border-r-2";
          else if (d === 'left-bottom') cls += " bottom-16 left-0 w-2.5 h-24 rounded-r-xl border-y-2 border-r-2";
          else if (d === 'right-top') cls += " top-16 right-0 w-2.5 h-24 rounded-l-xl border-y-2 border-l-2";
          else if (d === 'right-bottom') cls += " bottom-16 right-0 w-2.5 h-24 rounded-l-xl border-y-2 border-l-2";
          else if (d === 'top-left') cls += " top-0 left-16 h-2.5 w-24 rounded-b-xl border-x-2 border-b-2";
          else if (d === 'top-right') cls += " top-0 right-16 h-2.5 w-24 rounded-b-xl border-x-2 border-b-2";
          else if (d === 'bottom-left') cls += " bottom-0 left-16 h-2.5 w-24 rounded-t-xl border-x-2 border-t-2";
          else if (d === 'bottom-right') cls += " bottom-0 right-16 h-2.5 w-24 rounded-t-xl border-x-2 border-t-2";
          else return null;

          return <div className={cls} title="Porta"></div>;
        })()}

        {/* Central Layout for Classroom Elements */}
        {(() => {
          const boardPos = seatingConfig.decorations?.boardPosition || 'top';
          const deskPos = seatingConfig.decorations?.teacherDeskPosition || 'top';

          const renderBoard = (isVert: boolean) => (
            // Pissarra sòbria (abans de fusta, amb llums verds intermitents: semblava una joguina)
            <div className={`${isVert ? 'h-full min-h-[250px] w-10 py-6 px-1' : 'w-full min-w-[250px] max-w-lg py-2.5 px-6'} bg-slate-800 text-slate-100 rounded-md text-center flex items-center justify-center select-none relative shrink-0`}>
              <span className={`font-medium text-slate-200 ${isVert ? 'text-xs [writing-mode:vertical-rl] rotate-180' : 'text-xs'}`}>
                Pissarra
              </span>
            </div>
          );

          const renderDesk = (isVert: boolean) => (
            <div className={`${isVert ? 'h-40 w-14' : 'w-40 h-14'} bg-amber-50 border-2 border-amber-200/80 rounded-xl shadow-md relative flex items-center justify-center select-none shrink-0`}>
              {/* Teacher's Laptop */}
              <div className={`absolute bg-slate-300 rounded-[2px] border border-slate-400 flex items-center justify-center ${isVert ? (deskPos === 'left' ? 'left-2 top-4 w-5 h-8 pr-0.5' : 'right-2 top-4 w-5 h-8 pl-0.5') : 'top-2 left-4 w-8 h-5 items-end pb-0.5'}`}>
                <div className={`bg-slate-400 rounded-full ${isVert ? 'w-0.5 h-1.5' : 'w-1.5 h-0.5'}`}></div>
              </div>
              <span className={`text-[8px] font-bold text-amber-800/40 uppercase tracking-wider text-center ${isVert ? '[writing-mode:vertical-rl] rotate-180' : 'mt-1'}`}>
                Prof.
              </span>
            </div>
          );

          return (
            <div className="absolute inset-0 z-10 pointer-events-none">
              
              {/* TOP ZONE */}
              <div className="absolute top-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-4 pointer-events-auto">
                {boardPos === 'top' && renderBoard(false)}
                {deskPos === 'top' && renderDesk(false)}
              </div>

              {/* BOTTOM ZONE */}
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col-reverse items-center gap-4 pointer-events-auto">
                {boardPos === 'bottom' && renderBoard(false)}
                {deskPos === 'bottom' && renderDesk(false)}
              </div>

              {/* LEFT ZONE */}
              <div className="absolute left-6 top-1/2 -translate-y-1/2 flex flex-row items-center gap-4 pointer-events-auto">
                {boardPos === 'left' && renderBoard(true)}
                {deskPos === 'left' && renderDesk(true)}
              </div>

              {/* RIGHT ZONE */}
              <div className="absolute right-6 top-1/2 -translate-y-1/2 flex flex-row-reverse items-center gap-4 pointer-events-auto">
                {boardPos === 'right' && renderBoard(true)}
                {deskPos === 'right' && renderDesk(true)}
              </div>

            </div>
          );
        })()}

        {/* Desks Matrix Canvas */}
        {/* El marge de cada costat depèn del que hi ha: pissarra (~56 px), taula del
            docent (56 px) o res. Amb un marge fix, la primera fila de taules quedava
            a sobre de la taula del docent. Mides: offset 24 + elements + 16 entre ells + 20 d'aire. */}
        <div
          className="relative z-10 w-full h-full overflow-auto pointer-events-auto"
          style={(() => {
            const boardPos = seatingConfig.decorations?.boardPosition || 'top';
            const deskPos = seatingConfig.decorations?.teacherDeskPosition || 'top';
            const zonePad = (zone: string, board: number, desk: number, empty: number) => {
              const items = [boardPos === zone ? board : 0, deskPos === zone ? desk : 0].filter(Boolean);
              if (items.length === 0) return empty;
              return 24 + items.reduce((a, b) => a + b, 0) + 16 * (items.length - 1) + 20;
            };
            return {
              paddingTop: zonePad('top', 56, 56, 40),
              paddingBottom: zonePad('bottom', 56, 56, 40),
              paddingLeft: zonePad('left', 60, 56, 48),
              paddingRight: zonePad('right', 60, 56, 48),
            };
          })()}
        >
          <div
            className="grid gap-3 min-w-max m-auto"
            style={{
              gridTemplateColumns: `repeat(${seatingConfig.cols}, 130px)`,
            }}
          >
            {Array.from({ length: seatingConfig.rows }).map((_, r) =>
              Array.from({ length: seatingConfig.cols }).map((_, c) => {
                const deskKey = `${r}_${c}`;
                const isActive = seatingConfig.activeDesks.includes(deskKey);
                const assignedStudentId = seatingConfig.assignments[deskKey];
                const student = assignedStudentId ? studentMap.get(assignedStudentId) : undefined;
                const gradeVal = student && selectedActivity ? resolveGradeValue(student.id, selectedActivity.id) : null;
                const finalGrade = student ? calculateStudentFinalScore(student.id) : null;
                const isSaving = student && selectedActivity ? savingKeys.has(`${student.id}_${selectedActivity.id}`) : false;

                return (
                  <div 
                    key={deskKey} 
                    className={`relative ${privacyMode ? 'privacy-desk' : ''} ${isActive ? 'drop-target rounded-2xl transition-all duration-200' : ''}`}
                    draggable={!!student}
                    onDragStart={(e) => {
                      if (student) {
                        e.dataTransfer.setData('text/plain', student.id);
                        e.dataTransfer.effectAllowed = 'move';
                      } else {
                        e.preventDefault();
                      }
                    }}
                    onDragOver={(e) => {
                      if (isActive) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        e.currentTarget.classList.add('ring-4', 'ring-sky-400', 'ring-offset-2', 'scale-105', 'z-20');
                      }
                    }}
                    onDragLeave={(e) => {
                      if (isActive) {
                        e.currentTarget.classList.remove('ring-4', 'ring-sky-400', 'ring-offset-2', 'scale-105', 'z-20');
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (isActive) {
                        e.currentTarget.classList.remove('ring-4', 'ring-sky-400', 'ring-offset-2', 'scale-105', 'z-20');
                        const sourceStudentId = e.dataTransfer.getData('text/plain');
                        if (sourceStudentId) {
                          handleDropStudent(sourceStudentId, deskKey);
                        }
                      }
                    }}
                  >
                    <DeskCard
                      deskKey={deskKey}
                      row={r}
                      col={c}
                      isActive={isActive}
                      student={student}
                      unassignedStudents={unassignedStudents}
                      selectedActivity={privacyMode ? undefined : selectedActivity}
                      levels={levels}
                      gradeValue={privacyMode ? null : gradeVal}
                      finalScore={privacyMode ? null : finalGrade}
                      onAssignStudent={handleAssignStudent}
                      onUnassignStudent={handleUnassignStudent}
                      onSaveGrade={onSaveGrade}
                      onOpenRubric={onOpenRubric}
                      isSaving={isSaving}
                    />
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Tray of Unassigned Students (if any) */}
      <div 
        className={`transition-all duration-300 ${unassignedStudents.length > 0 ? 'bg-white rounded-2xl p-4 shadow-xs border border-amber-200/80 bg-gradient-to-r from-amber-50/50 to-white opacity-100' : 'h-0 opacity-0 overflow-hidden'}`}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }}
        onDrop={(e) => {
          e.preventDefault();
          const sourceStudentId = e.dataTransfer.getData('text/plain');
          if (sourceStudentId) {
            const sourceDeskKey = Object.keys(seatingConfig.assignments).find(
              key => seatingConfig.assignments[key] === sourceStudentId
            );
            if (sourceDeskKey) {
              handleUnassignStudent(sourceDeskKey);
            }
          }
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-2.5 gap-2">
          <div className="flex items-center space-x-2">
            <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 font-bold rounded-lg text-xs">
              {unassignedStudents.length}
            </span>
            <span className="font-bold text-xs text-slate-800">
              Alumnes pendents d'ubicar a una taula:
            </span>
          </div>
          
          <div className="flex items-center space-x-2">
            <span className="text-xs text-slate-500 hidden md:inline-block mr-2">
              Toca o arrossega per assignar
            </span>
            <button
              type="button"
              onClick={() => seatPending(shuffled(unassignedStudents))}
              title="Asseure els pendents a l'atzar, a les taules lliures"
              className="flex items-center space-x-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition"
            >
              <Shuffle className="w-3 h-3" /><span>Atzar</span>
            </button>
            <button
              type="button"
              onClick={() => seatPending([...unassignedStudents].sort(compareStudentNames))}
              title="Asseure els pendents per ordre alfabètic, a les taules lliures"
              className="flex items-center space-x-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition"
            >
              <ArrowDownAZ className="w-3 h-3" /><span>A-Z</span>
            </button>
            <button
              type="button"
              onClick={handleClearAllDesks}
              className="flex items-center space-x-1 px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-bold transition ml-2"
            >
              <span>Buidar l'aula</span>
            </button>
          </div>
        </div>

        <div className="flex items-center space-x-2 overflow-x-auto pb-2 pt-1" tabIndex={0} role="group" aria-label="Alumnes sense seient">
          {unassignedStudents.map(s => (
            <div
              key={s.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', s.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              className="shrink-0 flex items-center space-x-2 px-3 py-1.5 bg-white rounded-xl border border-slate-200 shadow-sm text-xs font-semibold cursor-grab active:cursor-grabbing hover:bg-sky-50 hover:border-sky-200 transition transform hover:-translate-y-0.5"
            >
              <StudentAvatar student={s} size="sm" />
              <span className="truncate text-slate-800">{nameOf(s)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Modal to build custom layout & templates */}
      {isTemplateModalOpen && (
        <CustomTemplateModal
          onClose={() => setIsTemplateModalOpen(false)}
          onApplyTemplate={handleApplyTemplate}
          initialRows={seatingConfig.rows}
          initialCols={seatingConfig.cols}
          initialActiveDesks={seatingConfig.activeDesks}
        />
      )}

      {/* Modal for Classroom Decor / Orientation */}
      {isDecorModalOpen && (
        <ClassroomDecorModal
          onClose={() => setIsDecorModalOpen(false)}
          decorations={seatingConfig.decorations}
          onSave={decorations => { void changeSeating(current => ({ ...current, decorations })); }}
        />
      )}
    </div>
  );
};
