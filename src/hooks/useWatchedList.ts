/**
 * src/hooks/useWatchedList.ts
 *
 * Una llista que surt de les notes de la classe (què s'ha de canviar al GestIB, quines notes
 * ajustades s'han de revisar). Es torna a calcular un moment després de cada canvi, perquè
 * posar notes no l'hagi d'esperar, i `onUpdate` rep la d'abans i la nova per avisar del que
 * hi ha de nou (`null` el primer cop: el que ja hi era en obrir la classe no és cap novetat).
 */

import { DependencyList, useEffect, useRef, useState } from 'react';
import { replaceEqualDeep } from '../db/replace-equal-deep';

export function useWatchedList<T>(compute: () => T[], deps: DependencyList, onUpdate: (before: T[] | null, after: T[]) => void): T[] {
  const [list, setList] = useState<T[]>([]);
  const known = useRef<T[] | null>(null);
  const latest = useRef({ compute, onUpdate });
  latest.current = { compute, onUpdate };

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = latest.current.compute();
      latest.current.onUpdate(known.current, next);
      known.current = next;
      setList(prev => replaceEqualDeep(prev, next));
      // (el punt de partida, tot d'una: si no, el primer canvi ja semblaria d'abans d'obrir la classe)
    }, known.current ? 400 : 0);
    return () => clearTimeout(timer);
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  return list;
}
