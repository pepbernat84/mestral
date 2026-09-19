/**
 * src/services/gdrive/auth.ts
 *
 * Google OAuth 2.0 authentication service.
 *
 * L'emmagatzematge del testimoni viu a ./token-store.ts, amb el model de
 * seguretat per a ordinadors compartits explicat allà.
 */

import {
  GoogleUserInfo,
  GoogleTokenInfo,
  storeToken,
  loadToken,
  clearToken,
  storeUser,
  loadUser,
  hasUsableToken,
} from './token-store';

export type { GoogleUserInfo, GoogleTokenInfo };

declare const google: any;

const STORAGE_KEY_CUSTOM_CLIENT_ID = 'nc_custom_google_client_id';

/**
 * Temps màxim que esperam que l'usuari completi el diàleg de Google.
 *
 * Sense això, tancar la finestra emergent de Google deixava la promesa penjada
 * per sempre: la sincronització es quedava en "Sincronitzant..." indefinidament
 * i qualsevol crida posterior a Drive quedava bloquejada darrere seu.
 */
const TOKEN_REQUEST_TIMEOUT_MS = 120_000;

// ==========================================
// GOOGLE IDENTITY SERVICES INTEGRATION
// ==========================================

const DEFAULT_CLIENT_ID = '1090189907149-k71bd6ur8catooqbktn3kidqlbsms7ju.apps.googleusercontent.com';

export class GoogleAuthService {
  private static tokenClient: any = null;
  private static resolveToken: ((token: string) => void) | null = null;
  private static rejectToken:  ((err: Error) => void) | null = null;
  /** Petició d'autorització en curs, compartida entre totes les crides concurrents. */
  private static pendingTokenRequest: Promise<string> | null = null;

  static getClientId(): string | null {
    if (typeof window !== 'undefined') {
      const custom = localStorage.getItem(STORAGE_KEY_CUSTOM_CLIENT_ID);
      if (custom && custom.trim()) return custom.trim();
    }
    const envId = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID;
    if (envId && envId !== 'YOUR_GOOGLE_CLIENT_ID') return envId;
    return DEFAULT_CLIENT_ID;
  }

  static setCustomClientId(id: string): void {
    if (typeof window !== 'undefined') {
      if (id && id.trim()) {
        localStorage.setItem(STORAGE_KEY_CUSTOM_CLIENT_ID, id.trim());
      } else {
        localStorage.removeItem(STORAGE_KEY_CUSTOM_CLIENT_ID);
      }
      GoogleAuthService.tokenClient = null; // force reinit
    }
  }

  static isConfigured(): boolean {
    return !!GoogleAuthService.getClientId();
  }

