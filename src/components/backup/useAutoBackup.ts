/**
 * src/components/backup/useAutoBackup.ts
 *
 * Mentre Mestral és obert, mira de tant en tant si toca fer la còpia
 * automàtica (vegeu services/backup/auto-backup.ts). Si cal un clic del
 * docent (tornar a donar permís a la carpeta, o descarregar-la en navegadors
 * sense accés a carpetes), ho demana amb un avís, un sol cop per sessió.
 */

import { useEffect, useRef } from 'react';
import { useToast } from '../common/Toast';
import { AutoBackupResult, runAutoBackup } from '../../services/backup/auto-backup';

const FIRST_CHECK_MS = 8_000;
const CHECK_EVERY_MS = 15 * 60 * 1000;

export function useAutoBackup(isDbReady: boolean): void {
  const { toast } = useToast();
  const asked = useRef(new Set<string>());

  useEffect(() => {
    if (!isDbReady) return;
    let stopped = false;

    const afterClick = (result: AutoBackupResult) => {
      if (result.status === 'DONE') toast({ variant: 'success', title: 'Còpia de seguretat desada', description: result.fileName, key: 'auto-backup' });
      else if (result.status === 'ERROR') toast({ variant: 'error', title: 'No s\'ha pogut desar la còpia', description: result.message, key: 'auto-backup' });
    };

    const check = async () => {
      if (stopped || document.visibilityState !== 'visible') return;
      const result = await runAutoBackup();
      if (stopped || asked.current.has(result.status)) return;
      if (result.status === 'NEEDS_PERMISSION') {
        asked.current.add(result.status);
        toast({
          variant: 'warning',
          title: 'Toca fer la còpia de seguretat',
          description: 'El navegador demana permís per tornar a escriure a la carpeta de les còpies.',
          durationMs: 60_000,
          key: 'auto-backup',
          action: { label: 'Permetre', onClick: () => runAutoBackup({ userGesture: true }).then(afterClick) },
        });
      } else if (result.status === 'NEEDS_DOWNLOAD') {
        asked.current.add(result.status);
        toast({
          variant: 'info',
          title: 'Toca fer la còpia de seguretat',
          description: 'Descarrega-la i desa-la en un lloc segur (un llapis USB, el núvol…). Ja va xifrada.',
          durationMs: 60_000,
          key: 'auto-backup',
          action: { label: 'Descarregar', onClick: () => runAutoBackup({ userGesture: true }).then(afterClick) },
        });
      } else if (result.status === 'ERROR') {
        asked.current.add(result.status);
        toast({ variant: 'error', title: 'La còpia automàtica no s\'ha pogut desar', description: result.message, durationMs: 15_000, key: 'auto-backup' });
      }
    };

    const first = setTimeout(check, FIRST_CHECK_MS);
    const every = setInterval(check, CHECK_EVERY_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(every);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isDbReady, toast]);
}
