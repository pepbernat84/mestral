/**
 * tests/auto-sync.test.ts
 * Sincronització automàtica: que no es perdi feina en canviar d'ordinador.
 *
 * Cada prova reprodueix un dels forats que hi havia abans:
 *  - canviar de classe durant l'espera descartava els canvis de l'anterior;
 *  - un canvi fet durant una pujada no es tornava a pujar;
 *  - tancar Mestral amb canvis pendents no en deixava constància;
 *  - en obrir una classe no es mirava Drive.
 */
import { checkAsync, check } from './helpers';
import { AutoSyncController, AutoSyncDeps } from '../src/services/gdrive/auto-sync';
import { KeyValueStorage, markPending, readPending } from '../src/services/gdrive/pending-sync';
import { Group } from '../src/types/models';
import type { SyncErrorExplanation } from '../src/services/gdrive/sync-errors';

/**
 * Espera a passes de 5 ms, i no amb un sol temporitzador. Si l'ordinador s'encalla una estona
 * (a la CI, amb diverses proves alhora), el temporitzador de la prova i els del codi que es
 * prova vencen tots junts, i es mirava el resultat abans que el codi hagués pogut acabar.
 */
const sleep = async (ms: number) => {
  for (let t = 0; t < ms; t += 5) await new Promise(r => setTimeout(r, 5));
};

class MemoryStorage implements KeyValueStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

const group = (id: string, extra: Partial<Group> = {}): Group =>
  ({ id, name: id.toUpperCase(), academicYear: '2026-2027', createdAt: '', updatedAt: '', syncEnabled: true, ...extra } as Group);

function setup(options: { groups?: Group[]; storage?: MemoryStorage; failWith?: () => unknown; syncDelayMs?: number; failOnly?: string; account?: string; canOpen?: boolean | 'error' } = {}) {
  const groups = new Map((options.groups ?? [group('a'), group('b'), group('local', { syncEnabled: false })]).map(g => [g.id, g]));
  const storage = options.storage ?? new MemoryStorage();
  const synced: string[] = [];
  let fail = options.failWith;
  const deps: AutoSyncDeps = {
    syncGroup: async id => {
      await sleep(options.syncDelayMs ?? 5);
      if (fail && (!options.failOnly || options.failOnly === id)) { const f = fail; throw f(); }
      synced.push(id);
      return { appliedRemoteChanges: 0 };
    },
    getGroup: async id => groups.get(id),
    isSignedIn: () => true,
    currentAccount: () => options.account ?? null,
    accountCanOpenClass: async () => {
      if (options.canOpen === 'error') throw Object.assign(new Error('403 insufficientPermissions'), { kind: 'DRIVE_PERMISSION_MISSING' });
      return options.canOpen === true;
    },
    isOnline: () => true,
    explainError: (err: any): SyncErrorExplanation => ({
      kind: err?.kind ?? 'NETWORK', short: 'Error', title: 'Error', hint: '', technical: String(err?.message ?? err),
      needsLogin: !!err?.needsLogin,
    } as SyncErrorExplanation),
    storage,
    debounceMs: 10,
    pollMs: 60_000,
  };
  const c = new AutoSyncController(deps);
  return { c, storage, synced, setFail: (f?: () => unknown) => { fail = f; } };
}

checkAsync('un canvi es puja i la classe deixa d\'estar pendent', async () => {
  const { c, storage, synced } = setup();
  c.notifyLocalChange(['a']);
  check('mentre espera, la classe surt com a pendent', Object.keys(readPending(storage)).join() === 'a');
  await sleep(60);
  return synced.join() === 'a' && Object.keys(readPending(storage)).length === 0 && c.getState().phase === 'IDLE';
});

checkAsync('canviar de classe abans de pujar no descarta els canvis de l\'anterior', async () => {
  const { c, storage, synced } = setup();
  c.setCurrentGroup('a');
  await sleep(30);
  synced.length = 0;
  c.notifyLocalChange(['a']);
  c.setCurrentGroup('b'); // abans dels 10 ms d'espera
  await sleep(80);
  return synced.includes('a') && synced.includes('b') && Object.keys(readPending(storage)).length === 0;
});