  static async initGoogleClient(forceReinit = false): Promise<void> {
    const clientId = GoogleAuthService.getClientId();
    if (!clientId) {
      console.warn('[GoogleAuthService] Google Client ID not configured. Drive sync and Google login disabled.');
      return;
    }

    if (GoogleAuthService.tokenClient && !forceReinit) {
      return;
    }

    await new Promise<void>((resolve) => {
      const checkGoogle = () => {
        if (typeof google !== 'undefined' && google.accounts?.oauth2) {
          resolve();
          return true;
        }
        return false;
      };

      if (checkGoogle()) return;

      const timer = setInterval(() => {
        if (checkGoogle()) {
          clearInterval(timer);
        }
      }, 100);

      setTimeout(() => {
        clearInterval(timer);
        resolve();
      }, 4000);

      const existingScript = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
      if (!existingScript) {
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.onload = () => { checkGoogle(); };
        document.head.appendChild(script);
      }
    });

    if (typeof google === 'undefined' || !google.accounts?.oauth2) {
      throw new Error("No s'ha pogut carregar la llibreria d'inici de sessió de Google. Comprova la teva connexió a internet o desactiva possibles bloquejadors d'anuncis/rastrejadors.");
    }

    GoogleAuthService.tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: [
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/userinfo.email',
        'https://www.googleapis.com/auth/userinfo.profile',
      ].join(' '),
      callback: (response: any) => {
        if (response.error) {
          GoogleAuthService.rejectToken?.(new Error(`Error OAuth de Google: ${response.error}`));
          return;
        }

        const expiresAt = Date.now() + (response.expires_in || 3600) * 1000;
        storeToken({ access_token: response.access_token, expires_in: response.expires_in || 3600, expiresAt });

        // Fetch user info now that we have a token
        GoogleAuthService.fetchAndStoreUserInfo(response.access_token)
          .catch(console.error)
          .finally(() => {
            GoogleAuthService.resolveToken?.(response.access_token);
          });
      },
    });
  }

  private static async fetchAndStoreUserInfo(accessToken: string): Promise<void> {
    try {
      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) return;
      const info = await res.json();
      storeUser({
        email:   info.email   ?? '',
        name:    info.name    ?? '',
        picture: info.picture ?? undefined,
        sub:     info.sub     ?? '',
      });
    } catch (err) {
      console.warn('[GoogleAuthService] Error fetching userinfo:', err);
    }
  }

  /**
   * Prompts user login through Google Identity Services and stores credentials
   */
  static async signIn(): Promise<GoogleUserInfo> {
    await GoogleAuthService.initGoogleClient();
    if (!GoogleAuthService.tokenClient) {
      throw new Error("Google Auth no inicialitzat. Assegura't d'haver configurat el Client ID.");
    }
    // Inici de sessió explícit: en un ordinador compartit, el docent anterior pot
    // tenir encara la sessió de Google oberta al navegador. Amb prompt buit,
    // Google reautoritzava aquell compte en silenci; aquí forçam el selector.
    await GoogleAuthService.getAccessToken({ selectAccount: true });
    const user = GoogleAuthService.getStoredUser();
    if (!user) {
      throw new Error("No s'ha pogut obtenir la informació del teu compte de Google.");
    }
    return user;
  }

  /**
   * Returns a valid access token, prompting OAuth consent if needed.
   * `selectAccount` obliga Google a mostrar el selector de compte (inici de
   * sessió explícit); per defecte la renovació és silenciosa.
   */
  static async getAccessToken(options: { selectAccount?: boolean; forceRenew?: boolean } = {}): Promise<string> {
    // 1. Testimoni vigent en memòria o restaurat de localStorage
    //    (`forceRenew`: en demanam un de nou encara que l'actual sigui vàlid,
    //    per renovar-lo ABANS que caduqui aprofitant un clic del docent).
    const cached = options.forceRenew ? null : loadToken();
    if (cached) {
      return cached.access_token;
    }

    // 2. Si ja hi ha una petició en curs, ens hi enganxam.
    //
    //    Abans, `resolveToken` i `rejectToken` eren una única ranura estàtica:
    //    dues crides concurrents (i client.ts en fa moltes) es trepitjaven i la
    //    primera promesa no es resolia mai.
    if (GoogleAuthService.pendingTokenRequest) {
      return GoogleAuthService.pendingTokenRequest;
    }

    // 3. Re-authenticate via Google Identity Services
    if (!GoogleAuthService.tokenClient) {
      await GoogleAuthService.initGoogleClient();
    }
    if (!GoogleAuthService.tokenClient) {
      throw new Error('Google Auth no inicialitzat. Configura el Google Client ID.');
    }

    const request = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        GoogleAuthService.settleTokenRequest();
        reject(
          new Error(
            "No s'ha completat l'inici de sessió amb Google. " +
            "Comprova que no s'hagi bloquejat la finestra emergent i torna-ho a provar."
          )
        );
      }, TOKEN_REQUEST_TIMEOUT_MS);

      GoogleAuthService.resolveToken = (token: string) => {
        clearTimeout(timer);
        GoogleAuthService.settleTokenRequest();
        resolve(token);
      };
      GoogleAuthService.rejectToken = (err: Error) => {
        clearTimeout(timer);
        GoogleAuthService.settleTokenRequest();
        reject(err);
      };

      GoogleAuthService.tokenClient.requestAccessToken({
        prompt: options.selectAccount ? 'select_account' : '',
      });
    });

    GoogleAuthService.pendingTokenRequest = request.finally(() => {
      GoogleAuthService.pendingTokenRequest = null;
    });

    // Evita un "unhandled rejection" si ningú no espera la promesa encadenada.
    GoogleAuthService.pendingTokenRequest.catch(() => {});

    return request;
  }

  /** Allibera les ranures de callback perquè la propera petició en tengui de netes. */
  private static settleTokenRequest(): void {
    GoogleAuthService.resolveToken = null;
    GoogleAuthService.rejectToken = null;
  }

  /**
   * Signs out: revoca el testimoni a Google i esborra testimoni i identitat.
   *
   * Abans es cridava `google.accounts.id.revoke` (l'API d'One Tap, no la
   * d'OAuth2) i a més DESPRÉS de `clearToken()`, així que `loadUser()` ja era
   * null i la revocació no s'executava mai. Ara es revoca el testimoni d'accés
   * de veritat, i abans d'esborrar-lo.
   */
  static signOut(reload = true): void {
    const token = loadToken()?.access_token;
    clearToken();
    try {
      if (token && typeof google !== 'undefined' && google.accounts?.oauth2?.revoke) {
        google.accounts.oauth2.revoke(token, () => {});
      }
    } catch { /* noop */ }
    if (reload && typeof window !== 'undefined') {
      window.location.reload();
    }
  }

  static getStoredUser(): GoogleUserInfo | null {
    return loadUser();
  }

  static isAuthenticated(): boolean {
    return hasUsableToken();
  }
}
