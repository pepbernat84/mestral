/**
 * src/services/gdrive/picker-bridge.ts
 *
 * Selector de Google Drive per a l'app d'iPhone/iPad, passant per Safari.
 *
 * El Google Picker és una finestra web de Google lligada a la clau de
 * mestral.online: dins l'app no funciona. Per això l'app obre
 * https://mestral.online/?picker=1 a Safari (dins la mateixa app, amb el
 * navegador integrat), el docent hi tria els fitxers amb el seu compte, i la
 * pàgina torna a l'app amb l'adreça `mestral://picker?...`.
 *
 * Com que la web i l'app són el mateix projecte de Google Cloud, el permís que
 * Google dona en triar el fitxer (drive.file) serveix també per a l'app.
 *
 * `state` és un valor aleatori: l'app només accepta la resposta que duu el
 * mateix que ha enviat (una altra pàgina no hi pot colar fitxers).
 */

import { PUBLIC_WEB_URL } from '../native/platform';
import { loadUser } from './token-store';

export const PICKER_RETURN_URL = 'mestral://picker';

export interface PickedFile {
  id: string;
  name: string;
}

/** Construeix l'adreça de tornada a l'app (la fa servir la pàgina web). */
export function buildPickerReturnUrl(state: string, files: PickedFile[] | null): string {
  const params = new URLSearchParams({ state });
  if (files) params.set('files', JSON.stringify(files.map(f => ({ id: f.id, name: f.name }))));
  else params.set('cancel', '1');
  return `${PICKER_RETURN_URL}?${params.toString()}`;
}

/**
 * Llegeix l'adreça de tornada. Retorna null si no és per a aquesta petició;
 * [] si el docent ha cancel·lat.
 */
export function parsePickerReturnUrl(url: string, expectedState: string): PickedFile[] | null {
  if (!url.startsWith(PICKER_RETURN_URL)) return null;
  let params: URLSearchParams;
  try {
    params = new URL(url).searchParams;
  } catch {
    return null;
  }
  if (params.get('state') !== expectedState) return null;
  if (params.get('cancel')) return [];
  try {
    const raw = JSON.parse(params.get('files') ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((f: any) => f && typeof f.id === 'string' && /^[\w-]{10,200}$/.test(f.id))
      .slice(0, 100)
      .map((f: any) => ({ id: f.id, name: typeof f.name === 'string' ? f.name.slice(0, 256) : '' }));
  } catch {
    return [];
  }
}

function randomState(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export async function pickSharedFilesViaSafari(title: string): Promise<PickedFile[]> {
  const { App } = await import('@capacitor/app');
  const { Browser } = await import('@capacitor/browser');
  const state = randomState();
  const params = new URLSearchParams({ picker: '1', state, title });
  const email = loadUser()?.email;
  if (email) params.set('hint', email);

  return new Promise<PickedFile[]>((resolve, reject) => {
    let done = false;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    const finish = (files: PickedFile[]) => {
      if (done) return;
      done = true;
      handles.forEach(h => h.remove().catch(() => {}));
      Browser.close().catch(() => {});
      resolve(files);
    };

    Promise.all([
      App.addListener('appUrlOpen', ({ url }) => {
        const files = parsePickerReturnUrl(url, state);
        if (files) finish(files);
      }),
      // El docent tanca Safari sense triar res
      Browser.addListener('browserFinished', () => finish([])),
    ])
      .then(hs => {
        handles.push(...hs);
        return Browser.open({ url: `${PUBLIC_WEB_URL}/?${params.toString()}`, presentationStyle: 'popover' });
      })
      .catch(err => {
        handles.forEach(h => h.remove().catch(() => {}));
        reject(err);
      });
  });
}
