/**
 * src/services/a11y/link-labels.ts
 *
 * Lliga cada etiqueta (<label>) amb el camp que té just després quan el codi no ho ha fet
 * (ni `htmlFor` ni el camp a dins). Sense això un lector de pantalla diu «quadre d'edició»
 * i prou, i clicar l'etiqueta no du al camp. El mateix amb un text curt just abans del camp. Hi ha desenes de formularis escrits així;
 * fer-ho aquí, en un sol lloc, també cobreix els que vendran.
 */

const CONTROLS = 'input:not([type="hidden"]), select, textarea';

function hasName(control: Element): boolean {
  return control.hasAttribute('aria-label') || control.hasAttribute('aria-labelledby') || control.hasAttribute('title')
    || ((control as HTMLInputElement).labels?.length ?? 0) > 0;
}

/** «Criteri: [desplegable]»: un text curt just abans del camp, escrit com a <span>, fa d'etiqueta. */
function captionBefore(control: Element): Element | null {
  const prev = control.previousElementSibling;
  if (!prev || prev.tagName !== 'SPAN' || prev.querySelector(CONTROLS)) return null;
  const text = prev.textContent?.trim() ?? '';
  return text.length > 1 && text.length <= 60 ? prev : null;
}

/** El primer camp que ve després de l'etiqueta, dins el mateix bloc i abans d'una altra etiqueta. */
function controlAfter(label: Element): Element | null {
  for (let el = label.nextElementSibling; el; el = el.nextElementSibling) {
    if (el.tagName === 'LABEL') return null;
    if (el.matches(CONTROLS)) return el;
    if (el.querySelector('label')) return null;
    const inside = el.querySelector(CONTROLS);
    if (inside) return inside;
  }
  return null;
}

let counter = 0;

export function linkOrphanLabels(root: ParentNode = document): void {
  for (const label of root.querySelectorAll<HTMLLabelElement>('label:not([for])')) {
    if (label.querySelector(CONTROLS)) continue;
    const control = controlAfter(label);
    if (!control || hasName(control)) continue;
    if (!control.id) control.id = `camp-${++counter}`;
    label.htmlFor = control.id;
  }
  for (const control of root.querySelectorAll(CONTROLS)) {
    if (hasName(control)) continue;
    const caption = captionBefore(control);
    if (!caption) continue;
    if (!caption.id) caption.id = `etiqueta-${++counter}`;
    control.setAttribute('aria-labelledby', caption.id);
  }
}

/** Ho fa ara i cada vegada que la pantalla canvia (finestres que s'obren, llistes que creixen). */
export function watchLabels(): void {
  let pending = false;
  const run = () => { pending = false; linkOrphanLabels(); };
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(run, 60);
  }).observe(document.body, { childList: true, subtree: true });
  linkOrphanLabels();
}
