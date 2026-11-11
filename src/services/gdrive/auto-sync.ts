/**
 * src/services/gdrive/auto-sync.ts
 *
 * Sincronització automàtica amb Google Drive: decideix QUAN i QUÈ se
 * sincronitza. El COM és a synchronizer.ts.
 *
 * Abans vivia dins el botó de la barra lateral i tenia forats que feien
 * perdre feina en canviar d'ordinador:
 *  - només es pujava la classe oberta: canviar de classe durant l'espera
 *    descartava els canvis de l'anterior;
 *  - els canvis fets durant una pujada no es tornaven a pujar;
 *  - si es tancava Mestral abans d'acabar, no en quedava constància;
 *  - en obrir Mestral (a l'altre ordinador) no es baixava res fins al cap de
 *    3 minuts.
 *
 * Ara:
 *  - cada canvi del docent marca la seva classe com a pendent (pending-sync.ts,
 *    sobreviu a tancar el navegador) i es pugen TOTES les pendents;
 *  - la marca només s'esborra si no hi ha hagut canvis durant la pujada;
 *  - en obrir Mestral i en obrir una classe, primer es mira Drive;
 *  - en tancar amb canvis pendents, el navegador pregunta (vegeu
 *    installAutoSync) i mentrestant es puja;
 *  - un error d'una classe (fitxer malmès, sense permís) no atura les altres;
 *  - en un ordinador compartit, una classe no es puja mai al Drive d'un altre
 *    compte (pending-sync.ts: syncAccountOf).
 *
 * El controlador no toca ni la finestra ni Drive directament (`AutoSyncDeps`):
 * es pot provar amb imitacions.
 */

import type { Group } from '../../types/models';
import type { SyncErrorExplanation } from './sync-errors';
import { isCloudSyncEnabled } from './sync-policy';
import {
  KeyValueStorage,
  clearPendingIfUnchanged,
  forgetPending,
  markPending,
  pendingGroupIds,
  pendingSeq,
  setSyncAccount,
  syncAccountsOf,
} from './pending-sync';

export type AutoSyncPhase =
  /** Tot desat. */
  | 'IDLE'
  /** Hi ha canvis que encara no són a Drive (s'hi pujaran d'aquí a un moment). */
  | 'PENDING'
  /** Pujant canvis. */
  | 'SYNCING'
  /** Mirant si a Drive hi ha canvis d'un altre ordinador o d'un co-tutor. */
  | 'CHECKING'
  /** La còpia està aturada (sessió caducada, sense connexió…). */
  | 'ERROR';

export interface AutoSyncState {
  phase: AutoSyncPhase;
  /** Classes amb canvis que encara no són a Drive (només les que tenen còpia a Drive). */
  pendingGroups: { id: string; name: string }[];
  /** Classe que s'està sincronitzant ara. */
  activeGroupId: string | null;
  error: SyncErrorExplanation | null;
  /** Última sincronització que ha anat bé (ISO). */
  lastSuccessAt: string | null;
  /** Canvis rebuts de Drive a l'última sincronització. */
  lastAppliedRemote: number;
}

export interface AutoSyncDeps {
  syncGroup: (groupId: string) => Promise<{ appliedRemoteChanges: number }>;
  getGroup: (groupId: string) => Promise<Group | undefined>;
  /** Hi ha un compte de Google (encara que la sessió hagi caducat). */
  isSignedIn: () => boolean;
  /** Correu del compte actual (per no barrejar classes de comptes diferents). */
  currentAccount?: () => string | null;
  /**
   * El compte actual pot obrir el fitxer de Drive de la classe (és co-tutor de la
   * classe). Aleshores no és un ordinador compartit: les dades ja són seves també.
   */
  accountCanOpenClass?: (groupId: string) => Promise<boolean>;
  isOnline: () => boolean;
  explainError: (err: unknown, online: boolean) => SyncErrorExplanation;
  storage?: KeyValueStorage | null;
  now?: () => Date;
  /** Espera després de l'últim canvi abans de pujar (abans 3 s). */
  debounceMs?: number;
  /** Cada quan es mira Drive per si hi ha canvis d'un co-tutor. */
  pollMs?: number;
  /**
   * Banc de rúbriques (rubric-bank-sync.ts): es sincronitza en arrencar, a
   * cada comprovació periòdica i quan canvia. Un error del banc no atura les classes.
   */
  bank?: {
    markPending: () => void;
    isPending: () => boolean;
    sync: () => Promise<unknown>;
  };
}

