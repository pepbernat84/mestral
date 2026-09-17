# 📚 Guia de posada en marxa: Mestral a Google Sheets

Aquesta solució permet a la mestra avaluar per trimestres, treballar amb altres mestres en temps real, importar alumnes de GestIB i generar butlletins en PDF.

---

## ⚡ Com posar-ho en marxa en 4 passos

### 1. Crear un Full de Càlcul nou a Google Drive
1. Obre el Google Drive amb el **compte corporatiu de l'escola**.
2. Fes clic a **Nou > Fulls de càlcul de Google (Google Sheets)**.
3. Posa-li de nom, per exemple: `Notes 6è A - Curs 2025-2026`.

---

### 2. Afegir el codi de Google Apps Script
1. Al menú superior del full de càlcul, ves a:
   **Extensions > Apps Script**.
2. S'obrirà una finestra amb un editor de codi.
3. Al fitxer que ja hi ha (`Codi.gs`):
   * Esborra el que hi hagi i enganxa-hi tot el contingut de [`Codi.js`](./Codi.js).
4. Crea un segon fitxer fent clic al botó **`+`** (al costat de "Fitxers") > **HTML**:
   * Posa-li de nom exactament: `ImportDialog` (sense el `.html`).
   * Esborra el contingut per defecte i enganxa-hi el contingut de [`ImportDialog.html`](./ImportDialog.html).
5. Fes clic a la icona de la **disqueta (Desar el projecte)** o prem `Ctrl + S`.

---

### 3. Inicialitzar l'estructura
1. Torna a la pestanya del teu full de càlcul i **recarrega la pàgina** (F5).
2. Apareixerà un nou menú superior anomenat: **🍎 Mestral**.
3. Fes clic a:
   **🍎 Mestral > 🚀 1. Inicialitzar estructura del curs**.
4. La primera vegada, Google et demanarà **autorització de permisos**:
   * Clica *Continuar*.
   * Tria el compte de Google.
   * Si apareix un avís de *Google no ha verificat aquesta aplicació*, clica a *Avançat* i després a *Ves a (nom del projecte) (no segur)*.
   * Clica *Permetre*.
5. Torna a fer clic a **🚀 1. Inicialitzar estructura del curs**.
6. Automàticament es crearan les pestanyes:
   * **`Configuració`**: Nom de l'escola, curs, grup i barems d'avaluació.
   * **`1r Trimestre`**: Columnes amb colors per a cada matèria (Català, Castellà, Anglès, Mates, Medi, Artística, Ed. Física, Valors).
   * **`2n Trimestre`** i **`3r Trimestre`**.
   * **`Resum Anual`**: Amb les fórmules ja vinculades que calculen la mitjana final de curs de cada matèria.

---

### 4. Carregar els alumnes des de GestIB
1. Al menú superior, ves a:
   **🍎 Mestral > 📥 2. Importar alumnat de GestIB**.
2. Copia la llista d'alumnes de GestIB o del teu fitxer Excel i enganxa-la al quadre de text.
3. Clica a **Importar Alumnes**.
4. Els alumnes s'ordenaran alfabèticament per llinatges i s'ompliran automàticament a **tots els trimestres i al resum anual**, amb les fórmules de mitjanes preparades.

---

## 👥 Com col·laborar amb altres mestres (Especialistes)
1. Fes clic al botó blau **Compartir** de Google Sheets (a dalt a la dreta).
2. Afegeix els correus corporatius dels mestres d'Anglès, Música, Ed. Física, etc.
3. (Opcional) Si vols que un mestre només pugui editar la seva matèria:
   * Selecciona les columnes de la seva matèria.
   * Clic dret > **Veure més accions de la cel·la > Protegir el rang**.
   * Dona permís d'edició únicament a aquell mestre.

---

## 📄 Generació de Butlletins en PDF per a les famílies
1. Situa't a la pestanya del trimestre que vulguis tancar (ex: `1r Trimestre`).
2. Al menú superior, fes clic a:
   **🍎 Mestral > 📄 4. Generar Butlletins en PDF (Trimestre actual)**.
3. L'script crearà automàticament una carpeta a Google Drive amb tots els butlletins individuals en format PDF llestos per imprimir o descarregar.