checkAsync('un canvi fet durant una pujada es torna a pujar', async () => {
  const { c, storage, synced } = setup({ syncDelayMs: 40 });
  c.notifyLocalChange(['a']);
  await sleep(25); // la pujada ha començat (10 ms d'espera) i encara dura
  c.notifyLocalChange(['a']);
  await sleep(200);
  return synced.filter(id => id === 'a').length === 2 && Object.keys(readPending(storage)).length === 0;
});

checkAsync('en obrir Mestral es puja el que va quedar pendent l\'última vegada', async () => {
  const storage = new MemoryStorage();
  markPending(['b'], new Date(), storage); // la sessió anterior es va tancar abans de pujar
  const { c, synced } = setup({ storage });
  c.start();
  await sleep(50);
  c.stop();
  return synced.join() === 'b' && Object.keys(readPending(storage)).length === 0;
});

checkAsync('en obrir una classe es mira Drive encara que no hi hagi canvis', async () => {
  const { c, synced } = setup();
  const phases: string[] = [];
  c.subscribe(s => phases.push(s.phase));
  c.setCurrentGroup('b');
  await sleep(40);
  return synced.join() === 'b' && phases.includes('CHECKING');
});

checkAsync('les classes només locals no es pugen ni surten com a pendents', async () => {
  const { c, storage, synced } = setup();
  c.notifyLocalChange(['local']);
  await sleep(50);
  return synced.length === 0 && Object.keys(readPending(storage)).length === 0 && c.getState().pendingGroups.length === 0;
});

checkAsync('si falla la xarxa, els canvis queden pendents i es reintenta', async () => {
  const { c, storage, setFail } = setup({ failWith: () => ({ kind: 'NETWORK', message: 'sense xarxa' }) });
  c.notifyLocalChange(['a']);
  await sleep(50);
  const stillPending = Object.keys(readPending(storage)).join() === 'a';
  const st = c.getState();
  setFail(undefined);
  c.stop();
  return stillPending && st.phase === 'ERROR' && st.pendingGroups.map(g => g.name).join() === 'A' && c.hasUnsavedChanges();
});

checkAsync('amb la sessió caducada no es reintenta sol; «Reprendre» ho puja', async () => {
  const { c, storage, synced, setFail } = setup({ failWith: () => ({ kind: 'AUTH', needsLogin: true, message: 'caducada' }) });
  c.notifyLocalChange(['a']);
  await sleep(50);
  const blocked = c.getState().phase === 'ERROR' && c.getState().error?.needsLogin === true;
  setFail(undefined); // el docent torna a iniciar la sessió
  await c.syncNow();
  return blocked && synced.join() === 'a' && Object.keys(readPending(storage)).length === 0 && c.getState().phase === 'IDLE';
});

checkAsync('avisa en tancar només si hi ha canvis per desar', async () => {
  const { c, setFail } = setup({ failWith: () => ({ kind: 'NETWORK' }) });
  const before = c.hasUnsavedChanges();
  c.notifyLocalChange(['a']);
  await sleep(40);
  const withPending = c.hasUnsavedChanges();
  setFail(undefined);
  await c.syncNow();
  c.stop();
  return before === false && withPending === true && c.hasUnsavedChanges() === false;
});

checkAsync('primer es puja la classe oberta', async () => {
  const storage = new MemoryStorage();
  markPending(['a', 'b'], new Date(), storage);
  const { c, synced } = setup({ storage });
  c.setCurrentGroup('b');
  await sleep(60);
  return synced[0] === 'b' && synced.includes('a');
});

// A quina classe pertany cada escriptura (per marcar-la com a pendent)
import { groupIdsOf } from '../src/db/native-db';
check('cada escriptura sap de quina classe és',
  groupIdsOf('grades', [{ id: 'n1', groupId: 'a' }, { id: 'n2', groupId: 'a' }, { id: 'n3', groupId: 'b' }]).join() === 'a,b'
  && groupIdsOf('groups', [{ id: 'a' }]).join() === 'a'
  && groupIdsOf('rubric_templates', [{ id: 'r1' }]).length === 0);

checkAsync('avisa en tancar just després d\'un canvi (abans que es pugi)', async () => {
  const { c } = setup({ syncDelayMs: 30 });
  c.notifyLocalChange(['a']);
  const immediately = c.hasUnsavedChanges(); // encara no s'ha recalculat res
  await sleep(120);
  return immediately && !c.hasUnsavedChanges();
});

