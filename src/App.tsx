/**
 * src/App.tsx
 * Master Application Container with Security Fixes, Toast Error System, and all Features
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { nativeDb, useNativeLiveQuery, listenToOtherTabs } from './db/native-db';
import { sortActivityColumns } from './services/activities/column-order';
import { studentNamingFor } from './services/students/student-names';
import { StudentNamingProvider } from './components/common/StudentNaming';
import { seedCompleteDemoData, DEMO_GROUP_ID } from './db/demo-data';
import { ensureActivityCodes, saveGrade } from './db/operations';
import { Group, Student, Activity, Grade } from './types/models';
import { GoogleAuthService, GoogleUserInfo } from './services/gdrive/auth';
import { usesAppSignIn } from './services/gdrive/native-auth';
import { SYNC_NOTICE_EVENT, SyncNotice, describeSyncNotice } from './services/gdrive/sync-notices';
import { ensureDailySnapshotsForAll } from './services/safety/class-snapshots';
import { LoginScreen } from './components/auth/LoginScreen';
import { ensurePersistentStorage } from './services/safety/storage-persist';
import { BackupService, RESTORE_CONFIRM, restoreSummary } from './services/backup/backup-service';
import { ToastProvider, useToast } from './components/common/Toast';
import { Sidebar } from './components/layout/Sidebar';
import { GradingGrid } from './components/grading/GradingGrid';
import { GestibImportModal } from './components/gestib/GestibImportModal';
import { NewGroupModal } from './components/modals/NewGroupModal';
import { NewActivityModal } from './components/modals/NewActivityModal';
import { CopyActivitiesModal } from './components/modals/CopyActivitiesModal';
import { useAutoBackup } from './components/backup/useAutoBackup';
import { ShareStructureModal } from './components/structure/ShareStructureModal';
import { ImportStructureModal } from './components/structure/ImportStructureModal';
import { ShareGroupModal } from './components/modals/ShareGroupModal';
import { DriveClassesModal } from './components/sync/DriveClassesModal';
import { findImportableDriveClasses } from './services/gdrive/drive-discovery';
import { RubricRepositoryModal } from './components/rubrics/RubricRepositoryModal';
import { GroupSettingsModal } from "./components/modals/GroupSettingsModal";
import { AppSettingsModal } from "./components/modals/AppSettingsModal";
import { StudentListModal } from "./components/modals/StudentListModal";

import { AboutModal } from './components/modals/AboutModal';
import { FeedbackModal } from './components/modals/FeedbackModal';
import { StudentReportModal } from './components/reports/StudentReportModal';
import { InstructionsPage } from './components/help/InstructionsPage';
import { CooperativeGroupsModal } from './components/cooperative/CooperativeGroupsModal';
import { GradeValue, CooperativeGroupSet, CooperativeTeam } from './types/models';
import { Sparkles, FolderPlus, FileSpreadsheet, BookOpen, MestralLogo, Smartphone, Cloud, ChevronDown } from './components/icons/Icons';
import { ClassSwitcher } from './components/layout/ClassSwitcher';
import { TrashModal } from './components/modals/TrashModal';
import { ClassroomTools } from './components/classroom/ClassroomTools';
import { readRecent, touchRecent, writeRecent } from './services/groups/recent-groups';
import { usePwaInstall } from './hooks/usePwaInstall';
import { PwaInstallModal } from './components/pwa/PwaInstallModal';
import { PasswordDialogHost } from './components/common/PasswordDialog';
import { DialogHost, requestConfirm } from './components/common/ConfirmDialog';
import { placeTeamsOnDesks } from './services/seating/team-placement';
import { autoSync } from './services/gdrive/auto-sync-instance';
import { installAutoSync } from './services/gdrive/auto-sync';
import { forgetSyncAccounts } from './services/gdrive/pending-sync';
import { SyncAttentionBanner } from './components/sync/SyncAttentionBanner';
import { OfflineBanner } from './components/sync/OfflineBanner';
import { isCloudSyncEnabled } from './services/gdrive/sync-policy';
import { DISPLAY_EVENT, textScale } from './services/a11y/display';


// ==========================================
// Inner component: has access to ToastContext
// ==========================================
/** Última classe oberta en aquest navegador (per tornar-hi en obrir l'app). */
const LAST_GROUP_KEY = 'mestral_last_group';
/** Darrera vista (Graella, Per activitat, Assistència…): en tornar a obrir, la mateixa. */
const LAST_VIEW_KEY = 'mestral_last_view';
const VIEWS = ['GRID', 'SEATING', 'CARDS', 'OBSERVATIONS', 'ATTENDANCE', 'SUBJECTS', 'ACTIVITY', 'PLANNER'] as const;

/**
 * «Continuar en mode local» es recorda en aquest dispositiu. Abans anava a
 * sessionStorage i cada vegada que s'obria Mestral tornava a sortir la pantalla
 * d'entrada (el docent pensava «on són les meves classes?»).
 */
const LOCAL_MODE_KEY = 'mestral_local_mode';
function readLocalMode(): boolean {
  try {
    return localStorage.getItem(LOCAL_MODE_KEY) === 'true' || sessionStorage.getItem(LOCAL_MODE_KEY) === 'true' || sessionStorage.getItem('nc_local_mode') === 'true';
  } catch {
    return false;
  }
}
function rememberLocalMode(on: boolean): void {
  try {
    if (on) localStorage.setItem(LOCAL_MODE_KEY, 'true');
    else localStorage.removeItem(LOCAL_MODE_KEY);
    sessionStorage.removeItem(LOCAL_MODE_KEY);
    sessionStorage.removeItem('nc_local_mode');
  } catch { /* sense emmagatzematge: només aquesta vegada */ }
}

