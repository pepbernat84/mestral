/**
 * src/services/safety/storage-persist.ts
 *
 * Demana al navegador que NO esborri les dades de Mestral pel seu compte.
 *
 * Per defecte, el navegador pot buidar l'emmagatzematge d'una web quan el disc
 * s'omple (i Safari, al cap d'uns dies sense obrir-la). La feina que encara no
 * és a Drive —o tota, en una classe només local— desapareixeria sense avís.
 * Amb l'emmagatzematge «persistent», només l'esborra el docent.
 *
 * El navegador pot dir que no (o preguntar-ho, a Firefox): no es pot forçar.
 */

export type StoragePersistence = 'persistent' | 'best-effort' | 'unknown';

let lastKnown: StoragePersistence = 'unknown';

export async function ensurePersistentStorage(): Promise<StoragePersistence> {
  try {
    const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (!storage?.persist || !storage.persisted) return (lastKnown = 'unknown');
    const granted = (await storage.persisted()) || (await storage.persist());
    return (lastKnown = granted ? 'persistent' : 'best-effort');
  } catch {
    return (lastKnown = 'unknown');
  }
}

/** El que es va saber l'última vegada (per al diagnòstic). */
export function storagePersistence(): StoragePersistence {
  return lastKnown;
}
