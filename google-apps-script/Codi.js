/**
 * ====================================================================
 * NOTES CATILENA - GOOGLE APPS SCRIPT (Edició Completa)
 * Sistema d'avaluació docent per a Google Sheets
 * Suport per a: Numèric (0-10), Qualitatiu (AE, AN, AS, NA) i Rúbriques
 * ====================================================================
 */

// Configuració de les matèries i colors per trimestre
const SUBJECTS = [
  { code: 'CATALA', name: 'Llengua Catalana', short: 'CAT', color: '#FEF3C7', headerColor: '#B45309' }, // Amber
  { code: 'CASTELLA', name: 'Llengua Castellana', short: 'CAST', color: '#FFEDD5', headerColor: '#C2410C' }, // Orange
  { code: 'ANGLES', name: 'Anglès', short: 'ANG', color: '#E0E7FF', headerColor: '#4338CA' }, // Indigo
  { code: 'MATES', name: 'Matemàtiques', short: 'MAT', color: '#DBEAFE', headerColor: '#1D4ED8' }, // Blue
  { code: 'MEDI', name: 'Coneixement del Medi', short: 'MED', color: '#D1FAE5', headerColor: '#047857' }, // Emerald
  { code: 'ARTISTICA', name: 'Educació Artística', short: 'ART', color: '#F3E8FF', headerColor: '#7E22CE' }, // Purple
  { code: 'EF', name: 'Educació Física', short: 'EF', color: '#CCFBF1', headerColor: '#0F766E' }, // Teal
  { code: 'VALORS', name: 'Valors / Religió', short: 'VAL', color: '#E0F2FE', headerColor: '#0369A1' } // Sky
];

const TERMS = ['1r Trimestre', '2n Trimestre', '3r Trimestre'];
const ACTIVITIES_PER_SUBJECT = 3; // Activitats per defecte per matèria a cada trimestre

/**
 * Crea el menú personalitzat en obrir el full de càlcul
 */
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('🍎 Mestral')
    .addItem('🚀 1. Inicialitzar estructura del curs', 'setupFullStructure')
    .addSeparator()
    .addItem('📥 2. Importar alumnat de GestIB', 'showImportGestibDialog')
    .addItem('📋 3. Avaluar amb Rúbrica (Panell lateral)', 'showRubricSidebar')
    .addItem('🎨 4. Aplicar format qualitatiu (Colors i Desplegables)', 'applyConditionalFormattingToAllTerms')
    .addSeparator()
    .addItem('📄 5. Generar Butlletins en PDF (Trimestre actual)', 'generateTermPdfReports')
    .addToUi();
}

/**
 * 1. Crea i dona format a totes les pestanyes automàticament
 */
function setupFullStructure() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ui = SpreadsheetApp.getUi();

  const resp = ui.alert(
    '🚀 Inicialitzar estructura de Mestral',
    'Això crearà les pestanyes de Configuració, 1r Trimestre, 2n Trimestre, 3r Trimestre i Resum Anual amb suport per a notes numèriques, qualitatives (AE/AN/AS/NA) i rúbriques. Vols continuar?',
    ui.ButtonSet.YES_NO
  );

  if (resp !== ui.Button.YES) return;

  setupConfigSheet(ss);

  TERMS.forEach(termName => {
    setupTermSheet(ss, termName);
  });

  setupAnnualSummarySheet(ss);

  // Esborrar 'Full 1' si encara existeix
  const defaultSheet = ss.getSheetByName('Full 1') || ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1) {
    try { ss.deleteSheet(defaultSheet); } catch (e) {}
  }

  applyConditionalFormattingToAllTerms();

  ui.alert(
    '✅ Estructura creada amb èxit!',
    'Passos recomanats a continuació:\n1. Obre "🍎 Mestral > 📥 2. Importar alumnat de GestIB".\n2. Fes servir el panell lateral "📋 3. Avaluar amb Rúbrica" quan vulguis avaluar projectes o exposicions!',
    ui.ButtonSet.OK
  );
}

/**
 * Configura la pestanya de Configuració
 */
