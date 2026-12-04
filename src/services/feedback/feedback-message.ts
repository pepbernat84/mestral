/**
 * src/services/feedback/feedback-message.ts
 *
 * El correu de «Suggeriments» (lògica pura).
 *
 * Mestral no mesura res automàticament (vegeu la política de privadesa): per
 * saber què cal millorar, el docent ho explica quan vol. El missatge porta
 * unes preguntes per guiar-lo i, al final, la versió i el tipus d'ordinador,
 * que ajuden a reproduir un error. MAI dades de classes, alumnes ni comptes.
 */

export const FEEDBACK_ADDRESS = 'contacte@mestral.online';

export interface FeedbackMessage {
  subject: string;
  body: string;
  /** Programa de correu de l'ordinador (si n'hi ha cap de configurat). */
  mailtoUrl: string;
  /** Redactar al Gmail web (la majoria de docents el fan servir així). */
  gmailUrl: string;
}

/** «Windows · Chrome», «iPhone · Safari»… a partir del navegador. Res que identifiqui ningú. */
export function describeDevice(userAgent: string): string {
  const ua = userAgent || '';
  const system =
    /iPhone/.test(ua) ? 'iPhone'
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && /Mobile/.test(ua)) ? 'iPad'
    : /Android/.test(ua) ? 'Android'
    : /CrOS/.test(ua) ? 'Chromebook'
    : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac'
    : /Linux/.test(ua) ? 'Linux'
    : 'Altre sistema';
  const browser =
    /Edg\//.test(ua) ? 'Edge'
    : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) || /CriOS\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari'
    : 'altre navegador';
  return `${system} · ${browser}`;
}

export function buildFeedbackMessage(appVersion: string, userAgent: string, where: string): FeedbackMessage {
  const subject = 'Mestral: suggeriment';
  const body = [
    'Hola,',
    '',
    'Què fas servir més de Mestral?',
    '',
    '',
    'Què et falta o què et costa fer?',
    '',
    '',
    'Hi ha res que no funcioni com esperaves?',
    '',
    '',
    '(Si és un error, explica què feies just abans. No cal posar noms d\'alumnes.)',
    '',
    '---',
    `Mestral ${appVersion} · ${describeDevice(userAgent)} · ${where}`,
  ].join('\n');
  const q = (s: string) => encodeURIComponent(s);
  return {
    subject,
    body,
    mailtoUrl: `mailto:${FEEDBACK_ADDRESS}?subject=${q(subject)}&body=${q(body)}`,
    gmailUrl: `https://mail.google.com/mail/?view=cm&fs=1&to=${q(FEEDBACK_ADDRESS)}&su=${q(subject)}&body=${q(body)}`,
  };
}
