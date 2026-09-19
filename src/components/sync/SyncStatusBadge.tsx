/**
 * src/components/sync/SyncStatusBadge.tsx
 * Continuous Automatic Google Drive Sync Engine & Status Pill
 * Features:
 *  - Debounced auto-save on local DB edits (Google Docs style)
 *  - Background periodic sync for co-teaching updates
 *  - Flush on tab switch / window close
 *  - Offline fallback resilience (RGPD Local-First)
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { showNotice, requestConfirm } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';
import { explainSyncError, SyncErrorExplanation } from '../../services/gdrive/sync-errors';
import { peekTokenExpiry } from '../../services/gdrive/token-store';
import { ModalOverlay } from '../common/ModalOverlay';
import { CloudConsentDialog } from './CloudConsentDialog';
import { Cloud, RefreshCw, LogIn, LogOut, CheckCircle, AlertTriangle, ShieldAlert } from '../icons/Icons';
import { GoogleAuthService } from '../../services/gdrive/auth';
import { SyncEngine } from '../../services/gdrive/synchronizer';
import { nativeDb, purgeAllLocalData, useNativeLiveQuery } from '../../db/native-db';
import { Group } from '../../types/models';
import { isCloudSyncEnabled } from '../../services/gdrive/sync-policy';
import { SyncStatus, GoogleUser } from '../../types/sync';
import { ConflictReviewModal } from './ConflictReviewModal';
import {
  ConflictLogEntry,
  getUnresolvedConflicts,
  CONFLICTS_CHANGED_EVENT,
} from '../../services/gdrive/conflict-log';

interface SyncStatusBadgeProps {
  currentGroupId: string | null;
  onSyncComplete?: () => void;
  onPurgeComplete?: () => void;
  isCollapsed?: boolean;
}

const AUTO_SAVE_DEBOUNCE_MS = 3000; // 3 seconds idle pause before pushing to Drive
const POLL_INTERVAL_MS = 180000;    // 3 minutes background poll for co-teacher edits

export const SyncStatusBadge: React.FC<SyncStatusBadgeProps> = ({
  currentGroupId,
  onSyncComplete,
  onPurgeComplete,
  isCollapsed = false,
}) => {
  const [status, setStatus] = useState<SyncStatus>('IDLE');
  const [user, setUser] = useState<GoogleUser | null>(() => GoogleAuthService.getStoredUser());
  const [isPurgeModalOpen, setIsPurgeModalOpen] = useState(false);
  const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);
  const [isConsentModalOpen, setIsConsentModalOpen] = useState(false);
  const [isEnablingSync, setIsEnablingSync] = useState(false);
  const [pendingConflicts, setPendingConflicts] = useState<ConflictLogEntry[]>(
    () => getUnresolvedConflicts(currentGroupId || undefined)
  );
  const [statusText, setStatusText] = useState<string>('');
  /**
   * Darrer error de sincronització. Abans, al cap de 5 segons el badge tornava
   * a dir «Desat a Drive» encara que no s'hagués desat res: el docent podia
   * creure que tenia còpia al núvol i no tenir-ne. Ara l'error es queda fins
   * que una sincronització acaba bé.
   */
  const [lastError, setLastError] = useState<SyncErrorExplanation | null>(null);
  const lastToastedErrorRef = useRef<string | null>(null);
  const { toast } = useToast();

  // Cal el grup sencer (no només l'id) per saber si el docent ha autoritzat pujar-lo al núvol.
  const currentGroup = useNativeLiveQuery(async () => {
    if (!currentGroupId) return null;
    return (await nativeDb.get<Group>('groups', currentGroupId)) ?? null;
  }, [currentGroupId]);
  const isSyncAllowed = !!currentGroup && isCloudSyncEnabled(currentGroup);

  const isSyncingRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastSyncTimeRef = useRef<number>(Date.now());

  // Els conflictes pendents es rellegeixen quan el registre canvia o es canvia de grup
  useEffect(() => {
    const refresh = () => setPendingConflicts(getUnresolvedConflicts(currentGroupId || undefined));
    refresh();
    window.addEventListener(CONFLICTS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(CONFLICTS_CHANGED_EVENT, refresh);
  }, [currentGroupId]);

  // Check user state on mount and storage changes
  useEffect(() => {
    const handleAuthChange = () => {
      setUser(GoogleAuthService.getStoredUser());
    };
    window.addEventListener('storage', handleAuthChange);
    return () => window.removeEventListener('storage', handleAuthChange);
  }, []);

  const performSync = useCallback(async (isAuto = false) => {
    // Cap dada puja al núvol per a un grup que el docent no hagi autoritzat.
    if (!currentGroupId || !isSyncAllowed || isSyncingRef.current) return;

    isSyncingRef.current = true;
    setStatus('SYNCING');
    setStatusText(isAuto ? 'Desant al Drive...' : 'Sincronitzant...');

    try {
      const result = await SyncEngine.syncGroup(currentGroupId);
      lastSyncTimeRef.current = Date.now();
      setLastError(null);
      lastToastedErrorRef.current = null;

      if (result.conflicts && result.conflicts.length > 0) {
        setStatus('CONFLICT');
        setStatusText(`${result.conflicts.length} canvi(s) sobreescrit(s)`);
      } else {
        setStatus('SUCCESS');
        if (result.appliedRemoteChanges > 0) {
          setStatusText(`Rebuts ${result.appliedRemoteChanges} canvis`);
        } else {
          setStatusText('Desat a Google Drive');
        }
      }

      if (onSyncComplete) onSyncComplete();

      // Return to IDLE state after 3 seconds
      setTimeout(() => {
        setStatus('IDLE');
      }, 3200);
    } catch (err: any) {
      console.warn('[AutoSync] Sync notice:', err);
      setStatus('ERROR');
      const explained = explainSyncError(err, navigator.onLine);
      setStatusText(explained.short);
      setLastError(explained);
      // No es torna a IDLE: l'error es queda a la vista fins que una
      // sincronització acabi bé. I s'explica un cop (no a cada reintent
      // automàtic): el detall complet és al diàleg en fer clic al botó.
      if (lastToastedErrorRef.current !== explained.kind && explained.kind !== 'CONCURRENT_EDIT') {
        lastToastedErrorRef.current = explained.kind;
        toast({
          variant: explained.kind === 'OFFLINE' ? 'warning' : 'error',
          title: explained.title,
          description: `${explained.hint} Fes clic a l'avís de la barra lateral per veure'n el detall.`,
          durationMs: 12_000,
          key: 'sync-error',
        });
      }
    } finally {
      // Grace period to ignore DB changes triggered by sync engine itself
      setTimeout(() => {
        isSyncingRef.current = false;
      }, 1500);
    }
  }, [currentGroupId, isSyncAllowed, onSyncComplete]);

  /**
   * Renovació de la sessió de Google ABANS que caduqui (dura 1 h). La renovació
   * necessita una finestra emergent, i el navegador només la permet just
   * després d'un clic del docent: si la demana la sincronització automàtica,
   * la bloqueja i el badge passa a «Sessió caducada». Avisem uns minuts abans
   * amb un botó, que és el clic que fa falta.
   */
  useEffect(() => {
    if (!user || !isSyncAllowed) return;
    let warnedFor: number | null = null;
    const check = () => {
      const expiresAt = peekTokenExpiry();
      if (!expiresAt || warnedFor === expiresAt) return;
      const left = expiresAt - Date.now();
      if (left > 3 * 60_000) return;
      warnedFor = expiresAt;
      toast({
        variant: 'warning',
        title: left > 0 ? 'La sessió de Google caduca aviat' : 'La sessió de Google ha caducat',
        description: 'Renova-la amb un clic perquè la còpia a Drive no s\'aturi. Les dades són al dispositiu igualment.',
        durationMs: 5 * 60_000,
        key: 'google-session',
        action: {
          label: 'Renovar',
          onClick: () => {
            GoogleAuthService.getAccessToken()
              .then(() => { setUser(GoogleAuthService.getStoredUser()); performSync(false); })
              .catch(err => {
                const explained = explainSyncError(err, navigator.onLine);
                setStatus('ERROR'); setStatusText(explained.short); setLastError(explained);
              });
          },
        },
      });
    };
    check();
    const id = setInterval(check, 60_000);
    return () => clearInterval(id);
  }, [user, isSyncAllowed, toast, performSync]);

  /**
   * Renovació silenciosa aprofitant un clic qualsevol del docent. Google només
   * deixa obrir la finestra de renovació dins d'un gest d'usuari; si la sessió
   * està a punt de caducar, el primer clic o tecla que faci el docent la renova
   * (la finestra s'obre i es tanca sola perquè el permís ja està donat). Cal
   * cridar-ho de manera SÍNCRONA dins del gest: cap `await` abans.
   */
  useEffect(() => {
    if (!user || !isSyncAllowed) return;
    let lastAttempt = 0;
    const onGesture = () => {
      const expiresAt = peekTokenExpiry();
      if (!expiresAt) return;
      const left = expiresAt - Date.now();
      if (left > 10 * 60_000) return;
      if (Date.now() - lastAttempt < 2 * 60_000) return; // no insistir a cada clic
      lastAttempt = Date.now();
      GoogleAuthService.getAccessToken({ forceRenew: true })
        .then(() => setUser(GoogleAuthService.getStoredUser()))
        .catch(err => console.warn('[Auth] Renovació silenciosa no completada:', err?.message));
    };
    document.addEventListener('pointerdown', onGesture, true);
    document.addEventListener('keydown', onGesture, true);
    return () => {
      document.removeEventListener('pointerdown', onGesture, true);
      document.removeEventListener('keydown', onGesture, true);
    };
  }, [user, isSyncAllowed]);

  // CONTINUOUS AUTOMATIC SYNC LISTENER
  useEffect(() => {
    if (!user || !currentGroupId || !isSyncAllowed) return;

    const handleDataChange = () => {
      // If we are currently uploading, don't re-trigger from our own write
      if (isSyncingRef.current) return;

      setStatus('PENDING');
      setStatusText('Desant canvis...');

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      // Start debounce timer
      debounceTimerRef.current = setTimeout(() => {
        performSync(true);
      }, AUTO_SAVE_DEBOUNCE_MS);
    };

    window.addEventListener('mestral-db-change', handleDataChange);

    // Periodic silent sync for co-teaching updates
    pollTimerRef.current = setInterval(() => {
      if (!isSyncingRef.current && status !== 'PENDING') {
        performSync(true);
      }
    }, POLL_INTERVAL_MS);

    // Flush sync on tab hidden or page unload
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        performSync(true);
      }
    };
    const handleBeforeUnload = () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        performSync(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('mestral-db-change', handleDataChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [user, currentGroupId, isSyncAllowed, performSync, status]);

  const handleManualSyncClick = async () => {
    if (!isSyncAllowed) {
      setIsConsentModalOpen(true);
      return;
    }
    // Amb error a la vista, primer s'explica què passa i què fer; el botó del
    // diàleg torna a provar (o torna a iniciar sessió si és el que cal).
    if (status === 'ERROR' && lastError) {
      const ok = await requestConfirm({
        title: lastError.title,
        message: `${lastError.hint}\n\nDetall tècnic: ${lastError.technical}`,
        confirmLabel: lastError.needsLogin ? 'Iniciar sessió' : 'Tornar-ho a provar',
        cancelLabel: 'Tancar',
      });
      if (!ok) return;
      if (lastError.needsLogin) {
        try {
          await GoogleAuthService.getAccessToken({ selectAccount: true });
          setUser(GoogleAuthService.getStoredUser());
        } catch (loginErr: any) {
          const explained = explainSyncError(loginErr, navigator.onLine);
          setLastError(explained);
          setStatusText(explained.short);
          return;
        }
      }
    }
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    performSync(false);
  };

  /** El docent autoritza explícitament que aquesta classe pugi a Google Drive. */
  const handleEnableCloudSync = async () => {
    if (!currentGroup) return;
    setIsEnablingSync(true);
    try {
      await nativeDb.put('groups', {
        ...currentGroup,
        syncEnabled: true,
        updatedAt: new Date().toISOString(),
      });
      setIsConsentModalOpen(false);
    } catch (err) {
      console.error('Error enabling cloud sync:', err);
    } finally {
      setIsEnablingSync(false);
    }
  };

  const handleLogin = async () => {
    try {
      setStatus('SYNCING');
      setStatusText('Connectant...');
      await GoogleAuthService.getAccessToken();
      const loggedUser = GoogleAuthService.getStoredUser();
      setUser(loggedUser);
      setStatus('IDLE');
    } catch (err: any) {
      console.error('Login error:', err);
      const explained = explainSyncError(err, navigator.onLine);
      setStatus('ERROR');
      setStatusText(explained.short);
      setLastError(explained);
      toast({ variant: 'error', title: explained.title, description: explained.hint, durationMs: 12_000, key: 'sync-error' });
    }
  };

  const handleConfirmPurgeAndLogout = async () => {
    try {
      // signOut() sense argument recarregava la pàgina abans que la purga
      // hagués començat: la transacció d'IndexedDB moria amb el document i les
      // dades de l'alumnat es quedaven a l'ordinador compartit. Primer s'esborra
      // tot, i només quan la purga ha acabat es recarrega.
      GoogleAuthService.signOut(false);
      await purgeAllLocalData();
      setUser(null);
      setIsPurgeModalOpen(false);
      if (onPurgeComplete) onPurgeComplete();
      window.location.reload();
    } catch (err) {
      console.error('Purge failed:', err);
      await showNotice({
        title: "No s'han pogut esborrar totes les dades",
        message: "No tanquis el navegador sense tornar-ho a provar des d'Ajustos.",
        tone: 'error',
      });
    }
  };

  /** Text en repòs: diu la veritat sobre quan es va desar per darrera vegada. */
  const idleText = (() => {
    const at = currentGroup?.lastSyncedAt;
    if (!at) return 'Sense sincronitzar';
    const d = new Date(at);
    if (isNaN(d.getTime())) return 'Sense sincronitzar';
    const sameDay = d.toDateString() === new Date().toDateString();
    const when = sameDay
      ? d.toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString('ca-ES', { day: '2-digit', month: '2-digit' });
    return `Desat a Drive · ${when}`;
  })();
  const displayText = status === 'IDLE' ? idleText : statusText;
  const buttonTitle =
    status === 'ERROR' && lastError
      ? `${lastError.title}. Fes clic per veure què passa i tornar-ho a provar.`
      : `Sincronització automàtica amb Google Drive activa (${idleText.toLowerCase()}). Fes clic per forçar una sincronització ara.`;

  // Rendering
  if (!user) {
    return (
      <button
        type="button"
        onClick={handleLogin}
        className={`flex items-center gap-2 py-1.5 px-2.5 rounded-xl text-xs font-semibold bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-700/60 transition cursor-pointer shadow-xs ${
          isCollapsed ? 'justify-center px-0 w-8 h-8' : ''
        }`}
        title="Connectar amb Google Drive per activar el guardat continu al núvol"
      >
        <LogIn className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        {!isCollapsed && <span>Activar còpia al Drive</span>}
      </button>
    );
  }

  if (currentGroupId && !isSyncAllowed) {
    return (
      <div className="flex items-center space-x-1.5">
        <button
          type="button"
          onClick={() => setIsConsentModalOpen(true)}
          className={`flex items-center gap-2 py-1.5 px-2.5 rounded-xl text-xs font-semibold bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-700/60 transition cursor-pointer shadow-xs ${
            isCollapsed ? 'justify-center px-0 w-8 h-8' : ''
          }`}
          title="Aquesta classe només es desa en aquest dispositiu. Fes clic per activar la còpia a Google Drive."
        >
          <Cloud className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          {!isCollapsed && <span className="text-[11px]">Només en local</span>}
        </button>

        {isConsentModalOpen && (
          <CloudConsentDialog
            groupName={currentGroup?.name ?? ''}
            isBusy={isEnablingSync}
            onCancel={() => setIsConsentModalOpen(false)}
            onConfirm={handleEnableCloudSync}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center space-x-1.5">
      {/* Continuous Sync Status Button */}
      <button
        type="button"
        onClick={handleManualSyncClick}
        disabled={status === 'SYNCING' || !currentGroupId}
        className={`flex items-center gap-2 py-1.5 px-2.5 rounded-xl text-xs font-semibold transition cursor-pointer border shadow-xs ${
          status === 'SYNCING' || status === 'PENDING'
            ? 'bg-sky-950/80 text-sky-300 border-sky-800/60'
            : status === 'SUCCESS'
            ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800/60'
            : status === 'ERROR'
            ? 'bg-amber-950/80 text-amber-300 border-amber-800/60'
            : currentGroup?.lastSyncedAt
            ? 'bg-slate-800/80 text-emerald-300 hover:text-emerald-200 border-slate-700/60 hover:bg-slate-800'
            : 'bg-slate-800/80 text-slate-400 hover:text-white border-slate-700/60 hover:bg-slate-800'
        } ${isCollapsed ? 'justify-center px-0 w-8 h-8' : ''}`}
        title={buttonTitle}
      >
        {status === 'SYNCING' || status === 'PENDING' ? (
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
        ) : status === 'SUCCESS' ? (
          <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        ) : status === 'ERROR' ? (
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        ) : (
          <Cloud className={`w-3.5 h-3.5 shrink-0 ${currentGroup?.lastSyncedAt ? 'text-emerald-400' : 'text-slate-500'}`} />
        )}

        {!isCollapsed && (
          <span className="truncate max-w-[140px] text-[11px]">
            {displayText}
          </span>
        )}
      </button>

      {/* Avís persistent: hi ha edicions que la sincronització ha sobreescrit.
          No desapareix tot sol; només quan el docent les revisa. */}
      {pendingConflicts.length > 0 && (
        <button
          type="button"
          onClick={() => setIsConflictModalOpen(true)}
          className={`flex items-center gap-1.5 py-1.5 px-2.5 rounded-xl text-xs font-bold bg-amber-950/80 text-amber-300 hover:text-amber-200 border border-amber-800/60 hover:bg-amber-900/80 transition cursor-pointer shadow-xs ${
            isCollapsed ? 'justify-center px-0 w-8 h-8' : ''
          }`}
          title={`${pendingConflicts.length} canvi(s) sobreescrit(s) per la sincronització. Fes clic per revisar-los i recuperar-los.`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          {!isCollapsed && <span className="text-[11px]">Revisar {pendingConflicts.length}</span>}
        </button>
      )}

      <ConflictReviewModal
        isOpen={isConflictModalOpen}
        onClose={() => setIsConflictModalOpen(false)}
        conflicts={pendingConflicts}
      />

      {/* SECURE PURGE CONFIRMATION MODAL */}
      {isPurgeModalOpen && (
        <ModalOverlay onClose={() => setIsPurgeModalOpen(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4 text-slate-800">
            <div className="p-3 bg-rose-100 text-rose-700 rounded-xl w-fit">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Tancar sessió i purgar dades locals?</h3>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Aquesta acció <strong>esborrarà completament totes les notes i dades d'alumnes del disc local</strong> d'aquest ordinador per garantir la màxima privadesa en equips compartits de l'escola.
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Les dades sincronitzades a la teva carpeta de Google Drive es mantenen 100% segures al núvol.
              </p>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setIsPurgeModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                Cancel·lar
              </button>
              <button
                type="button"
                onClick={handleConfirmPurgeAndLogout}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm transition flex items-center space-x-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Purgar i Tancar Sessió</span>
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
};