checkAsync('en mode local (sense sessió) no avisa en tancar', async () => {
  const storage = new MemoryStorage();
  const c = new AutoSyncController({
    syncGroup: async () => ({ appliedRemoteChanges: 0 }), getGroup: async id => group(id), isSignedIn: () => false,
    isOnline: () => true, explainError: () => ({}) as any, storage, debounceMs: 10,
  });
  c.notifyLocalChange(['a']);
  await sleep(40);
  return !c.hasUnsavedChanges() && Object.keys(readPending(storage)).join() === 'a'; // queda apuntat per quan torni a entrar
});

checkAsync('un error en una classe (fitxer malmès) no atura les altres', async () => {
  const storage = new MemoryStorage();
  markPending(['a', 'b'], new Date(), storage);
  const { c, synced } = setup({ storage, failOnly: 'a', failWith: () => ({ kind: 'INVALID_FILE', message: 'format' }) });
  c.setCurrentGroup('a'); // la que falla va primer
  await sleep(60);
  c.stop();
  return synced.includes('b') && Object.keys(readPending(storage)).join() === 'a' && c.getState().phase === 'ERROR';
});

checkAsync('després d\'un error, cada nota no torna a insistir a Drive (s\'espera el reintent)', async () => {
  let calls = 0;
  const storage = new MemoryStorage();
  const c = new AutoSyncController({
    syncGroup: async () => { calls++; throw { kind: 'UNKNOWN' }; },
    getGroup: async id => group(id), isSignedIn: () => true, isOnline: () => true,
    explainError: (e: any) => ({ kind: e.kind, short: '', title: '', hint: '', technical: '', needsLogin: false }) as any,
    storage, debounceMs: 5,
  });
  c.notifyLocalChange(['a']);
  await sleep(40);
  const afterFirst = calls;
  for (let i = 0; i < 5; i++) { c.notifyLocalChange(['a']); await sleep(15); } // el docent continua posant notes
  await sleep(40);
  c.stop();
  return afterFirst === 1 && calls === 1;
});

checkAsync('ordinador compartit: una classe no es puja al Drive d\'un altre compte', async () => {
  const storage = new MemoryStorage();
  // La docent A la va sincronitzar en aquest ordinador
  const a = setup({ storage, account: 'a@centre.cat' });
  a.c.notifyLocalChange(['a']);
  await sleep(50);
  // Tanca la sessió amb un canvi pendent; hi entra la docent B
  markPending(['a'], new Date(), storage);
  const b = setup({ storage, account: 'b@centre.cat' });
  await b.c.syncNow();
  b.c.setCurrentGroup('a');
  await sleep(50);
  const st = b.c.getState();
  b.c.stop();
  return a.synced.join() === 'a' && b.synced.length === 0 && Object.keys(readPending(storage)).join() === 'a'
    && st.error?.kind === 'OTHER_ACCOUNT' && /a@centre\.cat/.test(st.error.hint);
});

checkAsync('co-tutoria: si l\'altre compte pot obrir el fitxer de la classe, sí que es sincronitza', async () => {
  const storage = new MemoryStorage();
  const a = setup({ storage, account: 'a@centre.cat' });
  a.c.notifyLocalChange(['a']);
  await sleep(50);
  markPending(['a'], new Date(), storage);
  // La co-tutora B té accés al fitxer compartit de la classe
  const b = setup({ storage, account: 'b@centre.cat', canOpen: true });
  await b.c.syncNow();
  const st = b.c.getState();
  b.c.stop();
  return b.synced.join() === 'a' && !st.error && Object.keys(readPending(storage)).length === 0;
});

checkAsync('el missatge d\'altre compte ja no recomana «Canviar de compte»', async () => {
  const storage = new MemoryStorage();
  const a = setup({ storage, account: 'a@centre.cat' });
  a.c.notifyLocalChange(['a']);
  await sleep(50);
  markPending(['a'], new Date(), storage);
  const b = setup({ storage, account: 'b@centre.cat', canOpen: false });
  await b.c.syncNow();
  const err = b.c.getState().error;
  const hint = err?.hint ?? '';
  b.c.stop();
  return /Triar el fitxer ara/.test(hint) && /No facis servir «Canviar de compte»/.test(hint)
    && err?.action === 'PICK_CLASS_FILE' && err?.groupId === 'a';
});