const AppInner: React.FC = () => {
  const { success, error: toastError, info, toast } = useToast();

  /**
   * Avís de versió nova. El service worker és «xarxa primer»: qui obre l'app
   * ja rep l'última versió. Però qui la té oberta tot el dia continua
   * executant el codi antic fins que recarrega, i amb una classe compartida
   * això pot barrejar versions. Quan el worker nou pren el control, avisem.
   */
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    // Sense controlador previ és la primera instal·lació, no una actualització.
    if (!navigator.serviceWorker.controller) return;
    const onControllerChange = () => {
      toast({
        variant: 'info',
        title: 'Hi ha una versió nova de Mestral',
        description: 'Actualitza per tenir les últimes millores. No perdràs res: les dades són al dispositiu.',
        durationMs: 60_000,
        key: 'app-update',
        action: { label: 'Actualitzar', onClick: () => window.location.reload() },
      });
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    return () => navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
  }, [toast]);
  const pwa = usePwaInstall();
  const [currentUser, setCurrentUser] = useState<GoogleUserInfo | null>(() => GoogleAuthService.getStoredUser());
  const [isLocalMode, setIsLocalMode] = useState<boolean>(readLocalMode);

  const handleLoginSuccess = (user: GoogleUserInfo) => {
    setCurrentUser(user);
    setIsLocalMode(false);
    rememberLocalMode(false);
    success('Sessió iniciada', `Benvingut/da ${user.name || user.email}!`);
    // Puja el que hagi quedat pendent i mira la classe oberta
    void autoSync.syncNow();
  };

  const handleContinueOffline = () => {
    setIsLocalMode(true);
    rememberLocalMode(true);
    // Només el primer cop: després ja ho diu la barra lateral («Mode local»), i
    // l'avís tapava la capçalera cada vegada que s'entrava (revisió visual).
    try {
      if (localStorage.getItem('mestral_local_mode_explained') !== '1') {
        info('Mode local', 'Tot es desa en aquest dispositiu. Per tenir còpia a Google Drive, inicia la sessió amb Google.');
        localStorage.setItem('mestral_local_mode_explained', '1');
      }
    } catch { /* sense emmagatzematge: no cal insistir */ }
  };

  /**
   * Canvi de compte de Google conservant les classes d'aquest ordinador.
   *
   * PER QUÈ EXISTEIX: les dades viuen al navegador, no al compte, així que
   * canviar de compte és possible, però el docent havia d'encertar quin botó de
   * sortir prémer (el de purga esborrava tot) i les classes quedaven apuntant al
   * fitxer del Drive antic, que el compte nou no pot llegir. Aquí es fa en ordre:
   * còpia de seguretat opcional, desenllaç dels fitxers antics i tria de compte.
   */
  const handleSwitchAccount = async () => {
    const ok = await requestConfirm({
      title: 'Canviar de compte de Google?',
      message:
        'Les classes, notes i rúbriques es queden en aquest ordinador: no se n\'esborra cap.\n\n' +
        'El que canvia és el núvol: es crearà una còpia nova al Drive del compte nou. Els fitxers del compte anterior es queden allà (els pots esborrar tu mateix quan comprovis que tot hi és).\n\n' +
        'Si tenies classes compartides amb un co-tutor, les hauràs de tornar a compartir des del compte nou.',
      confirmLabel: 'Continuar',
    });
    if (!ok) return;

    const wantsBackup = await requestConfirm({
      title: 'Vols descarregar una còpia de seguretat abans?',
      message: 'És la manera segura de no dependre de res mentre es fa el canvi. La còpia es xifra amb una contrasenya que tries tu.',
      confirmLabel: 'Descarregar còpia',
      cancelLabel: 'Continuar sense còpia',
    });
    if (wantsBackup) {
      const exported = await BackupService.exportBackup();
      if (!exported) return; // ha cancel·lat la contrasenya: no seguim a mitges
    }

    // Les classes passen al compte nou (vegeu pending-sync.ts: syncAccountOf)
    forgetSyncAccounts();
    // Desenllaçar les classes del fitxer del compte anterior: el compte nou no
    // el pot llegir, i així la propera sincronització en crea un de nou net.
    const allGroups = await nativeDb.getAll<Group>('groups');
    for (const g of allGroups) {
      if (!g.driveFileId && !g.lastSyncedAt) continue;
      const { driveFileId, lastSyncedAt, ...rest } = g;
      await nativeDb.put('groups', { ...rest, updatedAt: new Date().toISOString() } as Group);
    }

    try {
      await GoogleAuthService.getAccessToken({ selectAccount: true, forceRenew: true });
      const newUser = GoogleAuthService.getStoredUser();
      setCurrentUser(newUser);
      setIsLocalMode(false);
      success(
        'Compte canviat',
        `Ara fas servir ${newUser?.email ?? 'el compte nou'}. Les classes es tornaran a desar al seu Google Drive.`
      );
    } catch (err: any) {
      GoogleAuthService.signOut(false);
      setCurrentUser(null);
      toastError(
        'No s\'ha completat el canvi de compte',
        `${err?.message ?? 'Error desconegut'} Les teves classes segueixen en aquest ordinador: inicia sessió amb el compte que vulguis.`
      );
    }
  };

  const handleSignOut = async () => {
    // Amb canvis que encara no són a Drive, primer s'avisa (i s'intenta pujar-los)
    if (autoSync.hasUnsavedChanges()) {
      await autoSync.flush();
      const pending = autoSync.getState().pendingGroups.map(g => g.name);
      if (pending.length > 0) {
        const ok = await requestConfirm({
          title: 'Hi ha canvis que encara no són a Google Drive',
          message:
            `${pending.join(', ')}: aquests canvis només són en aquest ordinador. ` +
            'Si tanques la sessió i obres Mestral en un altre ordinador, no hi seran.\n\n' +
            'Es quedaran desats aquí i es pujaran quan tornis a iniciar la sessió en aquest ordinador.',
          confirmLabel: 'Tancar la sessió igualment',
          cancelLabel: 'Esperar',
          danger: true,
        });
        if (!ok) return;
      }
    }
    GoogleAuthService.signOut(false);
    setCurrentUser(null);
    setIsLocalMode(false);
    rememberLocalMode(false);
    info('Sessió tancada', 'Has tancat la sessió correctament.');
  };

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [currentView, setCurrentView] = useState<'GRADING' | 'INSTRUCTIONS'>('GRADING');
  const [isNewGroupModalOpen, setIsNewGroupModalOpen] = useState(false);
  const [isNewActivityModalOpen, setIsNewActivityModalOpen] = useState(false);
  const [isGestibImportModalOpen, setIsGestibImportModalOpen] = useState(false);
  const [isCopyActivitiesOpen, setIsCopyActivitiesOpen] = useState(false);
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  /** Activitats marcades en obrir la còpia (des del menú d'una columna). */
  const [copyActivityIds, setCopyActivityIds] = useState<string[] | undefined>(undefined);
  const [isShareStructureOpen, setIsShareStructureOpen] = useState(false);
  const [isImportStructureOpen, setIsImportStructureOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isDriveClassesOpen, setIsDriveClassesOpen] = useState(false);
  const driveCheckedForRef = useRef<string | null>(null);
  const [isRubricRepoOpen, setIsRubricRepoOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isReportsModalOpen, setIsReportsModalOpen] = useState(false);
  const [isGroupSettingsOpen, setIsGroupSettingsOpen] = useState(false);
  const [groupSettingsFocus, setGroupSettingsFocus] = useState<'subjects' | undefined>(undefined);
  /** Capçalera, indicadors i filtres plegats per deixar més espai a la graella (es recorda). */
  const [isTopCollapsed, setIsTopCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem('mestral_top_collapsed') === '1'; } catch { return false; }
  });
  const toggleTopCollapsed = () =>
    setIsTopCollapsed(prev => {
      try { localStorage.setItem('mestral_top_collapsed', prev ? '0' : '1'); } catch { /* sense emmagatzematge: només aquesta sessió */ }
      return !prev;
    });
  const [isAppSettingsOpen, setIsAppSettingsOpen] = useState(false);
  const [isStudentListOpen, setIsStudentListOpen] = useState(false);
  const [isCooperativeModalOpen, setIsCooperativeModalOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  // Lletra gran (Configuració > Aspecte): la barra de dalt del mòbil es queda només amb el que cal
  const [bigText, setBigText] = useState(() => textScale() > 1);
  useEffect(() => {
    const onDisplay = () => setBigText(textScale() > 1);
    window.addEventListener(DISPLAY_EVENT, onDisplay);
    return () => window.removeEventListener(DISPLAY_EVENT, onDisplay);
  }, []);
  const [activeSection, setActiveSection] = useState<'GRID' | 'SEATING' | 'CARDS' | 'OBSERVATIONS' | 'ATTENDANCE' | 'SUBJECTS' | 'ACTIVITY' | 'PLANNER'>(() => {
    try {
      const saved = localStorage.getItem(LAST_VIEW_KEY);
      return (VIEWS as readonly string[]).includes(saved ?? '') ? (saved as typeof VIEWS[number]) : 'GRID';
    } catch { return 'GRID'; }
  });
  useEffect(() => {
    try { localStorage.setItem(LAST_VIEW_KEY, activeSection); } catch { /* només aquesta sessió */ }
  }, [activeSection]);
  /** Classes obertes darrerament (les primeres del canviador de classe). */
  const [recentGroupIds, setRecentGroupIds] = useState<string[]>(() => readRecent());
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleRestoreFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // (des del menú lateral es restaurava directament, sense preguntar)
    if (await requestConfirm(RESTORE_CONFIRM)) await handleRestoreBackup(file);
    e.target.value = '';
  };

  // Listen for IndexedDB errors dispatched by useNativeLiveQuery
  useEffect(() => {
    const handleDbError = (e: Event) => {
      const msg = (e as CustomEvent).detail?.message ?? 'Error desconegut a la base de dades.';
      toastError("Error de la base de dades local", msg);
    };
    window.addEventListener('mestral-db-error', handleDbError);
    return () => {
      window.removeEventListener('mestral-db-error', handleDbError);
    };
  }, [toastError]);

  // Avisos de la sincronització sobre el fitxer de Drive d'una classe (sync-notices.ts):
  // fitxer desaparegut, adoptat o còpies unificades. Es queden fins que el docent els tanca.
  useEffect(() => {
    const onNotice = (e: Event) => {
      const notice = (e as CustomEvent<SyncNotice>).detail;
      if (!notice) return;
      const { title, description } = describeSyncNotice(notice);
      toast({
        variant: notice.kind === 'FILE_RECREATED' || notice.kind === 'COTUTOR_SILENT' ? 'warning' : 'info',
        title,
        description,
        durationMs: 10 * 60_000,
        key: `sync-notice-${notice.groupId}-${notice.kind}`,
      });
    };
    window.addEventListener(SYNC_NOTICE_EVENT, onNotice);
    return () => window.removeEventListener(SYNC_NOTICE_EVENT, onNotice);
  }, [toast]);

  // Còpia diària de cada classe dins Mestral (services/safety): en obrir i, si es
  // queda obert, cada hora (així també hi ha la del dia següent)
  useEffect(() => {
    const run = () => { void ensureDailySnapshotsForAll().catch(err => console.warn('[Còpies]', err)); };
    const first = window.setTimeout(run, 4000);
    const hourly = window.setInterval(run, 60 * 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(hourly); };
  }, []);

  useEffect(() => {
    GoogleAuthService.initGoogleClient().catch(err => {
      console.warn('[Auth] Google client init failed:', err);
    });
  }, []);

  /**
   * Avís si Mestral no s'està servint de manera segura.
   *
   * Sense HTTPS no hi ha `crypto.subtle` (les còpies xifrades deixen de funcionar),
   * ni service worker, ni inici de sessió amb Google. Val més dir-ho a la cara el
   * primer dia que no que un docent ho descobreixi el dia que necessita la còpia.
   */
  useEffect(() => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      toastError(
        'Connexió no segura',
        "Aquesta pàgina no s'està servint amb https://. Les còpies de seguretat xifrades " +
        "i l'inici de sessió amb Google no funcionaran. Avisa qui administri el servidor."
      );
    }
  }, [toastError]);

  // ---- Backup handlers with Toast feedback ----
  const handleExportBackup = useCallback(async () => {
    try {
      // En cancel·lar el diàleg de contrasenya no s'ha descarregat res: abans
      // es mostrava igualment «exportada correctament», cosa que enganyava el docent.
      const exported = await BackupService.exportBackup();
      if (exported) {
        success('Còpia de seguretat exportada', 'El fitxer xifrat s\'ha descarregat correctament.');
      }
    } catch (err: any) {
      toastError('Error en exportar la còpia', err?.message);
    }
  }, [success, toastError]);

  const handleRestoreBackup = useCallback(async (file: File) => {
    try {
      const res = await BackupService.restoreBackupFromFile(file);
      success('Còpia de seguretat restaurada', restoreSummary(res));
    } catch (err: any) {
      toastError('Error en restaurar la còpia', err?.message);
    }
  }, [success, toastError]);


  // Reactive Native IndexedDB queries
  // `groupsQuery` és undefined mentre IndexedDB encara no ha respost. Cal distingir-ho
  // d'una llista buida real: si no, el primer render sempre sembla "base de dades buida".
  const groupsQuery = useNativeLiveQuery(async () => {
    const list = await nativeDb.getAll<Group>('groups');
    // Per nom (abans sortien en l'ordre intern de la base de dades)
    return list
      .filter(g => !g.isDeleted)
      .sort((a, b) => a.name.localeCompare(b.name, 'ca', { numeric: true, sensitivity: 'base' }));
  }, []);
  const isDbReady = groupsQuery !== undefined;

  // Còpies de seguretat automàtiques (si el docent les ha activades a Configuració)
  useAutoBackup(isDbReady);

  // Sincronització automàtica amb Google Drive (services/gdrive/auto-sync.ts):
  // funciona encara que la barra lateral estigui amagada. En arrencar, puja el
  // que va quedar pendent l'última vegada.
  useEffect(() => {
    if (!isDbReady) return;
    listenToOtherTabs(); // canvis fets en una altra pestanya de Mestral
    void ensurePersistentStorage(); // que el navegador no esborri les dades pel seu compte
    const uninstall = installAutoSync(autoSync);
    autoSync.start();
    return () => {
      uninstall();
      autoSync.stop();
    };
  }, [isDbReady]);

  // En obrir una classe, primer es mira Drive (pot haver-hi feina feta en un altre ordinador)
  useEffect(() => {
    if (isDbReady) autoSync.setCurrentGroup(selectedGroupId);
  }, [isDbReady, selectedGroupId]);

  /**
   * En iniciar sessió, mirem si al Drive hi ha classes que no tenim aquí (un
   * ordinador nou, o una classe que ens han compartit) i ho diem. Un cop per
   * compte; el docent sempre ho pot tornar a mirar des de «Classes al Drive».
   */
  useEffect(() => {
    if (!currentUser || !isDbReady) return;
    if (driveCheckedForRef.current === currentUser.email) return;
    // Amb la sessió caducada (web: dura 1 h) caldria la finestra de Google, i el
    // navegador la bloqueja si no ve d'un clic. Ja es mirarà quan es renovi.
    if (!usesAppSignIn() && !GoogleAuthService.isAuthenticated()) return;
    driveCheckedForRef.current = currentUser.email;
    findImportableDriveClasses()
      .then(result => {
        if (result.candidates.length === 0) return;
        const n = result.candidates.length;
        const shared = result.candidates.filter(c => c.sharedBy).length;
        toast({
          variant: 'info',
          title: n === 1 ? 'Hi ha 1 classe al teu Drive que no tens aquí' : `Hi ha ${n} classes al teu Drive que no tens aquí`,
          description: shared > 0 ? `${shared} ${shared === 1 ? 'és compartida' : 'són compartides'} per altres docents.` : undefined,
          durationMs: 30_000,
          key: 'drive-classes',
          action: { label: 'Veure', onClick: () => setIsDriveClassesOpen(true) },
        });
      })
      .catch(err => console.warn('[Drive] No s\'han pogut consultar les classes del Drive:', err?.message));
  }, [currentUser, isDbReady, toast]);

  const groups = groupsQuery || [];

  // Classe acabada de crear o importar: encara no és a `groups` (la llista es
  // rellegeix un instant després). Sense això, l'efecte de sota la trobava a faltar
  // i tornava a la classe anterior: crear una classe no hi entrava.
  const justCreatedGroupRef = useRef<string | null>(null);
  const openNewGroup = (id: string) => {
    justCreatedGroupRef.current = id;
    setSelectedGroupId(id);
  };

  // En obrir l'app, la classe que el docent tenia oberta (abans sempre la primera)
  useEffect(() => {
    if (selectedGroupId && selectedGroupId === justCreatedGroupRef.current) {
      if (!groups.some(g => g.id === selectedGroupId)) return; // encara arribant
      justCreatedGroupRef.current = null;
    }
    if (groups.length > 0 && (!selectedGroupId || !groups.some(g => g.id === selectedGroupId))) {
      let remembered: string | null = null;
      try { remembered = localStorage.getItem(LAST_GROUP_KEY); } catch { /* sense emmagatzematge */ }
      setSelectedGroupId(remembered && groups.some(g => g.id === remembered) ? remembered : groups[0].id);
    } else if (groups.length === 0) {
      setSelectedGroupId(null);
    }
  }, [groups, selectedGroupId]);

  useEffect(() => {
    if (!selectedGroupId) return;
    try { localStorage.setItem(LAST_GROUP_KEY, selectedGroupId); } catch { /* sense emmagatzematge: només aquesta sessió */ }
    setRecentGroupIds(prev => {
      const next = touchRecent(prev, selectedGroupId);
      writeRecent(next);
      return next;
    });
  }, [selectedGroupId]);

  const studentsRaw = useNativeLiveQuery(async () => {
    if (!selectedGroupId) return [];
    const list = await nativeDb.queryByIndex<Student>('students', 'groupId', selectedGroupId);
    return list.filter(s => !s.isDeleted);
  }, [selectedGroupId]);

  const activities = useNativeLiveQuery(async () => {
    if (!selectedGroupId) return [];
    const list = await nativeDb.queryByIndex<Activity>('activities', 'groupId', selectedGroupId);
    // Ordre de columnes: el que hagi triat el docent o, si no, per data i codi
    return sortActivityColumns(list.filter(a => !a.isDeleted));
  }, [selectedGroupId]) || [];

  const grades = useNativeLiveQuery(async () => {
    if (!selectedGroupId) return [];
    const list = await nativeDb.queryByIndex<Grade>('grades', 'groupId', selectedGroupId);
    return list.filter(g => !g.isDeleted);
  }, [selectedGroupId]) || [];

  const currentGroup = groups.find(g => g.id === selectedGroupId);

  // Format i ordre dels noms segons els ajustos de la classe (per llinatges o per nom)
  const studentNaming = React.useMemo(
    () => studentNamingFor(currentGroup),
    [currentGroup?.studentNameFormat, currentGroup?.studentSortBy] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const students = React.useMemo(() => studentNaming.sort(studentsRaw || []), [studentsRaw, studentNaming]);

  // Migració única per grup: congela els codis de fórmula (A1, A2...) de les
  // activitats que encara no en tenen, respectant la numeració que tenien fins ara.
  useEffect(() => {
    if (!selectedGroupId) return;
    ensureActivityCodes(selectedGroupId).catch(err => {
      console.warn("[ActivityCodes] No s'han pogut assignar els codis de fórmula:", err);
    });
  }, [selectedGroupId]);

  
  // La classe de demostració només es carrega quan el docent ho demana des de
  // la pantalla de benvinguda. Abans es sembrava sola al primer accés i un
  // docent nou es trobava una classe amb alumnes inventats, on podia començar
  // a posar notes de veritat.
  const handleSeedDemoData = async () => {
    const demoGroupId = await seedCompleteDemoData();
    openNewGroup(demoGroupId);
  };

  /**
   * Recàrrega manual de la demo. Substitueix el contingut del grup "6è Primària A"
   * de demostració; la resta de classes no es toquen. Demanam confirmació perquè
   * les notes que el docent hagi posat dins la demo sí que es perden.
   */
  const handleReloadDemoData = async () => {
    const hasDemoGroup = groups.some(g => g.id === DEMO_GROUP_ID);
    if (hasDemoGroup) {
      const ok = await requestConfirm({
        title: 'Restaurar la classe de demostració?',
        message: 'Les notes i activitats que hagis afegit dins la demo «6è Primària A» es perdran i tornaran als valors d\'exemple. Les teves altres classes no es toquen.',
        confirmLabel: 'Restaurar la demo',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await handleSeedDemoData();
      success('Demo recarregada', 'La classe de demostració "6è Primària A" s\'ha restaurat.');
    } catch (err: any) {
      toastError('Error en carregar la demo', err?.message);
    }
  };

  const handleUpdateGroupCooperativeSets = async (sets: CooperativeGroupSet[]) => {
    if (!currentGroup) return;
    const updatedGroup: Group = {
      ...((await nativeDb.get<Group>('groups', currentGroup.id)) ?? currentGroup),
      cooperativeSets: sets,
      updatedAt: new Date().toISOString(),
    };
    await nativeDb.put('groups', updatedGroup);
  };

  const handleSaveGradeFromCooperative = async (studentId: string, activityId: string, val: GradeValue | null) => {
    if (!currentGroup) return;
    // Passa pel mateix camí transaccional que la graella: abans duplicava la lògica
    // amb ids generats a mà i podia crear dos registres per a la mateixa cel·la.
    try {
      await saveGrade(
        studentId,
        activityId,
        currentGroup.id,
        val,
        undefined,
        GoogleAuthService.getStoredUser()?.email
      );
    } catch (err: any) {
      toastError('La nota NO s\'ha desat', err?.message ?? 'Error desconegut en desar la nota.');
    }
  };

  const handleApplyCooperativeToSeating = async (teams: CooperativeTeam[]) => {
    if (!currentGroup) return;
    const currentSeating = currentGroup.seatingChart || {
      rows: 5,
      cols: 6,
      activeDesks: [],
      assignments: {},
    };

    // Cada equip a una illa de taules que es toquin (abans s'omplien en fila
    // índia, i un equip de 4 quedava repartit per mitja classe).
    const newAssignments = placeTeamsOnDesks(
      currentSeating.activeDesks ?? [],
      currentSeating.assignments ?? {},
      teams.map(t => ({ id: t.id, memberIds: t.members.map(m => m.studentId) }))
    );

    const updatedGroup: Group = {
      ...((await nativeDb.get<Group>('groups', currentGroup.id)) ?? currentGroup),
      seatingChart: {
        ...currentSeating,
        assignments: newAssignments,
      },
      updatedAt: new Date().toISOString(),
    };
    await nativeDb.put('groups', updatedGroup);
    success('Plànol actualitzat', 'Els equips cooperatius s\'han distribuït a les taules de l\'aula.');
  };

  // AUTH GUARD: If not logged in and not in explicit offline mode, show Login Screen
  if (!currentUser && !isLocalMode) {
    return (
      <LoginScreen
        onLoginSuccess={handleLoginSuccess}
        onContinueOffline={handleContinueOffline}
      />
    );
  }

  return (
    <StudentNamingProvider value={studentNaming}>
    <div className="app-page flex h-screen overflow-hidden bg-slate-100/70 text-slate-900 font-sans">
      {/* Amb teclat, el primer Tab ofereix botar el menú lateral */}
      <a
        href="#contingut"
        onClick={e => { e.preventDefault(); document.getElementById('contingut')?.focus(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[10001] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-white focus:text-sky-800 focus:font-semibold focus:shadow-lg print:hidden"
      >
        Saltar al contingut
      </a>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleRestoreFileSelect}
        className="hidden"
      />

      {/* Desktop & Mobile Deep Navy Sidebar */}
      <div className="print:hidden">
        <Sidebar
          groups={groups}
          selectedGroupId={selectedGroupId}
          currentView={currentView}
          activeSection={activeSection}
          onSectionChange={setActiveSection}
          onViewChange={setCurrentView}
          onSelectGroup={setSelectedGroupId}
          recentGroupIds={recentGroupIds}
          onOpenTrash={() => setIsTrashOpen(true)}
          onOpenClassroomTools={() => setIsToolsOpen(true)}
          onOpenNewGroup={() => setIsNewGroupModalOpen(true)}
          onOpenNewActivity={() => setIsNewActivityModalOpen(true)}
          onOpenGestibImport={() => setIsGestibImportModalOpen(true)}
          onOpenCopyActivities={() => { setCopyActivityIds(undefined); setIsCopyActivitiesOpen(true); }}
          onOpenShareStructure={() => setIsShareStructureOpen(true)}
          onOpenImportStructure={() => setIsImportStructureOpen(true)}
          onOpenRubricRepository={() => setIsRubricRepoOpen(true)}
          onOpenReportsModal={() => setIsReportsModalOpen(true)}
          onOpenGroupSettings={() => setIsGroupSettingsOpen(true)}
          onOpenAppSettings={() => setIsAppSettingsOpen(true)}
          onOpenStudentList={() => setIsStudentListOpen(true)}
          onOpenCooperativeGroups={() => setIsCooperativeModalOpen(true)}
          onOpenShareModal={() => setIsShareModalOpen(true)}
          onOpenDriveClasses={currentUser ? () => setIsDriveClassesOpen(true) : undefined}
          onOpenAboutModal={() => setIsAboutModalOpen(true)}
          onOpenFeedback={() => setIsFeedbackOpen(true)}
          onExportBackup={handleExportBackup}
          onRestoreBackupClick={() => fileInputRef.current?.click()}
          currentUser={currentUser}
          isLocalMode={isLocalMode}
          onSignOut={handleSignOut}
          onPromptSignIn={() => {
            setIsLocalMode(false);
            rememberLocalMode(false);
          }}
          onSyncComplete={() => {}}
          onInstallPwa={!pwa.isInstalled && !pwa.isStandalone ? pwa.handleInstallClick : undefined}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(prev => !prev)}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />
      </div>

      {/* Main Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Mobile Header Bar */}
        <div className="lg:hidden flex items-center justify-between px-4 py-2.5 safe-top bg-[#0c2440] text-white border-b border-slate-800 shrink-0 print:hidden">
          <div className="flex items-center space-x-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-2.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              title="Obrir menú de navegació"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <MestralLogo size={26} />
            {/* Amb la lletra gran no hi cap tot: abans que tallar el nom de la classe, fora el de l'app */}
            {!bigText && <span className="font-bold text-sm tracking-tight">Mestral</span>}
          </div>
          <div className="flex items-center justify-end space-x-2 min-w-0 flex-1 pl-2">
            {!pwa.isInstalled && !pwa.isStandalone && (
              <button
                type="button"
                onClick={pwa.handleInstallClick}
                className="btn btn-primary btn-sm shrink-0"
                title="Instal·lar Mestral al dispositiu"
                aria-label="Instal·lar Mestral"
              >
                <Smartphone size={14} />
                {!bigText && <span>Instal·lar</span>}
              </button>
            )}
            {currentGroup ? (
              <ClassSwitcher
                groups={groups}
                currentGroupId={selectedGroupId}
                recent={recentGroupIds}
                onSelect={setSelectedGroupId}
                onCreate={() => setIsNewGroupModalOpen(true)}
                tone="dark"
                testId="class-switcher-mobile"
                triggerClassName="flex items-center gap-1 h-9 px-2.5 rounded-lg text-xs font-semibold text-sky-200 bg-slate-800/60 hover:bg-slate-800 max-w-[150px] min-w-0"
                renderTrigger={({ current }) => (
                  <>
                    <span className="truncate">{current?.name}</span>
                    <ChevronDown size={14} className="shrink-0" />
                  </>
                )}
              />
            ) : (
              <span className="text-xs font-semibold text-sky-300">Quadern Docent</span>
            )}
          </div>
        </div>

        {/* Còpia a Drive aturada amb feina només en aquest ordinador */}
        {currentUser && <SyncAttentionBanner />}
        <OfflineBanner syncsToDrive={!!currentUser && !!currentGroup && isCloudSyncEnabled(currentGroup)} />

        {/* Scrollable Main View Area */}
        <main id="contingut" tabIndex={-1} className="outline-none flex-1 overflow-y-auto p-3 sm:p-5 lg:p-6 print:p-0 print:m-0 print:overflow-visible">
          {currentView === 'INSTRUCTIONS' ? (
            <InstructionsPage onBackToGrading={() => setCurrentView('GRADING')} />
          ) : !isDbReady ? (
            // IndexedDB encara no ha respost: ni benvinguda (semblaria buida) ni graella.
            <div className="flex items-center justify-center h-full text-xs text-slate-500">Carregant el quadern...</div>
          ) : groups.length === 0 ? (
            <div className="max-w-xl mx-auto mt-16 bg-white rounded-2xl p-8 border border-slate-200 shadow-xl text-center space-y-6 relative overflow-hidden">
              {/* Decorative accent top line */}
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-teal-400 via-cyan-500 to-sky-600" />
              <div className="flex justify-center">
                <div className="p-2 rounded-2xl ring-8 ring-sky-50/80 bg-white shadow-xs">
                  <MestralLogo size={72} className="drop-shadow-sm" />
                </div>
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-slate-800">Benvingut/da a Mestral</h2>
                <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
                  La teva eina d'avaluació docent. Sincronitza fàcilment amb Google Drive del teu compte corporatiu, gestiona co-tutories, genera butlletins per a famílies i utilitza el <strong>Banc de rúbriques</strong>.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  onClick={handleSeedDemoData}
                  className="btn btn-primary btn-sm w-full sm:w-auto justify-center"
                >
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>Carregar la classe de demostració (6è Primària A)</span>
                </button>

                <button
                  onClick={() => setIsNewGroupModalOpen(true)}
                  className="w-full sm:w-auto px-5 py-3 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl transition flex items-center justify-center space-x-2 cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>Crear classe en blanc</span>
                </button>

                {currentUser && (
                  <button
                    onClick={() => setIsDriveClassesOpen(true)}
                    className="w-full sm:w-auto px-5 py-3 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl transition flex items-center justify-center space-x-2 cursor-pointer"
                    title="Recuperar classes desades al teu Google Drive"
                  >
                    <Cloud className="w-4 h-4 text-sky-600" />
                    <span>Classes al meu Drive</span>
                  </button>
                )}

                <button
                  onClick={() => setCurrentView('INSTRUCTIONS')}
                  className="w-full sm:w-auto px-5 py-3 text-xs font-bold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-300 rounded-xl transition flex items-center justify-center space-x-2 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-sky-700" />
                  <span>Guia i tutorials</span>
                </button>
              </div>
              <p className="text-xs text-slate-500">
                Un company t'ha passat l'estructura de la seva classe?{' '}
                <button type="button" onClick={() => setIsImportStructureOpen(true)} className="font-semibold text-sky-700 hover:underline cursor-pointer">
                  Importar estructura
                </button>
              </p>
            </div>
          ) : !currentGroup ? (
            // Hi ha grups però encara no n'hi ha cap de seleccionat: passa en el
            // primer render després de recarregar (F5), abans que l'efecte de dalt
            // triï el primer grup. Abans es renderitzava la graella amb
            // `group={currentGroup!}` i l'app petava amb la pantalla en blanc.
            <div className="flex items-center justify-center h-full text-xs text-slate-500">Carregant el quadern...</div>
          ) : (
            <div className={isTopCollapsed ? 'space-y-2' : 'space-y-3'}>
              <div className={`flex items-center justify-between gap-3 ${isTopCollapsed ? 'hidden' : ''}`}>
                {/* Una sola línia: el logotip ja és a la barra lateral (i al mòbil, a la barra de dalt) */}
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
                  <h1 className="text-xl font-semibold text-slate-900 tracking-tight flex items-baseline">
                    <ClassSwitcher
                      groups={groups}
                      currentGroupId={selectedGroupId}
                      recent={recentGroupIds}
                      onSelect={setSelectedGroupId}
                      onCreate={() => setIsNewGroupModalOpen(true)}
                      testId="class-switcher-title"
                      triggerClassName="inline-flex items-center gap-1 -mx-1.5 px-1.5 rounded-lg hover:bg-slate-200/60"
                      renderTrigger={({ open, current }) => (
                        <>
                          {current?.name}
                          <ChevronDown size={18} className={`text-slate-500 self-center transition-transform ${open ? 'rotate-180' : ''}`} />
                        </>
                      )}
                    />
                    {currentGroup?.description && (
                      <span className="ml-2 text-sm font-normal text-slate-600">· {currentGroup.description}</span>
                    )}
                  </h1>
                  <p className="text-xs text-slate-600">
                    Curs {currentGroup?.academicYear} · {students.length} alumnes · {activities.filter(a => !a.isDeleted && a.evaluationType !== 'ATTENDANCE').length} activitats
                  </p>
                </div>

                <div className="flex items-center space-x-2">
                  {currentGroup.id === DEMO_GROUP_ID && (
                    <button
                      onClick={handleReloadDemoData}
                      className="hidden sm:flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition shadow-2xs"
                      title="Recarregar la classe de demostració 6è A (no afecta les teves altres classes)"
                    >
                      <span>Restaurar la classe de demostració</span>
                    </button>
                  )}

                  {students.length > 0 && (
                    <button
                      onClick={() => setIsGestibImportModalOpen(true)}
                      className="hidden sm:flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition shadow-2xs"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-sky-600" />
                      <span>Importar alumnat del GestIB</span>
                    </button>
                  )}
                </div>
              </div>

              <GradingGrid
                group={currentGroup}
                students={students}
                activities={activities}
                grades={grades}
                onAddActivity={() => setIsNewActivityModalOpen(true)}
                userEmail={GoogleAuthService.getStoredUser()?.email}
                onOpenGestibImport={() => setIsGestibImportModalOpen(true)}
                onManageSubjects={() => { setGroupSettingsFocus('subjects'); setIsGroupSettingsOpen(true); }}
                topCollapsed={isTopCollapsed}
                onToggleTop={toggleTopCollapsed}
                onCopyActivity={groups.filter(g => !g.isDeleted).length >= 2 ? id => { setCopyActivityIds([id]); setIsCopyActivitiesOpen(true); } : undefined}
                externalViewMode={activeSection}
                onViewModeChange={setActiveSection}
              />
            </div>
          )}
        </main>
      </div>

      <GroupSettingsModal
        isOpen={isGroupSettingsOpen}
        onClose={() => { setIsGroupSettingsOpen(false); setGroupSettingsFocus(undefined); }}
        group={currentGroup}
        focusSection={groupSettingsFocus}
      />
      <StudentListModal
        isOpen={isStudentListOpen}
        onClose={() => setIsStudentListOpen(false)}
        groupId={selectedGroupId!}
        students={students}
      />


      {/* Classes al Drive: FORA del bloc de sota. S'obre sobretot quan encara no
          hi ha cap classe (dispositiu nou), i dins el bloc no es mostrava mai. */}
      <DriveClassesModal
        isOpen={isDriveClassesOpen}
        onClose={() => setIsDriveClassesOpen(false)}
        onImported={ids => {
          if (ids.length > 0) openNewGroup(ids[0]);
          success(ids.length === 1 ? 'Classe importada del Drive' : `${ids.length} classes importades del Drive`, 'A partir d\'ara es mantenen sincronitzades.');
        }}
      />

      {/* Importar estructura: també sense cap classe (és una manera de començar) */}
      <ImportStructureModal
        isOpen={isImportStructureOpen}
        onClose={() => setIsImportStructureOpen(false)}
        groups={groups}
        currentGroupId={selectedGroupId}
        canUseDrive={!!currentUser}
        onImported={(group, count, isNewClass) => {
          openNewGroup(group.id);
          success(
            isNewClass ? `Classe ${group.name} creada` : count === 1 ? 'S\'ha afegit 1 activitat' : `S'han afegit ${count} activitats`,
            isNewClass
              ? `Amb ${count === 1 ? '1 activitat' : `${count} activitats`}. Ara hi pots importar l'alumnat del GestIB.`
              : `A ${group.name}.`
          );
        }}
      />

      {/* Modals */}
      {selectedGroupId && currentGroup && (
        <>
          <GestibImportModal
            isOpen={isGestibImportModalOpen}
            onClose={() => setIsGestibImportModalOpen(false)}
            groupId={currentGroup.id}
            groupName={currentGroup.name}
            existingStudents={students}
            onImportSuccess={({ added, updated }) => {
              success(
                'Importació GestIB completada',
                `${added} alumnes nous afegits${updated > 0 ? `, ${updated} actualitzats` : ''}.`
              );
            }}
          />

          <NewActivityModal
            isOpen={isNewActivityModalOpen}
            onClose={() => setIsNewActivityModalOpen(false)}
            group={currentGroup!}
            existingActivities={activities}
            onCreated={() => {
              success('Activitat creada', 'La nova activitat d\'avaluació s\'ha afegit correctament.');
            }}
          />

          {isToolsOpen && currentGroup && (
            <ClassroomTools
              groupId={currentGroup.id}
              students={students}
              activities={activities}
              resolveGradeValue={(sid, aid) => grades.find(g => g.studentId === sid && g.activityId === aid && !g.isDeleted)?.value}
              onClose={() => setIsToolsOpen(false)}
            />
          )}

          {isTrashOpen && (
            <TrashModal currentGroup={currentGroup ?? null} onClose={() => setIsTrashOpen(false)} onOpenGroup={id => { setSelectedGroupId(id); setIsTrashOpen(false); }} />
          )}

          <CopyActivitiesModal
            isOpen={isCopyActivitiesOpen}
            onClose={() => setIsCopyActivitiesOpen(false)}
            sourceGroup={currentGroup}
            groups={groups}
            initialActivityIds={copyActivityIds}
            onCopied={results => {
              const count = results.reduce((n, r) => n + r.count, 0);
              if (count === 0) return;
              const single = results.length === 1 ? results[0].group : null;
              toast({
                variant: 'success',
                title: count === 1 ? 'S\'ha copiat 1 activitat' : `S'han copiat ${count} activitats`,
                description: single ? `A ${single.name}.` : `A ${results.map(r => r.group.name).join(', ')}.`,
                durationMs: 10_000,
                ...(single ? { action: { label: `Anar a ${single.name}`, onClick: () => setSelectedGroupId(single.id) } } : {}),
              });
            }}
          />

          <ShareStructureModal
            isOpen={isShareStructureOpen}
            onClose={() => setIsShareStructureOpen(false)}
            group={currentGroup}
            currentUserEmail={currentUser?.email}
          />

          <ShareGroupModal
            isOpen={isShareModalOpen}
            onClose={() => setIsShareModalOpen(false)}
            group={currentGroup}
            onShared={() => {
              success('Co-tutoria configurada', 'El mestre convidat pot ara accedir a la classe.');
            }}
          />

          <StudentReportModal
            isOpen={isReportsModalOpen}
            onClose={() => setIsReportsModalOpen(false)}
            group={currentGroup}
            students={students}
            activities={activities}
            grades={grades}
            initialStudentId="ALL"
          />

          <CooperativeGroupsModal
            isOpen={isCooperativeModalOpen}
            onClose={() => setIsCooperativeModalOpen(false)}
            group={currentGroup}
            students={students}
            activities={activities}
            resolveGradeValue={(studentId, activityId) => {
              const g = grades.find(gr => gr.studentId === studentId && gr.activityId === activityId && !gr.isDeleted);
              return g ? g.value : null;
            }}
            onSaveGrade={handleSaveGradeFromCooperative}
            onUpdateGroupCooperativeSets={handleUpdateGroupCooperativeSets}
            onApplyToSeatingChart={handleApplyCooperativeToSeating}
          />
        </>
      )}

      {/* Standalone Rubric Repository Modal */}
      <RubricRepositoryModal
        isOpen={isRubricRepoOpen}
        onClose={() => setIsRubricRepoOpen(false)}
      />

      {/* "Sobre aquesta aplicació" Modal */}
      <FeedbackModal isOpen={isFeedbackOpen} onClose={() => setIsFeedbackOpen(false)} where="app" />

      <AboutModal
        isOpen={isAboutModalOpen}
        onClose={() => setIsAboutModalOpen(false)}
        onOpenFullInstructions={() => {
          setIsAboutModalOpen(false);
          setCurrentView('INSTRUCTIONS');
        }}
      />

      {/* Global Application Settings Modal */}
      <AppSettingsModal
        isOpen={isAppSettingsOpen}
        onClose={() => setIsAppSettingsOpen(false)}
        onInstallPwa={!pwa.isInstalled && !pwa.isStandalone ? pwa.handleInstallClick : undefined}
        currentUserEmail={currentUser?.email}
        onSwitchAccount={currentUser ? handleSwitchAccount : undefined}
      />

      {/* PWA Guided Installation Modal (iOS Safari & Manual Install) */}
      <PwaInstallModal
        isOpen={pwa.isInstallModalOpen}
        onClose={pwa.closeInstallModal}
        isIOS={pwa.isIOS}
        canInstallDirectly={pwa.canInstallDirectly}
        onInstallDirectly={pwa.handleInstallClick}
      />

      <NewGroupModal
        isOpen={isNewGroupModalOpen}
        onClose={() => setIsNewGroupModalOpen(false)}
        onCreated={(group: Group) => openNewGroup(group.id)}
      />
    </div>
    </StudentNamingProvider>
  );
};

// ==========================================
// Root export: wraps AppInner with ToastProvider
// ==========================================
export const App: React.FC = () => (
  <ToastProvider>
    <AppInner />
    {/* Diàlegs imperatius (confirmacions, textos, contrasenya): sempre muntats, els usen serveis i components */}
    <PasswordDialogHost />
    <DialogHost />
  </ToastProvider>
);

export default App;

