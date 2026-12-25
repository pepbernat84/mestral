/**
 * src/components/sync/SyncStatusBadge.tsx
 *
 * Botó d'estat de la còpia a Google Drive (barra lateral). Només MOSTRA
 * l'estat: la sincronització la fa services/gdrive/auto-sync.ts, que funciona
 * igual encara que la barra lateral estigui amagada.
 *
 *  - «Tot desat · 10:42» (verd): no queda res per pujar.
 *  - «Per desar: 5è A» (groc): hi ha canvis que encara no són a Drive.
 *  - «Còpia aturada» (vermell): sessió caducada, sense xarxa… Un clic ho explica
 *    i ho reprèn.
 */

import React, { useState, useEffect, useRef } from 'react';
import { requestConfirm } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';
import { explainSyncError } from '../../services/gdrive/sync-errors';
import { peekTokenExpiry } from '../../services/gdrive/token-store';
import { CloudConsentDialog } from './CloudConsentDialog';
import { Cloud, RefreshCw, LogIn, CheckCircle, AlertTriangle } from '../icons/Icons';
import { GoogleAuthService } from '../../services/gdrive/auth';
import { autoSync, resumeSync, useAutoSyncState } from '../../services/gdrive/auto-sync-instance';
import { nativeDb, useNativeLiveQuery } from '../../db/native-db';
import { Group } from '../../types/models';
import { isCloudSyncEnabled } from '../../services/gdrive/sync-policy';
import { GoogleUser } from '../../types/sync';
import { ConflictReviewModal } from './ConflictReviewModal';
import { PICK_CLASS_FILE_LABEL, usePickClassFile } from './usePickClassFile';
import {
  ConflictLogEntry,
  getUnresolvedConflicts,
  CONFLICTS_CHANGED_EVENT,
} from '../../services/gdrive/conflict-log';

interface SyncStatusBadgeProps {
  currentGroupId: string | null;
  onSyncComplete?: () => void;
  isCollapsed?: boolean;
}

const timeLabel = (iso?: string | null): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('ca-ES', { day: '2-digit', month: '2-digit' });
};