function setupConfigSheet(ss) {
  let sheet = ss.getSheetByName('Configuració');
  if (!sheet) {
    sheet = ss.insertSheet('Configuració', 0);
  }
  sheet.clear();
  sheet.setTabColor('#0F172A');

  const headers = [
    ['⚙️ CONFIGURACIÓ DE LA CLASSE', ''],
    ['Nom de l\'Escola / Centre:', 'CEIP Mestre Exemple'],
    ['Grup / Classe:', '6è A'],
    ['Curs Escolar:', '2025-2026'],
    ['Mestre/a Tutora:', 'Mestre/a'],
    ['', ''],
    ['📋 EQUIVALÈNCIES QUALITATIVES', 'Valor Numèric de Càlcul'],
    ['AE (Assolit Excel·lent)', 9.5],
    ['AN (Assolit Notable)', 7.5],
    ['AS (Assolit Satisfactori)', 5.5],
    ['NA (No Assolit)', 3.5],
    ['', ''],
    ['📂 ID Carpeta Google Drive per als Butlletins (opcional):', ''],
    ['📄 ID Plantilla Google Docs per als Butlletins (opcional):', '']
  ];

  sheet.getRange(1, 1, headers.length, 2).setValues(headers);
  sheet.getRange('A1:B1').merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold');
  sheet.getRange('A7:B7').merge().setBackground('#334155').setFontColor('#FFFFFF').setFontWeight('bold');
  sheet.setColumnWidth(1, 280);
  sheet.setColumnWidth(2, 350);
}

/**
 * Configura una pestanya de trimestre
 */
function setupTermSheet(ss, termName) {
  let sheet = ss.getSheetByName(termName);
  if (!sheet) {
    sheet = ss.insertSheet(termName);
  }
  sheet.clear();
  sheet.setTabColor('#059669');

  sheet.getRange('A1:C3').merge().setValue(termName.toUpperCase())
    .setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');

  sheet.getRange(2, 1).setValue('Nº');
  sheet.getRange(2, 2).setValue('ID GestIB');
  sheet.getRange(2, 3).setValue('Llinatges i Nom de l\'Alumne/a');

  let currentCol = 4;

  SUBJECTS.forEach(sub => {
    const startCol = currentCol;
    const endCol = currentCol + ACTIVITIES_PER_SUBJECT;
    const totalCols = ACTIVITIES_PER_SUBJECT + 1;

    // Fila 1: Nom de la matèria unificat
    sheet.getRange(1, startCol, 1, totalCols).merge()
      .setValue(sub.name)
      .setBackground(sub.headerColor)
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');

    // Fila 2: Activitats 1..N i Nota Final
    for (let i = 1; i <= ACTIVITIES_PER_SUBJECT; i++) {
      sheet.getRange(2, startCol + i - 1).setValue(`Act. ${i}`)
        .setBackground(sub.color).setFontWeight('bold').setHorizontalAlignment('center');
      // Fila 3: Pes per defecte (1x)
      sheet.getRange(3, startCol + i - 1).setValue(1)
        .setBackground('#F8FAFC').setFontSize(9).setFontColor('#64748B').setHorizontalAlignment('center')
        .setNote('Pes / Ponderació d\'aquesta activitat (ex: 1, 2, 0.5 o percentatges)');
    }

    // Columna de Nota Final de la matèria
    sheet.getRange(2, endCol).setValue(`NOTA ${sub.short}`)
      .setBackground(sub.color).setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(3, endCol).setValue('Ponderada')
      .setBackground('#F1F5F9').setFontSize(9).setFontColor('#475569').setHorizontalAlignment('center');

    currentCol = endCol + 1;
  });

  sheet.setColumnWidth(1, 40);  // Nº
  sheet.setColumnWidth(2, 90);  // GestIB
  sheet.setColumnWidth(3, 240); // Nom
  for (let c = 4; c < currentCol; c++) {
    sheet.setColumnWidth(c, 75);
  }

  sheet.setFrozenRows(3);
  sheet.setFrozenColumns(3);
}

/**
 * Configura la pestanya de Resum Anual
 */
