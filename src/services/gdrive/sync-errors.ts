/**
 * src/services/gdrive/sync-errors.ts
 *
 * Tradueix els errors de la sincronització amb Google Drive a una explicació
 * que un docent pugui entendre i, sobretot, a què pot fer per resoldre-ho.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: la barra lateral deia «No sincronitzat» i
 * el motiu només sortia en passar el ratolí per sobre (a mòbil, mai). Els
 * missatges d'origen són tècnics («Failed to update Drive file: Unauthorized»)
 * i el docent no sap si ha de tornar a iniciar sessió, esperar, o avisar-nos.
 */

export type SyncErrorKind =
  | 'OFFLINE'
  | 'SESSION_EXPIRED'
  | 'ACCESS_DENIED'
  | 'ORIGIN_NOT_AUTHORIZED'
  | 'POPUP_BLOCKED'
  | 'FILE_MISSING'
  | 'NO_PERMISSION'
  | 'QUOTA'
  | 'INVALID_FILE'
  | 'CONCURRENT_EDIT'
  | 'NOT_ENABLED'
  /** Drive no ha desat exactament el que s'hi ha enviat. */
  | 'VERIFY_FAILED'
  /** Una dada d'aquest dispositiu no passaria la validació: no es puja (no ha de fer malbé el fitxer). */
  | 'INVALID_LOCAL'
  /** El fitxer enllaçat és d'una altra classe. */
  | 'WRONG_FILE'
  /** La sessió no porta el permís de Google Drive (la casella de Google sense marcar). */
  | 'DRIVE_PERMISSION_MISSING'
  /** La classe es desa al Drive d'un altre compte (ordinador compartit). */
  | 'OTHER_ACCOUNT'
  /** No queda espai per desar en aquest dispositiu. */
  | 'DEVICE_FULL'
  | 'UNKNOWN';

export interface SyncErrorExplanation {
  kind: SyncErrorKind;
  /** Text curt per a la barra lateral (≤ 24 caràcters). */
  short: string;
  /** Títol del diàleg. */
  title: string;
  /** Què ha passat i què pot fer el docent. */
  hint: string;
  /** Missatge original, per si cal demanar ajuda. */
  technical: string;
  /** El botó principal del diàleg hauria de tornar a iniciar sessió. */
  needsLogin: boolean;
  /**
   * Es resol triant el fitxer de la classe amb el selector de Google (el compte
   * encara no hi té accés): els avisos hi posen el botó «Triar el fitxer ara».
   */
  action?: 'PICK_CLASS_FILE';
  /** Classe de l'error (si és d'una sola classe). */
  groupId?: string;
}

const SAFE = "Els teus canvis segueixen desats en aquest dispositiu; no s'ha perdut res.";

