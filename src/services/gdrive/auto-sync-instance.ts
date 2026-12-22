/**
 * src/services/gdrive/auto-sync-instance.ts
 *
 * La sincronització automàtica de l'app (una sola, sigui on sigui que es
 * mostri l'estat). Vegeu auto-sync.ts.
 */

import { syncAttachments } from '../attachments/attachment-service';
import { useSyncExternalStore } from 'react';
import { AutoSyncController, AutoSyncState } from './auto-sync';
import { SyncEngine } from './synchronizer';
import { GoogleAuthService } from './auth';
import { usesAppSignIn } from './native-auth';
import { explainSyncError } from './sync-errors';
import { nativeDb } from '../../db/native-db';
import { Group } from '../../types/models';
import { bankPendingSeq, markBankPending } from '../rubrics/rubric-bank-sync';
import { syncRubricBankWithDrive } from '../rubrics/rubric-bank-drive';
import { GoogleDriveClient } from './client';

export const autoSync = new AutoSyncController({
  syncGroup: async groupId => {
    // A la web, renovar la sessió obre una finestra de Google, i el navegador
    // només la deixa obrir just després d'un clic. En segon pla no s'intenta:
    // la còpia s'atura amb «Reprendre» (les apps la renoven soles).
    if (!usesAppSignIn() && !GoogleAuthService.isAuthenticated()) {
      throw new Error('Not authenticated: la sessió de Google ha caducat');
    }
    const result = await SyncEngine.syncGroup(groupId);
    // Les fotos i els PDF van a part, sense fer esperar el «Tot desat» de les notes
    void syncAttachments(groupId);
    return result;
  },
  getGroup: groupId => nativeDb.get<Group>('groups', groupId),
  isSignedIn: () => !!GoogleAuthService.getStoredUser(),
  currentAccount: () => GoogleAuthService.getStoredUser()?.email?.toLowerCase() || null,
  accountCanOpenClass: async groupId => {
    if (!usesAppSignIn() && !GoogleAuthService.isAuthenticated()) return false;
    const group = await nativeDb.get<Group>('groups', groupId);
    if (!group?.driveFileId) return false;
    const details = await GoogleDriveClient.getFileDetails(group.driveFileId);
    return !!details && !details.trashed;
  },
  isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine),
  explainError: explainSyncError,
  bank: {
    markPending: () => markBankPending(),
    isPending: () => bankPendingSeq() > 0,
    sync: async () => {
      if (!usesAppSignIn() && !GoogleAuthService.isAuthenticated()) return false; // com les classes: sense finestres en segon pla
      return syncRubricBankWithDrive();
    },
  },
});

// Funcions estables: React no s'ha de tornar a subscriure a cada pintada
const subscribe = (listener: () => void) => autoSync.subscribe(listener);
const getSnapshot = () => autoSync.getState();

export function useAutoSyncState(): AutoSyncState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * «Reprendre» la còpia a Drive (botó de la barra lateral o avís). Si la sessió
 * ha caducat, primer es torna a iniciar (cal cridar-ho des d'un clic: Google
 * només obre la finestra dins un gest del docent).
 */
export async function resumeSync(): Promise<void> {
  if (autoSync.getState().error?.needsLogin || !GoogleAuthService.isAuthenticated()) {
    await GoogleAuthService.getAccessToken({ selectAccount: true });
  }
  await autoSync.syncNow();
}