checkAsync('si no es pot comprovar l\'accés al fitxer, es diu el motiu real (no «altre compte»)', async () => {
  const storage = new MemoryStorage();
  const a = setup({ storage, account: 'a@centre.cat' });
  a.c.notifyLocalChange(['a']);
  await sleep(50);
  markPending(['a'], new Date(), storage);
  const b = setup({ storage, account: 'b@centre.cat', canOpen: 'error' });
  await b.c.syncNow();
  const st = b.c.getState();
  b.c.stop();
  return b.synced.length === 0 && st.error?.kind === 'DRIVE_PERMISSION_MISSING';
});

checkAsync('dues co-tutores al mateix ordinador: cadascuna pot tornar amb la seva sessió', async () => {
  const storage = new MemoryStorage();
  const a = setup({ storage, account: 'a@centre.cat' });
  a.c.notifyLocalChange(['a']);
  await sleep(50);
  a.c.stop();
  // La co-tutora B (té accés al fitxer) hi entra i sincronitza
  markPending(['a'], new Date(), storage);
  const b = setup({ storage, account: 'b@centre.cat', canOpen: true });
  await b.c.syncNow();
  b.c.stop();
  // Torna A: encara que la comprovació d'accés no respongués, ja la coneix
  markPending(['a'], new Date(), storage);
  const a2 = setup({ storage, account: 'a@centre.cat', canOpen: false });
  await a2.c.syncNow();
  const st = a2.c.getState();
  a2.c.stop();
  return b.synced.join() === 'a' && a2.synced.join() === 'a' && !st.error;
});

checkAsync('les classes només locals ni es marquen ni fan avisar en tancar', async () => {
  const { c, storage } = setup();
  c.notifyLocalChange(['local']);
  await sleep(40); // la primera vegada s'aprèn que és local
  c.notifyLocalChange(['local']);
  return !c.hasUnsavedChanges() && Object.keys(readPending(storage)).length === 0;
});

checkAsync('si en obrir Mestral no hi havia res a fer, els canvis següents es pugen', async () => {
  const { c, synced } = setup();
  c.start(); // cap classe pendent ni oberta: la primera passada no fa res
  await sleep(20);
  c.notifyLocalChange(['a']);
  await sleep(60);
  c.stop();
  return synced.join() === 'a' && c.getState().phase === 'IDLE';
});

checkAsync('després d\'entrar amb Google (abans en mode local) es puja', async () => {
  let signedIn = false;
  const storage = new MemoryStorage();
  const synced: string[] = [];
  const c = new AutoSyncController({
    syncGroup: async id => { await sleep(5); synced.push(id); return { appliedRemoteChanges: 0 }; },
    getGroup: async id => group(id), isSignedIn: () => signedIn, isOnline: () => true,
    explainError: () => ({}) as any, storage, debounceMs: 5,
  });
  c.notifyLocalChange(['a']);
  await sleep(30); // sense sessió: la passada surt de seguida
  signedIn = true;
  await c.syncNow();
  return synced.join() === 'a' && Object.keys(readPending(storage)).length === 0;
});

checkAsync('activar la còpia a Drive d\'una classe local la puja', async () => {
  const groups = [group('x', { syncEnabled: false })];
  const { c, synced } = setup({ groups });
  c.notifyLocalChange(['x']);
  await sleep(40); // és local: no es puja
  groups[0].syncEnabled = true; // el docent l'activa (escriptura a «groups»)
  c.notifyLocalChange(['x'], 'groups');
  await sleep(60);
  return synced.join() === 'x';
});

checkAsync('banc de rúbriques: es mira en arrencar i es puja quan canvia', async () => {
  let bankSyncs = 0;
  let pending = false;
  const c = new AutoSyncController({
    syncGroup: async () => ({ appliedRemoteChanges: 0 }), getGroup: async id => group(id), isSignedIn: () => true,
    isOnline: () => true, explainError: () => ({}) as any, storage: new MemoryStorage(), debounceMs: 5,
    bank: { markPending: () => { pending = true; }, isPending: () => pending, sync: async () => { bankSyncs++; pending = false; } },
  });
  c.start();
  await sleep(30);
  const atStart = bankSyncs;
  await c.syncNow(); // sense canvis al banc: no es torna a mirar
  const afterNoChange = bankSyncs;
  c.notifyLocalChange([], 'rubric_templates');
  await sleep(40);
  c.stop();
  return atStart === 1 && afterNoChange === 1 && bankSyncs === 2 && !pending;
});

