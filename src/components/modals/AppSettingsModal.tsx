/**
 * src/components/modals/AppSettingsModal.tsx
 * Global Application Settings: Teacher profile, default school/year, assessment preferences, and Local-First security
 */

import { ThemeChoice, setTheme, storedTheme } from '../../services/theme';
import { TextSize, contrastIsMore, setContrast, setTextSize, storedTextSize } from '../../services/a11y/display';
import React, { useState, useEffect } from 'react';
import { useToast } from '../common/Toast';
import { requestConfirm, showNotice } from '../common/ConfirmDialog';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { Check, Download, Upload, Trash2, User, Settings, Shield, LogIn } from '../icons/Icons';
import { AppSettings, getStoredAppSettings, saveStoredAppSettings, EvaluationType } from '../../types/models';
import { BackupService, RESTORE_CONFIRM, restoreSummary } from '../../services/backup/backup-service';
import { disableAutoBackup } from '../../services/backup/auto-backup';
import { AutoBackupSettings } from '../backup/AutoBackupSettings';
import { purgeAllLocalData } from '../../db/native-db';
import { autoSync } from '../../services/gdrive/auto-sync-instance';
import { PwaInstallButton } from '../pwa/PwaInstallButton';
import { currentAcademicYear } from '../../services/academic-year';
import { APP_VERSION } from '../../version';

interface AppSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsSaved?: (newSettings: AppSettings) => void;
  onInstallPwa?: () => void;
  /** Correu del compte amb la sessió oberta (buit en mode local). */
  currentUserEmail?: string;
  /** Canviar de compte de Google conservant les dades d'aquest ordinador. */
  onSwitchAccount?: () => void;
}

