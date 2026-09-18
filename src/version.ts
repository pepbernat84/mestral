/**
 * src/version.ts
 *
 * Font única de la versió de l'aplicació.
 *
 * Ve del `version` de package.json, injectat per Vite en compilar (vegeu
 * `define` a vite.config.ts). Abans hi havia quatre versions diferents escrites
 * a mà (1.0.0 al package.json, 1.5.0 a «Quant a» i a les còpies, v2.0 a la
 * pantalla d'accés).
 *
 * Les proves s'executen amb Node sense Vite: allà la constant no existeix i es
 * fa servir un valor de desenvolupament.
 */

declare const __APP_VERSION__: string | undefined;

export const APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0-dev';

/**
 * Enllaç per fer una aportació voluntària (Ko-fi, PayPal.me...). Mestral és
 * gratuïta; si és buit, no es mostra cap botó d'aportacions.
 */
export const DONATION_URL = '';
