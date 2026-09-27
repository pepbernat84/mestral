/**
 * capacitor.config.ts
 *
 * App de Mestral per a iPhone i iPad (Capacitor): la mateixa web, compilada a
 * dist/ i empaquetada dins l'app. Passos a IOS.md.
 */
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Identificador de l'app (Bundle ID). S'ha de registrar igual a Apple
  // (Identifiers) i al client OAuth «iOS» de Google Cloud. No es pot canviar
  // un cop publicada.
  appId: 'online.mestral.app',
  appName: 'Mestral',
  webDir: 'dist',
  ios: {
    // Les zones segures (notch, barra d'inici) les gestiona el CSS amb
    // env(safe-area-inset-*), com a la web instal·lada.
    contentInset: 'never',
    backgroundColor: '#ffffff',
  },
  plugins: {
    SocialLogin: {
      // Només Google: sense el SDK de Facebook ni Sign in with Apple dins l'app
      providers: { google: true, facebook: false, apple: false, twitter: false },
      logLevel: 1,
    },
  },
};

export default config;
