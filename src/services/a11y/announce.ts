/**
 * src/services/a11y/announce.ts
 *
 * Diu una frase curta als lectors de pantalla sense mostrar res («Nota desada»): el que
 * qui hi veu sap per un tick verd o un canvi de color.
 */

let region: HTMLElement | null = null;

export function announce(text: string): void {
  if (typeof document === 'undefined') return;
  if (!region) {
    region = document.createElement('div');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('role', 'status');
    region.className = 'sr-only';
    document.body.appendChild(region);
  }
  // Buidar primer: la mateixa frase dues vegades seguides també s'ha de dir
  region.textContent = '';
  const target = region;
  setTimeout(() => { target.textContent = text; }, 50);
}
