/**
 * src/components/sync/usePickClassFile.ts
 *
 * «Triar el fitxer ara» des dels avisos de sincronització: obre el selector de
 * Google perquè aquest compte doni accés al fitxer de la classe (vegeu
 * class-file-actions.ts: pickClassFileFor) i explica el resultat.
 */

import { useCallback } from 'react';
import { useToast } from '../common/Toast';
import { pickClassFileFor } from '../../services/gdrive/class-file-actions';
import { explainSyncError } from '../../services/gdrive/sync-errors';

export const PICK_CLASS_FILE_LABEL = 'Triar el fitxer ara';

export function usePickClassFile(): (groupId: string) => Promise<void> {
  const { success, error } = useToast();
  return useCallback(async (groupId: string) => {
    try {
      const outcome = await pickClassFileFor(groupId);
      if (outcome.status === 'LINKED') {
        success('Fitxer de la classe triat', 'Ja se sincronitza amb aquest compte.');
      } else if (outcome.status === 'WRONG_FILE') {
        error('Aquest no és el fitxer de la classe', `${outcome.detail} Torna-ho a provar i tria el fitxer «Notes_…» d'aquesta classe.`);
      }
    } catch (err) {
      const ex = explainSyncError(err, navigator.onLine);
      error(ex.title, ex.hint);
    }
  }, [success, error]);
}