function setupAnnualSummarySheet(ss) {
  let sheet = ss.getSheetByName('Resum Anual');
  if (!sheet) {
    sheet = ss.insertSheet('Resum Anual');
  }
  sheet.clear();
  sheet.setTabColor('#2563EB');

  sheet.getRange('A1:C2').merge().setValue('RESUM ANUAL')
    .setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');

  sheet.getRange(2, 1).setValue('Nº');
  sheet.getRange(2, 2).setValue('ID GestIB');
  sheet.getRange(2, 3).setValue('Llinatges i Nom');

  let currentCol = 4;

  SUBJECTS.forEach(sub => {
    sheet.getRange(1, currentCol, 1, 4).merge()
      .setValue(sub.name)
      .setBackground(sub.headerColor)
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');

    sheet.getRange(2, currentCol).setValue('T1').setBackground(sub.color).setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(2, currentCol + 1).setValue('T2').setBackground(sub.color).setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(2, currentCol + 2).setValue('T3').setBackground(sub.color).setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(2, currentCol + 3).setValue('FINAL').setBackground(sub.color).setFontWeight('bold').setHorizontalAlignment('center');

    sheet.setColumnWidth(currentCol, 55);
    sheet.setColumnWidth(currentCol + 1, 55);
    sheet.setColumnWidth(currentCol + 2, 55);
    sheet.setColumnWidth(currentCol + 3, 65);

    currentCol += 4;
  });

  sheet.setColumnWidth(1, 40);
  sheet.setColumnWidth(2, 90);
  sheet.setColumnWidth(3, 240);
  sheet.setFrozenRows(2);
  sheet.setFrozenColumns(3);
}

/**
 * ====================================================================
 * FÓRMULES PERSONALITZADES D'AVALUACIÓ PER AL FULL DE CÀLCUL
 * ====================================================================
 */

/**
 * FÓRMULA PERSONALITZADA DE GOOGLE SHEETS:
 * Calcula la mitjana ponderada admetent tant NOMBRES com LLETRES (AE, AN, AS, NA)
 * i aplicant els pesos de la fila 3.
 * 
 * Ús al full: =MITJANA_QUALITATIVA(D4:F4; D$3:F$3)
 *
 * @param {Range} notes Rang amb les notes de l'alumne
 * @param {Range} pesos Rang amb els pesos de les activitats
 * @return {number|string} Mitjana ponderada o buit
 * @customfunction
 */
function MITJANA_QUALITATIVA(notes, pesos) {
  if (!notes) return '';

  // Aplanar matrius 2D a 1D
  const notesArr = Array.isArray(notes) ? (Array.isArray(notes[0]) ? notes[0] : notes) : [notes];
  const pesosArr = Array.isArray(pesos) ? (Array.isArray(pesos[0]) ? pesos[0] : pesos) : [pesos];

  let weightedSum = 0;
  let totalWeights = 0;

  for (let i = 0; i < notesArr.length; i++) {
    const val = notesArr[i];
    if (val === '' || val === null || val === undefined) continue;

    let score = null;

    if (typeof val === 'number') {
      score = val;
    } else if (typeof val === 'string') {
      const trimmed = val.trim().toUpperCase();
      if (trimmed === 'AE') score = 9.5;
      else if (trimmed === 'AN') score = 7.5;
      else if (trimmed === 'AS') score = 5.5;
      else if (trimmed === 'NA') score = 3.5;
      else {
        const parsed = parseFloat(trimmed.replace(',', '.'));
        if (!isNaN(parsed)) score = parsed;
      }
    }

    if (score !== null) {
      const weight = (pesosArr && pesosArr[i] && !isNaN(Number(pesosArr[i]))) ? Number(pesosArr[i]) : 1;
      weightedSum += score * weight;
      totalWeights += weight;
    }
  }

  if (totalWeights === 0) return '';
  return Math.round((weightedSum / totalWeights) * 100) / 100;
}

/**
 * FÓRMULA PERSONALITZADA: Retorna el codi d'assoliment (AE, AN, AS, NA) a partir d'un número
 * @param {number} nota Nota numèrica (0-10)
 * @return {string} Codi d'assoliment
 * @customfunction
 */
function NIVELL_QUALITATIU(nota) {
  if (nota === '' || nota === null || nota === undefined) return '';
  const num = typeof nota === 'number' ? nota : parseFloat(String(nota).replace(',', '.'));
  if (isNaN(num)) return '';

  if (num >= 9.0) return 'AE';
  if (num >= 7.0) return 'AN';
  if (num >= 5.0) return 'AS';
  return 'NA';
}

/**
 * Insereix les fórmules intel·ligents de mitjana ponderada a cada matèria
 */
