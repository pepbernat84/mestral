/**
 * src/components/sync/SyncAttentionBanner.tsx
 *
 * Franja d'avís a dalt de tot quan la còpia a Google Drive està aturada i hi
 * ha canvis que només són en aquest ordinador. És el cas en què, si el docent
 * canvia d'ordinador, li semblarà que ha perdut feina: ha de ser impossible no
 * veure-ho (el botó de la barra lateral és massa discret per a això).
 */

import React, { useState } from 'react';
import { AlertTriangle } from '../icons/Icons';
import { resumeSync, useAutoSyncState } from '../../services/gdrive/auto-sync-instance';
import { explainSyncError } from '../../services/gdrive/sync-errors';
import { PICK_CLASS_FILE_LABEL, usePickClassFile } from './usePickClassFile';
import { useOnlineStatus } from '../common/useOnlineStatus';

export const SyncAttentionBanner: React.FC = () => {
  const sync = useAutoSyncState();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const pickClassFile = usePickClassFile();
  const online = useOnlineStatus();

  // Sense connexió ja ho diu OfflineBanner (i la còpia es reprèn sola en tornar)
  if (!online) return null;
  if (sync.phase !== 'ERROR' || !sync.error || sync.pendingGroups.length === 0) return null;

  const names = sync.pendingGroups.map(g => g.name);
  const pickFor = sync.error.action === 'PICK_CLASS_FILE' ? sync.error.groupId : undefined;
  const handleResume = async () => {
    setBusy(true);
    setMessage(null);
    try {
      if (pickFor) await pickClassFile(pickFor);
      else await resumeSync();
    } catch (err) {
      setMessage(explainSyncError(err, navigator.onLine).hint);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="alert"
      data-testid="sync-attention"
      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-900 text-xs print:hidden"
    >
      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
      <p className="flex-1 min-w-[220px] leading-relaxed">
        <strong>La còpia a Google Drive està aturada</strong> ({sync.error.short.toLowerCase()}). Els canvis de{' '}
        <strong>{names.join(', ')}</strong> només són en aquest ordinador: si canvies d'ordinador, no hi seran.
        {message && <span className="block text-rose-700 mt-0.5">{message}</span>}
      </p>
      <button
        type="button"
        onClick={handleResume}
        disabled={busy}
        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50 shrink-0"
      >
        {busy ? 'Un moment…' : pickFor ? PICK_CLASS_FILE_LABEL : sync.error.needsLogin ? 'Iniciar sessió i reprendre' : 'Tornar-ho a provar'}
      </button>
    </div>
  );
};