/** Reintents després d'un error: 15 s, 30 s, 1 min, 2 min, 5 min (màxim). */
export const RETRY_DELAYS_MS = [15_000, 30_000, 60_000, 120_000, 300_000];

/**
 * Errors que afecten totes les classes (no té sentit provar-ne cap altra):
 * sense sessió, sense xarxa, Drive ple, configuració. Els altres (fitxer
 * malmès, sense permís en una classe compartida…) són d'una sola classe.
 */
function isGlobalError(e: SyncErrorExplanation): boolean {
  return e.needsLogin || e.kind === 'OFFLINE' || e.kind === 'QUOTA' || e.kind === 'ORIGIN_NOT_AUTHORIZED';
}

/** Com es va iniciar una passada: les automàtiques respecten l'espera entre reintents. */
type RunKind = 'auto' | 'user';

export class AutoSyncController {
  private readonly deps: AutoSyncDeps & {
    now: () => Date;
    debounceMs: number;
    pollMs: number;
    currentAccount: () => string | null;
  };
  private state: AutoSyncState = {
    phase: 'IDLE',
    pendingGroups: [],
    activeGroupId: null,
    error: null,
    lastSuccessAt: null,
    lastAppliedRemote: 0,
  };
  private listeners = new Set<(s: AutoSyncState) => void>();
  private currentGroupId: string | null = null;
  /** Classes per mirar a Drive encara que no tinguin canvis locals. */
  private toCheck = new Set<string>();
  private running: Promise<void> | null = null;
  private rerun = false;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private retryIndex = 0;
  /** El reintent programat és per un error de tot (sessió, xarxa…): mentrestant no es prova res. */
  private globalRetry = false;
  /**
   * Classes amb un error PROPI (fitxer malmès, sense permís…): cadascuna espera el
   * seu reintent. Abans un sol reintent ho aturava tot: una classe que no es podia
   * desar feia esperar fins a 5 minuts la pujada de les notes de TOTES les altres.
   */
  private classRetry = new Map<string, { until: number; fails: number; account: string | null; error: SyncErrorExplanation }>();
  private stopped = false;
  private lastCheckAt = 0;
  private refreshVersion = 0;
  /** Classes que se sap que són només locals (no cal ni marcar-les). */
  private localOnly = new Set<string>();
  /** Cal mirar el banc de rúbriques a Drive en la propera passada. */
  private bankDue = true;

  constructor(deps: AutoSyncDeps) {
    this.deps = {
      debounceMs: 1000,
      pollMs: 180_000,
      now: () => new Date(),
      currentAccount: () => null,
      ...deps,
    } as AutoSyncController['deps'];
  }

  // ---------------------------------------------------------------- estat

  getState(): AutoSyncState {
    return this.state;
  }