function insertTermFormulas(sheet, startRow, count) {
  let currentCol = 4;

  SUBJECTS.forEach(() => {
    const actStartCol = currentCol;
    const actEndCol = currentCol + ACTIVITIES_PER_SUBJECT - 1;
    const finalCol = currentCol + ACTIVITIES_PER_SUBJECT;

    const startColLetter = columnToLetter(actStartCol);
    const endColLetter = columnToLetter(actEndCol);

    const formulas = [];
    for (let r = 0; r < count; r++) {
      const rowNum = startRow + r;
      // Utilitza la fórmula personalitzada MITJANA_QUALITATIVA vinculant les notes i els pesos de la fila 3
      formulas.push([`=MITJANA_QUALITATIVA(${startColLetter}${rowNum}:${endColLetter}${rowNum}; ${startColLetter}$3:${endColLetter}$3)`]);
    }

    const range = sheet.getRange(startRow, finalCol, count, 1);
    range.setFormulas(formulas);
    range.setNumberFormat('0.00').setFontWeight('bold');

    currentCol = finalCol + 1;
  });
}

/**
 * Insereix les fórmules del Resum Anual vinculant els 3 trimestres
 */
function insertAnnualSummaryFormulas(sheet, startRow, count) {
  let currentCol = 4;

  SUBJECTS.forEach((sub, subIdx) => {
    const termFinalColIndex = 4 + subIdx * (ACTIVITIES_PER_SUBJECT + 1) + ACTIVITIES_PER_SUBJECT;
    const termColLetter = columnToLetter(termFinalColIndex);

    const t1ColLetter = columnToLetter(currentCol);
    const t2ColLetter = columnToLetter(currentCol + 1);
    const t3ColLetter = columnToLetter(currentCol + 2);
    const finalColLetter = columnToLetter(currentCol + 3);

    const formulas = [];
    for (let r = 0; r < count; r++) {
      const rowNum = startRow + r;
      const t1Ref = `='1r Trimestre'!${termColLetter}${rowNum + 1}`;
      const t2Ref = `='2n Trimestre'!${termColLetter}${rowNum + 1}`;
      const t3Ref = `='3r Trimestre'!${termColLetter}${rowNum + 1}`;
      const finalFormula = `=IFERROR(AVERAGE(${t1ColLetter}${rowNum}:${t3ColLetter}${rowNum}); "")`;

      formulas.push([t1Ref, t2Ref, t3Ref, finalFormula]);
    }

    const range = sheet.getRange(startRow, currentCol, count, 4);
    range.setFormulas(formulas);
    range.setNumberFormat('0.00');
    sheet.getRange(startRow, currentCol + 3, count, 1).setFontWeight('bold');

    currentCol += 4;
  });
}

/**
 * ====================================================================
 * AVALUADOR DE RÚBRIQUES (SIDEBAR INTERACTIU)
 * ====================================================================
 */

/**
 * Obre el panell lateral d'avaluació amb rúbriques
 */
function showRubricSidebar() {
  const html = HtmlService.createHtmlOutputFromFile('RubricaSidebar')
    .setTitle('📋 Banc de Rúbriques d\'Avaluació')
    .setWidth(360);
  SpreadsheetApp.getUi().showSidebar(html);
}

/**
 * Retorna informació de la cel·la activa (Nom alumne, matèria, activitat)
 */
function getActiveCellContext() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  const cell = sheet.getActiveCell();
  const row = cell.getRow();
  const col = cell.getColumn();

  if (row < 4 || col < 4) {
    return {
      cellA1: cell.getA1Notation(),
      studentName: 'Selecciona una cel·la d\'activitat',
      headerText: '-'
    };
  }

  // Nom alumne de la columna C
  const studentName = sheet.getRange(row, 3).getValue();
  // Nom de l'activitat (fila 2) i matèria (fila 1)
  const actName = sheet.getRange(2, col).getValue();
  const subjectName = sheet.getRange(1, col).getValue();

  return {
    cellA1: cell.getA1Notation(),
    studentName: studentName || `Fila ${row}`,
    headerText: `${subjectName} - ${actName}`
  };
}

/**
 * Desa la nota i el detall de la rúbrica a la cel·la activa
 */
function saveRubricGrade(score, breakdown) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  const cell = sheet.getActiveCell();

  cell.setValue(score);
  if (breakdown) {
    cell.setNote(breakdown);
  }
}

/**
 * Banc de plantilles oficials de rúbriques
 */
