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

import { nativeInit, nativeSignIn, nativeGetAccessToken, nativeSignOut, usesAppSignIn } from './native-auth';
import { GOOGLE_SCOPES } from './scopes';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE_SCOPE_MISSING_KEY = 'mestral_drive_scope_missing';

function driveScopeMissing(): boolean {
  try {
    return localStorage.getItem(DRIVE_SCOPE_MISSING_KEY) === '1';
  } catch {
    return false;
  }
}

export type { GoogleUserInfo, GoogleTokenInfo };

/**
 * A l'app, Google renova el testimoni en silenci (vegeu native-auth.ts).
 * El guardam 50 minuts per no demanar-lo al sistema a cada crida a Drive.
 */
const NATIVE_TOKEN_CACHE_SECONDS = 50 * 60;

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

const GOOGLE_LIBRARY = 'https://accounts.google.com/gsi/client';
const googleReady = (): boolean => typeof google !== 'undefined' && !!google.accounts?.oauth2;
let libraryLoading: Promise<void> | null = null;

/**
 * La llibreria de Google, només quan fa falta: a la pantalla d'inici de sessió, qui ja la
 * té iniciada, o en prémer un botó que en necessita. Abans era a l'index.html i Mestral
 * contactava amb Google cada vegada que s'obria, també en mode local.
 * Si no es pot carregar, es treu l'etiqueta: si no, tornar-ho a provar no la tornava a
 * demanar mai i calia recarregar la pàgina.
 */
function loadGoogleLibrary(): Promise<void> {
  if (googleReady()) return Promise.resolve();
  libraryLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const done = () => {
      clearTimeout(timer);
      if (googleReady()) { resolve(); return; }
      script.remove();
      reject(new Error("No s'ha pogut carregar la llibreria d'inici de sessió de Google. Comprova la teva connexió a internet o desactiva possibles bloquejadors d'anuncis/rastrejadors."));
    };
    const timer = setTimeout(done, 15_000);
    script.src = GOOGLE_LIBRARY;
    script.async = true;
    script.onload = done;
    script.onerror = done;
    document.head.appendChild(script);
  }).finally(() => { libraryLoading = null; });
  return libraryLoading;
}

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

  /**
   * Deixa a punt la finestra de Google abans que el docent hi premi: si s'ha de carregar
   * després del clic, alguns navegadors la bloquegen.
   */
  static prepare(): void {
    GoogleAuthService.initGoogleClient().catch(err => {
      console.warn('[Auth] No s\'ha pogut preparar l\'inici de sessió de Google:', (err as Error)?.message);
    });
  }

  static async initGoogleClient(forceReinit = false): Promise<void> {
    if (usesAppSignIn()) {
      await nativeInit();
      return;
    }
    const clientId = GoogleAuthService.getClientId();
    if (!clientId) {
      console.warn('[GoogleAuthService] Google Client ID not configured. Drive sync and Google login disabled.');
      return;
    }

    if (GoogleAuthService.tokenClient && !forceReinit) {
      return;
    }

    await loadGoogleLibrary();

    GoogleAuthService.tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_SCOPES.join(' '),
      // Finestra de Google tancada o bloquejada: abans no ho sabíem i el docent
      // esperava fins al temps màxim (2 min). Quan el centre bloqueja Mestral,
      // Google ho diu a la finestra i el docent la tanca: ara es veu de seguida.
      error_callback: (err: any) => {
        const type = err?.type;
        const message =
          type === 'popup_closed'
            ? "S'ha tancat la finestra de Google sense acabar d'iniciar la sessió."
            : type === 'popup_failed_to_open'
            ? "El navegador ha bloquejat la finestra de Google. Permet les finestres emergents per a mestral.online i torna-ho a provar."
            : "No s'ha pogut completar l'inici de sessió amb Google.";
        GoogleAuthService.rejectToken?.(new Error(message));
      },
      callback: (response: any) => {
        if (response.error) {
          // access_denied / admin_policy_enforced: sovint és el domini del centre que
          // bloqueja l'app (la pantalla d'accés ho detecta i explica què fer)
          const detail = response.error_description ? ` (${response.error_description})` : '';
          GoogleAuthService.rejectToken?.(new Error(`Error OAuth de Google: ${response.error}${detail}`));
          return;
        }

        // A la pantalla de Google, el permís de Drive és una casella que es pot
        // desmarcar: aleshores l'inici de sessió va bé però cap consulta a Drive no
        // funciona. Es recorda perquè el proper «Iniciar sessió» torni a mostrar-la.
        try {
          const driveGranted = google.accounts.oauth2.hasGrantedAllScopes?.(response, DRIVE_SCOPE) ?? true;
          if (driveGranted) localStorage.removeItem(DRIVE_SCOPE_MISSING_KEY);
          else localStorage.setItem(DRIVE_SCOPE_MISSING_KEY, '1');
        } catch { /* sense emmagatzematge */ }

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
    // A les apps no hi ha client web de Google: la sessió la fa l'app (native-auth.ts)
    if (!usesAppSignIn() && !GoogleAuthService.tokenClient) {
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
  static async getAccessToken(options: { selectAccount?: boolean; forceRenew?: boolean; loginHint?: string } = {}): Promise<string> {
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

    // 3a. Apps (iPhone/iPad, Windows/Mac): la sessió la guarda l'app, sense finestres emergents
    if (usesAppSignIn()) {
      const nativeRequest = (async () => {
        let token: string;
        if (options.selectAccount) {
          const { accessToken, user } = await nativeSignIn();
          storeUser(user);
          token = accessToken;
        } else {
          token = await nativeGetAccessToken();
          if (!loadUser()) await GoogleAuthService.fetchAndStoreUserInfo(token);
        }
        storeToken({
          access_token: token,
          expires_in: NATIVE_TOKEN_CACHE_SECONDS,
          expiresAt: Date.now() + NATIVE_TOKEN_CACHE_SECONDS * 1000,
        });
        return token;
      })();
      GoogleAuthService.pendingTokenRequest = nativeRequest.finally(() => {
        GoogleAuthService.pendingTokenRequest = null;
      });
      GoogleAuthService.pendingTokenRequest.catch(() => {});
      return nativeRequest;
    }

    // 3b. Web: Google Identity Services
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
        // Si l'última vegada no es va donar el permís de Drive, es torna a demanar
        prompt: driveScopeMissing() ? 'consent' : options.selectAccount ? 'select_account' : '',
        // Compte suggerit (p. ex. el de l'app d'iPhone quan tria fitxers a Safari)
        ...(options.loginHint ? { login_hint: options.loginHint } : {}),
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
    if (usesAppSignIn()) {
      // Treu la sessió del clauer; si no, l'app la tornaria a recuperar sola
      nativeSignOut().finally(() => {
        if (reload && typeof window !== 'undefined') window.location.reload();
      });
      return;
    }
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
