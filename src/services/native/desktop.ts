/**
 * src/services/native/desktop.ts
 *
 * L'app d'escriptori (Windows/Mac, carpeta desktop/) obre aquesta mateixa web
 * en una finestra pròpia i hi afegeix unes poques ordres (vegeu
 * desktop/src/lib.rs): iniciar sessió amb Google sense que caduqui i obrir
 * enllaços al navegador del sistema.
 *
 * Es crida l'API de Tauri directament (`__TAURI_INTERNALS__.invoke`, el que fa
 * per dins el paquet @tauri-apps/api): així la web no carrega res de més.
 */

interface TauriInternals {
  invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
}

function internals(): TauriInternals | null {
  if (typeof window === 'undefined') return null;
  return ((window as any).__TAURI_INTERNALS__ as TauriInternals | undefined) ?? null;
}

/** És l'app d'escriptori (i no un navegador ni l'app d'iPhone/iPad)? */
export function isDesktopApp(): boolean {
  return internals() !== null;
}

export async function desktopInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const api = internals();
  if (!api) throw new Error('Aquesta funció només és a l\'app d\'escriptori.');
  try {
    return await api.invoke<T>(cmd, args);
  } catch (err) {
    // Rust retorna els errors com a text
    throw err instanceof Error ? err : new Error(String(err));
  }
}
