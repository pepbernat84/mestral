/**
 * src/components/common/useOnlineStatus.ts
 *
 * Si el navegador té connexió (events `online` / `offline`). `navigator.onLine`
 * només sap si hi ha xarxa, no si Google respon: serveix per avisar, no per
 * decidir si es pot sincronitzar (això ho fa auto-sync.ts provant-ho).
 */

import { useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void) => {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
};

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}