function getRubricTemplates() {
  return [
    {
      id: 'tmpl-general',
      title: '🎯 Rúbrica Competencial General',
      criteria: [
        {
          id: 'c1',
          title: 'Comprensió conceptual',
          levels: [
            { points: 4, title: 'Excel·lent', description: 'Domini complet i precís dels conceptes clau.' },
            { points: 3, title: 'Notable', description: 'Comprèn els conceptes amb pocs errors menors.' },
            { points: 2, title: 'Satisfactori', description: 'Comprèn el bàsic amb guia o suport.' },
            { points: 1, title: 'No Assolit', description: 'Dificultats significatives de comprensió.' }
          ]
        },
        {
          id: 'c2',
          title: 'Aplicació procedimental i resolució',
          levels: [
            { points: 4, title: 'Excel·lent', description: 'Aplica procediments de forma autònoma i creativa.' },
            { points: 3, title: 'Notable', description: 'Aplica correctament amb supervisió mínima.' },
            { points: 2, title: 'Satisfactori', description: 'Segueix procediments guiats amb lentitud.' },
            { points: 1, title: 'No Assolit', description: 'No assoleix la resolució pràctica.' }
          ]
        },
        {
          id: 'c3',
          title: 'Ordre, netedat i lliurament',
          levels: [
            { points: 4, title: 'Excel·lent', description: 'Treball impecable, net, ordenat i a temps.' },
            { points: 3, title: 'Notable', description: 'Bona presentació i cura dels materials.' },
            { points: 2, title: 'Satisfactori', description: 'Presentació acceptable amb aspectes a millorar.' },
            { points: 1, title: 'No Assolit', description: 'Treball descurat, incomplet o fora de termini.' }
          ]
        }
      ]
    },
    {
      id: 'tmpl-oral',
      title: '🗣️ Expressió Oral i Presentacions',
      criteria: [
        {
          id: 'c1',
          title: 'Vocalització, to i ritme',
          levels: [
            { points: 4, title: 'Excel·lent', description: 'Veu clara, expressiva, to audible i ritme fluid.' },
            { points: 3, title: 'Notable', description: 'Bona vocalització i to audible durant l\'exposició.' },
            { points: 2, title: 'Satisfactori', description: 'To baix o massa ràpid; costa seguir-lo a estones.' },
            { points: 1, title: 'No Assolit', description: 'Inaudible o incomprensible.' }
          ]
        },
        {
          id: 'c2',
          title: 'Estructura i contingut',
          levels: [
            { points: 4, title: 'Excel·lent', description: 'Introducció, desenvolupament i conclusió clars amb arguments sòlids.' },
            { points: 3, title: 'Notable', description: 'Discurs ben estructurat i idees clares.' },
            { points: 2, title: 'Satisfactori', description: 'Estructura desordenada o salts entre idees.' },
            { points: 1, title: 'No Assolit', description: 'Manca de contingut i fil conductor.' }
          ]
        },
        {
          id: 'c3',
          title: 'Postura i contacte visual',
          levels: [
            { points: 4, title: 'Excel·lent', description: 'Mira tota la classe, gestualitat natural i seguretat.' },
            { points: 3, title: 'Notable', description: 'Contacte visual freqüent i bona presència.' },
            { points: 2, title: 'Satisfactori', description: 'Llegeix gairebé tot el guió o mira a terra.' },
            { points: 1, title: 'No Assolit', description: 'D\'esquena a la classe o bloquejat.' }
          ]
        }
      ]
    },
    {
      id: 'tmpl-coop',
      title: '🤝 Treball Cooperatiu i en Equip',
      criteria: [
        {
          id: 'c1',
          title: 'Participació activa i aportació',
          levels: [
            { points: 4, title: 'Excel·lent', description: 'Proposa idees valuoses i s\'implica al 100% en la tasca.' },
            { points: 3, title: 'Notable', description: 'Compleix el seu rol i ajuda l\'equip amb ganes.' },
            { points: 2, title: 'Satisfactori', description: 'Fa només el mínim quan se li demana directament.' },
            { points: 1, title: 'No Assolit', description: 'Passiu o entorpeix la dinàmica de grup.' }
          ]
        },
        {
          id: 'c2',
          title: 'Escolta activa i resolució de conflictes',
          levels: [
            { points: 4, title: 'Excel·lent', description: 'Escolta amb empatia i ajuda a arribar a acords.' },
            { points: 3, title: 'Notable', description: 'Respecta els torns de paraula i opinions diverses.' },
            { points: 2, title: 'Satisfactori', description: 'Li costa acceptar opinions que no són les seves.' },
            { points: 1, title: 'No Assolit', description: 'Genera conflictes o no respecta els companys.' }
          ]
        }
      ]
    }
  ];
}