export function explainSyncError(err: unknown, online: boolean = true): SyncErrorExplanation {
  const technical = (err as Error)?.message ?? String(err ?? 'Error desconegut');
  const m = technical.toLowerCase();
  const name = (err as Error)?.name ?? '';

  const make = (kind: SyncErrorKind, short: string, title: string, hint: string, needsLogin = false): SyncErrorExplanation =>
    ({ kind, short, title, hint: `${hint} ${SAFE}`, technical, needsLogin });
  const pickable = (...args: Parameters<typeof make>): SyncErrorExplanation => ({ ...make(...args), action: 'PICK_CLASS_FILE' });

  if (!online || m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed') || m.includes('network') || m.includes('aborted')) {
    return make('OFFLINE', 'Sense connexió', 'Sense connexió a internet',
      "No s'ha pogut arribar a Google Drive. Quan tornis a tenir connexió, la sincronització es reprendrà sola.");
  }
  if (m.includes('access_denied')) {
    return make('ACCESS_DENIED', 'Permís denegat', 'Google ha denegat el permís',
      "El compte de Google no ha autoritzat Mestral, o encara no està a la llista de comptes admesos d'aquesta app (mode de proves). Torna a iniciar sessió i accepta els permisos; si el problema continua, escriu-nos.", true);
  }
  if (m.includes('origin') || m.includes('idpiframe') || m.includes('redirect_uri') || m.includes('invalid_client')) {
    return make('ORIGIN_NOT_AUTHORIZED', 'Configuració de Google', "Aquest lloc web no està autoritzat a Google",
      "La configuració del projecte de Google no inclou aquesta adreça web. No ho pots arreglar tu: avisa la persona que administra Mestral.");
  }
  if (m.includes("no s'ha completat l'inici de sessió") || m.includes('popup') || m.includes('bloquejat la finestra') || m.includes("s'ha tancat la finestra")) {
    return make('POPUP_BLOCKED', 'Cal iniciar sessió', "Cal tornar a iniciar sessió amb Google",
      "La sessió de Google ha caducat i el navegador no ha deixat obrir la finestra per renovar-la. Prem «Iniciar sessió» i, si el navegador bloqueja finestres emergents, permet-les per a mestral.online.", true);
  }
  if (name === 'QuotaExceededError' || m.includes('quotaexceedederror')) {
    return { kind: 'DEVICE_FULL', short: 'Dispositiu ple', title: 'No queda espai en aquest dispositiu', technical, needsLogin: false,
      hint: "El navegador no pot desar més dades en aquest ordinador o telèfon. Allibera espai de disc i torna-ho a provar. Mentrestant, fes una còpia de seguretat des de «Còpies i dades»." };
  }
  if (m.includes("llibreria d'inici de sessió de google")) {
    return make('OFFLINE', 'Google no respon', "No s'ha pogut obrir l'inici de sessió de Google",
      "Potser no hi ha internet, o un bloquejador d'anuncis (o la xarxa del centre) atura accounts.google.com. Quan torni a funcionar, la sincronització continuarà.");
  }
  // Els límits de Google també arriben com a 403: abans es deia que el propietari de la
  // classe havia tret el permís d'edició, quan el que passava és que el Drive era ple
  if (m.includes('storagequotaexceeded') || m.includes('storage quota')) {
    return make('QUOTA', 'Drive ple', 'El Google Drive és ple',
      "Google no deixa desar res més al compte on hi ha el fitxer de la classe (el teu, o el de qui te la va compartir). Allibereu-hi espai —també hi compten el correu, les fotos i la paperera— i torna-ho a provar.");
  }
  if (m.includes('ratelimitexceeded') || m.includes('dailylimitexceeded') || m.includes('rate limit') || m.includes(' 429') || m.includes('quota')) {
    return make('QUOTA', 'Es tornarà a provar', 'Google ha limitat les peticions una estona',
      "S'han fet moltes consultes seguides a Google Drive. No cal fer res: es tornarà a provar sol d'aquí a uns minuts.");
  }
  if (m.includes('invalidsharingrequest')) {
    return make('NO_PERMISSION', 'Correu no vàlid', 'Google no ha pogut convidar aquest correu',
      "Comprova que està ben escrit i que és d'un compte de Google (de vegades el centre no deixa compartir amb comptes de fora).");
  }
  if (m.includes('domainpolicy') || m.includes('domain administrators')) {
    return make('ACCESS_DENIED', 'Bloquejat pel centre', 'El centre no deixa que Mestral desi a Drive',
      "L'administració de Google del teu centre té tancades les aplicacions de Drive. Demana-li que autoritzi Mestral (a la pantalla d'inici de sessió hi ha el missatge per enviar-li), o fes servir un altre compte.");
  }
  if (m.includes('appnotauthorizedtofile') || m.includes('has not granted the app')) {
    return pickable('FILE_MISSING', 'Cal triar el fitxer', 'Google demana que tornis a triar el fitxer de la classe',
      "Aquest compte encara no ha donat accés a Mestral a aquest fitxer. Prem «Triar el fitxer ara» i, a la finestra de Google, tria el fitxer «Notes_…» d'aquesta classe.");
  }
  if (/ 50[0-4]\b/.test(m) || m.includes('backenderror') || m.includes('internal error')) {
    return make('OFFLINE', 'Google no respon', 'Google Drive té problemes ara mateix',
      "El servei de Google no contesta bé. No cal fer res: es tornarà a provar sol d'aquí a un moment.");
  }
  if (m.includes('insufficient authentication scopes') || m.includes('access_token_scope_insufficient') || m.includes('insufficientpermissions')) {
    return make('DRIVE_PERMISSION_MISSING', 'Falta permís de Drive', "Google no ha donat permís a Mestral per desar a Drive",
      "En iniciar la sessió, a la pantalla de Google no es va marcar el permís de Google Drive. Prem «Iniciar sessió» i, a la pantalla de Google, marca la casella «Veure, editar, crear i suprimir només els fitxers específics de Google Drive que utilitzes amb aquesta aplicació».", true);
  }
  if (m.includes('not authenticated') || m.includes('unauthorized') || m.includes(' 401') || m.includes('invalid credentials') || m.includes('no inicialitzat')) {
    return make('SESSION_EXPIRED', 'Sessió caducada', 'La sessió de Google ha caducat',
      "Google demana tornar a confirmar qui ets (passa cada cert temps). Prem «Iniciar sessió» i la sincronització continuarà.", true);
  }
  // (el missatge ja diu quina dada és i què cal fer: es mostra tal qual)
  if (m.includes('no es poden desar a google drive')) {
    return { kind: 'INVALID_LOCAL', short: 'Dada no vàlida', title: 'Hi ha una dada que no es pot desar a Drive', hint: technical, technical, needsLogin: false };
  }
  if (m.includes("no és d'aquesta classe")) {
    return { kind: 'WRONG_FILE', short: 'Fitxer equivocat', title: "El fitxer de Drive enllaçat és d'una altra classe", hint: technical, technical, needsLogin: false, action: 'PICK_CLASS_FILE' };
  }
  if (m.includes('fitxer compartit de')) {
    return pickable('FILE_MISSING', 'Fitxer no trobat', "No es pot obrir el fitxer compartit de la classe",
      "Prem «Triar el fitxer ara» i, a la finestra de Google, tria el fitxer «Notes_…» d'aquesta classe. Si no hi surt, potser qui te la va compartir l'ha esborrat o t'ha tret l'accés: demana-li que te la torni a compartir.");
  }
  if (m.includes("no s'ha trobat a google drive el fitxer")) {
    return make('FILE_MISSING', 'Fitxer no trobat', "El fitxer de la classe ja no és a Google Drive",
      "Mestral no n'ha creat cap de nou per no separar la feina en dues còpies. Si l'has esborrat, treu-lo de la paperera de Drive; si s'ha perdut, ves a «Ajustos de la classe» → «Seguretat i sincronització» → «Crear un fitxer nou a Drive».");
  }
  if (m.includes('comprovació després de desar')) {
    return make('VERIFY_FAILED', 'Comprovació fallida', "Drive no ha desat bé els canvis",
      "Google Drive no ha desat exactament el que s'hi ha enviat. Es tornarà a provar sol d'aquí a un moment; si continua, envia'ns el detall tècnic.");
  }
  if (name === 'DriveFileNotFoundError' || m.includes('ja no existeix') || m.includes(' 404')) {
    return make('FILE_MISSING', 'Fitxer no trobat', "El fitxer de la classe ja no és a Google Drive",
      "Algú l'ha esborrat, mogut a la paperera o t'ha retirat l'accés. Si és una classe compartida, demana al tutor que la torni a compartir; si és teva, treu-lo de la paperera o, a «Ajustos de la classe» → «Seguretat i sincronització», crea'n un de nou.");
  }
  if (m.includes('forbidden') || m.includes(' 403') || m.includes('insufficient')) {
    return make('NO_PERMISSION', 'Sense permís', "No tens permís per escriure en aquest fitxer",
      "El propietari de la classe compartida t'ha deixat només com a lector, o t'ha retirat l'accés. Demana-li que et torni a donar permís d'edició.");
  }
  if (m.includes('format que mestral no reconeix') || m.includes('no reconeix')) {
    return make('INVALID_FILE', 'Fitxer no vàlid', "El fitxer de Drive té un format que no reconeixem",
      "Pot ser que l'hagi modificat una altra aplicació o una versió molt antiga de Mestral. No s'ha tocat res per no perdre dades. Escriu-nos amb el detall tècnic i ho mirem.");
  }
  if (m.includes("comprovar l'estat del fitxer")) {
    return make('UNKNOWN', 'Es tornarà a provar', "No s'ha pogut comprovar el fitxer de Drive abans de desar-hi",
      "Google Drive no ha contestat bé i, per seguretat, no s'hi ha escrit res. No cal fer res: la teva feina és en aquest dispositiu i es tornarà a enviar d'aquí a un moment.");
  }
  if (m.includes('un altre docent')) {
    return make('CONCURRENT_EDIT', 'Un altre docent hi és', 'Un altre docent està desant canvis ara mateix',
      "Coincidiu editant la mateixa classe. No cal fer res: es tornarà a enviar d'aquí a un moment.");
  }
  if (m.includes('no està activada')) {
    return make('NOT_ENABLED', 'No activat', 'La còpia a Drive no està activada per a aquesta classe',
      "Activa-la des del botó de la barra lateral si vols desar aquesta classe a Google Drive.");
  }
  return make('UNKNOWN', 'No sincronitzat', "No s'ha pogut sincronitzar amb Google Drive",
    "Ha passat un error que no sabem interpretar. Torna-ho a provar; si continua, envia'ns el detall tècnic.");
}

/** Una frase per a un avís: l'explicació o, si l'error no és de Google (ja ve en paraules nostres), tal com ve. */
export function errorInWords(err: unknown, fallback: string): string {
  const ex = explainSyncError(err, typeof navigator === 'undefined' || navigator.onLine !== false);
  return ex.kind === 'UNKNOWN' ? (err as Error)?.message || fallback : `${ex.title}. ${ex.hint}`;
}
