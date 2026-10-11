/**
 * src/components/backup/AutoBackupSettings.tsx
 *
 * Bloc de Configuració per activar i veure les còpies de seguretat automàtiques
 * (vegeu services/backup/auto-backup.ts).
 */

import React, { useEffect, useState } from 'react';
import { useToast } from '../common/Toast';
import { requestConfirm } from '../common/ConfirmDialog';
import { requestPassword } from '../common/PasswordDialog';
import { Save, Folder, AlertTriangle, CheckCircle2 } from '../icons/Icons';
import {
  AutoBackupResult,
  autoBackupSupport,
  changeAutoBackupFolder,
  chooseBackupFolder,
  disableAutoBackup,
  enableAutoBackup,
  loadAutoBackupConfig,
  runAutoBackup,
  setAutoBackupFrequency,
} from '../../services/backup/auto-backup';
import { AutoBackupFrequency } from '../../services/backup/auto-backup-plan';
import { AutoBackupConfig } from '../../services/backup/auto-backup-store';
import { MIN_PASSWORD_LENGTH } from '../../services/backup/backup-service';

const formatWhen = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('ca', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
};

const WHERE: Record<AutoBackupConfig['mode'], string> = {
  FOLDER: 'a una carpeta d\'aquest ordinador',
  NATIVE: 'a l\'app Fitxers (Al meu iPhone/iPad → Mestral → Copies de seguretat)',
  DOWNLOAD: 'a Baixades, amb un avís quan toca',
};