/**
 * ====================================================================
 * FORMAT CONDICIONAL I DESPLEGABLES PER A NÚMEROS I LLETRES (AE, AN...)
 * ====================================================================
 */

/**
 * 4. Aplica regles de color tant per a números (0-10) com per a lletres (AE, AN, AS, NA)
 * i afegeix desplegables suggerits sense bloquejar l'escriptura lliure de números
 */
function applyConditionalFormattingToAllTerms() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = [...TERMS, 'Resum Anual'].map(name => ss.getSheetByName(name)).filter(Boolean);

  sheets.forEach(sheet => {
    sheet.clearConditionalFormatRules();
    const rules = [];
    const dataRange = sheet.getRange('D4:ZZ100');

    // NA (< 5 o 'NA'): Vermell clar
    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('NA')
      .setBackground('#FFE4E6').setFontColor('#9F1239')
      .setRanges([dataRange]).build());

    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenNumberLessThan(5)
      .setBackground('#FFE4E6').setFontColor('#9F1239')
      .setRanges([dataRange]).build());

    // AS (>= 5 i < 7 o 'AS'): Groc/Àmbar
    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('AS')
      .setBackground('#FEF3C7').setFontColor('#92400E')
      .setRanges([dataRange]).build());

    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenNumberBetween(5, 6.99)
      .setBackground('#FEF3C7').setFontColor('#92400E')
      .setRanges([dataRange]).build());

    // AN (>= 7 i < 9 o 'AN'): Blau/Índigo
    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('AN')
      .setBackground('#E0E7FF').setFontColor('#3730A3')
      .setRanges([dataRange]).build());

    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenNumberBetween(7, 8.99)
      .setBackground('#E0E7FF').setFontColor('#3730A3')
      .setRanges([dataRange]).build());

    // AE (>= 9 o 'AE'): Verd maragda
    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('AE')
      .setBackground('#D1FAE5').setFontColor('#065F46')
      .setRanges([dataRange]).build());

    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenNumberGreaterThanOrEqualTo(9)
      .setBackground('#D1FAE5').setFontColor('#065F46')
      .setRanges([dataRange]).build());

    sheet.setConditionalFormatRules(rules);

    // Afegir desplegable d'ajuda (AE, AN, AS, NA) a les columnes d'activitats de trimestre
    if (TERMS.includes(sheet.getName())) {
      const validationRule = SpreadsheetApp.newDataValidation()
        .requireValueInList(['AE', 'AN', 'AS', 'NA'], true)
        .setAllowInvalid(true) // Permet escriure números (ex: 8.5) lliurement!
        .build();

      // Aplicar només a columnes d'activitats (no a la de nota final)
      let c = 4;
      SUBJECTS.forEach(() => {
        const actRange = sheet.getRange(4, c, 50, ACTIVITIES_PER_SUBJECT);
        actRange.setDataValidation(validationRule);
        c += ACTIVITIES_PER_SUBJECT + 1;
      });
    }
  });
}

/**
 * ====================================================================
 * IMPORTACIÓ DES DE GESTIB
 * ====================================================================
 */

function showImportGestibDialog() {
  const html = HtmlService.createHtmlOutputFromFile('ImportDialog')
    .setWidth(550)
    .setHeight(480)
    .setTitle('📥 Importació d\'Alumnat des de GestIB');
  SpreadsheetApp.getUi().showModalDialog(html, '📥 Importació d\'Alumnat des de GestIB');
}

