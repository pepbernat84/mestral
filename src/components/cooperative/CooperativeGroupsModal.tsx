/**
 * src/components/cooperative/CooperativeGroupsModal.tsx
 * Full interactive panel for Cooperative Learning Teams in Mestral.
 * Includes intelligent grouping (Kagan balanced, random, homogeneous),
 * cooperative role assignments, in-place group evaluation, and classroom projector mode.
 */

import React, { useState } from 'react';
import { requestConfirm, showNotice } from '../common/ConfirmDialog';
import { ModalOverlay } from '../common/ModalOverlay';
import {
  Group,
  Student,
  Activity,
  GradeValue,
  CooperativeGroupSet,
  CooperativeTeam,
  CooperativeRole,
} from '../../types/models';
import {
  generateCooperativeTeams,
  assignRolesToTeams,
  GroupDivisionMode,
  GroupingStrategy,
} from '../../services/cooperative/cooperative-generator';
import { CooperativeTeamCard } from './CooperativeTeamCard';
import { StudentAvatar } from '../common/StudentAvatar';
import {
  Users,
  Plus,
  Trash2,
  X,
  FileText,
  Monitor,
  Armchair,
  AlertTriangle,
} from '../icons/Icons';
import { normalizeGradeScore } from '../../services/calculations/grade-normalization';

import { useStudentNaming } from '../common/StudentNaming';
interface CooperativeGroupsModalProps {
  isOpen: boolean;
  onClose: () => void;
  group: Group;
  students: Student[];
  activities: Activity[];
  resolveGradeValue?: (studentId: string, activityId: string) => GradeValue | null | undefined;
  calculateStudentFinalScore?: (studentId: string) => { score: number; levelCode: string; color: string } | null;
  onSaveGrade: (studentId: string, activityId: string, val: GradeValue | null) => Promise<void>;
  onUpdateGroupCooperativeSets: (sets: CooperativeGroupSet[]) => void;
  onApplyToSeatingChart?: (teams: CooperativeTeam[]) => void;
}