  subscribe(listener: (s: AutoSyncState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private set(patch: Partial<AutoSyncState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(l => l(this.state));
  }

  // (amb `storage` sense definir, pending-sync fa servir localStorage)
  private pendingIds(): string[] {
    return pendingGroupIds(this.deps.storage);
  }

  /** Torna a calcular les classes pendents (només les que van a Drive) i la fase. */
  async refresh(): Promise<void> {
    const version = ++this.refreshVersion;
    const groups: { id: string; name: string }[] = [];
    for (const id of this.pendingIds()) {
      const g = await this.deps.getGroup(id);
      if (g && !g.isDeleted && isCloudSyncEnabled(g)) {
        groups.push({ id, name: g.name });
        this.localOnly.delete(id);
      } else if (g && !g.isDeleted) {
        this.localOnly.add(id);
      }
    }
    if (version !== this.refreshVersion) return; // n'hi ha una de més nova
    this.set({ pendingGroups: groups, phase: this.computePhase(groups.length) });
  }

  private computePhase(pendingCount: number): AutoSyncPhase {
    if (this.running && this.state.activeGroupId) {
      return this.state.phase === 'CHECKING' || this.state.phase === 'SYNCING' ? this.state.phase : 'SYNCING';
    }
    if (this.state.error && this.deps.isSignedIn()) return 'ERROR';
    return pendingCount > 0 ? 'PENDING' : 'IDLE';
  }

  /**
   * Hi ha feina que encara no és a Drive (per avisar en tancar). Sense sessió
   * de Google (mode local) no s'avisa: no s'hi puja res igualment.
   */
  hasUnsavedChanges(): boolean {
    if (!this.deps.isSignedIn()) return false;
    return (
      this.state.pendingGroups.length > 0 ||
      this.debounceTimer !== null || // un canvi de fa un instant, encara esperant
      (this.running !== null && this.state.phase === 'SYNCING')
    );
  }

  // ---------------------------------------------------------------- entrades

  /** Arrenca: puja el que va quedar pendent l'última vegada i mira la classe oberta. */
  start(): void {
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => {
      if (this.currentGroupId) this.toCheck.add(this.currentGroupId);
      this.bankDue = true;
      void this.run('auto');
    }, this.deps.pollMs);
    void this.refresh().then(() => this.run('auto'));
  }

  stop(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.pollTimer = this.debounceTimer = this.retryTimer = null;
    this.globalRetry = false;
  }

  /**
   * Atura-ho tot i espera que acabi la sincronització que hi hagi en marxa. Per
   * abans d'esborrar les dades de l'ordinador: una sincronització a mitges les
   * tornaria a escriure després d'esborrades.
   */
  async shutdown(): Promise<void> {
    this.stopped = true;
    this.stop();
    try { await this.running; } catch { /* ja s'ha registrat */ }
  }

  /** La classe oberta ha canviat: es mira Drive abans que el docent hi treballi. */
  setCurrentGroup(groupId: string | null): void {
    if (groupId === this.currentGroupId) return;
    this.currentGroupId = groupId;
    if (groupId) {
      this.toCheck.add(groupId);
      void this.run('auto');
    }
  }

  /**
   * Canvis del docent (no de la mateixa sincronització) en aquestes classes.
   * `store`: si és el de les classes, potser s'ha activat o desactivat la còpia.
   */
  notifyLocalChange(groupIds: string[], store?: string): void {
    if ((store === 'rubric_templates' || store === 'comment_phrases') && this.deps.bank) {
      this.deps.bank.markPending();
      this.bankDue = true;
      this.scheduleRun();
      return;
    }
    if (store === 'groups') groupIds.forEach(id => this.localOnly.delete(id));
    const ids = groupIds.filter(id => !this.localOnly.has(id));
    if (ids.length === 0) return;
    markPending(ids, this.deps.now(), this.deps.storage);
    // Només cal recalcular la llista si hi entra una classe nova (no a cada tecla)
    if (ids.some(id => !this.state.pendingGroups.some(g => g.id === id))) void this.refresh();
    this.scheduleRun();
  }

  private scheduleRun(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.run('auto');
    }, this.deps.debounceMs);
  }

  /** Puja ara, sense esperar (pestanya amagada, tancar, tornar la connexió). */
  flush(): Promise<void> {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    return this.run('user');
  }

  /** Clic del docent («Sincronitzar», «Reprendre»): oblida els reintents i ho prova ara. */
  syncNow(): Promise<void> {
    this.retryIndex = 0;
    this.globalRetry = false;
    this.classRetry.clear();
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.set({ error: null });
    if (this.currentGroupId) this.toCheck.add(this.currentGroupId);
    return this.flush();
  }

  /** En tornar a la pestanya: si fa estona que no es mira Drive, es mira. */
  checkIfStale(maxAgeMs = 60_000): void {
    if (!this.currentGroupId) return;
    if (this.deps.now().getTime() - this.lastCheckAt < maxAgeMs) return;
    this.toCheck.add(this.currentGroupId);
    void this.run('auto');
  }

  // ---------------------------------------------------------------- feina

  private run(kind: RunKind): Promise<void> {
    // Després d'un error de tot (sessió, xarxa…), les passades automàtiques esperen
    // el reintent programat (si no, cada nota posada tornaria a insistir a Drive)
    if (kind === 'auto' && this.retryTimer && this.globalRetry) return Promise.resolve();
    if (this.stopped) return this.running ?? Promise.resolve();
    if (this.running) {
      this.rerun = true;
      return this.running;
    }
    this.running = (async () => {
      // Sense aquesta espera, una passada sense res a fer (cap classe, sense
      // sessió) acabaria abans de l'assignació de `this.running`: el `finally`
      // el posaria a null massa d'hora i quedaria «en marxa» per sempre (el
      // botó es quedava en «Per desar» i no es pujava res fins a recarregar).
      await Promise.resolve();
      let pass: RunKind = kind;
      try {
        do {
          this.rerun = false;
          if (!this.deps.isSignedIn()) break;
          const pending = this.pendingIds();
          const targets: string[] = [];
          const add = (id: string | null) => { if (id && !targets.includes(id)) targets.push(id); };
          // Primer la classe oberta, després les altres pendents, després les que s'han de mirar
          if (this.currentGroupId && (pending.includes(this.currentGroupId) || this.toCheck.has(this.currentGroupId))) add(this.currentGroupId);
          pending.forEach(add);
          this.toCheck.forEach(add);
          this.toCheck.clear();
          const account = this.deps.currentAccount();
          let globalError: SyncErrorExplanation | null = null;
          for (const id of targets) {
            if (this.stopped) break;
            // Una classe que ha fallat fa poc espera el seu reintent; les altres, no
            const waiting = this.classRetry.get(id);
            if (pass === 'auto' && waiting && waiting.account === account && waiting.until > this.deps.now().getTime()) continue;
            const error = await this.syncOne(id, pending.includes(id));
            if (!error) {
              this.classRetry.delete(id);
              continue;
            }
            if (isGlobalError(error)) {
              globalError = error; // afectarà les altres igual
              break;
            }
            const fails = (waiting?.fails ?? 0) + 1;
            const delay = RETRY_DELAYS_MS[Math.min(fails - 1, RETRY_DELAYS_MS.length - 1)];
            this.classRetry.set(id, { fails, account, error, until: this.deps.now().getTime() + delay });
          }
          pass = 'auto'; // si cal una altra volta, ja no és «ara mateix»
          if (this.stopped) break;
          if (globalError) {
            this.set({ error: globalError });
            this.scheduleRetry(globalError);
            break; // el reintent programat continuarà (no insistir ara)
          }
          this.retryIndex = 0;
          const classError = this.classRetry.values().next().value?.error ?? null;
          this.set({ error: classError });
          this.scheduleClassRetry();
          await this.syncBank(); // el banc no depèn de cap classe
        } while (this.rerun);
      } finally {
        this.running = null;
        this.set({ activeGroupId: null });
        await this.refresh();
      }
    })();
    return this.running;
  }

  /** Banc de rúbriques: si toca. Els errors només es registren (es tornarà a provar). */
  private async syncBank(): Promise<void> {
    const bank = this.deps.bank;
    if (!bank || !(this.bankDue || bank.isPending())) return;
    this.bankDue = false;
    try {
      // `false`: no tocava (cap classe a Drive encara): es mirarà a la propera passada
      if ((await bank.sync()) === false) this.bankDue = true;
    } catch (err) {
      this.bankDue = true;
      console.warn('[AutoSync] No s\'ha pogut sincronitzar el banc de rúbriques:', (err as Error)?.message ?? err);
    }
  }

  /** Sincronitza una classe. Retorna l'error, o null si ha anat bé (o no calia). */
  private async syncOne(groupId: string, hasLocalChanges: boolean): Promise<SyncErrorExplanation | null> {
    const group = await this.deps.getGroup(groupId);
    if (!group || group.isDeleted || !isCloudSyncEnabled(group)) {
      // Classe esborrada o només local: no hi ha res a pujar
      forgetPending(groupId, this.deps.storage);
      if (group && !group.isDeleted) this.localOnly.add(groupId);
      return null;
    }
    // Ordinador compartit: la classe es desa al Drive d'un altre compte
    const account = this.deps.currentAccount();
    // Comptes que ja l'han sincronitzada aquí (co-tutores al mateix ordinador)
    const known = syncAccountsOf(groupId, this.deps.storage);
    const owner = account && known.length > 0 && !known.includes(account) ? known[known.length - 1] : null;
    // (cas real, octubre de 2026: una classe en co-tutoria quedava bloquejada amb
    //  «es desa al Drive d'un altre compte» i el missatge suggeria «Canviar de
    //  compte», que l'hauria separat en dos fitxers. Si el compte actual ja pot
    //  obrir el fitxer de la classe, és co-tutor: es sincronitza amb normalitat.)
    let canOpen: boolean | null = null;
    if (account && owner && owner !== account) {
      try {
        canOpen = (await this.deps.accountCanOpenClass?.(groupId)) === true;
      } catch (err) {
        // No s'ha pogut comprovar (sessió, permís de Drive...): es diu el motiu real,
        // no «un altre compte», que faria pensar en una altra cosa
        return { ...this.deps.explainError(err, this.deps.isOnline()), groupId };
      }
    }
    if (account && owner && owner !== account && !canOpen) {
      return {
        kind: 'OTHER_ACCOUNT',
        short: 'Altre compte',
        title: `«${group.name}»: aquest compte encara no pot obrir el fitxer de la classe`,
        hint:
          `Amb la sessió de ${account}, Mestral encara no pot obrir el fitxer de Google Drive d'aquesta classe ` +
          `(en aquest ordinador l'ha desat abans ${owner}). Per seguretat no s'hi ha desat res. ` +
          `Si ${account} també treballa en aquesta classe, prem «Triar el fitxer ara» i, a la finestra de Google, ` +
          'tria el fitxer «Notes_…» d\'aquesta classe (pot ser a «Compartit amb mi» o a «El meu Drive»). ' +
          'No facis servir «Canviar de compte»: crearia una còpia separada. Els canvis segueixen desats en aquest ordinador.',
        technical: `owner=${owner} current=${account}`,
        needsLogin: false,
        action: 'PICK_CLASS_FILE',
        groupId,
      };
    }
    const seq = pendingSeq(groupId, this.deps.storage);
    this.set({ activeGroupId: groupId, phase: hasLocalChanges || seq > 0 ? 'SYNCING' : 'CHECKING' });
    try {
      const result = await this.deps.syncGroup(groupId);
      clearPendingIfUnchanged(groupId, seq, this.deps.storage);
      if (account) setSyncAccount(groupId, account, this.deps.storage);
      if (groupId === this.currentGroupId) this.lastCheckAt = this.deps.now().getTime();
      this.set({ lastSuccessAt: this.deps.now().toISOString(), lastAppliedRemote: result.appliedRemoteChanges });
      return null;
    } catch (err) {
      return { ...this.deps.explainError(err, this.deps.isOnline()), groupId };
    }
  }

  private scheduleRetry(explained: SyncErrorExplanation): void {
    // Sessió caducada: cal el docent; reintentar no serveix
    if (explained.needsLogin) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const delay = RETRY_DELAYS_MS[Math.min(this.retryIndex, RETRY_DELAYS_MS.length - 1)];
    this.retryIndex++;
    this.globalRetry = true;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.globalRetry = false;
      // Les classes que esperaven també es tornen a provar
      this.classRetry.forEach((_, id) => this.toCheck.add(id));
      void this.run('auto');
    }, delay);
  }

  /** Programa el reintent de la classe amb error que toca abans. */
  private scheduleClassRetry(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.globalRetry = false;
    if (this.classRetry.size === 0) return;
    const next = Math.min(...[...this.classRetry.values()].map(r => r.until));
    const delay = Math.max(1000, next - this.deps.now().getTime());
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      const nowMs = this.deps.now().getTime();
      // (tinguin o no canvis per pujar: també cal tornar a mirar-les)
      this.classRetry.forEach((r, id) => { if (r.until <= nowMs) this.toCheck.add(id); });
      void this.run('auto');
    }, delay);
  }
}