function processGestibImport(rawText) {
  if (!rawText || !rawText.trim()) {
    throw new Error('No s\'ha enganxat cap contingut.');
  }

  const lines = rawText.trim().split(/\r?\n/);
  const students = [];

  lines.forEach(line => {
    const trimmed = line.trim();
    if (!trimmed) return;

    const lower = trimmed.toLowerCase();
    if (lower.includes('llinatge') || lower.includes('alumne') || lower.includes('expedient') || lower.includes('nom')) {
      return;
    }

    let parts = trimmed.split('\t');
    if (parts.length === 1) parts = trimmed.split(';');
    if (parts.length === 1) parts = trimmed.split(',');

    let gestibId = '';
    let rawName = '';

    if (parts.length >= 2) {
      const firstPart = parts[0].trim();
      const secondPart = parts[1].trim();

      if (/^[0-9A-Z]+$/.test(firstPart) && isNaN(Number(secondPart))) {
        gestibId = firstPart;
        rawName = secondPart;
      } else {
        rawName = firstPart;
        gestibId = secondPart;
      }
    } else {
      rawName = parts[0].trim();
    }

    const formattedName = cleanGestibName(rawName);
    if (formattedName) {
      students.push({ gestibId, fullName: formattedName });
    }
  });

  if (students.length === 0) {
    throw new Error('No s\'ha detectat cap alumne vàlid al text proporcionat.');
  }

  students.sort((a, b) => a.fullName.localeCompare(b.fullName, 'ca'));

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const allSheets = [...TERMS, 'Resum Anual'];

  allSheets.forEach(sheetName => {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return;

    const startRow = sheetName === 'Resum Anual' ? 3 : 4;
    const maxRows = sheet.getMaxRows();
    const neededRows = startRow + students.length + 5;
    if (maxRows < neededRows) {
      sheet.insertRowsAfter(maxRows, neededRows - maxRows);
    }

    const data = students.map((s, idx) => [idx + 1, s.gestibId, s.fullName]);
    sheet.getRange(startRow, 1, data.length, 3).setValues(data);

    if (TERMS.includes(sheetName)) {
      insertTermFormulas(sheet, startRow, students.length);
    } else if (sheetName === 'Resum Anual') {
      insertAnnualSummaryFormulas(sheet, startRow, students.length);
    }
  });

  return students.length;
}

function cleanGestibName(raw) {
  return (raw || '').trim().replace(/\s+/g, ' ');
}

/**
 * ====================================================================
 * GENERACIÓ DE BUTLLETINS EN PDF
 * ====================================================================
 */

function generateTermPdfReports() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ui = SpreadsheetApp.getUi();
  const activeSheet = ss.getActiveSheet();
  const sheetName = activeSheet.getName();

  if (!TERMS.includes(sheetName)) {
    ui.alert('⚠️ Selecciona un trimestre', 'Si us plau, col·loca\'t a la pestanya del trimestre que vols generar (ex: "1r Trimestre") i torna a clicar.', ui.ButtonSet.OK);
    return;
  }

  const configSheet = ss.getSheetByName('Configuració');
  const schoolName = configSheet.getRange('B2').getValue() || 'Centre Educatiu';
  const groupName = configSheet.getRange('B3').getValue() || 'Grup';
  const academicYear = configSheet.getRange('B4').getValue() || '2025-2026';
  const folderId = (configSheet.getRange('B13').getValue() || '').toString().trim();
  const templateDocId = (configSheet.getRange('B14').getValue() || '').toString().trim();

  let folder;
  if (folderId) {
    try { folder = DriveApp.getFolderById(folderId); } catch (e) {}
  }
  if (!folder) {
    const folderName = `Butlletins ${groupName} - ${sheetName} (${academicYear})`;
    folder = DriveApp.createFolder(folderName);
    configSheet.getRange('B13').setValue(folder.getId());
  }

  const lastRow = activeSheet.getLastRow();
  if (lastRow < 4) {
    ui.alert('No hi ha alumnes registrats en aquest trimestre.');
    return;
  }

  const studentsData = activeSheet.getRange(4, 1, lastRow - 3, 3).getValues();
  let generatedCount = 0;

  studentsData.forEach((row, idx) => {
    const studentNum = row[0];
    const gestibId = row[1];
    const fullName = row[2];
    if (!fullName) return;

    const rowNum = 4 + idx;

    const subjectGrades = {};
    SUBJECTS.forEach((sub, sIdx) => {
      const finalCol = 4 + sIdx * (ACTIVITIES_PER_SUBJECT + 1) + ACTIVITIES_PER_SUBJECT;
      const score = activeSheet.getRange(rowNum, finalCol).getValue();
      const numScore = typeof score === 'number' ? score : parseFloat(score);

      let qual = '-';
      if (!isNaN(numScore)) {
        if (numScore >= 9) qual = 'AE (Excel·lent)';
        else if (numScore >= 7) qual = 'AN (Notable)';
        else if (numScore >= 5) qual = 'AS (Satisfactori)';
        else qual = 'NA (No Assolit)';
      }

      subjectGrades[sub.code] = {
        name: sub.name,
        score: !isNaN(numScore) ? numScore.toFixed(2) : '-',
        qual: qual
      };
    });

    createStudentPdfReport(folder, templateDocId, {
      schoolName,
      groupName,
      academicYear,
      termName: sheetName,
      studentNum,
      gestibId,
      fullName,
      subjectGrades
    });

    generatedCount++;
  });

  ui.alert(
    '🎉 Butlletins generats!',
    `S'han creat ${generatedCount} informes en PDF a la carpeta de Google Drive:\n"${folder.getName()}"`,
    ui.ButtonSet.OK
  );
}