export const CooperativeGroupsModal: React.FC<CooperativeGroupsModalProps> = ({
  isOpen,
  onClose,
  group,
  students,
  activities,
  resolveGradeValue,
  calculateStudentFinalScore,
  onSaveGrade,
  onUpdateGroupCooperativeSets,
  onApplyToSeatingChart,
}) => {
  const { display: nameOf } = useStudentNaming();
  // Sets management (Local state for instant UI updates + background persistence)
  const [cooperativeSets, setCooperativeSets] = useState<CooperativeGroupSet[]>(() => {
    if (group.cooperativeSets && group.cooperativeSets.length > 0) {
      return group.cooperativeSets;
    }
    // Default initial set
    return [
      {
        id: `set_default_${group.id}`,
        groupId: group.id,
        title: 'Equips Cooperatius de Classe',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        teams: [],
      },
    ];
  });

  const [activeSetId, setActiveSetId] = useState<string>(() => cooperativeSets[0]?.id || '');
  const activeSet = cooperativeSets.find(s => s.id === activeSetId) || cooperativeSets[0];

  // Generator form controls
  const [divisionMode, setDivisionMode] = useState<GroupDivisionMode>('BY_TEAM_SIZE');
  const [targetValue, setTargetValue] = useState<number>(4); // default 4 students per team
  const [strategy, setStrategy] = useState<GroupingStrategy>('BALANCED_KAGAN');
  const [selectedActivityId, setSelectedActivityId] = useState<string>('');
  const [isPresentationMode, setIsPresentationMode] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [isNewSetModalOpen, setIsNewSetModalOpen] = useState(false);
  const [newSetTitle, setNewSetTitle] = useState('');

  if (!isOpen) return null;

  const selectedActivity = activities.find(a => a.id === selectedActivityId);

  // Student map
  const studentsMap = new Map<string, Student>();
  students.forEach(s => studentsMap.set(s.id, s));

  // Find unassigned students
  const assignedStudentIds = new Set<string>();
  activeSet.teams.forEach(t => {
    t.members.forEach(m => assignedStudentIds.add(m.studentId));
  });
  const unassignedStudents = students.filter(s => !assignedStudentIds.has(s.id));

  // Update current set in parent and local state
  const updateActiveSet = (updatedSet: CooperativeGroupSet) => {
    const updatedSets = cooperativeSets.map(s => (s.id === updatedSet.id ? updatedSet : s));
    setCooperativeSets(updatedSets);
    onUpdateGroupCooperativeSets(updatedSets);
  };

  // 1. Generate Teams
  const handleGenerate = () => {
    // Build student score map for balanced/homogeneous strategies
    const scoreMap: Record<string, number | null> = {};
    students.forEach(s => {
      if (selectedActivity && resolveGradeValue) {
        const gVal = resolveGradeValue(s.id, selectedActivity.id);
        // Abans, la cadena de ternaris acabava amb un 3.5 implícit: qualsevol
        // nivell fora d'AE/AN/AS/NA es comptava com a "No Assolit" en repartir equips.
        scoreMap[s.id] = normalizeGradeScore(gVal, selectedActivity);
      } else if (calculateStudentFinalScore) {
        const finalObj = calculateStudentFinalScore(s.id);
        scoreMap[s.id] = finalObj ? finalObj.score : null;
      } else {
        scoreMap[s.id] = null;
      }
    });

    const generatedTeams = generateCooperativeTeams(
      students,
      strategy,
      divisionMode,
      targetValue,
      scoreMap,
      true // auto-assign roles
    );

    updateActiveSet({
      ...activeSet,
      teams: generatedTeams,
      updatedAt: new Date().toISOString(),
    });
  };

  // 2. Assign Roles to Existing Teams
  const handleAssignRoles = () => {
    const updatedTeams = assignRolesToTeams(activeSet.teams);
    updateActiveSet({
      ...activeSet,
      teams: updatedTeams,
      updatedAt: new Date().toISOString(),
    });
  };

  // 3. Add Empty Team
  const handleAddTeam = () => {
    const newIdx = activeSet.teams.length + 1;
    const newTeam: CooperativeTeam = {
      id: `team_${Date.now()}_${newIdx}`,
      name: `Equip ${newIdx}`,
      color: 'indigo',
      members: [],
    };
    updateActiveSet({
      ...activeSet,
      teams: [...activeSet.teams, newTeam],
      updatedAt: new Date().toISOString(),
    });
  };

  // 4. Update Team
  const handleUpdateTeam = (updated: CooperativeTeam) => {
    const updatedTeams = activeSet.teams.map(t => (t.id === updated.id ? updated : t));
    updateActiveSet({
      ...activeSet,
      teams: updatedTeams,
      updatedAt: new Date().toISOString(),
    });
  };

  // 5. Delete Team
  const handleDeleteTeam = (teamId: string) => {
    const updatedTeams = activeSet.teams.filter(t => t.id !== teamId);
    updateActiveSet({
      ...activeSet,
      teams: updatedTeams,
      updatedAt: new Date().toISOString(),
    });
  };

  // 6. Move Student
  const handleMoveStudent = (studentId: string, fromTeamId: string, toTeamId: string | null) => {
    let targetMember: { studentId: string; role?: CooperativeRole } | null = null;

    // Remove from source
    const updatedTeams = activeSet.teams.map(t => {
      if (t.id === fromTeamId) {
        const member = t.members.find(m => m.studentId === studentId);
        if (member) targetMember = member;
        return {
          ...t,
          members: t.members.filter(m => m.studentId !== studentId),
        };
      }
      return t;
    });

    // Add to destination if not unassigned
    if (toTeamId && targetMember) {
      const finalTeams = updatedTeams.map(t => {
        if (t.id === toTeamId) {
          return {
            ...t,
            members: [...t.members, targetMember!],
          };
        }
        return t;
      });
      updateActiveSet({ ...activeSet, teams: finalTeams, updatedAt: new Date().toISOString() });
    } else {
      updateActiveSet({ ...activeSet, teams: updatedTeams, updatedAt: new Date().toISOString() });
    }
  };

  // 7. Assign Unassigned Student to a Team
  const handleAssignToTeam = (studentId: string, teamId: string) => {
    const updatedTeams = activeSet.teams.map(t => {
      if (t.id === teamId) {
        return {
          ...t,
          members: [...t.members, { studentId }],
        };
      }
      return t;
    });
    updateActiveSet({
      ...activeSet,
      teams: updatedTeams,
      updatedAt: new Date().toISOString(),
    });
  };

  // 8. Change Individual Member Role
  const handleChangeRole = (teamId: string, studentId: string, newRole?: CooperativeRole) => {
    const updatedTeams = activeSet.teams.map(t => {
      if (t.id === teamId) {
        return {
          ...t,
          members: t.members.map(m => (m.studentId === studentId ? { ...m, role: newRole || undefined } : m)),
        };
      }
      return t;
    });
    updateActiveSet({
      ...activeSet,
      teams: updatedTeams,
      updatedAt: new Date().toISOString(),
    });
  };

  // 9. Batch Save Grade for all Team Members
  const handleSaveGroupGrade = async (teamId: string, activityId: string, val: GradeValue | null) => {
    const team = activeSet.teams.find(t => t.id === teamId);
    if (!team || team.members.length === 0) return;

    for (const member of team.members) {
      await onSaveGrade(member.studentId, activityId, val);
    }
  };

  // 10. Copy Teams to Clipboard
  const handleCopyTeams = async () => {
    let text = `${activeSet.title} (${group.name})\n\n`;
    activeSet.teams.forEach(t => {
      text += `${t.name} (${t.members.length} alumnes):\n`;
      t.members.forEach(m => {
        const s = studentsMap.get(m.studentId);
        if (s) {
          const roleLabel = m.role ? ` [${m.role}]` : '';
          text += `  • ${nameOf(s)}${roleLabel}\n`;
        }
      });
      text += '\n';
    });

    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 2500);
    } catch {
      // fallback
    }
  };

  // 11. Create New Set
  const handleCreateNewSet = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSetTitle.trim() || `Projecte Cooperatiu ${cooperativeSets.length + 1}`;
    const newSet: CooperativeGroupSet = {
      id: `set_${Date.now()}`,
      groupId: group.id,
      title: clean,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      teams: [],
    };
    const updatedSets = [...cooperativeSets, newSet];
    setCooperativeSets(updatedSets);
    onUpdateGroupCooperativeSets(updatedSets);
    setActiveSetId(newSet.id);
    setIsNewSetModalOpen(false);
    setNewSetTitle('');
  };

  // 12. Delete Set
  const handleDeleteSet = async (setId: string) => {
    if (cooperativeSets.length <= 1) {
      showNotice({ title: 'Cal mantenir com a mínim un conjunt d\'equips', tone: 'warning' });
      return;
    }
    const ok = await requestConfirm({
      title: 'Esborrar aquest projecte d\'equips?',
      message: 'Els equips i els rols d\'aquest projecte es perdran.',
      confirmLabel: 'Esborrar el projecte',
      danger: true,
    });
    if (ok) {
      const filtered = cooperativeSets.filter(s => s.id !== setId);
      setCooperativeSets(filtered);
      onUpdateGroupCooperativeSets(filtered);
      setActiveSetId(filtered[0].id);
    }
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4 animate-fadeIn font-sans text-slate-800">
      <div
        className={`bg-white rounded-3xl shadow-2xl w-full flex flex-col overflow-hidden border border-slate-200 transition-all ${
          isPresentationMode
            ? 'fixed inset-0 rounded-none max-w-none max-h-none h-screen p-4 sm:p-8 pt-[max(1rem,env(safe-area-inset-top,0px))] bg-slate-900 text-white overflow-y-auto'
            : 'max-w-6xl max-h-[94vh] h-full'
        }`}
      >
        {/* Top Header */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between transition-colors ${
            isPresentationMode ? 'bg-slate-900 border-slate-800 text-white' : 'bg-slate-50 border-slate-100 text-slate-900'
          }`}
        >
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-sky-600 text-white rounded-2xl shadow-xs">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="font-black text-lg tracking-tight">
                  {isPresentationMode ? activeSet.title : 'Grups de Treball Cooperatiu'}
                </h2>
                {!isPresentationMode && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                    {group.name}
                  </span>
                )}
              </div>
              <p className={`text-xs ${isPresentationMode ? 'text-slate-500' : 'text-slate-500'}`}>
                {isPresentationMode
                  ? 'Mode Pissarra Digital per a la classe'
                  : 'Generador pedagògic intel·ligent, rols cooperatius i avaluació d\'equip'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* Projector Mode Button */}
            <button
              type="button"
              data-testid="toggle-projector-btn"
              onClick={() => setIsPresentationMode(!isPresentationMode)}
              className={`flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                isPresentationMode
                  ? 'bg-slate-800 text-white hover:bg-slate-700 border border-slate-700'
                  : 'bg-sky-50 text-sky-900 hover:bg-sky-100 border border-sky-200'
              }`}
              title="Commutar mode de projecció per a la Pissarra Digital"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isPresentationMode ? 'Sortir de Pissarra' : 'Pissarra Digital'}
              </span>
            </button>

            {/* Close Button */}
            <button aria-label="Tancar"
              type="button"
              onClick={onClose}
              className={`p-2 rounded-xl transition cursor-pointer ${
                isPresentationMode
                  ? 'text-slate-500 hover:text-white hover:bg-slate-800'
                  : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'
              }`}
              title="Tancar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Set Selector & Tool Controls (Hidden in Presentation Mode) */}
        {!isPresentationMode && (
          <div className="px-6 py-3.5 bg-white border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
            {/* Left: Set Selector */}
            <div className="flex items-center space-x-2 flex-wrap gap-y-2">
              <span className="font-bold text-slate-600">Projecte / Conjunt:</span>
              <select
                value={activeSetId}
                onChange={e => setActiveSetId(e.target.value)}
                className="font-bold bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 outline-none cursor-pointer max-w-[220px] truncate"
              >
                {cooperativeSets.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.teams.length} equips)
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setIsNewSetModalOpen(true)}
                className="p-1.5 text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition cursor-pointer"
                title="Crear un nou conjunt de grups cooperatius per a un altre projecte"
              >
                <Plus className="w-4 h-4" />
              </button>

              {cooperativeSets.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteSet(activeSet.id)}
                  className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                  title="Eliminar aquest projecte de grups"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Right: Quick Actions (Copy, Apply to Seating) */}
            <div className="flex items-center space-x-2 flex-wrap gap-y-2">
              <button
                type="button"
                onClick={handleCopyTeams}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold transition cursor-pointer"
                title="Copiar llista d'equips al porta-retalls"
              >
                <FileText className="w-3.5 h-3.5 text-slate-600" />
                <span>{copyFeedback ? 'Copiat!' : 'Copiar equips'}</span>
              </button>

              {onApplyToSeatingChart && (
                <button
                  type="button"
                  onClick={() => onApplyToSeatingChart(activeSet.teams)}
                  className="flex items-center space-x-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 rounded-xl font-bold transition cursor-pointer"
                  title="Assignar aquests equips a la disposició física del Plànol de l'Aula"
                >
                  <Armchair className="w-3.5 h-3.5" />
                  <span>Al Plànol d'Aula</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Generator Controls Bar (Hidden in Presentation Mode) */}
        {!isPresentationMode && (
          <div className="px-6 py-3.5 bg-slate-50/80 border-b border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            {/* Generation Parameters */}
            <div className="flex items-center space-x-2.5 flex-wrap gap-y-2">
              {/* Mode & Target */}
              <div className="flex items-center space-x-1.5 bg-white border border-slate-300 rounded-xl p-1 shadow-2xs">
                <select
                  value={divisionMode}
                  onChange={e => setDivisionMode(e.target.value as GroupDivisionMode)}
                  className="bg-transparent font-bold text-slate-700 outline-none px-1.5 py-0.5 cursor-pointer"
                >
                  <option value="BY_TEAM_SIZE">Alumnes per equip:</option>
                  <option value="BY_TEAM_COUNT">Nombre total d'equips:</option>
                </select>
                <input
                  type="number"
                  min="2"
                  max="12"
                  value={targetValue}
                  onChange={e => setTargetValue(Math.max(2, parseInt(e.target.value) || 2))}
                  className="w-12 text-center font-black bg-slate-100 rounded-lg py-1 border border-slate-200 outline-none"
                />
              </div>

              {/* Strategy */}
              <div className="flex items-center space-x-1 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 shadow-2xs">
                <span className="font-bold text-slate-500">Criteri:</span>
                <select
                  value={strategy}
                  onChange={e => setStrategy(e.target.value as GroupingStrategy)}
                  className="bg-transparent font-bold text-slate-800 outline-none cursor-pointer"
                >
                  <option value="BALANCED_KAGAN">Equips mesclats i equilibrats (Kagan)</option>
                  <option value="RANDOM">A l'atzar</option>
                  <option value="HOMOGENEOUS">Homogenis (nivells similars)</option>
                  <option value="ALPHABETICAL">Per ordre alfabètic</option>
                </select>
              </div>

              {/* Generate Button */}
              <button
                type="button"
                data-testid="generate-coop-teams-btn"
                onClick={handleGenerate}
                className="flex items-center space-x-1.5 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-bold shadow-xs transition cursor-pointer active:scale-95"
                title="Generar nous equips segons el criteri seleccionat"
              >
                <span>Generar equips</span>
              </button>

              {/* Assign Roles Button */}
              {activeSet.teams.length > 0 && (
                <button
                  type="button"
                  data-testid="assign-roles-btn"
                  onClick={handleAssignRoles}
                  className="flex items-center space-x-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold transition cursor-pointer"
                  title="Assignar rols cooperatius (Coordinació, Portaveu, etc.) equilibradament"
                >
                  <span>Assignar rols</span>
                </button>
              )}
            </div>

            {/* Live Evaluation Activity Selector */}
            <div className="flex items-center space-x-2">
              <span className="font-bold text-slate-600">Avaluar tasca:</span>
              <select
                data-testid="coop-activity-select"
                value={selectedActivityId}
                onChange={e => setSelectedActivityId(e.target.value)}
                className="font-bold bg-sky-50 hover:bg-sky-100 text-sky-950 border border-sky-200 rounded-xl px-3 py-1.5 outline-none cursor-pointer max-w-[210px] truncate shadow-2xs focus:ring-2 focus:ring-sky-500/20"
              >
                <option value="">-- Sense activitat --</option>
                {activities.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({a.term})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Content Area: Teams Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {activeSet.teams.length === 0 ? (
            <div className="py-20 flex flex-col items-center justify-center text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shadow-xs">
                <Users className="w-8 h-8" />
              </div>
              <div className="space-y-1 max-w-md">
                <h3 className="font-black text-slate-800 text-lg">
                  Encara no s'han creat equips per a aquest projecte
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Tria si vols equips de 3, 4 o 5 alumnes i prem <strong>«Generar equips»</strong>. L'algorisme pedagògic equilibrarà els nivells automàticament o els barrejarà a l'atzar.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerate}
                className="px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer"
              >
                Generar equips ara
              </button>
            </div>
          ) : (
            <>
              {/* Teams Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
                {activeSet.teams.map(team => (
                  <CooperativeTeamCard
                    key={team.id}
                    team={team}
                    allTeams={activeSet.teams}
                    studentsMap={studentsMap}
                    selectedActivity={selectedActivity}
                    resolveGradeValue={resolveGradeValue}
                    onUpdateTeam={handleUpdateTeam}
                    onDeleteTeam={handleDeleteTeam}
                    onMoveStudent={handleMoveStudent}
                    onChangeRole={handleChangeRole}
                    onSaveGroupGrade={handleSaveGroupGrade}
                    isPresentationMode={isPresentationMode}
                  />
                ))}

                {/* Add Team Card (Non presentation mode) */}
                {!isPresentationMode && (
                  <button
                    type="button"
                    onClick={handleAddTeam}
                    className="min-h-[160px] rounded-3xl border-2 border-dashed border-slate-300 hover:border-sky-400 bg-slate-50/50 hover:bg-sky-50/30 transition p-6 flex flex-col items-center justify-center text-center group cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 group-hover:border-sky-300 flex items-center justify-center text-slate-500 group-hover:text-sky-600 mb-2 shadow-2xs transition">
                      <Plus className="w-5 h-5" />
                    </div>
                    <span className="font-bold text-xs text-slate-700 group-hover:text-sky-900">
                      + Afegir Equip Nou
                    </span>
                    <span className="text-[11px] text-slate-500 mt-0.5">
                      Crea un equip buit per afegir-hi alumnes
                    </span>
                  </button>
                )}
              </div>

              {/* Unassigned Students Tray (Only if any student remains unassigned) */}
              {unassignedStudents.length > 0 && !isPresentationMode && (
                <div className="mt-8 p-4 bg-amber-50/70 border border-amber-200 rounded-3xl">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="font-black text-xs text-amber-900 flex items-center space-x-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Alumnes pendents d'assignar ({unassignedStudents.length})</span>
                    </span>
                    <span className="text-[11px] text-amber-800">
                      Tria a quin equip vols incorporar cadascun
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {unassignedStudents.map(student => (
                      <div
                        key={student.id}
                        className="bg-white px-3 py-1.5 rounded-2xl border border-amber-300 shadow-2xs flex items-center space-x-2 text-xs"
                      >
                        <StudentAvatar student={student} size="xs" />
                        <span className="font-bold text-slate-800">{nameOf(student)}</span>
                        <select
                          value=""
                          onChange={e => {
                            if (e.target.value) handleAssignToTeam(student.id, e.target.value);
                          }}
                          className="text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg px-2 py-0.5 cursor-pointer outline-none"
                        >
                          <option value="" disabled>+ Assignar a...</option>
                          {activeSet.teams.map(t => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer (Hidden in Presentation Mode) */}
        {!isPresentationMode && (
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">
              Total: <strong>{activeSet.teams.length} equips</strong> · {students.length} alumnes
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              Fet / Tancar
            </button>
          </div>
        )}
      </div>

      {/* New Project Set Dialog */}
      {isNewSetModalOpen && (
        <ModalOverlay onClose={() => setIsNewSetModalOpen(false)} className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={handleCreateNewSet}
            className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 max-w-md w-full space-y-4"
          >
            <h3 className="font-black text-slate-900 text-base">Crear Nou Projecte d'Equips</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Pots tenir diversos conjunts d'equips segons la matèria o projecte (ex: Medi, Llengua, Tallers).
            </p>
            <input
              type="text"
              value={newSetTitle}
              onChange={e => setNewSetTitle(e.target.value)}
              placeholder="Ex: Projecte Medi: Els Ecosistemes"
              className="w-full px-3.5 py-2.5 text-xs font-bold border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
              autoFocus
            />
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsNewSetModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel·lar
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white rounded-xl shadow-xs"
              >
                Crear Projecte
              </button>
            </div>
          </form>
        </ModalOverlay>
      )}
    </ModalOverlay>
  );
};
