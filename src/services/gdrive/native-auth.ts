/**
 * src/services/gdrive/native-auth.ts
 *
 * Inici de sessió amb Google a l'app d'iPhone/iPad.
 *
 * PER QUÈ EXISTEIX: a la web, Google només dona testimonis d'una hora i no els
 * pot renovar sense un clic del docent. A l'app, el SDK natiu de Google desa
 * el testimoni de renovació al clauer (Keychain) del dispositiu i en treu un
 * de nou quan cal, en silenci: s'inicia la sessió un cop i prou.
 *
 * Fa servir el client OAuth de tipus «iOS» del mateix projecte de Google Cloud
 * que la web (VITE_GOOGLE_IOS_CLIENT_ID). Ha de ser el mateix projecte perquè
 * els fitxers de Drive que l'app ha creat (permís drive.file) siguin visibles
 * des de la web i a l'inrevés.
 */

import type { GoogleUserInfo } from './token-store';

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

let initPromise: Promise<void> | null = null;

export function getIosClientId(): string | null {
  const id = (import.meta as any).env?.VITE_GOOGLE_IOS_CLIENT_ID as string | undefined;
  return id && id.trim() ? id.trim() : null;
}

async function plugin() {
  const { SocialLogin } = await import('@capgo/capacitor-social-login');
  return SocialLogin;
}

export function nativeInit(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const iOSClientId = getIosClientId();
      if (!iOSClientId) {
        throw new Error(
          "Falta el client de Google per a iOS (VITE_GOOGLE_IOS_CLIENT_ID). Vegeu IOS.md."
        );
      }
      const SocialLogin = await plugin();
      await SocialLogin.initialize({ google: { iOSClientId, mode: 'online' } });
    })();
    initPromise.catch(() => { initPromise = null; });
  }
  return initPromise;
}

/** Inici de sessió explícit (mostra el selector de compte de Google). */
export async function nativeSignIn(): Promise<{ accessToken: string; user: GoogleUserInfo }> {
  await nativeInit();
  const SocialLogin = await plugin();
  let res;
  try {
    res = await SocialLogin.login({
      provider: 'google',
      options: { scopes: GOOGLE_SCOPES, forcePrompt: true },
    });
  } catch (err: any) {
    // iOS respon en anglès («The user canceled the sign-in flow»)
    if (/cancel/i.test(String(err?.message ?? err))) throw new Error("Has cancel·lat l'inici de sessió amb Google.");
    throw err;
  }
  const result = res.result as any;
  const accessToken: string | undefined = result?.accessToken?.token;
  if (!accessToken) throw new Error("Google no ha retornat cap testimoni d'accés.");
  const p = result.profile ?? {};
  return {
    accessToken,
    user: { email: p.email ?? '', name: p.name ?? '', picture: p.imageUrl ?? undefined, sub: p.id ?? '' },
  };
}

/**
 * Testimoni vigent, renovat en silenci si cal. Llança un error si el docent
 * no ha iniciat mai la sessió en aquest dispositiu (o l'ha tancada).
 */
export async function nativeGetAccessToken(): Promise<string> {
  await nativeInit();
  const SocialLogin = await plugin();
  const res = await SocialLogin.getAuthorizationCode({ provider: 'google' });
  if (!res.accessToken) throw new Error("No hi ha cap sessió de Google en aquest dispositiu.");
  return res.accessToken;
}

export async function nativeSignOut(): Promise<void> {
  try {
    await nativeInit();
    const SocialLogin = await plugin();
    await SocialLogin.logout({ provider: 'google' });
  } catch (err) {
    console.warn('[NativeAuth] Error en tancar la sessió de Google:', err);
  }
}