function createStudentPdfReport(folder, templateDocId, data) {
  let doc;
  let tempFile;

  if (templateDocId) {
    const templateFile = DriveApp.getFileById(templateDocId);
    tempFile = templateFile.makeCopy(`${data.fullName} - Butlletí ${data.termName}`, folder);
    doc = DocumentApp.openById(tempFile.getId());
    const body = doc.getBody();

    body.replaceText('{{ESCOLA}}', data.schoolName);
    body.replaceText('{{CURS}}', data.academicYear);
    body.replaceText('{{GRUP}}', data.groupName);
    body.replaceText('{{TRIMESTRE}}', data.termName);
    body.replaceText('{{ALUMNE}}', data.fullName);
    body.replaceText('{{GESTIB}}', data.gestibId || '');

    Object.keys(data.subjectGrades).forEach(code => {
      const g = data.subjectGrades[code];
      body.replaceText(`{{${code}_NOTA}}`, g.score);
      body.replaceText(`{{${code}_QUAL}}`, g.qual);
    });

    doc.saveAndClose();
  } else {
    doc = DocumentApp.create(`${data.fullName} - Butlletí ${data.termName}`);
    tempFile = DriveApp.getFileById(doc.getId());
    tempFile.moveTo(folder);

    const body = doc.getBody();
    body.setMarginTop(36).setMarginBottom(36).setMarginLeft(36).setMarginRight(36);

    const title = body.appendParagraph(data.schoolName.toUpperCase());
    title.setHeading(DocumentApp.ParagraphHeading.HEADING1).setAlignment(DocumentApp.HorizontalAlignment.CENTER);

    const subtitle = body.appendParagraph(`INFORME D'AVALUACIÓ · ${data.termName.toUpperCase()} (${data.academicYear})`);
    subtitle.setHeading(DocumentApp.ParagraphHeading.HEADING3).setAlignment(DocumentApp.HorizontalAlignment.CENTER);

    body.appendHorizontalRule();

    const studentInfo = body.appendTable([
      ['Alumne/a:', data.fullName, 'Grup:', data.groupName],
      ['ID GestIB:', data.gestibId || '-', 'Data:', Utilities.formatDate(new Date(), 'Europe/Madrid', 'dd/MM/yyyy')]
    ]);
    studentInfo.setBorderWidth(0);

    body.appendParagraph('');

    const tableData = [['Àrea / Matèria Curricular', 'Qualificació Numèrica', 'Nivell d\'Assoliment']];
    Object.keys(data.subjectGrades).forEach(code => {
      const g = data.subjectGrades[code];
      tableData.push([g.name, g.score, g.qual]);
    });

    const gradeTable = body.appendTable(tableData);
    gradeTable.getRow(0).editAsText().setBold(true);
    gradeTable.setBorderColor('#CBD5E1');

    body.appendParagraph('\nObservacions de la tutoria:');
    body.appendParagraph('Ha mostrat una evolució positiva durant aquest període lectiu.\n\n');

    const signTable = body.appendTable([
      ['Signatura de la Tutora', 'Signatura de la Direcció', 'Signatura dels Pares / Tutors']
    ]);
    signTable.setBorderWidth(0);

    doc.saveAndClose();
  }

  const pdfBlob = tempFile.getAs('application/pdf').setName(`${data.fullName} - ${data.termName}.pdf`);
  folder.createFile(pdfBlob);
  tempFile.setTrashed(true);
}

function columnToLetter(column) {
  let temp, letter = '';
  while (column > 0) {
    temp = (column - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    column = (column - temp - 1) / 26;
  }
  return letter;
}
