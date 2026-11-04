/**
 * src/services/gdrive/picker.ts
 *
 * Selector de fitxers de Google Drive (Google Picker).
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: Mestral demana el permís `drive.file`, que
 * només deixa veure els fitxers que l'app ha creat PER AQUELL compte, o que el
 * docent ha obert explícitament amb l'app. Un fitxer que un company ens
 * comparteix (una classe en co-tutoria, una rúbrica) no compleix cap de les
 * dues coses: l'API ens diu que no existeix. El Picker és la manera que Google
 * preveu per a això: el docent el tria en una finestra de Google i, en fer-ho,
 * l'app rep permís per a aquell fitxer concret. Demanar el permís `drive`
 * sencer ho evitaria, però és un permís «restringit» que exigeix una auditoria
 * de seguretat de Google i veure tot el Drive del docent.
 *
 * Requisits (DESPLEGAMENT.md): clau d'API de navegador (VITE_GOOGLE_API_KEY)
 * amb la «Google Picker API» activada al mateix projecte que el Client ID.
 */

import { GoogleAuthService } from './auth';
import { isNativeApp } from '../native/platform';

declare const gapi: any;
declare const google: any;

let pickerLoaded: Promise<void> | null = null;

function loadPickerLibrary(): Promise<void> {
  if (pickerLoaded) return pickerLoaded;
  pickerLoaded = new Promise<void>((resolve, reject) => {
    const onGapi = () => gapi.load('picker', { callback: () => resolve(), onerror: () => reject(new Error('No s\'ha pogut carregar el selector de Google Drive.')) });
    if (typeof gapi !== 'undefined') return onGapi();
    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.onload = onGapi;
    script.onerror = () => {
      pickerLoaded = null;
      reject(new Error("No s'ha pogut carregar el selector de Google Drive. Comprova la connexió o desactiva bloquejadors de contingut."));
    };
    document.head.appendChild(script);
  });
  return pickerLoaded;
}

export function isPickerConfigured(): boolean {
  return !!(import.meta as any).env?.VITE_GOOGLE_API_KEY;
}

export type { PickedFile } from './picker-bridge';
import type { PickedFile } from './picker-bridge';

/**
 * Obre el selector mostrant els fitxers JSON compartits amb el docent i
 * retorna els que tria (buit si cancel·la).
 */
export async function pickSharedFiles(title: string, options: { includeMine?: boolean } = {}): Promise<PickedFile[]> {
  // A l'app el selector de Google no funciona dins la vista web (la clau està
  // lligada a mestral.online): es tria a Safari i es torna a l'app.
  if (isNativeApp()) {
    const { pickSharedFilesViaSafari } = await import('./picker-bridge');
    return pickSharedFilesViaSafari(title);
  }
  return pickSharedFilesWeb(title, undefined, options);
}

/** Selector de Google dins la pàgina (web). `loginHint`: compte que cal fer servir. */
export async function pickSharedFilesWeb(title: string, loginHint?: string, options: { includeMine?: boolean } = {}): Promise<PickedFile[]> {
  const apiKey = (import.meta as any).env?.VITE_GOOGLE_API_KEY as string | undefined;
  const clientId = GoogleAuthService.getClientId();
  if (!apiKey || !clientId) {
    throw new Error(
      'El selector de Google Drive no està configurat en aquesta instal·lació de Mestral (falta la clau d\'API). ' +
      'Avisa la persona que l\'administra.'
    );
  }
  // El número de projecte és el prefix del Client ID («1234-abc.apps...»).
  const appId = clientId.split('-')[0];

  const token = await GoogleAuthService.getAccessToken(loginHint ? { loginHint } : {});
  await loadPickerLibrary();

  return new Promise<PickedFile[]>(resolve => {
    const view = new google.picker.DocsView(google.picker.ViewId.DOCS)
      .setMimeTypes('application/json')
      .setOwnedByMe(false)
      .setIncludeFolders(false)
      .setMode(google.picker.DocsViewMode.LIST);

    // També els fitxers propis (`includeMine`): Google només deixa que Mestral obri
    // els que ell mateix ha creat amb aquest compte o els que el docent tria aquí.
    // Cas real: dues co-tutores al mateix ordinador; el fitxer de la classe era de
    // la tutora però el seu Mestral no el podia obrir, i aquí només sortien els compartits.
    const mine = options.includeMine
      ? new google.picker.DocsView(google.picker.ViewId.DOCS)
        .setMimeTypes('application/json')
        .setOwnedByMe(true)
        .setIncludeFolders(false)
        .setMode(google.picker.DocsViewMode.LIST)
      : null;

    const builder = new google.picker.PickerBuilder()
      .setTitle(title)
      .setLocale('ca')
      .setAppId(appId)
      .setOAuthToken(token)
      .setDeveloperKey(apiKey)
      .addView(view);
    if (mine) builder.addView(mine);
    const picker = builder
      .enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
      .setCallback((data: any) => {
        const action = data[google.picker.Response.ACTION];
        if (action === google.picker.Action.PICKED) {
          const docs = data[google.picker.Response.DOCUMENTS] || [];
          resolve(docs.map((d: any) => ({ id: d[google.picker.Document.ID], name: d[google.picker.Document.NAME] })));
        } else if (action === google.picker.Action.CANCEL) {
          resolve([]);
        }
      })
      .build();
    picker.setVisible(true);
  });
}
