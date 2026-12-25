/**
 * src/services/native/platform.ts
 *
 * Mestral és la mateixa web al navegador i dins l'app d'iPhone/iPad
 * (Capacitor). Aquí hi ha les poques coses que canvien a l'app:
 *
 *  - Desar fitxers: a l'app no hi ha «Baixades»; s'obre el full de compartir
 *    d'iOS (Desar a Fitxers, AirDrop, Correu...).
 *  - Imprimir: `window.print()` no fa res dins l'app; s'usa la impressió
 *    nativa, que aplica els mateixos estils d'impressió (i permet desar en PDF).
 *  - Obrir pàgines (guia en PDF, privadesa...): a Safari, perquè l'app no té
 *    botó d'enrere i quedaria atrapada a la pàgina.
 *
 * Els connectors natius es carreguen només a l'app (import dinàmic), així la
 * web no carrega res de més.
 */

import { Capacitor } from '@capacitor/core';
import { toBase64 } from '../attachments/attachments';
import { desktopInvoke, isDesktopApp } from './desktop';

/** Adreça pública de Mestral: la web serveix les pàgines que l'app obre a Safari. */
export const PUBLIC_WEB_URL = 'https://mestral.online';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Nom de fitxer sense accents ni caràcters estranys («Rúbrica 5è» → «Rubrica_5e»).
 * Alguns navegadors ignoren un `download` amb accents i desen «download».
 */
export function asciiFileName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const [stem, ext] = dot > 0 ? [fileName.slice(0, dot), fileName.slice(dot)] : [fileName, ''];
  const clean = (part: string) => part
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/·/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return (clean(stem) || 'fitxer') + clean(ext);
}

/** Desa o comparteix un fitxer de text (còpies de seguretat, exportacions). */
export async function saveTextFile(content: string, fileName: string, mimeType: string): Promise<void> {
  fileName = asciiFileName(fileName);
  if (!isNativeApp()) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // (de seguida, algun navegador encara no ha llegit el fitxer i la descàrrega surt buida)
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');
  const written = await Filesystem.writeFile({
    path: fileName,
    data: content,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });
  try {
    await Share.share({ title: fileName, files: [written.uri], dialogTitle: 'Desar o enviar el fitxer' });
  } catch (err: any) {
    // Tancar el full de compartir sense triar res no és un error per al docent
    if (!/cancel/i.test(String(err?.message ?? err))) throw err;
  }
}

/** Desa o comparteix un fitxer binari (adjunts). */
export async function saveBinaryFile(data: ArrayBuffer, fileName: string, mimeType: string): Promise<void> {
  fileName = asciiFileName(fileName);
  if (!isNativeApp()) {
    const url = URL.createObjectURL(new Blob([data], { type: mimeType }));
    const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');
  const written = await Filesystem.writeFile({ path: fileName, data: toBase64(data), directory: Directory.Cache });
  try {
    await Share.share({ title: fileName, files: [written.uri], dialogTitle: 'Desar o enviar el fitxer' });
  } catch (err: any) {
    if (!/cancel/i.test(String(err?.message ?? err))) throw err;
  }
}

/** Imprimeix la pàgina actual amb els estils d'impressió (@media print). */
export async function printCurrentPage(): Promise<void> {
  if (!isNativeApp()) {
    window.print();
    return;
  }
  const { Printer } = await import('@capgo/capacitor-printer');
  await Printer.printWebView({ name: document.title || 'Mestral' });
}

/** Obre una adreça a Safari (dins l'app) o en una pestanya nova (web). */
export async function openExternal(url: string): Promise<void> {
  // App d'escriptori: al navegador del sistema (la finestra només mostra Mestral)
  if (isDesktopApp()) {
    await desktopInvoke('open_external', { url: new URL(url, window.location.href).toString() });
    return;
  }
  if (!isNativeApp()) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url });
}

/**
 * A les apps, els enllaços a fitxers de la mateixa web (guia en PDF, privadesa,
 * condicions) i els que s'obren en una pestanya nova van al navegador (Safari a
 * l'iPhone, el del sistema a l'ordinador), amb l'adreça pública. Sense això, l'app navegava al PDF i no se'n podia tornar.
 */
export function installNativeLinkHandler(): void {
  if (!isNativeApp() && !isDesktopApp()) return;
  document.addEventListener('click', e => {
    const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a) return;
    const href = a.getAttribute('href') ?? '';
    if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('blob:') || href.startsWith('data:')) return;
    const isExternal = /^https?:\/\//i.test(href);
    const isFileLink = !isExternal && (a.hasAttribute('download') || a.target === '_blank' || /\.(pdf|html?)(\?|#|$)/i.test(href));
    if (!isExternal && !isFileLink) return;
    e.preventDefault();
    const url = isExternal ? href : new URL(href.replace(/^\.?\//, ''), PUBLIC_WEB_URL + '/').toString();
    openExternal(url).catch(err => console.warn('[Native] No s\'ha pogut obrir l\'enllaç:', err));
  }, true);
}
