/**
 * src/components/common/ModalOverlay.tsx
 *
 * Contenidor comú de tots els modals: fons fosc, centrat i, sobretot, el
 * comportament que cap dels vint modals tenia:
 *
 *  - Escape el tanca.
 *  - En obrir-se, el focus entra al diàleg (primer camp o control); en
 *    tancar-se, torna al botó que l'havia obert.
 *  - Tab i Shift+Tab no surten del diàleg (focus trap).
 *  - Té nom accessible: el primer títol (h1-h4) que hi hagi dins, o `label`.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: un docent amb teclat no podia tancar cap
 * modal sense el ratolí, i els lectors de pantalla anunciaven «diàleg» sense
 * dir quin. Cada modal conserva el seu contingut; només canvia l'embolcall.
 *
 * Es renderitza amb un portal a <body>: un modal obert des de dins la barra
 * lateral (sticky z-30) quedava atrapat en aquell context d'apilament i la
 * capçalera fixa de la graella (z-30, més avall al DOM) se li pintava a sobre.
 */

import React, { useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface ModalOverlayProps {
  onClose?: () => void;
  /** Nom accessible si el modal no té cap títol (h1-h4) a dins. */
  label?: string;
  /** Classes del contenidor de fons (per defecte: centrat, fosc, desenfocat). */
  className?: string;
  /** Clic al fons tanca el modal (per defecte no: evita perdre un formulari a mig omplir). */
  closeOnBackdrop?: boolean;
  children: React.ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const ModalOverlay: React.FC<ModalOverlayProps> = ({
  onClose,
  label,
  className = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4',
  closeOnBackdrop = false,
  children,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // La funció de tancar es llegeix d'una referència: si el pare la passa escrita
  // directament (`onClose={() => …}`), és nova a cada pintada, i abans això tornava
  // a executar l'efecte de sota, que en acabar retornava el focus al botó que havia
  // obert el modal. El focus sortia del modal i Esc ja no el tancava.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [labelledBy, setLabelledBy] = React.useState<string | undefined>(undefined);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const opener = document.activeElement as HTMLElement | null;

    // Nom accessible: el primer títol del modal.
    const heading = root.querySelector<HTMLElement>('h1, h2, h3, h4');
    if (heading) {
      if (!heading.id) heading.id = titleId;
      setLabelledBy(heading.id);
    }

    // Focus inicial: el que ho demani, si no el primer control, si no el diàleg.
    // Abans de pintar (useLayoutEffect) i no «un moment després»: si el docent (o
    // un ordinador lent) premia una tecla just en veure el diàleg, anava al botó
    // de darrere i es perdia (la prova de fum fallava a vegades al CI per això).
    // Només controls visibles: un <input type=file> amagat «s'enduia» el focus,
    // que es quedava fora del diàleg i l'Esc ja no el tancava (Banc de rúbriques).
    const firstVisible = () =>
      Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).find(el => el.offsetParent !== null) ?? null;
    const focusInside = () => {
      const preferred = root.querySelector<HTMLElement>('[data-autofocus], [autofocus]') ?? firstVisible();
      preferred?.focus();
      if (!root.contains(document.activeElement)) root.focus();
    };
    focusInside();
    // Per si un fill encara no hi era (es pinta en un segon temps)
    setTimeout(() => {
      if (!root.contains(document.activeElement)) focusInside();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!onCloseRef.current) return;
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab') {
        const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
          el => el.offsetParent !== null
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || !root.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    root.addEventListener('keydown', handleKeyDown);

    // Si el control que tenia el focus desapareix (p. ex. un botó que es
    // substitueix per una llista en clicar-lo), el focus torna a <body> i les
    // tecles ja no arriben al diàleg: l'Esc no el tancava. Aleshores l'atén el
    // document, però només el diàleg de més amunt.
    const handleOrphanKey = (e: KeyboardEvent) => {
      const active = document.activeElement;
      if (active && active !== document.body) return;
      const dialogs = document.querySelectorAll('[aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== root) return;
      if (e.key === 'Escape' && onCloseRef.current) {
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        root.focus();
      }
    };
    document.addEventListener('keydown', handleOrphanKey);

    return () => {
      root.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keydown', handleOrphanKey);
      // Torna el focus a qui va obrir el modal, si encara hi és.
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [titleId]);

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      tabIndex={-1}
      className={`${className} outline-none`}
      onMouseDown={e => {
        if (closeOnBackdrop && onClose && e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </div>,
    document.body
  );
};
