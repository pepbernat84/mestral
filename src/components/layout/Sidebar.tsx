/**
 * src/components/layout/Sidebar.tsx
 * Deep Navy Desktop & Mobile Sidebar Navigation for Mestral Teacher Gradebook.
 * Implements Proposta 2: Executive Dashboard & Workspace Switcher.
 */

import React from 'react';
import {
  MestralLogo,
  Grid,
  Users,
  Award,
  FileText,
  Settings,
  Plus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Lightbulb,
  Download,
  Upload,
  FileSpreadsheet,
  LogOut,
  LogIn,
  X,
  Armchair,
  Calendar,
  Clock,
  Cloud,
  Clipboard,
  Handshake,
  FolderPlus,
  Trash2,
  Timer,
} from '../icons/Icons';
import { Group } from '../../types/models';
import { GoogleUserInfo } from '../../services/gdrive/auth';
import { SyncStatusBadge } from '../sync/SyncStatusBadge';
import { PwaInstallButton } from '../pwa/PwaInstallButton';
import { ClassSwitcher, classInitials } from './ClassSwitcher';

export interface SidebarProps {
  groups: Group[];
  selectedGroupId: string | null;
  currentView: 'GRADING' | 'INSTRUCTIONS';
  activeSection?: 'GRID' | 'SEATING' | 'CARDS' | 'OBSERVATIONS' | 'ATTENDANCE' | 'SUBJECTS' | 'ACTIVITY' | 'PLANNER';
  onSectionChange?: (section: 'GRID' | 'SEATING' | 'CARDS' | 'OBSERVATIONS' | 'ATTENDANCE' | 'SUBJECTS' | 'ACTIVITY' | 'PLANNER') => void;
  onViewChange: (view: 'GRADING' | 'INSTRUCTIONS') => void;
  onSelectGroup: (id: string) => void;
  /** Classes obertes darrerament (primer al canviador). */
  recentGroupIds?: string[];
  onOpenNewGroup: () => void;
  onOpenNewActivity: () => void;
  onOpenGestibImport: () => void;
  /** Copiar activitats a una altra classe (només si n'hi ha 2 o més). */
  onOpenCopyActivities?: () => void;
  /** Compartir l'estructura de la classe (activitats i ajustos, sense alumnat). */
  onOpenShareStructure?: () => void;
  /** Importar l'estructura que ha compartit un altre docent. */
  onOpenImportStructure?: () => void;
  onOpenRubricRepository: () => void;
  onOpenReportsModal: () => void;
  onOpenGroupSettings: () => void;
  onOpenAppSettings?: () => void;
  onOpenStudentList: () => void;
  /** Paperera: recuperar activitats, alumnes i classes esborrats. */
  onOpenTrash?: () => void;
  /** Eines d'aula: alumne a l'atzar i temporitzador. */
  onOpenClassroomTools?: () => void;
  onOpenCooperativeGroups?: () => void;
  onOpenShareModal: () => void;
  /** Classes del Drive que no són en aquest dispositiu (només amb sessió). */
  onOpenDriveClasses?: () => void;
  onOpenAboutModal: () => void;
  onOpenFeedback: () => void;
  onExportBackup: () => void;
  onRestoreBackupClick: () => void;
  currentUser?: GoogleUserInfo | null;
  isLocalMode?: boolean;
  onSignOut?: () => void;
  onPromptSignIn?: () => void;
  onSyncComplete?: () => void;
  onInstallPwa?: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  groups,
  selectedGroupId,
  currentView,
  activeSection = 'GRID',
  onSectionChange,
  onViewChange,
  onSelectGroup,
  recentGroupIds = [],
  onOpenNewGroup,
  onOpenNewActivity,
  onOpenGestibImport,
  onOpenCopyActivities,
  onOpenShareStructure,
  onOpenImportStructure,
  onOpenRubricRepository,
  onOpenReportsModal,
  onOpenGroupSettings,
  onOpenAppSettings,
  onOpenStudentList,
  onOpenTrash,
  onOpenClassroomTools,
  onOpenCooperativeGroups,
  onOpenShareModal,
  onOpenDriveClasses,
  onOpenAboutModal,
  onOpenFeedback,
  onExportBackup,
  onRestoreBackupClick,
  currentUser,
  isLocalMode,
  onSignOut,
  onPromptSignIn,
  onSyncComplete,
  onInstallPwa,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
}) => {
  const currentGroup = groups.find(g => g.id === selectedGroupId);

  const sidebarContent = (
    <aside
      className={`h-full bg-[#0c2440] text-slate-100 flex flex-col justify-between border-r border-slate-800 select-none transition-all duration-300 ${
        isCollapsed ? 'w-20' : 'w-64'
      }`}
    >
      {/* 1. Header / Logo Brand */}
      <div className="p-4 border-b border-slate-800/80" style={{ paddingTop: 'max(1rem, env(safe-area-inset-top, 0px))' }}>
        <div className="flex items-center justify-between">
          <div
            onClick={() => onViewChange('GRADING')}
            className="flex items-center space-x-3 cursor-pointer group"
            title="Mestral - Quadern Docent"
          >
            <MestralLogo size={34} className="group-hover:scale-105 transition-transform shrink-0" />
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="flex items-center space-x-1.5">
                  <span className="text-base font-bold tracking-tight text-white">Mestral</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 " title="Dades en aquest dispositiu" />
                </div>
                <span className="block text-xs font-bold text-sky-400 uppercase tracking-wider -mt-0.5">
                  Quadern Docent
                </span>
              </div>
            )}
          </div>

          {/* Desktop collapse button */}
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer"
            title={isCollapsed ? 'Desplegar barra lateral' : 'Plegar barra lateral'}
          >
            {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>

          {/* Mobile close button */}
          <button aria-label="Tancar"
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* 2. Canviador de classe (també amb la barra plegada) */}
        {groups.length > 0 && (
          <div className={isCollapsed ? 'mt-4 flex justify-center' : 'mt-4'}>
            <ClassSwitcher
              groups={groups}
              currentGroupId={selectedGroupId}
              recent={recentGroupIds}
              onSelect={id => { onSelectGroup(id); onCloseMobile(); }}
              onCreate={() => { onOpenNewGroup(); onCloseMobile(); }}
              tone="dark"
              testId="class-switcher-sidebar"
              triggerClassName={isCollapsed
                ? 'w-11 h-11 rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-slate-700/60 text-xs font-bold text-white'
                : 'w-full flex items-center justify-between p-2 rounded-xl bg-slate-800/70 hover:bg-slate-800 text-left border border-slate-700/60 transition cursor-pointer shadow-xs'}
              renderTrigger={({ open, current }) => isCollapsed ? (
                <span>{current ? classInitials(current.name) : '?'}</span>
              ) : (
                <>
                  <div className="min-w-0 pr-1">
                    <div className="text-xs uppercase font-bold tracking-wider text-sky-400">Classe activa</div>
                    <div className="text-xs font-bold text-white truncate">{current ? current.name : 'Selecciona classe...'}</div>
                    {current?.academicYear && <div className="text-xs text-slate-400">Curs {current.academicYear}</div>}
                  </div>
                  <ChevronDown size={14} className={`text-slate-400 transition-transform shrink-0 ${open ? 'rotate-180' : ''}`} />
                </>
              )}
            />
          </div>
        )}
      </div>

      {/* 3. Middle Section: Navigation Menu */}
      {/* Al mòbil, triar qualsevol opció tanca el calaix: abans es quedava obert
          damunt la vista nova i tapava, per exemple, «Passar llista avui». */}
      <div
        className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4"
        onClick={e => { if ((e.target as HTMLElement).closest('button')) onCloseMobile(); }}
      >
        {/* Primary Sections */}
        <div>
          {!isCollapsed && (
            <div className="px-2.5 mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              Espai de treball
            </div>
          )}

          <nav className="space-y-1">
            {/* Graella de notes */}
            <button
              type="button"
              onClick={() => {
                onViewChange('GRADING');
                onSectionChange?.('GRID');
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentView === 'GRADING' && activeSection === 'GRID'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              } ${isCollapsed ? 'justify-center px-0' : ''}`}
              title="Graella de notes (Quadern Principal)"
            >
              <Grid size={18} className="shrink-0" />
              {!isCollapsed && <span>Graella de notes</span>}
            </button>

            {/* Plànol d'aula */}
            <button
              type="button"
              onClick={() => {
                onViewChange('GRADING');
                onSectionChange?.('SEATING');
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentView === 'GRADING' && activeSection === 'SEATING'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              } ${isCollapsed ? 'justify-center px-0' : ''}`}
              title="Plànol d'aula (Distribució de Taules)"
            >
              <Armchair className="w-[18px] h-[18px] shrink-0" />
              {!isCollapsed && <span>Plànol d'aula</span>}
            </button>
            {/* Diari d'aula (observacions) */}
            <button
              type="button"
              onClick={() => {
                onViewChange('GRADING');
                onSectionChange?.('OBSERVATIONS');
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentView === 'GRADING' && activeSection === 'OBSERVATIONS'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              } ${isCollapsed ? 'justify-center px-0' : ''}`}
              title="Diari d'aula i observacions"
            >
              <FileText size={18} className="shrink-0" />
              {!isCollapsed && <span>Diari d'aula</span>}
            </button>
            {/* Assistència */}
            <button
              type="button"
              onClick={() => {
                onViewChange('GRADING');
                onSectionChange?.('ATTENDANCE');
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentView === 'GRADING' && activeSection === 'ATTENDANCE'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              } ${isCollapsed ? 'justify-center px-0' : ''}`}
              title="Control d'assistència"
            >
              <Calendar size={18} className="shrink-0" />
              {!isCollapsed && <span>Assistència</span>}
            </button>
            {/* Horari i programació */}
            <button
              type="button"
              onClick={() => {
                onViewChange('GRADING');
                onSectionChange?.('PLANNER');
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentView === 'GRADING' && activeSection === 'PLANNER'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              } ${isCollapsed ? 'justify-center px-0' : ''}`}
              title="Horari setmanal i programació de cada sessió"
            >
              <Clock size={18} className="shrink-0" />
              {!isCollapsed && <span>Horari i programació</span>}
            </button>

            {/* Equips cooperatius (i la resta d'eines d'una classe: només si n'hi ha una) */}
            {onOpenCooperativeGroups && currentGroup && (
              <button
                type="button"
                onClick={onOpenCooperativeGroups}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer text-slate-400 hover:text-white hover:bg-slate-800/60 ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Generador d'equips cooperatius i rols"
              >
                <Users size={18} className="text-sky-500 shrink-0" />
                {!isCollapsed && <span>Equips cooperatius</span>}
              </button>
            )}

            {/* Banc de rúbriques */}
            <button
              type="button"
              onClick={onOpenRubricRepository}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer text-slate-400 hover:text-white hover:bg-slate-800/60 ${
                isCollapsed ? 'justify-center px-0' : ''
              }`}
              title="Banc de rúbriques i criteris d'avaluació"
            >
              <Award size={18} className="shrink-0" />
              {!isCollapsed && <span>Banc de rúbriques</span>}
            </button>

            {/* Eines d'aula */}
            {currentGroup && onOpenClassroomTools && (
              <button
                type="button"
                onClick={() => { onOpenClassroomTools(); onCloseMobile(); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer text-slate-400 hover:text-white hover:bg-slate-800/60 ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Alumne a l'atzar i temporitzador"
              >
                <Timer size={18} className="shrink-0" />
                {!isCollapsed && <span>Eines d'aula</span>}
              </button>
            )}

            {/* Butlletins PDF */}
            {currentGroup && (
              <button
                type="button"
                onClick={onOpenReportsModal}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer text-slate-400 hover:text-white hover:bg-slate-800/60 ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Generar els butlletins d'avaluació per a Famílies (PDF)"
              >
                <FileText size={18} className="shrink-0" />
                {!isCollapsed && <span>Butlletins (PDF)</span>}
              </button>
            )}
          </nav>
        </div>

        {/* Action Button: Nova activitat */}
        {currentGroup && (
          <div className="pt-1">
            <button
              type="button"
              onClick={onOpenNewActivity}
              className={`w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white shadow-md active:scale-98 transition cursor-pointer ${
                isCollapsed ? 'px-0' : ''
              }`}
              title="Afegir nova activitat d'avaluació"
            >
              <Plus size={16} />
              {!isCollapsed && <span>Nova activitat</span>}
            </button>
          </div>
        )}

        {/* Secondary: Management & Tools */}
        <div className="pt-2 border-t border-slate-800/80">
          {!isCollapsed && (
            <div className="px-2.5 mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              Gestió i eines
            </div>
          )}

          <nav className="space-y-1">
            {/* Alumnat / Gestió */}
            {currentGroup && (
              <button
                type="button"
                onClick={onOpenStudentList}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Llista i gestió de l'alumnat"
              >
                <Users size={16} className="text-slate-400 shrink-0" />
                {!isCollapsed && <span>Gestió de l'alumnat</span>}
              </button>
            )}

            {/* Paperera */}
            {onOpenTrash && (
              <button
                type="button"
                onClick={onOpenTrash}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Recuperar activitats, alumnes o classes esborrats"
              >
                <Trash2 size={16} className="text-slate-400 shrink-0" />
                {!isCollapsed && <span>Paperera</span>}
              </button>
            )}

            {/* Importar GestIB */}
            {currentGroup && (
              <button
                type="button"
                onClick={onOpenGestibImport}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Importar alumnes des de GestIB (CSV/Text)"
              >
                <FileSpreadsheet size={16} className="shrink-0" />
                {!isCollapsed && <span>Importar GestIB</span>}
              </button>
            )}

            {/* Copiar activitats a altres classes */}
            {currentGroup && onOpenCopyActivities && groups.length >= 2 && (
              <button
                type="button"
                onClick={onOpenCopyActivities}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Copiar activitats d'aquesta classe a altres classes"
              >
                <Clipboard size={16} className="text-slate-400 shrink-0" />
                {!isCollapsed && <span>Copiar activitats</span>}
              </button>
            )}

            {/* Compartir l'estructura amb un company (sense alumnat) */}
            {currentGroup && onOpenShareStructure && (
              <button
                type="button"
                onClick={onOpenShareStructure}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Enviar les activitats i els ajustos d'aquesta classe a un company, sense dades de l'alumnat"
              >
                <Handshake size={16} className="text-slate-400 shrink-0" />
                {!isCollapsed && <span>Compartir estructura</span>}
              </button>
            )}

            {/* Importar l'estructura que ha compartit un company */}
            {onOpenImportStructure && (
              <button
                type="button"
                onClick={onOpenImportStructure}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Crear una classe (o completar-ne una) amb l'estructura que t'ha compartit un company"
              >
                <FolderPlus size={16} className="text-slate-400 shrink-0" />
                {!isCollapsed && <span>Importar estructura</span>}
              </button>
            )}

            {/* Ajustos de la classe */}
            {currentGroup && (
              <button
                type="button"
                onClick={onOpenGroupSettings}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Ajustos de la classe (àrees, centre, capçalera)"
              >
                <Settings size={16} className="text-slate-400 shrink-0" />
                {!isCollapsed && <span>Ajustos de la classe</span>}
              </button>
            )}

            {/* Co-tutoria */}
            {currentGroup && (
              <button
                type="button"
                onClick={onOpenShareModal}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Compartir classe amb co-tutors"
              >
                <Users size={16} className="text-sky-500 shrink-0" />
                {!isCollapsed && <span>Co-tutoria</span>}
              </button>
            )}

            {/* Classes al Drive (recuperar en un dispositiu nou / rebre compartides) */}
            {currentUser && onOpenDriveClasses && (
              <button
                type="button"
                onClick={onOpenDriveClasses}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer ${
                  isCollapsed ? 'justify-center px-0' : ''
                }`}
                title="Importar classes desades al teu Google Drive (teves o compartides) que no són en aquest dispositiu"
              >
                <Cloud size={16} className="text-sky-500 shrink-0" />
                {!isCollapsed && <span>Classes al Drive</span>}
              </button>
            )}

            {/* Guia i tutorials */}
            <button
              type="button"
              onClick={() => onViewChange('INSTRUCTIONS')}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                currentView === 'INSTRUCTIONS'
                  ? 'bg-slate-800 text-sky-400 font-bold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              } ${isCollapsed ? 'justify-center px-0' : ''}`}
              title="Guia d'ús i tutorials"
            >
              <BookOpen size={16} className="shrink-0" />
              {!isCollapsed && <span>Guia i tutorials</span>}
            </button>

            {/* Sobre Mestral */}
            <button
              type="button"
              onClick={onOpenAboutModal}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer ${
                isCollapsed ? 'justify-center px-0' : ''
              }`}
              title="Sobre Mestral - Crèdits i Versió"
            >
              <MestralLogo size={16} className="shrink-0" />
              {!isCollapsed && <span>Sobre Mestral</span>}
            </button>

            {/* Suggeriments: el docent explica què li falta (Mestral no mesura res sol) */}
            <button
              type="button"
              onClick={onOpenFeedback}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition cursor-pointer ${
                isCollapsed ? 'justify-center px-0' : ''
              }`}
              title="Suggeriments: digues-nos què et falta o què no funciona"
            >
              <Lightbulb size={16} className="shrink-0" />
              {!isCollapsed && <span>Suggeriments</span>}
            </button>
          </nav>
        </div>
      </div>

      {/* 4. Bottom Footer: User Profile Card & Drive Sync */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/40">
        {/* PWA Install Button */}
        {onInstallPwa && (
          <div className="mb-2.5">
            <PwaInstallButton
              onClick={onInstallPwa}
              variant="sidebar"
              isCollapsed={isCollapsed}
            />
          </div>
        )}

        {/* Drive Sync Status Pill */}
        <div className="mb-2 flex items-center justify-between">
          <SyncStatusBadge
            currentGroupId={selectedGroupId}
            onSyncComplete={onSyncComplete}
            isCollapsed={isCollapsed}
          />

          {!isCollapsed && (
            <div className="flex items-center space-x-1">
              <button
                type="button"
                onClick={onExportBackup}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                title="Exportar una còpia de seguretat"
              >
                <Download size={14} />
              </button>
              <button
                type="button"
                onClick={onRestoreBackupClick}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                title="Restaurar una còpia de seguretat"
              >
                <Upload size={14} />
              </button>
              {onOpenAppSettings && (
                <button
                  type="button"
                  onClick={onOpenAppSettings}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                  title="Ajustos generals"
                >
                  <Settings size={14} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* User Card */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/60">
          <div className="flex items-center space-x-2.5 min-w-0">
            {currentUser?.picture ? (
              <img
                src={currentUser.picture}
                alt={currentUser.name || 'Docent'}
                className="w-8 h-8 rounded-full ring-1 ring-cyan-400/40 object-cover shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-sky-500 to-sky-700 text-white font-bold text-xs flex items-center justify-center ring-1 ring-white/20 shrink-0">
                {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'M'}
              </div>
            )}

            {!isCollapsed && (
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {currentUser?.name || (isLocalMode ? 'Mode local' : 'Docent')}
                </div>
                <div className="text-xs text-slate-400 truncate">
                  {currentUser?.email || (isLocalMode ? 'Dades només en aquest dispositiu' : 'Conselleria d\'Educació')}
                </div>
              </div>
            )}
          </div>

          {/* Action: Sign Out or Sign In */}
          {!isCollapsed && (
            <div>
              {currentUser ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition cursor-pointer"
                  title="Tancar sessió"
                >
                  <LogOut size={15} />
                </button>
              ) : onPromptSignIn ? (
                <button
                  type="button"
                  onClick={onPromptSignIn}
                  className="p-1.5 text-sky-400 hover:text-sky-300 hover:bg-slate-800 rounded-lg transition cursor-pointer"
                  title="Inicia sessió amb Google"
                >
                  <LogIn size={15} />
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <div className="hidden lg:block shrink-0 h-screen sticky top-0 z-30">
        {sidebarContent}
      </div>

      {/* Mobile Drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="relative z-50 flex-1 max-w-[280px] h-full animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
