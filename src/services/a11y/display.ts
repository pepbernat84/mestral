/**
 * src/services/a11y/display.ts
 *
 * Mida de la lletra i «més contrast». Són preferències d'aquest navegador, com el mode
 * fosc, i index.html les aplica abans de pintar res amb la mateixa regla.
 *
 * La mida canvia la lletra base de la pàgina (tot el que es mesura en rem creix amb ella);
 * la graella, que mesura en píxels, multiplica files i columnes pel mateix factor.
 * Els colors de «més contrast» són a tailwind.theme.js.
 */

export type TextSize = 'normal' | 'large' | 'xlarge';
export type ContrastChoice = 'auto' | 'more' | 'normal';
export const TEXT_SIZE_KEY = 'mestral_text_size';
export const CONTRAST_KEY = 'mestral_contrast';
export const DISPLAY_EVENT = 'mestral-display-change';

export const TEXT_SCALE: Record<TextSize, number> = { normal: 1, large: 1.125, xlarge: 1.25 };

export function parseTextSize(raw: string | null | undefined): TextSize {
  return raw === 'large' || raw === 'xlarge' ? raw : 'normal';
}

/** Sense haver triat res, el que digui el dispositiu («Augmenta el contrast» del sistema). */
export function parseContrast(raw: string | null | undefined): ContrastChoice {
  return raw === 'more' || raw === 'normal' ? raw : 'auto';
}

export const resolveContrast = (choice: ContrastChoice, systemMore: boolean): boolean =>
  choice === 'auto' ? systemMore : choice === 'more';

const read = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const write = (key: string, value: string): void => {
  try { localStorage.setItem(key, value); } catch { /* només aquesta sessió */ }
};

export const storedTextSize = (): TextSize => parseTextSize(read(TEXT_SIZE_KEY));
export const storedContrast = (): ContrastChoice => parseContrast(read(CONTRAST_KEY));
/** Factor pel qual la graella multiplica les seves mides en píxels. */
export const textScale = (): number => TEXT_SCALE[storedTextSize()];

const systemQuery = () => (typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-contrast: more)') : null);

function apply(): void {
  const root = document.documentElement;
  const scale = textScale();
  root.style.fontSize = scale === 1 ? '' : `${scale * 100}%`;
  if (resolveContrast(storedContrast(), !!systemQuery()?.matches)) root.dataset.contrast = 'more';
  else delete root.dataset.contrast;
  window.dispatchEvent(new Event(DISPLAY_EVENT));
}

export function setTextSize(size: TextSize): void {
  write(TEXT_SIZE_KEY, size);
  apply();
}

export function setContrast(more: boolean): void {
  write(CONTRAST_KEY, more ? 'more' : 'normal');
  apply();
}

/** True si ara mateix s'aplica «més contrast» (triat o demanat pel dispositiu). */
export const contrastIsMore = (): boolean => resolveContrast(storedContrast(), !!systemQuery()?.matches);

export function initDisplay(): void {
  apply();
  systemQuery()?.addEventListener?.('change', apply);
  window.addEventListener('storage', e => { if (e.key === TEXT_SIZE_KEY || e.key === CONTRAST_KEY) apply(); });
}