export const AutoBackupSettings: React.FC = () => {
  const { success, error, info } = useToast();
  const support = autoBackupSupport();
  const [config, setConfig] = useState<AutoBackupConfig | null | undefined>(undefined);
  const [frequency, setFrequency] = useState<AutoBackupFrequency>('DAILY');
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    const c = await loadAutoBackupConfig();
    setConfig(c);
    if (c) setFrequency(c.frequency);
  };
  useEffect(() => { reload(); }, []);

  const report = (result: AutoBackupResult) => {
    if (result.status === 'DONE') success('Còpia desada', result.fileName);
    else if (result.status === 'UNCHANGED') info('No ha canviat res', 'L\'última còpia ja té les dades actuals.');
    else if (result.status === 'EMPTY') info('No hi ha res a copiar', 'Encara no tens cap classe en aquest navegador.');
    else if (result.status === 'NEEDS_PERMISSION') error('Sense permís per a la carpeta', 'Torna-ho a provar i accepta el permís, o tria una altra carpeta.');
    else if (result.status === 'ERROR') error('No s\'ha pogut desar la còpia', result.message);
  };

  const askPassword = () =>
    requestPassword({
      title: 'Contrasenya de les còpies automàtiques',
      message:
        'Les còpies es desaran xifrades amb aquesta contrasenya. No es guarda enlloc: apunta-la en un lloc segur, ' +
        'perquè sense ella no es poden restaurar.\n\n' +
        `Mínim ${MIN_PASSWORD_LENGTH} caràcters.`,
      confirmLabel: 'Activar',
      minLength: MIN_PASSWORD_LENGTH,
      confirmTwice: true,
    });

  const handleEnable = async () => {
    setBusy(true);
    try {
      let folder: Awaited<ReturnType<typeof chooseBackupFolder>> = null;
      if (support === 'FOLDER') {
        // Primer la carpeta: el selector només s'obre just després d'un clic
        folder = await chooseBackupFolder();
        if (!folder) return;
      }
      const password = await askPassword();
      if (!password) return;
      const result = await enableAutoBackup({ mode: support, password, frequency, folder: folder?.folder, folderName: folder?.folderName });
      await reload();
      if (result.status === 'DONE') success('Còpies automàtiques activades', `Primera còpia desada: ${result.fileName}`);
      else if (result.status === 'EMPTY') success('Còpies automàtiques activades', 'La primera es farà quan tinguis alguna classe.');
      else report(result);
    } catch (err) {
      error('No s\'han pogut activar', (err as Error)?.message ?? '');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeFolder = async () => {
    if (!config) return;
    setBusy(true);
    try {
      const folder = await chooseBackupFolder();
      if (!folder) return;
      report(await changeAutoBackupFolder(folder.folder, folder.folderName));
      await reload();
    } catch (err) {
      error('No s\'ha pogut canviar la carpeta', (err as Error)?.message ?? '');
    } finally {
      setBusy(false);
    }
  };

  const handleRunNow = async () => {
    setBusy(true);
    try {
      report(await runAutoBackup({ force: true, userGesture: true }));
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    const ok = await requestConfirm({
      title: 'Desactivar les còpies automàtiques?',
      message: 'Les còpies que ja s\'han desat no s\'esborren. Si les tornes a activar, triaràs una contrasenya nova.',
      confirmLabel: 'Desactivar',
    });
    if (!ok) return;
    await disableAutoBackup();
    await reload();
  };

  const handleFrequency = async (next: AutoBackupFrequency) => {
    setFrequency(next);
    if (config) {
      await setAutoBackupFrequency(next);
      await reload();
    }
  };

  if (config === undefined) return null;

  const frequencySelect = (
    <select
      aria-label="Cada quan"
      value={frequency}
      onChange={e => handleFrequency(e.target.value as AutoBackupFrequency)}
      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-400"
    >
      <option value="DAILY">Cada dia</option>
      <option value="WEEKLY">Cada setmana</option>
    </select>
  );

  return (
    <div className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-2.5" data-testid="auto-backup">
      <div className="flex items-center gap-2 text-slate-900 font-bold text-xs">
        <Save className="w-4 h-4 text-sky-600" />
        <span>Còpies de seguretat automàtiques</span>
        {config && <span className="ml-auto text-[10px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">Actives</span>}
      </div>

      {!config ? (
        <>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Mestral desa sola una còpia xifrada del quadern {support === 'FOLDER' ? 'a la carpeta que triïs' : WHERE[support]}, només
            quan hi ha canvis, i en guarda les 10 més recents.
            {support === 'FOLDER' && (
              <> Si tries una carpeta d'<strong>OneDrive</strong>, <strong>iCloud Drive</strong> o <strong>Google Drive per a ordinador</strong>,
              la còpia també queda al núvol. Molt recomanable si fas servir Mestral sense iniciar sessió.</>
            )}
          </p>
          {support === 'DOWNLOAD' && (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
              Aquest navegador no deixa desar a una carpeta sense preguntar (cal Chrome o Edge a l'ordinador). Mestral
              t'avisarà quan toqui i la descarregaràs amb un clic, sense escriure la contrasenya.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {frequencySelect}
            <button
              type="button"
              onClick={handleEnable}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              {support === 'FOLDER' ? <Folder className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {support === 'FOLDER' ? 'Triar carpeta i activar' : support === 'DOWNLOAD' ? 'Activar els avisos' : 'Activar'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            {config.frequency === 'DAILY' ? 'Cada dia' : 'Cada setmana'}, si hi ha canvis,{' '}
            {config.mode === 'FOLDER' ? <>a la carpeta <strong>«{config.folderName}»</strong></> : WHERE[config.mode]}.
            {' '}Es guarden les {config.keep} més recents. Per restaurar-ne una: «Restaurar còpia» i la contrasenya.
          </p>
          {config.lastBackupAt ? (
            <p className="flex items-start gap-1.5 text-[11px] text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" />
              <span>Última còpia: {formatWhen(config.lastBackupAt)}{config.lastFileName ? ` (${config.lastFileName})` : ''}</span>
            </p>
          ) : (
            <p className="text-[11px] text-slate-500">Encara no s'ha fet cap còpia.</p>
          )}
          {config.lastError && (
            <p className="flex items-start gap-1.5 text-[11px] text-rose-700" role="alert">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
              <span>{config.lastError}</span>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {frequencySelect}
            <button type="button" onClick={handleRunNow} disabled={busy} className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer disabled:opacity-50">
              {busy ? 'Desant…' : 'Fer-ne una ara'}
            </button>
            {config.mode === 'FOLDER' && (
              <button type="button" onClick={handleChangeFolder} disabled={busy} className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer disabled:opacity-50">
                Canviar de carpeta
              </button>
            )}
            <button type="button" onClick={handleDisable} disabled={busy} className="ml-auto px-3 py-1.5 rounded-lg text-rose-700 hover:bg-rose-50 font-bold text-xs cursor-pointer disabled:opacity-50">
              Desactivar
            </button>
          </div>
        </>
      )}
    </div>
  );
};