/**
 * Connecta el controlador amb el navegador: canvis de la base de dades,
 * pestanya amagada o visible, connexió recuperada, i avís en tancar.
 */
export function installAutoSync(controller: AutoSyncController, target: Window = window): () => void {
  const onDbChange = (e: Event) => {
    const detail = (e as CustomEvent).detail as { store?: string; groupIds?: string[]; origin?: string } | undefined;
    if (!detail || detail.origin === 'sync') return;
    controller.notifyLocalChange(detail.groupIds ?? [], detail.store);
  };
  const onVisibility = () => {
    if (target.document.visibilityState === 'hidden') void controller.flush();
    else controller.checkIfStale();
  };
  const onOnline = () => void controller.flush();
  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    if (!controller.hasUnsavedChanges()) return;
    void controller.flush();
    // El navegador pregunta «Segur que vols sortir?» (el text el posa ell)
    e.preventDefault();
    e.returnValue = '';
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === 'mestral_sync_pending_v1') void controller.refresh();
  };
  target.addEventListener('mestral-db-change', onDbChange);
  target.document.addEventListener('visibilitychange', onVisibility);
  target.addEventListener('online', onOnline);
  target.addEventListener('beforeunload', onBeforeUnload);
  target.addEventListener('storage', onStorage);
  return () => {
    target.removeEventListener('mestral-db-change', onDbChange);
    target.document.removeEventListener('visibilitychange', onVisibility);
    target.removeEventListener('online', onOnline);
    target.removeEventListener('beforeunload', onBeforeUnload);
    target.removeEventListener('storage', onStorage);
  };
}