export const AppSettingsModal: React.FC<AppSettingsModalProps> = ({
  isOpen,
  onClose,
  onSettingsSaved,
  onInstallPwa,
  currentUserEmail,
  onSwitchAccount,
}) => {
  const { success, error } = useToast();
  const [settings, setSettings] = useState<AppSettings>(getStoredAppSettings());
  const [theme, setThemeState] = useState<ThemeChoice>(storedTheme);
  const [textSize, setTextSizeState] = useState<TextSize>(storedTextSize);
  const [moreContrast, setMoreContrast] = useState<boolean>(contrastIsMore);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setSettings(getStoredAppSettings());
      setSaveSuccess(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    saveStoredAppSettings(settings);
    if (onSettingsSaved) onSettingsSaved(settings);
    setSaveSuccess(true);
    setTimeout(() => {
      setIsSaving(false);
      onClose();
    }, 600);
  };

  const handleExportBackup = async () => {
    try {
      const exported = await BackupService.exportBackup();
      if (exported) success('Còpia de seguretat exportada', 'El fitxer xifrat s\'ha descarregat.');
    } catch (err: any) {
      error('Error en exportar la còpia', err.message);
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ok = await requestConfirm(RESTORE_CONFIRM);
    if (!ok) {
      e.target.value = '';
      return;
    }

    try {
      const res = await BackupService.restoreBackupFromFile(file);
      await showNotice({ title: 'Còpia restaurada', message: `${restoreSummary(res)} L'aplicació es recarregarà.` });
      window.location.reload();
    } catch (err: any) {
      await showNotice({ title: 'No s\'ha pogut restaurar la còpia', message: err.message, tone: 'error' });
    } finally {
      e.target.value = '';
    }
  };

  const handlePurgeData = async () => {
    // Feina que encara no és a Drive: esborrar-ho ara la perdria del tot
    const unsaved = autoSync.getState().pendingGroups;
    const pendingWarning = unsaved.length > 0
      ? `\n\nATENCIÓ: hi ha canvis que encara NO s'han desat a Google Drive (${unsaved.map(g => `«${g.name}»`).join(', ')}). Si continues, es perdran. Tanca aquest avís i espera que digui «Desat», o baixa abans una còpia de seguretat.`
      : '';
    const ok = await requestConfirm({
      title: 'Esborrar totes les dades d\'aquest ordinador?',
      message: 'S\'esborraran TOTES les classes, alumnes, notes i rúbriques d\'aquest navegador. És irreversible si no tens una còpia de seguretat descarregada.' + pendingWarning,
      confirmLabel: 'Esborrar-ho tot',
      danger: true,
      requireText: 'ELIMINAR',
    });
    if (!ok) return;
    // Primer s'atura la sincronització: una de mitges tornaria a escriure dades després d'esborrar-les
    await autoSync.shutdown();
    // Les còpies automàtiques d'aquest navegador també s'aturen (els fitxers ja desats no es toquen)
    await disableAutoBackup();
    await purgeAllLocalData();
    await showNotice({ title: 'Dades esborrades', message: 'Totes les dades locals s\'han esborrat. L\'aplicació es reiniciarà.' });
    window.location.reload();
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header with Brand Logo */}
        <ModalHeader title={<><span>Configuració de l'app</span>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                  v{APP_VERSION}
                </span></>} subtitle="Preferències del docent, valors per defecte de nous grups i privadesa Local-First" onClose={onClose} />

        {/* Settings Form Body */}
        <form onSubmit={handleSave} className="p-6 overflow-y-auto flex-1 space-y-6 text-xs">
          {/* Section 1: Teacher & Default School */}
          <div className="space-y-3">
            <div className="flex items-center space-x-2 border-b border-slate-100 pb-1.5">
              <User className="w-4 h-4 text-slate-500" />
              <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                Perfil docent i centre per defecte
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nom i llinatges del mestre/a</label>
                <input
                  type="text"
                  value={settings.teacherName}
                  onChange={e => setSettings({ ...settings, teacherName: e.target.value })}
                  placeholder="Ex: Maria Pons Riera"
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-sky-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Correu corporatiu oficial</label>
                <input
                  type="email"
                  value={settings.teacherEmail}
                  onChange={e => setSettings({ ...settings, teacherEmail: e.target.value })}
                  placeholder="nom@educaib.eu"
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-sky-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Nom del centre escolar predeterminat</label>
                <input
                  type="text"
                  value={settings.defaultSchoolName}
                  onChange={e => setSettings({ ...settings, defaultSchoolName: e.target.value })}
                  placeholder="Ex: CEIP Mestral, CEIP Ses Rotes Velles..."
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-sky-500 outline-none"
                />
                <span className="text-xs text-slate-500">S'utilitzarà automàticament en crear classes noves i als butlletins.</span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Curs escolar per defecte</label>
                <input
                  type="text"
                  value={settings.defaultAcademicYear}
                  onChange={e => setSettings({ ...settings, defaultAcademicYear: e.target.value })}
                  placeholder={currentAcademicYear()}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-sky-500 outline-none font-mono"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Assessment & Grid Defaults */}
          <div className="space-y-3">
            <div className="flex items-center space-x-2 border-b border-slate-100 pb-1.5">
              <Settings className="w-4 h-4 text-slate-500" />
              <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                Preferències d'avaluació i visualització
              </h4>
            </div>

            <fieldset>
              <legend className="block font-bold text-slate-700 mb-1">Aspecte</legend>
              <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                {([['light', 'Clar'], ['dark', 'Fosc'], ['auto', 'Com el dispositiu']] as [ThemeChoice, string][]).map(([value, label]) => (
                  <label key={value} className={`px-3 h-9 inline-flex items-center rounded-lg cursor-pointer font-semibold focus-within:ring-2 focus-within:ring-sky-500 ${theme === value ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                    <input type="radio" name="theme" value={value} checked={theme === value} onChange={() => { setThemeState(value); setTheme(value); }} className="sr-only" />
                    {label}
                  </label>
                ))}
              </div>
              <p className="mt-1 text-slate-500">Només en aquest dispositiu. Els butlletins s'imprimeixen sempre en clar.</p>
            </fieldset>

            <fieldset>
              <legend className="block font-bold text-slate-700 mb-1">Mida de la lletra</legend>
              <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                {([['normal', 'Normal'], ['large', 'Gran'], ['xlarge', 'Molt gran']] as [TextSize, string][]).map(([value, label]) => (
                  <label key={value} className={`px-3 h-9 inline-flex items-center rounded-lg cursor-pointer font-semibold focus-within:ring-2 focus-within:ring-sky-500 ${textSize === value ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                    <input type="radio" name="text-size" value={value} checked={textSize === value} onChange={() => { setTextSizeState(value); setTextSize(value); }} className="sr-only" />
                    {label}
                  </label>
                ))}
              </div>
              <label className="mt-2 flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={moreContrast} onChange={e => { setMoreContrast(e.target.checked); setContrast(e.target.checked); }} className="h-4 w-4 accent-sky-600" data-testid="more-contrast" />
                Més contrast: lletra i vores més marcades
              </label>
              <p className="mt-1 text-slate-500">Només en aquest dispositiu. També creixen les files i les columnes de la graella.</p>
            </fieldset>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tipus de nota predeterminat</label>
                <select
                  value={settings.defaultEvaluationType}
                  onChange={e => setSettings({ ...settings, defaultEvaluationType: e.target.value as EvaluationType })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold bg-white outline-none"
                >
                  <option value="NUMERIC">Numèrica (0-10)</option>
                  <option value="QUALITATIVE">Qualitativa (AE–NA)</option>
                  <option value="RUBRIC">Rúbrica multicriteri</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Trimestre d'inici</label>
                <select
                  value={settings.defaultTerm}
                  onChange={e => setSettings({ ...settings, defaultTerm: e.target.value as any })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold bg-white outline-none"
                >
                  <option value="ALL">Tots els trimestres</option>
                  <option value="T1">1r Trimestre (T1)</option>
                  <option value="T2">2n Trimestre (T2)</option>
                  <option value="T3">3r Trimestre (T3)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Densitat de la Graella</label>
                <select
                  value={settings.gridDensity}
                  onChange={e => setSettings({ ...settings, gridDensity: e.target.value as any })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold bg-white outline-none"
                >
                  <option value="comfortable">Còmoda (56 px)</option>
                  <option value="compact">Compacta (46 px)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 3: Local-First Privacy & Backup Tools */}
          <div className="space-y-3">
            <div className="flex items-center space-x-2 border-b border-slate-100 pb-1.5">
              <Shield className="w-4 h-4 text-slate-500" />
              <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                Seguretat i privadesa de les dades
              </h4>
            </div>

            <div className="p-3.5 bg-sky-50/70 border border-sky-200 rounded-2xl space-y-1.5">
              <div className="flex items-center space-x-2 text-sky-950 font-bold text-xs">
                <Shield className="w-4 h-4" />
                <span>On són les teves dades i qui hi accedeix</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Mestral no empra servidors privats de tercers. Totes les dades d'alumnat i qualificacions resideixen a la base de dades local del teu navegador (IndexedDB) i, si actives la sincronització, al teu compte corporatiu oficial de Google Drive (@educaib.eu) de la Conselleria d'Educació i Universitats.
              </p>
            </div>

            <AutoBackupSettings />

            {/* Backup & Purge Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleExportBackup}
                className="flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-2xs transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-sky-600" />
                <span>Exportar una còpia de seguretat (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-2xs transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-sky-600" />
                <span>Restaurar una còpia (.json)</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleRestoreBackup}
                className="hidden"
              />

              <button
                type="button"
                onClick={handlePurgeData}
                className="flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs shadow-2xs transition cursor-pointer ml-auto"
                title="Esborrar totes les dades locals del navegador"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                <span>Esborrar totes les dades d'aquest ordinador</span>
              </button>
            </div>
          </div>

          {/* Compte de Google */}
          {onSwitchAccount && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div>
                <h4 className="text-xs font-bold text-slate-800">Compte de Google</h4>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  {currentUserEmail ? (
                    <>Sessió oberta amb <strong className="text-slate-700">{currentUserEmail}</strong>. </>
                  ) : null}
                  Si canvies de compte, les classes es queden en aquest ordinador i passen a desar-se al Drive del compte nou.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { onClose(); onSwitchAccount(); }}
                className="flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 font-bold text-xs shadow-2xs transition cursor-pointer"
                title="Tancar la sessió actual i entrar amb un altre compte sense perdre les dades"
              >
                <LogIn className="w-3.5 h-3.5 text-sky-700" />
                <span>Canviar de compte</span>
              </button>
            </div>
          )}

          {/* PWA App Installation Section */}
          {onInstallPwa && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div>
                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span>Instal·lació de l'Aplicació (PWA)</span>
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pots instal·lar Mestral al teu iPhone, iPad, Android o ordinador per fer-lo servir com una aplicació nativa a pantalla completa i sense connexió.
                </p>
              </div>
              <div>
                <PwaInstallButton onClick={onInstallPwa} variant="settings" />
              </div>
            </div>
          )}

          {/* Author Credits */}
          <div className="pt-2 border-t border-slate-100 text-center text-xs text-slate-500">
            Mestral · Creat per <strong className="text-slate-600">Josep Bernat Sánchez Moner</strong>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 flex items-center justify-end space-x-2.5">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
            >
              Cancel·lar
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="btn btn-primary btn-sm"
            >
              {saveSuccess ? (
                <>
                  <Check className="w-4 h-4 text-white" />
                  <span>Desat!</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Desar les preferències</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>
  );
};
