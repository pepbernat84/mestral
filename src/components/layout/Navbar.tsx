/**
 * src/components/layout/Navbar.tsx
 * Top Navigation Bar with Backup/Restore, Reports, Co-Teaching, Rubric Bank, and About modal access
 */

import React, { useRef } from 'react';
import { BookOpen, Plus, FileSpreadsheet, Users, ChevronDown, Award, HelpCircle, Download, Upload, FileText, Settings, MestralLogo, LogIn, LogOut } from '../icons/Icons';
import { GoogleUserInfo } from '../../services/gdrive/auth';
import { Group } from '../../types/models';
import { SyncStatusBadge } from '../sync/SyncStatusBadge';
import { BackupService } from '../../services/backup/backup-service';
import { PwaInstallButton } from '../pwa/PwaInstallButton';

interface NavbarProps {
  groups: Group[];
  selectedGroupId: string | null;
  currentView?: 'GRADING' | 'INSTRUCTIONS';
  onViewChange?: (view: 'GRADING' | 'INSTRUCTIONS') => void;
  onSelectGroup: (id: string) => void;
  onOpenNewGroup: () => void;
  onOpenNewActivity: () => void;
  onOpenGestibImport: () => void;
  onOpenShareModal: () => void;
  onOpenRubricRepository: () => void;
  onOpenAboutModal: () => void;
  onOpenReportsModal: () => void;
  onOpenGroupSettings: () => void;
  onOpenAppSettings?: () => void;
  onOpenStudentList: () => void;
  onOpenCooperativeGroups?: () => void;
  onSyncComplete?: () => void;
  currentUser?: GoogleUserInfo | null;
  isLocalMode?: boolean;
  onSignOut?: () => void;
  onPromptSignIn?: () => void;
  onInstallPwa?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  groups,
  selectedGroupId,
  currentView = 'GRADING',
  onViewChange,
  onSelectGroup,
  onOpenNewGroup,
  onOpenNewActivity,
  onOpenGestibImport,
  onOpenShareModal,
  onOpenRubricRepository,
  onOpenAboutModal,
  onOpenReportsModal,
  onOpenGroupSettings,
  onOpenAppSettings,
  onOpenStudentList,
  onOpenCooperativeGroups,
  onSyncComplete,
  currentUser,
  isLocalMode,
  onSignOut,
  onPromptSignIn,
  onInstallPwa,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isGroupMenuOpen, setIsGroupMenuOpen] = React.useState(false);
  const currentGroup = groups.find(g => g.id === selectedGroupId);


  const handleExportBackup = async () => {
    try {
      await BackupService.exportBackup();
    } catch (err: any) {
      alert('Error en exportar la còpia de seguretat: ' + err.message);
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!confirm('Vols restaurar aquesta còpia de seguretat? Les dades existents es fusionaran amb les de la còpia.')) {
      e.target.value = '';
      return;
    }

    try {
      const res = await BackupService.restoreBackupFromFile(file);
      alert(`Còpia restaurada amb èxit: ${res.groupsCount} grups i ${res.studentsCount} alumnes.`);
      window.location.reload();
    } catch (err: any) {
      alert('Error en restaurar la còpia de seguretat: ' + err.message);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <header className="bg-white/90 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-40 transition-all shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Brand Identity */}
          <div className="flex items-center space-x-5">
            <button
              onClick={() => onViewChange ? onViewChange('GRADING') : onOpenAboutModal()}
              className="flex items-center space-x-3 text-left group hover:opacity-90 transition cursor-pointer"
              title="Mestral - Quadern Docent"
            >
              <MestralLogo size={38} className="shadow-xs group-hover:scale-105 transition-transform" />
              <div>
                <div className="flex items-center space-x-1.5">
                  <span className="text-base font-black text-slate-900 tracking-tight">Mestral</span>
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" title="Local-First Actiu" />
                </div>
                <span className="block text-[10px] font-bold text-sky-700 uppercase tracking-widest -mt-0.5">
                  Quadern Docent
                </span>
              </div>
            </button>

            {/* Group Selector Dropdown & New Group Action */}
            <div className="flex items-center space-x-2 pl-2 border-l border-slate-200">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsGroupMenuOpen(!isGroupMenuOpen)}
                  className="flex items-center justify-between bg-slate-100/90 hover:bg-slate-200/80 text-slate-800 font-bold text-xs pl-3.5 pr-3 py-2 rounded-xl border border-slate-300/80 outline-none cursor-pointer transition min-w-[150px] shadow-2xs"
                >
                  <span>
                    {currentGroup ? `${currentGroup.name} (${currentGroup.academicYear})` : (groups.length === 0 ? 'Cap grup creat' : 'Selecciona grup...')}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${isGroupMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {isGroupMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsGroupMenuOpen(false)} />
                    <div className="absolute z-50 top-full left-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 flex flex-col animate-in fade-in slide-in-from-top-2 duration-200">
                      {groups.map(g => (
                        <button
                          key={g.id}
                          onClick={() => { onSelectGroup(g.id); setIsGroupMenuOpen(false); }}
                          className={`px-4 py-2.5 text-left text-xs font-semibold hover:bg-slate-50 transition flex items-center justify-between ${selectedGroupId === g.id ? 'text-sky-700 bg-sky-50/50' : 'text-slate-700'}`}
                        >
                          <span>{g.name} <span className="text-slate-600 font-medium ml-1">({g.academicYear})</span></span>
                          {selectedGroupId === g.id && <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />}
                        </button>
                      ))}
                      
                      {groups.length > 0 && <div className="h-px bg-slate-100 my-1" />}
                      
                      <button
                        onClick={() => { onOpenNewGroup(); setIsGroupMenuOpen(false); }}
                        className="px-4 py-2.5 text-left text-xs font-bold text-sky-700 hover:bg-sky-50 transition flex items-center space-x-2 cursor-pointer"
                      >
                        <Plus size={14} />
                        <span>Crear Nou Grup...</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              <button
                onClick={onOpenNewGroup}
                className="p-2 text-slate-500 hover:text-sky-700 hover:bg-sky-50 rounded-xl transition border border-transparent hover:border-sky-200 cursor-pointer"
                title="Crear nou grup"
              >
                <Plus className="w-4 h-4" />
              </button>

              {/* Direct In-App Co-Teaching Button */}
              {currentGroup && (
                <>
                  <button
                    onClick={onOpenGroupSettings}
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 shadow-2xs transition ml-1"
                    title="Configuració del Grup (Nom del centre, Capçalera, Matèries)"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-500" />
                    <span>Configuració</span>
                  </button>
                  <button
                    onClick={onOpenStudentList}
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 shadow-2xs transition ml-1"
                    title="Gestió d'Alumnat (Afegir, Editar, Eliminar)"
                  >
                    <Users className="w-3.5 h-3.5 text-sky-600" />
                    <span>Alumnat</span>
                  </button>
                  <button
                    onClick={onOpenShareModal}
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-50 text-cyan-900 border border-cyan-200 hover:bg-cyan-100 shadow-2xs transition ml-1"
                    title="Compartir aquesta classe amb un co-tutor/a o docent especialista"
                  >
                    <Users className="w-3.5 h-3.5 text-cyan-600" />
                    <span>Co-tutoria</span>
                  </button>
                  {onOpenCooperativeGroups && (
                    <button
                      onClick={onOpenCooperativeGroups}
                      className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-50 text-purple-900 border border-purple-200 hover:bg-purple-100 shadow-2xs transition ml-1 cursor-pointer"
                      title="Generador de Grups de Treball Cooperatiu, rols i avaluació d'equip"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Equips</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Action Buttons & Rubric Library */}
          <div className="flex items-center space-x-2">
            {/* View Switcher: Graella vs Guia & Tutorials */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                onClick={() => onViewChange?.('GRADING')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  currentView === 'GRADING'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Veure la graella de notes"
              >
                Graella
              </button>
              <button
                onClick={() => onViewChange?.('INSTRUCTIONS')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  currentView === 'INSTRUCTIONS'
                    ? 'bg-sky-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Veure instruccions detallades, tutorials i autoria"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Guia & Tutorials</span>
                <span className="sm:hidden">Guia</span>
              </button>
            </div>

            {/* PWA Install Button (hidden when already installed) */}
            {onInstallPwa && (
              <PwaInstallButton onClick={onInstallPwa} variant="navbar" />
            )}

            {/* Rubric Repository Access */}
            <button
              onClick={onOpenRubricRepository}
              className="flex items-center space-x-1.5 px-3 py-2 text-xs font-bold text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200/80 rounded-xl shadow-2xs transition cursor-pointer"
              title="Explorar i gestionar el banc de rúbriques oficials i pròpies"
            >
              <Award className="w-4 h-4 text-purple-600" />
              <span className="hidden lg:inline">Banc de Rúbriques</span>
            </button>

            {/* Reports Button */}
            {currentGroup && (
              <button
                onClick={onOpenReportsModal}
                className="flex items-center space-x-1.5 px-3 py-2 text-xs font-bold text-sky-950 bg-sky-50 hover:bg-sky-100 border border-sky-200/80 rounded-xl shadow-2xs transition cursor-pointer"
                title="Generar butlletins i informes d'avaluació en PDF per a les famílies"
              >
                <FileText className="w-4 h-4 text-sky-700" />
                <span className="hidden lg:inline">Butlletins (PDF)</span>
              </button>
            )}

            {currentGroup && (
              <>
                <button
                  onClick={onOpenGestibImport}
                  className="flex items-center space-x-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300/80 rounded-xl shadow-2xs transition cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-sky-600" />
                  <span className="hidden sm:inline">Importar GestIB</span>
                </button>

                <button
                  onClick={onOpenNewActivity}
                  className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 active:scale-98 rounded-xl shadow-xs transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nova Activitat</span>
                </button>
              </>
            )}

            {/* Backup / Restore Dropdown Actions */}
            <div className="flex items-center space-x-1 pl-1 border-l border-slate-200">
              <button
                onClick={handleExportBackup}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                title="Descarregar Còpia de Seguretat (Backup JSON)"
              >
                <Download className="w-4 h-4" />
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                title="Restaurar Còpia de Seguretat (Fitxer JSON)"
              >
                <Upload className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleRestoreBackup}
                className="hidden"
              />
            </div>

            {/* Google Drive Live Sync Badge */}
            <div className="pl-1">
              <SyncStatusBadge
                currentGroupId={selectedGroupId}
                onSyncComplete={onSyncComplete}
              />
            </div>

            {/* Global Application Settings */}
            {onOpenAppSettings && (
              <button
                onClick={onOpenAppSettings}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                title="Configuració de l'Aplicació (Preferències generals)"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}

            {/* About / Info Button */}
            <button
              onClick={() => {
                if (onViewChange) {
                  onViewChange('INSTRUCTIONS');
                } else {
                  onOpenAboutModal();
                }
              }}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              title="Manual d'instruccions i tutorials"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {/* Google User Profile & Sign Out */}
            {currentUser ? (
              <div className="flex items-center space-x-2 pl-2 border-l border-slate-200">
                {currentUser.picture ? (
                  <img
                    src={currentUser.picture}
                    alt={currentUser.name || 'Docent'}
                    className="w-7 h-7 rounded-full ring-2 ring-emerald-500/30 object-cover"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-sky-100 text-sky-700 font-bold text-xs flex items-center justify-center border border-sky-200">
                    {currentUser.name ? currentUser.name.charAt(0).toUpperCase() : 'U'}
                  </div>
                )}
                <div className="hidden 2xl:flex flex-col text-left">
                  <span className="text-xs font-bold text-slate-800 leading-tight max-w-[110px] truncate" title={currentUser.name}>
                    {currentUser.name}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium max-w-[110px] truncate" title={currentUser.email}>
                    {currentUser.email}
                  </span>
                </div>
                <button
                  onClick={onSignOut}
                  className="p-2 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                  title="Tanca la sessió"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : isLocalMode ? (
              <div className="flex items-center space-x-1.5 pl-2 border-l border-slate-200">
                <span className="text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full hidden sm:inline-block">
                  Mode Local
                </span>
                {onPromptSignIn && (
                  <button
                    onClick={onPromptSignIn}
                    className="text-xs text-sky-600 hover:text-sky-800 font-bold px-2 py-1 rounded-lg hover:bg-sky-50 transition cursor-pointer flex items-center space-x-1"
                    title="Inicia sessió amb Google"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Connectar</span>
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
};