export const SyncStatusBadge: React.FC<SyncStatusBadgeProps> = ({
  currentGroupId,
  onSyncComplete,
  isCollapsed = false,
}) => {
  const sync = useAutoSyncState();
  const [user, setUser] = useState<GoogleUser | null>(() => GoogleAuthService.getStoredUser());
  const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);
  const [isConsentModalOpen, setIsConsentModalOpen] = useState(false);
  const [isEnablingSync, setIsEnablingSync] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [pendingConflicts, setPendingConflicts] = useState<ConflictLogEntry[]>(
    () => getUnresolvedConflicts(currentGroupId || undefined)
  );
  const lastToastedErrorRef = useRef<string | null>(null);
  const { toast } = useToast();
  const pickClassFile = usePickClassFile();

  // Cal el grup sencer (no només l'id) per saber si el docent ha autoritzat pujar-lo al núvol.
  const currentGroup = useNativeLiveQuery(async () => {
    if (!currentGroupId) return null;
    return (await nativeDb.get<Group>('groups', currentGroupId)) ?? null;
  }, [currentGroupId]);
  const isSyncAllowed = !!currentGroup && isCloudSyncEnabled(currentGroup);
  // La sessió només cal renovar-la si alguna classe va a Drive
  const usesDrive = isSyncAllowed || sync.pendingGroups.length > 0;

  // Els conflictes pendents es rellegeixen quan el registre canvia o es canvia de grup
  useEffect(() => {
    const refresh = () => setPendingConflicts(getUnresolvedConflicts(currentGroupId || undefined));
    refresh();
    window.addEventListener(CONFLICTS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(CONFLICTS_CHANGED_EVENT, refresh);
  }, [currentGroupId]);

  // Check user state on mount and storage changes
  useEffect(() => {
    const handleAuthChange = () => setUser(GoogleAuthService.getStoredUser());
    window.addEventListener('storage', handleAuthChange);
    return () => window.removeEventListener('storage', handleAuthChange);
  }, []);

  // Avís d'error un sol cop per tipus (no a cada reintent automàtic)
  useEffect(() => {
    const err = sync.error;
    if (!err) {
      lastToastedErrorRef.current = null;
      return;
    }
    // La sessió caducada ja té el seu avís («Renovar») i la franja de dalt
    if (lastToastedErrorRef.current === err.kind || err.kind === 'CONCURRENT_EDIT' || err.needsLogin) return;
    lastToastedErrorRef.current = err.kind;
    const pickFor = err.action === 'PICK_CLASS_FILE' ? err.groupId : undefined;
    toast({
      variant: err.kind === 'OFFLINE' ? 'warning' : 'error',
      title: err.title,
      description: `${err.hint} Els canvis queden desats en aquest ordinador i es pujaran quan es pugui.`,
      // Cal triar el fitxer: l'avís es queda fins que es fa (o es tanca)
      durationMs: pickFor ? 10 * 60_000 : 12_000,
      key: 'sync-error',
      ...(pickFor ? { action: { label: PICK_CLASS_FILE_LABEL, onClick: () => void pickClassFile(pickFor) } } : {}),
    });
  }, [sync.error, toast, pickClassFile]);

  // Avisa l'App quan acaba una sincronització
  const lastSuccessRef = useRef(sync.lastSuccessAt);
  useEffect(() => {
    if (sync.lastSuccessAt && sync.lastSuccessAt !== lastSuccessRef.current) onSyncComplete?.();
    lastSuccessRef.current = sync.lastSuccessAt;
  }, [sync.lastSuccessAt, onSyncComplete]);

  /**
   * Renovació de la sessió de Google ABANS que caduqui (dura 1 h). La renovació
   * necessita una finestra emergent, i el navegador només la permet just
   * després d'un clic del docent: si la demana la sincronització automàtica,
   * la bloqueja i la còpia s'atura. Avisem uns minuts abans amb un botó, que
   * és el clic que fa falta.
   */
  useEffect(() => {
    if (!user || !usesDrive) return;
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
              .then(() => { setUser(GoogleAuthService.getStoredUser()); return autoSync.syncNow(); })
              .catch(err => console.warn('[Auth] No s\'ha pogut renovar la sessió:', err?.message));
          },
        },
      });
    };
    check();
    const id = setInterval(check, 60_000);
    return () => clearInterval(id);
  }, [user, usesDrive, toast]);

  /**
   * Renovació silenciosa aprofitant un clic qualsevol del docent. Google només
   * deixa obrir la finestra de renovació dins d'un gest d'usuari; si la sessió
   * està a punt de caducar, el primer clic o tecla que faci el docent la renova
   * (la finestra s'obre i es tanca sola perquè el permís ja està donat). Cal
   * cridar-ho de manera SÍNCRONA dins del gest: cap `await` abans.
   */
  useEffect(() => {
    if (!user || !usesDrive) return;
    let lastAttempt = 0;
    const onGesture = () => {
      const expiresAt = peekTokenExpiry();
      if (!expiresAt) return;
      const left = expiresAt - Date.now();
      if (left > 10 * 60_000) return;
      if (Date.now() - lastAttempt < 2 * 60_000) return; // no insistir a cada clic
      lastAttempt = Date.now();
      GoogleAuthService.getAccessToken({ forceRenew: true })
        .then(() => {
          setUser(GoogleAuthService.getStoredUser());
          // Si la còpia s'havia aturat per la sessió, es reprèn sola
          if (autoSync.getState().error?.needsLogin) void autoSync.syncNow();
        })
        .catch(err => console.warn('[Auth] Renovació silenciosa no completada:', err?.message));
    };
    document.addEventListener('pointerdown', onGesture, true);
    document.addEventListener('keydown', onGesture, true);
    return () => {
      document.removeEventListener('pointerdown', onGesture, true);
      document.removeEventListener('keydown', onGesture, true);
    };
  }, [user, usesDrive]);

  const handleManualSyncClick = async () => {
    if (currentGroup && !isSyncAllowed) {
      setIsConsentModalOpen(true);
      return;
    }
    // Amb la còpia aturada, primer s'explica què passa i què fer
    const err = sync.error;
    if (err) {
      const pendingNames = sync.pendingGroups.map(g => g.name).join(', ');
      const ok = await requestConfirm({
        title: err.title,
        message:
          `${err.hint}` +
          (pendingNames ? `\n\nCanvis que encara no són a Drive (estan desats en aquest ordinador): ${pendingNames}.` : '') +
          `\n\nDetall tècnic: ${err.technical}`,
        confirmLabel: err.action === 'PICK_CLASS_FILE' && err.groupId ? PICK_CLASS_FILE_LABEL
          : err.needsLogin ? 'Iniciar sessió i reprendre' : 'Tornar-ho a provar',
        cancelLabel: 'Tancar',
      });
      if (!ok) return;
      if (err.action === 'PICK_CLASS_FILE' && err.groupId) {
        await pickClassFile(err.groupId);
        return;
      }
    }
    try {
      await resumeSync();
      setUser(GoogleAuthService.getStoredUser());
    } catch (loginErr) {
      const explained = explainSyncError(loginErr, navigator.onLine);
      toast({ variant: 'error', title: explained.title, description: explained.hint, durationMs: 12_000, key: 'sync-error' });
    }
  };

  /** El docent autoritza explícitament que aquesta classe pugi a Google Drive. */
  const handleEnableCloudSync = async () => {
    if (!currentGroup) return;
    setIsEnablingSync(true);
    try {
      // És un canvi del docent: la classe queda pendent i es puja de seguida
      await nativeDb.update<Group>('groups', currentGroup.id, g => ({ ...g, syncEnabled: true }));
      setIsConsentModalOpen(false);
    } catch (err) {
      toast({ variant: 'error', title: 'No s\'ha pogut activar la còpia a Drive', description: (err as Error)?.message, key: 'sync-error' });
    } finally {
      setIsEnablingSync(false);
    }
  };

  const handleLogin = async () => {
    setIsConnecting(true);
    try {
      await GoogleAuthService.getAccessToken();
      setUser(GoogleAuthService.getStoredUser());
      void autoSync.syncNow();
    } catch (err) {
      console.error('Login error:', err);
      const explained = explainSyncError(err, navigator.onLine);
      toast({ variant: 'error', title: explained.title, description: explained.hint, durationMs: 12_000, key: 'sync-error' });
    } finally {
      setIsConnecting(false);
    }
  };

  // Rendering
  if (!user) {
    return (
      <button
        type="button"
        onClick={handleLogin}
        onPointerEnter={GoogleAuthService.prepare}
        onFocus={GoogleAuthService.prepare}
        disabled={isConnecting}
        className={`flex items-center gap-2 py-1.5 px-2.5 rounded-xl text-xs font-semibold bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-700/60 transition cursor-pointer shadow-xs ${
          isCollapsed ? 'justify-center px-0 w-8 h-8' : ''
        }`}
        title="Connectar amb Google Drive per activar el guardat continu al núvol"
      >
        <LogIn className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        {!isCollapsed && <span>{isConnecting ? 'Connectant…' : 'Activar còpia al Drive'}</span>}
      </button>
    );
  }

  if (currentGroupId && currentGroup && !isSyncAllowed) {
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
          {!isCollapsed && <span className="text-xs">Només en local</span>}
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

  // ---- Què es mostra
  const pendingNames = sync.pendingGroups.map(g => g.name);
  const savedAt = timeLabel(currentGroup?.lastSyncedAt ?? sync.lastSuccessAt);
  const busy = sync.phase === 'SYNCING' || sync.phase === 'CHECKING';
  const text =
    sync.phase === 'SYNCING' ? 'Desant al Drive…'
    : sync.phase === 'CHECKING' ? 'Comprovant Drive…'
    : sync.phase === 'ERROR' ? (sync.error?.needsLogin ? 'Còpia aturada · Reprendre' : `Còpia aturada · ${sync.error?.short ?? 'Error'}`)
    : sync.phase === 'PENDING' ? (pendingNames.length === 1 ? `Per desar: ${pendingNames[0]}` : `Per desar: ${pendingNames.length} classes`)
    : savedAt ? `Tot desat · ${savedAt}` : 'Sense sincronitzar';
  const title =
    sync.phase === 'ERROR' && sync.error
      ? `${sync.error.title}. ${pendingNames.length > 0 ? `Canvis encara no pujats: ${pendingNames.join(', ')} (són en aquest ordinador). ` : ''}Fes clic per veure què passa i reprendre la còpia.`
      : sync.phase === 'PENDING'
      ? `Canvis que encara no són a Google Drive: ${pendingNames.join(', ')}. Es pujaran d'aquí a un moment. Fes clic per pujar-los ara.`
      : `Còpia automàtica a Google Drive activa${savedAt ? ` (última: ${savedAt})` : ''}. Abans de canviar d'ordinador, comprova que digui «Tot desat». Fes clic per sincronitzar ara.`;

  return (
    <div className="flex items-center space-x-1.5">
      <button
        type="button"
        onClick={handleManualSyncClick}
        disabled={busy}
        data-testid="sync-status"
        data-phase={sync.phase}
        className={`flex items-center gap-2 py-1.5 px-2.5 rounded-xl text-xs font-semibold transition cursor-pointer border shadow-xs ${
          busy
            ? 'bg-sky-950/80 text-sky-300 border-sky-800/60'
            : sync.phase === 'ERROR'
            ? 'bg-rose-950/80 text-rose-200 border-rose-700/70 hover:bg-rose-900/80'
            : sync.phase === 'PENDING'
            ? 'bg-amber-950/80 text-amber-200 border-amber-700/60 hover:bg-amber-900/80'
            : savedAt
            ? 'bg-slate-800/80 text-emerald-300 hover:text-emerald-200 border-slate-700/60 hover:bg-slate-800'
            : 'bg-slate-800/80 text-slate-400 hover:text-white border-slate-700/60 hover:bg-slate-800'
        } ${isCollapsed ? 'justify-center px-0 w-8 h-8' : ''}`}
        title={title}
        aria-label={text}
      >
        {busy ? (
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
        ) : sync.phase === 'ERROR' ? (
          <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
        ) : sync.phase === 'PENDING' ? (
          <Cloud className="w-3.5 h-3.5 text-amber-300 shrink-0 animate-pulse" />
        ) : savedAt ? (
          <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        ) : (
          <Cloud className="w-3.5 h-3.5 shrink-0 text-slate-500" />
        )}

        {!isCollapsed && (
          <span className="truncate max-w-[150px] text-xs">{text}</span>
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
          {!isCollapsed && <span className="text-xs">Revisar {pendingConflicts.length}</span>}
        </button>
      )}

      <ConflictReviewModal
        isOpen={isConflictModalOpen}
        onClose={() => setIsConflictModalOpen(false)}
        conflicts={pendingConflicts}
      />
    </div>
  );
};