checkAsync('un error del banc de rúbriques no atura les classes', async () => {
  const storage = new MemoryStorage();
  markPending(['a'], new Date(), storage);
  const synced: string[] = [];
  const c = new AutoSyncController({
    syncGroup: async id => { synced.push(id); return { appliedRemoteChanges: 0 }; }, getGroup: async id => group(id),
    isSignedIn: () => true, isOnline: () => true, explainError: () => ({}) as any, storage, debounceMs: 5,
    bank: { markPending: () => {}, isPending: () => true, sync: async () => { throw new Error('Drive ple'); } },
  });
  const warn = console.warn; console.warn = () => {};
  await c.syncNow();
  console.warn = warn;
  return synced.join() === 'a' && c.getState().phase === 'IDLE' && c.getState().error === null;
});

// ---- Auditoria de novembre de 2026: una classe que falla no pot fer esperar les altres

checkAsync('una classe que falla no endarrereix la pujada de les altres', async () => {
  const storage = new MemoryStorage();
  const { c, synced } = setup({ storage, failOnly: 'a', failWith: () => ({ kind: 'INVALID_FILE', message: 'format' }) });
  c.notifyLocalChange(['a']);
  await sleep(50); // «a» falla i queda esperant el seu reintent (15 s)
  const before = synced.length;
  c.notifyLocalChange(['b']); // el docent posa una nota en una altra classe
  await sleep(60);
  c.stop();
  return before === 0 && synced.join() === 'b' && Object.keys(readPending(storage)).join() === 'a' && c.getState().phase === 'ERROR';
}, 'la nota de «b» s\'havia de pujar de seguida');

checkAsync('la classe que falla no es torna a provar a cada nota, però «Sincronitzar» sí que ho prova', async () => {
  let callsA = 0;
  const storage = new MemoryStorage();
  const c = new AutoSyncController({
    syncGroup: async id => { if (id === 'a') { callsA++; throw { kind: 'INVALID_FILE' }; } return { appliedRemoteChanges: 0 }; },
    getGroup: async id => group(id), isSignedIn: () => true, isOnline: () => true,
    explainError: (e: any) => ({ kind: e.kind, short: '', title: '', hint: '', technical: '', needsLogin: false }) as any,
    storage, debounceMs: 5,
  });
  c.notifyLocalChange(['a']);
  await sleep(40);
  for (let i = 0; i < 4; i++) { c.notifyLocalChange(['b']); c.notifyLocalChange(['a']); await sleep(15); }
  await sleep(30);
  const auto = callsA;
  await c.syncNow();
  c.stop();
  return auto === 1 && callsA === 2;
});

checkAsync('quan la classe que fallava torna a anar bé, l\'error desapareix', async () => {
  const storage = new MemoryStorage();
  const { c, synced, setFail } = setup({ storage, failOnly: 'a', failWith: () => ({ kind: 'INVALID_FILE', message: 'format' }) });
  c.notifyLocalChange(['a']);
  await sleep(50);
  const hadError = c.getState().phase === 'ERROR';
  setFail(undefined);
  await c.syncNow();
  c.stop();
  return hadError && synced.includes('a') && c.getState().error === null && c.getState().phase === 'IDLE';
});

checkAsync('un error de tot (sense xarxa) sí que ho atura tot fins al reintent', async () => {
  let calls = 0;
  const storage = new MemoryStorage();
  const c = new AutoSyncController({
    syncGroup: async () => { calls++; throw { kind: 'OFFLINE' }; },
    getGroup: async id => group(id), isSignedIn: () => true, isOnline: () => false,
    explainError: (e: any) => ({ kind: e.kind, short: '', title: '', hint: '', technical: '', needsLogin: false }) as any,
    storage, debounceMs: 5,
  });
  c.notifyLocalChange(['a']);
  await sleep(40);
  c.notifyLocalChange(['b']);
  await sleep(40);
  c.stop();
  return calls === 1;
});

checkAsync('aturar-ho tot (abans d\'esborrar les dades) espera la sincronització en marxa i ja no en comença cap més', async () => {
  const { c, synced } = setup({ syncDelayMs: 40 });
  c.notifyLocalChange(['a']);
  await sleep(25); // «a» és a mitges
  await c.shutdown();
  const afterShutdown = synced.join();
  c.notifyLocalChange(['b']);
  await c.flush();
  await sleep(40);
  return afterShutdown === 'a' && synced.join() === 'a';
});
