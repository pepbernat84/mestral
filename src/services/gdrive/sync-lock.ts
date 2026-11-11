/**
 * src/services/gdrive/sync-lock.ts
 *
 * Una sola sincronització per classe alhora, també entre pestanyes.
 *
 * Amb Mestral obert en dues pestanyes (o amb «Compartir» i la sincronització
 * automàtica coincidint), dues sincronitzacions de la mateixa classe llegien les
 * mateixes dades, fusionaven per separat i escrivien l'una damunt de l'altra: tant
 * al fitxer de Drive com a la referència de la darrera sincronització. Ara la
 * segona espera que acabi la primera i parteix del que aquella ha deixat.
 *
 * Entre pestanyes es fa amb l'API Web Locks del navegador (el pany s'allibera sol
 * si la pestanya es tanca). On no n'hi ha, queda la cua dins la mateixa pestanya.
 */

const queues = new Map<string, Promise<unknown>>();

type LockManagerLike = { request: <T>(name: string, callback: () => Promise<T>) => Promise<T> };

function browserLocks(): LockManagerLike | null {
  const locks = typeof navigator !== 'undefined' ? (navigator as unknown as { locks?: LockManagerLike }).locks : undefined;
  return locks && typeof locks.request === 'function' ? locks : null;
}

export function withClassLock<T>(groupId: string, task: () => Promise<T>, locks: LockManagerLike | null = browserLocks()): Promise<T> {
  const run = (): Promise<T> => (locks ? locks.request(`mestral-sync-${groupId}`, task) : task());
  const previous = queues.get(groupId) ?? Promise.resolve();
  const mine = previous.then(run, run); // tant si l'anterior ha anat bé com si no
  queues.set(groupId, mine);
  const forget = () => { if (queues.get(groupId) === mine) queues.delete(groupId); };
  mine.then(forget, forget);
  return mine;
}
