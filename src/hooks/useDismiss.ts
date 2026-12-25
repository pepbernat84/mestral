import { RefObject, useEffect, useRef } from 'react';

/** Tanca un menú o una finestreta en tocar a fora o amb Esc (sense tancar res més del que hi ha a sota). */
export function useDismiss(ref: RefObject<HTMLElement | null>, onDismiss: () => void, active = true): void {
  const latest = useRef(onDismiss);
  latest.current = onDismiss;
  useEffect(() => {
    if (!active) return;
    const onDown = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) latest.current(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation(); // que l'Esc no tanqui també la finestra on és
      latest.current();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [ref, active]);
}
