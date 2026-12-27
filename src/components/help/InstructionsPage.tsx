/**
 * src/components/help/InstructionsPage.tsx
 * Pàgina d'Instruccions de funcionament, Tutorials Interactius, Cerca en Temps Real,
 * Autoria (Josep Bernat Sánchez Moner), Declaració de Privadesa RGPD i Descàrrega del Manual Oficial en PDF/HTML.
 */

import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Sparkles,
  Shield,
  FileSpreadsheet,
  Award,
  Users,
  FileText,
  Download,
  Upload,
  Search,
  Check,
  ChevronDown,
  Camera,
  FolderPlus,
  AlertCircle,
  MestralLogo,
  Calculator,
  LayoutDashboard,
  User,
  Cloud,
  HelpCircle
} from '../icons/Icons';

interface InstructionsPageProps {
  onBackToGrading: () => void;
}

type TutorialCategory =
  | 'ALL'
  | 'INICI'
  | 'GESTIB'
  | 'AVALUACIO'
  | 'TECLAT'
  | 'RUBRIQUES'
  | 'PLANOL'
  | 'COOPERATIU'
  | 'FORMULES'
  | 'INSPECTOR'
  | 'INFORMES'
  | 'COTUTORIA'
  | 'SEGURETAT'
  | 'FAQ'
  | 'NOVETATS';

interface TutorialItem {
  id: string;
  category: TutorialCategory;
  title: string;
  subtitle: string;
  badge: string;
  badgeColor: string;
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  keywords: string[];
  renderContent: () => React.ReactNode;
}

export const InstructionsPage: React.FC<InstructionsPageProps> = ({ onBackToGrading }) => {
  const [selectedCategory, setSelectedCategory] = useState<TutorialCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    GESTIB: true,
    PLANOL: true
  });

  const toggleSection = (id: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const expandAll = () => {
    const allExpanded: Record<string, boolean> = {};
    tutorialList.forEach(t => {
      allExpanded[t.id] = true;
    });
    setExpandedSections(allExpanded);
  };

  const collapseAll = () => {
    setExpandedSections({});
  };

  // Llista completa de 14 tutorials exhaustius de Mestral
  const tutorialList: TutorialItem[] = useMemo(
    () => [
      // 0. NOVETATS (desembre 2026)
      {
        id: 'NOVETATS',
        category: 'NOVETATS',
        badge: 'Novetats · Desembre',
        badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        icon: Sparkles,
        title: 'Novetats del desembre de 2026',
        subtitle: 'Observacions a les notes, diari datat, recuperacions, NESE, notes dels especialistes, passar llista i estadístiques.',
        keywords: ['novetats', 'nou', 'ajustar', 'frontera', 'observació', 'diari', 'recuperació', 'nese', 'acs', 'pi', 'especialista', 'llista', 'estadístiques', 'histograma', 'copiar', 'classe'],
        renderContent: () => (
          <div className="space-y-3 text-xs text-slate-700">
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Observació curta a qualsevol nota</span>
                <span className="text-slate-600 text-xs leading-relaxed">Ha fet la prova amb més temps, ha copiat… Maj+F2 a la cel·la (o el llapis de la cel·la on sou). Surt amb una «i» al costat de la nota, a la fitxa i, si ho trieu, al butlletí.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Diari d'aula amb data i etiqueta</span>
                <span className="text-slate-600 text-xs leading-relaxed">Cada observació amb data, etiqueta (positiva, feina, comportament…) i autor. S'escriu per a un o diversos alumnes alhora i es filtra per alumne, etiqueta o text.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Copiar una activitat a diverses classes</span>
                <span className="text-slate-600 text-xs leading-relaxed">Menú de la columna → «Copiar a altres classes». No es duplica on ja hi és.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Una fórmula pot ser la nota de l'àrea</span>
                <span className="text-slate-600 text-xs leading-relaxed">A l'editor de la nota combinada, «És la nota de l'àrea»: per a recuperacions, MAX(A1; A5).</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Activitats només per a alguns alumnes</span>
                <span className="text-slate-600 text-xs leading-relaxed">Menú de la columna → «Qui la fa», amb dreceres per triar els suspesos o l'alumnat amb ACS. Als altres, la casella diu «No la fa» i no compta com a nota que falta.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Canviar de classe ràpidament</span>
                <span className="text-slate-600 text-xs leading-relaxed">Toqueu el nom de la classe: les darreres a dalt, i cerca si en teniu moltes. Mestral recorda la darrera vista.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Activitats Sí/No de seguiment</span>
                <span className="text-slate-600 text-xs leading-relaxed">Es creen amb pes 0: es veuen però no compten a la nota (poseu-hi 1 si voleu que comptin).</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Passar llista a pantalla completa</span>
                <span className="text-slate-600 text-xs leading-relaxed">Toc: falta. Toc llarg: retard. Si passeu llista el mateix dia en dos dispositius, és la mateixa llista.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Alumnat NESE, ACS i PI</span>
                <span className="text-slate-600 text-xs leading-relaxed">A la fitxa, «Suport educatiu»: perfil i adaptacions per àrea. Marca a la graella, filtre «Només NESE». No surt al butlletí.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Notes d'àrea de l'especialista al tutor</span>
                <span className="text-slate-600 text-xs leading-relaxed">«Per àrea» → «Enviar al tutor» (especialista) i «Rebre notes» (tutor), per Google Drive o fitxer. Aquella nota mana a «Per àrea», al butlletí i al GestIB.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Ajustar la nota final d'una àrea</span>
                <span className="text-slate-600 text-xs leading-relaxed">Toqueu la nota final i trieu la que hi correspon, amb el motiu si voleu. Va al butlletí i al GestIB, i el càlcul no es perd. A «Per àrea», «A la frontera» marca els alumnes que són a poques dècimes del nivell següent.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Notes que ja eren al GestIB i han canviat</span>
                <span className="text-slate-600 text-xs leading-relaxed">Botó «Passar al GestIB»: Mestral recorda què hi heu posat i, si després la nota canvia, us avisa i us diu quina s'ha de corregir allà.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Noms del GestIB sense majúscules</span>
                <span className="text-slate-600 text-xs leading-relaxed">En importar la llista, «DE LA TORRE MAS, AINA» s'escriu «de la Torre Mas, Aina». Si ja teníeu noms en majúscules, a «Gestió de l'alumnat» els podeu passar tots de cop: abans veureu com quedaran.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Horari i programació</span>
                <span className="text-slate-600 text-xs leading-relaxed">Menú lateral → «Horari i programació». Posa l'horari de cada classe i escriu què es fa a cada sessió. Marca-la feta, a mitges o no feta, i passa el que queda a la sessió següent de la mateixa àrea. Amb més d'una classe, les pots veure totes juntes. «Dies no lectius» treu les sessions dels festius i les vacances, i «Imprimir» fa un full A4 de la setmana.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Eines d'aula: alumne a l'atzar, temporitzador i sonòmetre</span>
                <span className="text-slate-600 text-xs leading-relaxed">Menú lateral → «Eines d'aula», a pantalla completa. L'atzar no tria qui avui té falta i no repeteix fins que han sortit tots. Temporitzador amb avís en acabar, i cronòmetre. El sonòmetre mostra el renou de l'aula amb el micròfon i compta les vegades que es passa del límit que trieu; no grava res.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Lletra més grossa, més contrast i teclat</span>
                <span className="text-slate-600 text-xs leading-relaxed">Configuració → «Mida de la lletra» (normal, gran, molt gran) i «Més contrast». Amb un lector de pantalla, cada casella diu l'alumne, l'activitat i la nota. A una nota qualitativa, Alt+fletxa avall obre el menú per triar amb fletxes i Enter.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Paperera i columnes bloquejades</span>
                <span className="text-slate-600 text-xs leading-relaxed">Menú lateral → «Paperera»: recupera activitats, alumnes i classes esborrats, amb les notes. Si una família ho demana, un alumne s'hi pot esborrar definitivament. Menú de la columna → «Bloquejar la columna»: les notes ja no es poden canviar ni esborrar per error.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Adjunts: fotos i PDF</span>
                <span className="text-slate-600 text-xs leading-relaxed">A la finestra de l'observació d'una nota, dins la rúbrica o a la fitxa de l'alumne: «Foto o PDF». Un clip a la cel·la diu que n'hi ha. Si la classe es desa a Drive, es pugen al vostre Drive i els podeu obrir als altres dispositius vostres; un co-tutor només en veu el nom. Si queda poc espai al navegador, Mestral us avisa.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Mode fosc</span>
                <span className="text-slate-600 text-xs leading-relaxed">Configuració de l'app (la roda dentada de baix) → «Aspecte»: clar, fosc o com el dispositiu. Val només per a aquest dispositiu, i tot s'imprimeix en clar.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Icones a les cel·les</span>
                <span className="text-slate-600 text-xs leading-relaxed">Deures no fets, sense material, entregat tard, participa bé, lliurat… Menú de la columna → «Posar icones»: trieu la icona i toqueu els alumnes. Al peu de la columna surt el recompte, i a la fitxa, el total de l'alumne. Amb «Personalitzar» en podeu afegir de pròpies (nom, dibuix, lletra o emoji i color), canviar-les o amagar les que no feu servir. No compten per a la nota ni surten al butlletí.</span>
              </li>
              <li className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block text-xs">Estadístiques de cada activitat</span>
                <span className="text-slate-600 text-xs leading-relaxed">Toqueu la mitjana al peu d'una columna: histograma, mediana, aprovats i suspesos, i quins alumnes hi ha a cada tram.</span>
              </li>
            </ul>
          </div>
        )
      },

      // 1. CREACIÓ I CONFIGURACIÓ DE GRUPS
      {
        id: 'INICI',
        category: 'INICI',
        badge: 'Pas 1 · Començar',
        badgeColor: 'bg-sky-100 text-sky-800 border-sky-200',
        icon: FolderPlus,
        title: '1. Com crear i configurar una classe',
        subtitle: "Donar d'alta un curs, definir el nivell, matèries, centre educatiu i carregar la demo.",
        keywords: [
          'crear grup',
          'nova classe',
          'afegir curs',
          'any acadèmic',
          'centre',
          'escola',
          'ceip',
          'ies',
          'demo',
          'configuració',
          'inici',
          'classe'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              Mestral permet gestionar diverses classes i nivells educatius de manera completament
              independent i organitzada:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 block text-xs">Pas 1: Crear una classe nova</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Toqueu el nom de la classe (al títol de la pàgina, a la barra de dalt del mòbil o al menú
                  lateral) i trieu <strong>"Crear una classe nova…"</strong> al final de la llista.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 block text-xs">Pas 2: Dades de la classe</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Introduïu el nom del curs (ex: <em>"6è de Primària A"</em>), l'any acadèmic (ex: <em>2026/2027</em>)
                  i una descripció opcional de l'aula.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 block text-xs">Pas 3: El vostre nom i el del centre</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Amb el botó <strong>"⚙️ Configuració"</strong> podeu indicar el nom del CEIP o IES (es posa a les
                  classes noves i a la capçalera dels butlletins) i el vostre, que surt a la signatura del butlletí.
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-xs flex items-start space-x-2">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Consell per provar:</strong> Si voleu explorar una classe completa amb notes, rúbriques
                i alumnes abans de començar la vostra, feu clic a <strong>"Carregar la classe de demostració (6è A)"</strong>{' '}
                a la pantalla inicial.
              </span>
            </div>
          </div>
        )
      },

      // 2. IMPORTACIÓ GESTIB
      {
        id: 'GESTIB',
        category: 'GESTIB',
        badge: 'Pas 2 · Alumnat',
        badgeColor: 'bg-cyan-100 text-cyan-800 border-cyan-200',
        icon: FileSpreadsheet,
        title: '2. Com importar alumnes des del GestIB en 1 minut',
        subtitle: "Carregar la llista d'alumnes ràpidament, neteja de cognoms compostos balears i fotos.",
        keywords: [
          'gestib',
          'importar',
          'alumnes',
          'llista',
          'csv',
          'tsv',
          'copiar',
          'enganxar',
          'llinatges',
          'cognoms',
          'fotos',
          'avatar'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              No cal picar els noms dels vostres 25 o 30 alumnes un per un. Podeu portar-los directament de la
              plataforma oficial <strong>GestIB</strong> de la Conselleria d'Educació i Universitats:
            </p>

            <div className="space-y-3">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <div className="flex items-center space-x-2 font-bold text-slate-900 text-xs">
                  <span className="w-5 h-5 rounded-full bg-sky-600 text-white flex items-center justify-center text-xs">
                    1
                  </span>
                  <span>Mètode recomanat: Copiar i Enganxar des de GestIB</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-600 text-xs pl-6">
                  <li>Entrau a <strong>GestIB</strong> amb el vostre usuari docent corporatiu.</li>
                  <li>Aneu a la secció de la vostra classe: <em>Alumnat &gt; Llistes d'alumnes</em>.</li>
                  <li>
                    Seleccionau amb el ratolí la taula amb els noms dels nins i nines i premeu{' '}
                    <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-xs">
                      Ctrl+C
                    </kbd>{' '}
                    (o{' '}
                    <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-xs">
                      Cmd+C
                    </kbd>{' '}
                    a Mac).
                  </li>
                  <li>A Mestral, feis clic al botó <strong>"Importar GestIB"</strong> a la barra superior o menú lateral.</li>
                  <li>
                    Enganxau el text al requadre gran amb{' '}
                    <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-xs">
                      Ctrl+V
                    </kbd>{' '}
                    i premeu <strong>«Llegir la llista»</strong>.
                  </li>
                  <li>
                    Comprovau la llista (podeu treure la marca dels que no vulgueu) i premeu <strong>«Importar»</strong>.
                    Els noms en majúscules s'escriuen amb minúscules. Si hi tornau més endavant, els que ja hi són s'actualitzen i no es dupliquen.
                  </li>
                </ol>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <div className="flex items-center space-x-2 font-bold text-slate-900 text-xs">
                  <span className="w-5 h-5 rounded-full bg-sky-600 text-white flex items-center justify-center text-xs">
                    2
                  </span>
                  <span>Mètode alternatiu: Pujar arxiu CSV exportat</span>
                </div>
                <p className="text-slate-600 text-xs leading-relaxed pl-6">
                  Si teniu l'arxiu descarregat des de GestIB en format CSV o TSV, simplement arrossegueu-lo
                  sobre la finestra d'importació. També val un full de càlcul desat com a CSV: si el nom i els llinatges
                  hi van en columnes separades, posau-hi una primera fila amb els títols («Nom», «Llinatge 1», «Llinatge 2»).
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs">Fotos de l'alumnat des del GestIB</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Al GestIB, obriu el llistat de <strong>fotos de l'alumnat</strong> del grup, imprimiu-lo i triau
                  <strong> «Desar com a PDF»</strong>. A Mestral, a <strong>Gestió de l'alumnat → «Fotos GestIB»</strong>, triau
                  aquest PDF: Mestral proposa l'alumne de cada foto (pel número d'expedient o pel nom) i les validau
                  una a una («És correcte» o Intro, un altre alumne, o «No desar»). Només es desen les validades. El PDF es llegeix en aquest dispositiu i les fotos no es pugen mai al Google Drive.
                </p>
              </div>

              <div className="p-4 bg-sky-50/70 rounded-2xl border border-sky-200 space-y-2">
                <span className="font-bold text-sky-950 text-xs flex items-center space-x-1.5">
                  <Sparkles className="w-4 h-4 text-sky-700" />
                  <span>Separació intel·ligent de llinatges balears</span>
                </span>
                <p className="text-sky-900 text-xs leading-relaxed">
                  El motor d'importació està preparat específicament per a la nomenclatura tradicional balear i
                  catalana. Reconeix correctament llinatges compostos i partícules (per exemple:{' '}
                  <em>"De la Cruz Mas, Maria"</em>, <em>"Pons i Coll, Joan"</em>, <em>"Vanrell Bauzà, Pere"</em>)
                  sense confondre el nom de pila amb els cognoms.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs flex items-center space-x-1.5">
                  <Camera className="w-4 h-4 text-slate-700" />
                  <span>Fotografies d'alumnes sense alentir l'ordinador</span>
                </span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Obriu la <strong>fitxa de l'alumne</strong> (clic al seu nom a la graella) i premeu damunt la foto per
                  posar-la o canviar-la. L'aplicació la retalla en cercle i la fa petita perquè tot vagi ràpid. Les fotos
                  de l'alumnat no surten mai d'aquest dispositiu.
                </p>
              </div>
            </div>
          </div>
        )
      },

      // 3. AVALUACIÓ I CRITERIS COMPETENCIALS
      {
        id: 'AVALUACIO',
        category: 'AVALUACIO',
        badge: 'Pas 3 · Qualificació',
        badgeColor: 'bg-sky-100 text-sky-900 border-sky-200',
        icon: Award,
        title: "3. Creació d'Activitats, Tipus de Nota i Càlcul Ponderat",
        subtitle: 'Tasques numèriques, qualitatives LOMLOE (AE, AN, AS, NA) o rúbriques amb pesos ponderats.',
        keywords: [
          'activitat',
          'nova tasca',
          'numèrica',
          'qualitativa',
          'lomloe',
          'ae',
          'an',
          'as',
          'na',
          'rúbrica',
          'ponderació',
          'pes',
          'nota final',
          'mitjana',
          'trimestre',
          'criteris'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              Mestral uneix la simplicitat d'un quadern de notes clàssic amb el rigor de l'avaluació competencial
              marcada pel currículum balear:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-4 bg-blue-50/60 rounded-2xl border border-blue-200 space-y-1.5">
                <span className="font-bold text-blue-950 text-xs">1. Numèrica (0 - 10)</span>
                <p className="text-blue-900 text-xs leading-relaxed">
                  Ideal per a controls clàssics, càlcul mental, dictats o proves puntuables amb suport per a decimals
                  (ex: <code>7.5</code>, <code>8.25</code>).
                </p>
              </div>

              <div className="p-4 bg-sky-50/60 rounded-2xl border border-sky-200 space-y-1.5">
                <span className="font-bold text-sky-950 text-xs">2. Qualitativa LOMLOE</span>
                <p className="text-sky-900 text-xs leading-relaxed">
                  Els 4 nivells d'assoliment oficials de Primària i Secundària:
                  <br />• <strong>AE</strong>: Assolit Excel·lent (9-10)
                  <br />• <strong>AN</strong>: Assolit Notable (7-8.9)
                  <br />• <strong>AS</strong>: Assolit Satisfactori (5-6.9)
                  <br />• <strong>NA</strong>: No Assolit (1-4.9)
                </p>
              </div>

              <div className="p-4 bg-sky-50/60 rounded-2xl border border-sky-200 space-y-1.5">
                <span className="font-bold text-sky-950 text-xs">3. Rúbrica Competencial</span>
                <p className="text-sky-900 text-xs leading-relaxed">
                  Avaluació formativa multicriteri basada en descriptors detallats. Calcula automàticament el
                  percentatge i la nota final de la tasca en temps real.
                </p>
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <span className="font-bold text-slate-900 text-xs">Com funciona la Ponderació de Notes?</span>
              <p className="text-slate-600 text-xs leading-relaxed">
                Quan creeu una activitat podeu establir el seu <strong>pes ponderat</strong> (per defecte és{' '}
                <code>1.0</code>). Si voleu que un projecte o examen compti el doble que una tasca de deures,
                poseu-li pes <code>2.0</code>. La columna <strong>"Nota Final"</strong> pondera automàticament
                totes les qualificacions del trimestre segons la fórmula oficial de mitjanes ponderades.
              </p>
            </div>

            <div className="p-4 bg-sky-50/70 rounded-2xl border border-sky-200 space-y-2">
              <span className="font-bold text-sky-950 text-xs">Posar la mateixa nota a tota la classe:</span>
              <p className="text-sky-900 text-xs leading-relaxed">
                Per a activitats on gairebé tothom té el mateix (p. ex. «Ha fet els deures?»): feis clic al títol
                de la columna i, a <strong>«Posar a tothom»</strong>, triau el nivell (Sí, AE…). S'omple als que encara
                no tenen nota i després només cal canviar els que siguin diferents. L'avís que surt permet{' '}
                <strong>desfer-ho tot</strong> d'un clic. Per a notes numèriques o per substituir les que ja hi ha:
                «Posar la mateixa nota a tothom».
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <span className="font-bold text-slate-900 text-xs">Modificar o Eliminar Activitats:</span>
              <p className="text-slate-600 text-xs leading-relaxed">
                Per canviar el nom, el pes, el trimestre o el tipus d'una tasca ja creada,{' '}
                <strong>feis clic directament damunt el títol de la columna</strong> a la part superior de la
                graella. S'obrirà la fitxa de l'activitat per modificar-la a l'instant. Si canviau la puntuació màxima, els
                nivells o el tipus quan ja hi ha notes, Mestral us demana què n'ha de fer: passar-les a l'escala nova
                (un 8 sobre 10 és un 16 sobre 20) o deixar-les com són. I es pot <strong>desfer</strong>.
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <span className="font-bold text-slate-900 text-xs">Canviar l'Ordre de les Columnes:</span>
              <p className="text-slate-600 text-xs leading-relaxed">
                A l'ordinador, <strong>arrossegau la capçalera d'una columna</strong> i deixau-la anar on la vulgueu.
                Al mòbil o amb el teclat, feis clic al títol de la columna i triau <strong>«A l'esquerra»</strong> o{' '}
                <strong>«A la dreta»</strong>. Les notes i les fórmules no canvien, i des del mateix menú podeu{' '}
                <strong>tornar a l'ordre per data</strong> quan vulgueu.
              </p>
            </div>
          </div>
        )
      },

      // 4. DRECERES DE TECLAT I GRAELLA ÀGIL
      {
        id: 'TECLAT',
        category: 'TECLAT',
        badge: 'Pas 4 · Velocitat',
        badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
        icon: Sparkles,
        title: '4. Posar Notes a Tota Velocitat (Dreceres de Teclat i Navegació Àgil)',
        subtitle: "Picar les notes de tota la classe en segons sense tocar el ratolí (Enter, fletxes i tecles 1-4).",
        keywords: [
          'teclat',
          'dreceres',
          'ràpid',
          'enter',
          'fletxes',
          'tabulador',
          'ae',
          'an',
          'as',
          'na',
          'desar',
          'velocitat',
          'mitjanes'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              Per estalviar temps a la mestra quan corregeix 25 quaderns o exàmens seguits, Mestral incorpora un
              sistema complet d'entrada ràpida per teclat inspirat en fulls de càlcul professionals:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 text-center space-y-1">
                <div className="flex justify-center space-x-1.5">
                  <kbd className="px-2 py-1 bg-white border border-emerald-300 rounded-lg font-bold text-emerald-800 shadow-2xs">
                    1
                  </kbd>
                  <span className="text-xs text-slate-500 self-center">o</span>
                  <kbd className="px-2 py-1 bg-white border border-emerald-300 rounded-lg font-bold text-emerald-800 shadow-2xs">
                    E
                  </kbd>
                </div>
                <span className="font-bold text-emerald-950 block text-xs mt-1">AE</span>
                <span className="text-xs text-emerald-800">Assolit Excel·lent</span>
              </div>

              <div className="p-4 bg-sky-50 rounded-2xl border border-sky-200 text-center space-y-1">
                <div className="flex justify-center space-x-1.5">
                  <kbd className="px-2 py-1 bg-white border border-sky-300 rounded-lg font-bold text-sky-800 shadow-2xs">
                    2
                  </kbd>
                  <span className="text-xs text-slate-500 self-center">o</span>
                  <kbd className="px-2 py-1 bg-white border border-sky-300 rounded-lg font-bold text-sky-800 shadow-2xs">
                    N
                  </kbd>
                </div>
                <span className="font-bold text-sky-950 block text-xs mt-1">AN</span>
                <span className="text-xs text-sky-800">Assolit Notable</span>
              </div>

              <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-center space-y-1">
                <div className="flex justify-center space-x-1.5">
                  <kbd className="px-2 py-1 bg-white border border-amber-300 rounded-lg font-bold text-amber-800 shadow-2xs">
                    3
                  </kbd>
                  <span className="text-xs text-slate-500 self-center">o</span>
                  <kbd className="px-2 py-1 bg-white border border-amber-300 rounded-lg font-bold text-amber-800 shadow-2xs">
                    S
                  </kbd>
                </div>
                <span className="font-bold text-amber-950 block text-xs mt-1">AS</span>
                <span className="text-xs text-amber-800">Assolit Satisfactori</span>
              </div>

              <div className="p-4 bg-rose-50 rounded-2xl border border-rose-200 text-center space-y-1">
                <div className="flex justify-center space-x-1.5">
                  <kbd className="px-2 py-1 bg-white border border-rose-300 rounded-lg font-bold text-rose-800 shadow-2xs">
                    4
                  </kbd>
                  <span className="text-xs text-slate-500 self-center">o</span>
                  <kbd className="px-2 py-1 bg-white border border-rose-300 rounded-lg font-bold text-rose-800 shadow-2xs">
                    A
                  </kbd>
                </div>
                <span className="font-bold text-rose-950 block text-xs mt-1">NA</span>
                <span className="text-xs text-rose-800">No Assolit</span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <span className="font-bold text-slate-900 text-xs">Moure's per la Graella amb el Teclat:</span>
              <ul className="space-y-1.5 text-xs text-slate-600 list-disc list-inside">
                <li>
                  <strong>Fletxes del teclat (↑, ↓, ←, →)</strong>: Mouen el focus directament a la cel·la de
                  dalt, de baix, de l'esquerra o de la dreta.
                </li>
                <li>
                  <strong>Tecla Enter</strong>: Baixa directament a l'alumne següent per anar posant les notes
                  d'una mateixa tasca cap avall de forma immediata.
                </li>
                <li>
                  <strong>Tecla Tab / Shift+Tab</strong>: Avança o retrocedeix d'activitat en horitzontal.
                </li>
                <li>
                  <strong>Retrocés (Backspace) o Supr (Delete)</strong>: Esborra la nota de la cel·la seleccionada
                  si us heu equivocat.
                </li>
                <li>
                  <strong>NP i Exempt</strong>: escriviu <strong>NP</strong> (no presentat) o <strong>EX</strong> (exempt)
                  en lloc d'una nota. NP compta com un 0 a la mitjana; Exempt no hi compta i la mitjana es fa amb la resta
                  d'activitats. A les qualitatives i a les rúbriques, trobareu les dues opcions al desplegable i a la finestra
                  de la rúbrica. Si una nota combinada fa servir una nota que falta (no exempta), hi surt un{' '}
                  <strong>«!» groc</strong>: passant-hi el ratolí, diu quina.
                </li>
              </ul>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-4 bg-sky-50/70 rounded-2xl border border-sky-200 space-y-1">
                <span className="font-bold text-sky-950 text-xs flex items-center space-x-1.5">
                  <Check className="w-4 h-4 text-sky-600" />
                  <span>Feedback instantani de desat:</span>
                </span>
                <p className="text-sky-900 text-xs leading-relaxed">
                  Cada vegada que introduïu una qualificació, la cel·la emet un subtil indicador visual i es desa
                  a l'instant a la memòria del dispositiu sense necessitat de prémer cap botó de guardar.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900 text-xs">Mitjanes de Classe Sempre Fixes:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  La fila de <strong>"Mitjana de la Classe"</strong> queda fixada a la part inferior de la pantalla
                  (peu flotant o <em>sticky</em>) de manera que mai no perdeu de vista l'evolució global del grup.
                </p>
              </div>
            </div>
          </div>
        )
      },

      // 5. BANC DE RÚBRIQUES
      {
        id: 'RUBRIQUES',
        category: 'RUBRIQUES',
        badge: 'Pas 5 · Rúbriques',
        badgeColor: 'bg-sky-100 text-sky-900 border-sky-200',
        icon: Award,
        title: '5. Utilitzar i Crear Rúbriques al Repositori Oficial',
        subtitle: '8 plantilles d’àrees clau, avaluació per descriptors i compartició entre mestres de cicle.',
        keywords: [
          'rúbrica',
          'banc',
          'criteris',
          'descriptors',
          'avaluació formativa',
          'plantilles',
          'expressió escrita',
          'matemàtiques',
          'oral',
          'cooperatiu',
          'ciències',
          'anglès',
          'artística'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              L'avaluació formativa per rúbriques és un dels punts forts de Mestral per complir els criteris
              competencials:
            </p>

            <div className="space-y-3">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900 text-xs">8 Rúbriques Oficials Precarregades:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  L'aplicació inclou plantilles redactades per a les àrees clau: <em>Expressió Escrita</em>,{' '}
                  <em>Resolució de Problemes Matemàtics</em>, <em>Presentació Oral</em>,{' '}
                  <em>Treball Cooperatiu en Equip</em>, <em>Projectes de Ciències i Medi</em>,{' '}
                  <em>English Speaking</em> i <em>Educació Artística</em>.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900 text-xs">Com aplicar una rúbrica a una tasca:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  En crear una activitat nova, trieu el tipus <strong>"Rúbrica"</strong> i feu clic a{' '}
                  <strong>"Carregar des del Banc"</strong>. Podreu triar qualsevol plantilla oficial o rúbrica
                  pròpia i assignar-la a la tasca amb un sol clic.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900 text-xs">Desar les teves pròpies rúbriques a la biblioteca:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Si redacteu una rúbrica personalitzada, premeu <strong>"💾 Desar al banc"</strong>, o digueu que sí
                  quan, en desar l'activitat, Mestral us pregunti si la voleu desar també al banc. Quedarà a la vostra
                  biblioteca personal i la podreu utilitzar en qualsevol altre grup o en cursos futurs. Si feu servir
                  la còpia a Google Drive, el banc es sincronitza i és el mateix a tots els vostres ordinadors.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900 text-xs">Compartir rúbriques entre mestres de cicle:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Des del botó <strong>"Banc de rúbriques"</strong> de la barra superior, podeu exportar qualsevol
                  rúbrica a fitxer <code>.json</code> per enviar-la per correu a altres companys d'escola. Ells
                  només l'hauran d'importar al seu Mestral.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900 text-xs">Importar una rúbrica de Word, LibreOffice o el GestIB:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Al <strong>"Banc de rúbriques"</strong>, el botó <strong>"Importar"</strong> llegeix rúbriques fetes
                  en una taula de Word (<code>.docx</code>; de Google Docs, «Baixa → Microsoft Word»), de LibreOffice
                  (<code>.odt</code>) o exportades del GestIB (<code>.xls</code>). La taula ha de tenir una fila per
                  criteri, amb el nom a la primera columna i un descriptor per nivell a les següents. Si a dalt hi ha
                  una fila amb el nom dels nivells (i els punts, com «Excel·lent (4)»), s'aprofita. Abans de desar-la
                  se'n mostra un resum per comprovar-la.
                </p>
              </div>
            </div>
          </div>
        )
      },

      // 6. PLÀNOL D'AULA I DISTRIBUCIÓ DE TAULES (NOU)
      {
        id: 'PLANOL',
        category: 'PLANOL',
        badge: 'Nou · Gestió d’Aula',
        badgeColor: 'bg-sky-100 text-sky-900 border-sky-200',
        icon: LayoutDashboard,
        title: "6. Plànol d'aula i Disposició de Taules (Seating Chart)",
        subtitle: 'Organització de taules (files, parelles, illes de 4, U), notes visuals i impressió per a substituts.',
        keywords: [
          'plànol',
          'aula',
          'seating',
          'chart',
          'taules',
          'distribució',
          'files',
          'parelles',
          'illes',
          'ferradura',
          'u',
          'seients',
          'cadira',
          'substituts',
          'imprimir plànol'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              El <strong>Plànol d'aula</strong> us permet reflectir la distribució física real de les taules a la
              vostra classe, canviar alumnes de lloc fàcilment i qualificar directament mentre camineu per l'aula:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs block">1. Canviar a la Vista Plànol</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Feu clic a <strong>"🪑 Plànol d'aula"</strong> al menú lateral o seleccioneu la vista Plànol al
                  panell superior de la graella. Veureu les taules amb els noms i fotos dels nins i nines.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs block">2. Plantilles de Distribució Ràpida</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Podeu aplicar patrons automàtics amb 1 clic: <strong>Files individuals</strong> clàssiques,{' '}
                  <strong>Parelles</strong>, <strong>Illes de 4</strong> (treball cooperatiu) o{' '}
                  <strong>Ferradura en U</strong>.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs block">3. Mode Lliure i Personalitzat</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Amb el botó <strong>«Forma aula»</strong> podeu afegir noves taules, moure-les
                  lliurement per la pantalla o eliminar-ne per adaptar-vos a columnes o aules singulars. Canviar de forma
                  o barrejar els llocs no deixa ningú sense seure si hi ha taules per a tothom, i es pot desfer.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs block">4. Avaluar en Directe des del Plànol</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  A cada targeta de taula podeu seleccionar una tasca activa i posar la nota directament fent un
                  toc damunt la casella. Ideal quan avalueu feina diària amb una tauleta.
                </p>
              </div>
            </div>

            <div className="p-3 bg-sky-50 rounded-xl border border-sky-200 text-sky-900 text-xs flex items-start space-x-2">
              <FileText className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
              <span>
                <strong>Impressió per a substituts:</strong> Podeu imprimir el plànol d'aula amb les fotos i noms
                dels alumnes en format A4 per deixar a la carpeta de tutoria o al docent de substitució.
              </span>
            </div>
          </div>
        )
      },

      // 7. EQUIPS DE TREBALL COOPERATIU I ROLS (NOU)
      {
        id: 'COOPERATIU',
        category: 'COOPERATIU',
        badge: 'Nou · Metodologia',
        badgeColor: 'bg-sky-100 text-sky-900 border-sky-200',
        icon: Users,
        title: '7. Equips de Treball Cooperatiu, Rols i Targetes d’Equip',
        subtitle: 'Generador automàtic d’equips equilibrats, rols Kagan/Pujolàs i connexió amb el plànol d’aula.',
        keywords: [
          'cooperatiu',
          'equips',
          'grups',
          'rols',
          'coordinador',
          'secretari',
          'portaveu',
          'material',
          'heterogeni',
          'homogeni',
          'aleatori',
          'targetes',
          'pujolàs',
          'kagan'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              Mestral integra un complet generador d'equips cooperatius basat en les estructures d'aprenentatge
              cooperatiu (mètodes Pujolàs i Kagan):
            </p>

            <div className="space-y-3">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs block">Com crear equips equilibrats:</span>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-600 text-xs pl-2">
                  <li>Feu clic a <strong>"👥 Equips"</strong> a la barra superior o al menú lateral.</li>
                  <li>Trieu el nombre de membres per equip (típicament 4 alumnes per grup).</li>
                  <li>
                    Seleccioneu el criteri de generació:
                    <br />• <strong>Equilibrat Heterogeni:</strong> Barreja alumnes amb diferents nivells d'assoliment
                    perquè s'ajudin mútuament.
                    <br />• <strong>Aleatori ràpid:</strong> Per a dinàmiques curtes d'aula.
                    <br />• <strong>Manual:</strong> Distribuïu vosaltres mateixos els alumnes com preferiu.
                  </li>
                </ol>
              </div>

              <div className="p-4 bg-sky-50/70 rounded-2xl border border-sky-200 space-y-2">
                <span className="font-bold text-sky-950 text-xs block">Rols Cooperatius Oficials:</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-sky-900">
                  <div>👑 <strong>Coordinador/a:</strong> Condueix l'activitat i controla el temps.</div>
                  <div>✍️ <strong>Secretari/ària:</strong> Anota les conclusions i lliuraments.</div>
                  <div>📢 <strong>Portaveu:</strong> Comunica les preguntes i resultats al mestre/a.</div>
                  <div>📦 <strong>Responsable de Material:</strong> Custodia els recursos i l'ordre.</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-900 text-xs">Imprimir Targetes d'Equip:</span>
                  <p className="text-slate-600 text-xs leading-relaxed">
                    L'aplicació genera targetes plegables amb el nom de l'equip, el color distintiu, els noms i els
                    rols de cadascú per col·locar al centre de les taules.
                  </p>
                </div>

                <div className="p-4 bg-sky-50 rounded-2xl border border-sky-200 space-y-1">
                  <span className="font-bold text-sky-950 text-xs">Aplicar al Plànol d'aula:</span>
                  <p className="text-sky-900 text-xs leading-relaxed">
                    Amb el botó <strong>"Aplicar al Plànol"</strong>, els equips creats es traslladen
                    automàticament a les illes de 4 taules del plànol d'aula sense haver de refer la feina.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )
      },

      // 8. FÓRMULES PERSONALITZADES I CÀLCULS AVANÇATS (NOU)
      {
        id: 'FORMULES',
        category: 'FORMULES',
        badge: 'Nou · Càlculs',
        badgeColor: 'bg-blue-100 text-blue-800 border-blue-200',
        icon: Calculator,
        title: '8. Fórmules Personalitzades i Càlculs Avançats (Formula Builder)',
        subtitle: 'Com crear fórmules personalitzades, combinar activitats amb variables i calcular notes complexes.',
        keywords: [
          'fórmules',
          'càlcul',
          'fórmula',
          'formula builder',
          'ponderació',
          'mitjana',
          'variables',
          'activitats',
          'a1',
          'a2',
          'descartar pitjor',
          'lomloe'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <div className="p-4 bg-sky-50/70 rounded-2xl border border-sky-200 space-y-1.5">
              <span className="font-bold text-sky-950 text-xs block">Nota per categories a cada àrea (exàmens 60 %, treballs 30 %…)</span>
              <p className="leading-relaxed">
                Si la programació d'una àrea reparteix la nota per categories, no cal cap fórmula: a{' '}
                <strong>Ajustos de la classe → Nota per categories</strong> trieu l'àrea, definiu les categories i el
                seu percentatge (han de fer 100 %) i a quina va cada activitat (també es tria en crear-la). Cada àrea té
                les seves (Matemàtiques: exàmens, treballs, actitud; Educació Física: pràctica, teoria…), i una àrea
                sense categories calcula com sempre. Dins de cada categoria, cada activitat compta segons el seu pes; si
                una categoria encara no té notes, el seu percentatge es reparteix entre les altres. Amb categories, la
                «Mitjana global» és la mitjana de les notes de cada àrea. Passant el ratolí per la nota de la graella en
                veureu el desglossament. Una activitat sense categoria no compta a la seva àrea: la graella ho avisa.
              </p>
            </div>

            <p className="leading-relaxed">
              Quan necessiteu anar més enllà d'una mitjana ponderada estàndard, el{' '}
              <strong>Generador de Fórmules</strong> de Mestral us permet definir operacions matemàtiques a mida:
            </p>

            <div className="space-y-3">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs block">Variables i Sintaxi:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Cada activitat creada rep un identificador breu (com <code>A1</code>, <code>A2</code>,{' '}
                  <code>A3</code>...). Podeu fer servir operadors bàsics com <code>+</code>, <code>-</code>,{' '}
                  <code>*</code>, <code>/</code> i parèntesis <code>( )</code>.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1.5">
                  <span className="font-bold text-slate-900 text-xs">Exemple 1: Blocs Competencials</span>
                  <code className="text-xs font-mono bg-white px-2 py-1 rounded border border-slate-300 block text-sky-800">
                    (A1 * 0,4) + ((A2 + A3)/2 * 0,6)
                  </code>
                  <p className="text-slate-600 text-xs">
                    40% d'un examen o control i 60% de la mitjana de dos projectes de classe.
                  </p>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1.5">
                  <span className="font-bold text-slate-900 text-xs">Exemple 2: Descartar la nota més baixa</span>
                  <code className="text-xs font-mono bg-white px-2 py-1 rounded border border-slate-300 block text-sky-900">
                    MAX(A1; A2; A3)
                  </code>
                  <p className="text-slate-600 text-xs">
                    Agafa automàticament la millor qualificació entre diverses oportunitats de recuperació.
                  </p>
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-xs flex items-start space-x-2">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Validació en temps real:</strong> El constructor de fórmules comprova la sintaxi
                  mentre escriviu per evitar errors matemàtics abans d'aplicar el càlcul a la classe.
                </span>
              </div>
            </div>
          </div>
        )
      },

      // 9. INSPECTOR D'ALUMNE I MODE MÒBIL / TAULETA (NOU)
      {
        id: 'INSPECTOR',
        category: 'INSPECTOR',
        badge: 'Nou · Seguiment',
        badgeColor: 'bg-sky-100 text-sky-800 border-sky-200',
        icon: User,
        title: "9. Fitxa de l'alumne, seguiment individual i mode mòbil/tauleta",
        subtitle: "Calaix lateral d'historial, evolució de notes, anotacions privades i vista tàctil per a iPad o mòbil.",
        keywords: [
          'inspector',
          'alumne',
          'seguiment',
          'calaix',
          'historial',
          'observacions',
          'gràfiques',
          'tauleta',
          'mòbil',
          'targetes',
          'cards',
          'ipad',
          'tàctil'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              Mestral disposa d'eines específiques tant per aprofundir en un alumne concret com per treballar
              còmodament des de dispositius tàctils:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs block">Fitxa de l'alumne (calaix lateral)</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Feu clic damunt la foto o el nom de qualsevol nin/a a la graella. S'obrirà un calaix lateral amb:
                </p>
                <ul className="list-disc list-inside space-y-1 text-xs text-slate-600 pl-1">
                  <li>Evolució trimestral i gràfiques de progrés.</li>
                  <li>Totes les notes i rúbriques desglossades.</li>
                  <li>Espai per a <strong>anotacions privades del tutor/a</strong> (actitud, esforç, tutoria).</li>
                </ul>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs block">Mode Mòbil / Tauletes (StudentCardView)</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  En obrir Mestral des d'una tauleta (iPad o Android) o un telèfon mòbil, podeu activar la{' '}
                  <strong>Vista per Targetes</strong>:
                </p>
                <ul className="list-disc list-inside space-y-1 text-xs text-slate-600 pl-1">
                  <li>Botons tàctils grans per qualificar sense necessitat de ratolí.</li>
                  <li>Navegació suau d'alumne a alumne amb un sol toc.</li>
                  <li>Totalment responsive i optimitzat per a pantalla tàctil.</li>
                </ul>
              </div>
            </div>
          </div>
        )
      },

      // 10. BUTLLETINS I INFORMES PDF
      {
        id: 'INFORMES',
        category: 'INFORMES',
        badge: 'Pas 6 · Famílies',
        badgeColor: 'bg-sky-100 text-sky-800 border-sky-200',
        icon: FileText,
        title: "10. Generació de Butlletins d'Avaluació per a les Famílies (PDF)",
        subtitle: 'Informes nets i professionals en PDF per a reunions de tutoria o tancament de trimestre.',
        keywords: [
          'butlletins',
          'pdf',
          'informes',
          'famílies',
          'tutoria',
          'imprimir',
          'descarregar',
          'trimestre',
          'observacions',
          'signatures'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              Mestral genera butlletins nets, professionals i clars, preparats per entregar a les famílies a les
              reunions de tutoria o al final de cada trimestre:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs">Informe Individual d'un Alumne:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Feu clic damunt el nom de qualsevol nin o nina a la columna esquerra de la graella. S'obrirà el
                  seu informe amb totes les notes detallades, observacions del mestre/a i el nivell d'assoliment per
                  competències.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs">Butlletins de Tota la Classe en Bloc:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Feu clic al botó <strong>"📄 Butlletins (PDF)"</strong> de la barra lateral. L'aplicació genera
                  els informes de tots els alumnes del grup preparats per enviar a la impressora o desar com un sol
                  PDF complet.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs">Ajustar la nota final d'una àrea:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  La nota final surt del càlcul, però la decidiu vós. Toqueu-la a la graella, a <strong>Vista → Per
                  àrea</strong>, a la fitxa del mòbil o a «Passar al GestIB», i trieu el nivell (o escriviu el nombre) i,
                  si voleu, el motiu, que no surt al butlletí. Queda marcada amb un llapis i val per al trimestre que
                  mireu: és la que va al butlletí, al GestIB i al tutor. El càlcul continua a la vista i hi podeu tornar
                  quan vulgueu. Si després canvia alguna nota i el càlcul ja en dona una altra, Mestral us ho diu.
                </p>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Abans d'una avaluació, a «Per àrea», el botó <strong>«A la frontera»</strong> marca els alumnes que són a
                  dues dècimes o menys del nivell següent.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs">Passar les notes al GestIB pas a pas:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Premeu <strong>«Passar al GestIB»</strong> a la barra de la graella i trieu el trimestre i l'àrea
                  (com al GestIB, que va per matèria). Mestral us mostra l'alumnat en el mateix ordre que el GestIB (per
                  llinatges), amb el nivell ben gros. Poseu la nota al GestIB i premeu <strong>Retorn</strong>: queda
                  marcat com a fet i passa al següent. Podeu aturar-vos quan vulgueu: el progrés es recorda i, amb Google
                  Drive, podeu continuar en un altre ordinador.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs">Si una nota canvia després d'haver-la passat al GestIB:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Mestral recorda què hi vau posar. Si després corregiu un examen o afegiu una activitat i canvia el
                  nivell (o la nota entera), us avisa i el botó «Passar al GestIB» en mostra el recompte. En obrir-lo
                  surten primer les que s'han de canviar, amb el que hi ha al GestIB i el que hi toca ara: canvieu-la i
                  premeu <strong>«Ja l'he canviada»</strong>. Si l'avaluació ja està tancada, premeu <strong>«Deixar-hi…»</strong> i
                  no us ho tornarà a dir. Si només canvien els decimals i el nivell és el mateix, no us avisa.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs">Observacions per trimestre i banc de frases:</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Cada alumne té una observació per trimestre (es desa mentre escriviu, i es veu la del trimestre
                  anterior). Sota l'observació, <strong>«Frases»</strong> obre el vostre banc de frases: primer les
                  <strong> suggerides</strong> per a aquell alumne segons les seves notes, i un clic l'afegeix amb el seu
                  nom. A «Gestionar les frases» podeu crear-ne de pròpies (escriviu <code>{'{nom}'}</code> on vulgueu
                  el nom), lligar-les a una àrea o a un nivell, o començar amb les frases d'exemple. Amb Google Drive,
                  el banc és el mateix a tots els vostres ordinadors.
                </p>
              </div>
            </div>

            <div className="p-3 bg-sky-50 rounded-xl border border-sky-200 text-sky-900 text-xs flex items-start space-x-2">
              <Check className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>
                <strong>Disseny d'impressió millorat:</strong> S'han aplicat regles CSS anti-tall perquè les
                taules de qualificacions i rúbriques no quedin mai tallades pel mig en passar de pàgina.
              </span>
            </div>
          </div>
        )
      },

      // 11. CO-TUTORIA
      {
        id: 'COTUTORIA',
        category: 'COTUTORIA',
        badge: 'Pas 7 · Equip',
        badgeColor: 'bg-sky-100 text-sky-800 border-sky-200',
        icon: Users,
        title: '11. Co-tutories i Treball Compartit amb Especialistes',
        subtitle: 'Compartir la classe amb mestres d’anglès, música, EF, PT o AL amb el seu correu de Google.',
        keywords: [
          'co-tutoria',
          'estructura',
          'compartir activitats',
          'importar estructura',
          'compartir',
          'especialistes',
          'anglès',
          'música',
          'educació física',
          'pt',
          'al',
          'suport',
          'correu',
          'educaib',
          'editor',
          'lectura'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              Sovint una classe és atesa per diversos docents (tutors, especialistes d'anglès o educació física, o
              mestres de suport educatiu). Mestral facilita la feina conjunta:
            </p>

            <div className="space-y-3">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs">Com compartir una classe:</span>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 text-xs">
                  <li>Feu clic al botó <strong>"👥 Co-tutoria"</strong> a la barra superior o menú lateral.</li>
                  <li>Escriviu el correu corporatiu Google del company/a (ex: <code>mestre2@educaib.eu</code>).</li>
                  <li>
                    Trieu si voleu que tingui permís d'<strong>Editor</strong> (pot afegir i canviar notes) o{' '}
                    <strong>Només lectura</strong>.
                  </li>
                  <li>Premeu <strong>"Compartir"</strong>.</li>
                </ol>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900 text-xs">Com ho rep l'altre docent?</span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  L'altre mestre només ha d'obrir Mestral amb el seu compte de Google. La classe compartida li
                  apareixerà directament al seu selector de grups com a classe compartida.
                </p>
              </div>

              <div className="p-4 bg-sky-50/70 rounded-2xl border border-sky-200 space-y-1">
                <span className="font-bold text-sky-950 text-xs">Només voleu passar les activitats a un company? Compartiu l'estructura</span>
                <p className="text-sky-900 text-xs leading-relaxed">
                  La co-tutoria dona accés a <strong>tota</strong> la classe, alumnes i notes inclosos. Si un company
                  fa el mateix curs amb un altre grup i només vol les vostres activitats, feu servir{' '}
                  <strong>«Compartir estructura»</strong> (menú lateral): s'envien les activitats amb rúbriques,
                  fórmules, pesos i colors, i els ajustos de la classe, <strong>sense cap dada de l'alumnat</strong>.
                  Per Google Drive (li arriba un correu) o descarregant un fitxer. El company l'obre amb{' '}
                  <strong>«Importar estructura»</strong>, a una classe nova o a una que ja tingui (les activitats
                  repetides no es dupliquen).
                </p>
              </div>

              <div className="p-4 bg-sky-50/70 rounded-2xl border border-sky-200 space-y-1">
                <span className="font-bold text-sky-950 text-xs">Fusió intel·ligent sense pèrdua de dades:</span>
                <p className="text-sky-900 text-xs leading-relaxed">
                  Si el tutor i l'especialista estan posant notes alhora a activitats diferents, l'algorisme de
                  resolució natiu integra les dues feines de manera harmoniosa sense sobreescriure ni perdre cap
                  qualificació.
                </p>
              </div>
            </div>
          </div>
        )
      },

      // 12. SINCRONITZACIÓ AMB GOOGLE DRIVE I CONFLICTES (NOU)
      {
        id: 'SYNC',
        category: 'SEGURETAT',
        badge: 'Pas 8 · Núvol',
        badgeColor: 'bg-cyan-100 text-cyan-800 border-cyan-200',
        icon: Cloud,
        title: '12. Sincronització al Núvol amb Google Drive i Resolució de Conflictes',
        subtitle: 'Què vol dir el botó de la còpia a Drive (verd, groc, vermell) i com canviar d’ordinador sense perdre res.',
        keywords: [
          'sincronització',
          'google drive',
          'núvol',
          'sync',
          'badge',
          'conflictes',
          'offline',
          'fora de línia',
          'educaib',
          'canviar d\'ordinador',
          'tot desat'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              Cada canvi es desa a l'instant en aquest ordinador i, un segon després, es puja sol al vostre Google
              Drive. El botó de baix de la barra lateral diu en tot moment com està la còpia:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 space-y-1.5">
                <span className="font-bold text-emerald-950 text-xs">🟢 «Tot desat · 10:42»</span>
                <p className="text-emerald-900 text-xs leading-relaxed">
                  Tot és a Drive. Podeu tancar Mestral i obrir-lo en un altre ordinador.
                </p>
              </div>
              <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 space-y-1.5">
                <span className="font-bold text-amber-950 text-xs">🟡 «Per desar: 5è A»</span>
                <p className="text-amber-900 text-xs leading-relaxed">
                  Hi ha canvis que encara no són a Drive; es pujaran en un moment. Si tancau Mestral ara, el
                  navegador us preguntarà si voleu sortir. Si sortiu, no es perden: es pujaran la propera vegada que
                  obriu Mestral en aquest ordinador.
                </p>
              </div>
              <div className="p-4 bg-sky-50 rounded-2xl border border-sky-200 space-y-1.5">
                <span className="font-bold text-sky-950 text-xs">🔵 «Desant al Drive…» / «Comprovant Drive…»</span>
                <p className="text-sky-900 text-xs leading-relaxed">
                  S'està pujant, o s'està mirant si hi ha feina feta en un altre ordinador o per un co-tutor (es fa
                  sempre en obrir Mestral i en obrir una classe).
                </p>
              </div>
              <div className="p-4 bg-rose-50 rounded-2xl border border-rose-200 space-y-1.5">
                <span className="font-bold text-rose-950 text-xs">🔴 «Còpia aturada · Reprendre»</span>
                <p className="text-rose-900 text-xs leading-relaxed">
                  Normalment la sessió de Google ha caducat (a la web dura una hora) o no hi ha connexió. Si hi ha
                  canvis per pujar, surt també una franja vermella a dalt. Un clic a «Reprendre» ho soluciona.
                </p>
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <span className="font-bold text-slate-900 text-xs block">Canviar d'ordinador sense perdre res</span>
              <ol className="list-decimal list-inside space-y-1 text-slate-600 text-xs leading-relaxed">
                <li>Abans de tancar, mirau que el botó digui <strong>«Tot desat»</strong>.</li>
                <li>A l'altre ordinador, obriu Mestral amb el mateix compte: en obrir la classe, mira Drive i porta la feina.</li>
                <li>Si a l'altre ordinador hi falta alguna cosa, torneu al primer i obriu Mestral: es pujarà el que hi hagués quedat.</li>
              </ol>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <span className="font-bold text-slate-900 text-xs block">Com funciona la Resolució de Conflictes?</span>
              <p className="text-slate-600 text-xs leading-relaxed">
                Si dos mestres (o vosaltres des de dos equips) canvieu la mateixa classe abans de sincronitzar,
                Mestral ho ajunta tot: una nota posada per un i una altra posada per l'altre, el diari d'un alumne
                escrit per un i l'observació del butlletí escrita per l'altre, dues reunions amb la mateixa
                família… Només si tots dos heu canviat <strong>exactament la mateixa dada</strong> (la mateixa nota,
                el mateix text) es queda la més recent, i l'altra no es perd: surt un avís de{' '}
                <strong>canvis sobreescrits per la sincronització</strong> on podeu veure què hi havia i recuperar-ho.
              </p>
            </div>
          </div>
        )
      },

      // 13. CÒPIES DE SEGURETAT I RESTAURACIÓ
      {
        id: 'SEGURETAT',
        category: 'SEGURETAT',
        badge: 'Pas 9 · Seguretat',
        badgeColor: 'bg-rose-100 text-rose-800 border-rose-200',
        icon: Download,
        title: '13. Còpies de Seguretat (Backups JSON) i Canvi d’Ordinador',
        subtitle: 'Exportar i restaurar la feina en 1 clic, canvi d’equip i purga de dades en equips compartits.',
        keywords: [
          'còpies',
          'seguretat',
          'backup',
          'restaurar',
          'json',
          'ordinador',
          'canvi equip',
          'sala professors',
          'purga',
          'netejar dades',
          'còpies automàtiques',
          'onedrive',
          'icloud'
        ],
        renderContent: () => (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              Tot i que l'aplicació guarda totes les dades automàticament a cada canvi, sempre és aconsellable tenir
              una còpia de seguretat periòdica:
            </p>

            <div className="p-4 bg-sky-50/70 rounded-2xl border border-sky-200 space-y-1">
              <span className="font-bold text-sky-950 text-xs">Sempre activat: còpies de cada classe dins Mestral</span>
              <p className="text-sky-900 text-xs leading-relaxed">
                Sense fer res, Mestral guarda una còpia de cada classe cada dia que hi ha canvis (les 30 darreres) i una altra
                just abans de rebre canvis d'un altre ordinador o d'un co-tutor. Si alguna cosa surt malament, a{' '}
                <strong>Ajustos de la classe → Seguretat i sincronització</strong> podeu tornar la classe a com estava
                un altre dia amb un clic (abans es desa una còpia de com és ara, per si us equivocau). Al mateix lloc
                es veu l'estat de la còpia a Drive: quin fitxer fa servir la classe, qui hi té accés i quan hi ha desat
                cada docent. El botó «Copiar l'estat» el copia en text, sense cap dada d'alumnes, per demanar ajuda.
                Aquestes còpies són en el mateix ordinador: protegeixen d'errors, no d'un ordinador espatllat. Per a
                això, al mateix panell hi ha les <strong>versions anteriors a Google Drive</strong> (Drive en guarda
                les recents, i Mestral en marca una per dia perquè es guardi sempre), que també es poden recuperar.
                Si el fitxer d'una classe desapareix de Drive, Mestral no en crea un de nou pel seu compte: avisa, i
                des del panell podeu crear-ne un de nou si de veritat s'ha perdut.
              </p>
            </div>

            <div className="p-4 bg-sky-50/70 rounded-2xl border border-sky-200 space-y-1">
              <span className="font-bold text-sky-950 text-xs">Recomanat: còpies automàtiques</span>
              <p className="text-sky-900 text-xs leading-relaxed">
                A <strong>Configuració → Còpies de seguretat automàtiques</strong>, trieu una carpeta i una contrasenya
                una sola vegada. Mestral hi desarà sola una còpia xifrada cada dia (o cada setmana), només quan hi
                hagi canvis, i en guardarà les 10 més recents. Si la carpeta és dins <strong>OneDrive</strong>,{' '}
                <strong>iCloud Drive</strong> o <strong>Google Drive per a ordinador</strong>, la còpia també queda al
                núvol: molt útil si feu servir Mestral sense iniciar sessió. Funciona amb Chrome i Edge a l'ordinador;
                a l'app d'iPhone i iPad es desen a l'app Fitxers; amb Safari o Firefox, Mestral avisa quan toca i es
                descarrega amb un clic. Es restauren com qualsevol còpia, amb la contrasenya.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs flex items-center space-x-1.5">
                  <Download className="w-4 h-4 text-sky-600" />
                  <span>Descarregar Còpia de Seguretat</span>
                </span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Feu clic a la icona de <strong>Descarregar</strong> (fletxa cap avall) de la barra lateral i
                  trieu una contrasenya. Es descarregarà un fitxer <code>.encrypted.json</code> xifrat amb tots els
                  grups, alumnes, activitats i qualificacions. Sense la contrasenya no es pot obrir: no l'oblideu.
                  També podeu activar les còpies automàtiques a Configuració.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 text-xs flex items-center space-x-1.5">
                  <Upload className="w-4 h-4 text-sky-700" />
                  <span>Restaurar una còpia en un altre ordinador</span>
                </span>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Si canvieu d'ordinador a casa o a l'escola, només heu de fer clic a la icona de <strong>Pujar</strong>{' '}
                  (fletxa cap amunt), triar el fitxer de la còpia i escriure'n la contrasenya.
                </p>
              </div>
            </div>

            <div className="p-4 bg-rose-50 rounded-2xl border border-rose-200 text-rose-950 space-y-1">
              <span className="font-bold text-xs flex items-center space-x-1.5">
                <AlertCircle className="w-4 h-4 text-rose-600" />
                <span>Ordinadors compartits de sala de professors</span>
              </span>
              <p className="text-rose-900 text-xs leading-relaxed">
                Si utilitzeu un ordinador comunitari del centre educatiu, recordeu que a la configuració podeu
                fer servir <strong>«Esborrar totes les dades d'aquest ordinador»</strong> (Configuració) abans de
                marxar: Mestral no té contrasenya pròpia i qui obrís el navegador després veuria les vostres classes.
              </p>
            </div>
          </div>
        )
      },

      // 14. PREGUNTES MÉS FREQÜENTS (FAQ) (NOU)
      {
        id: 'FAQ',
        category: 'FAQ',
        badge: 'FAQ · Dubtes',
        badgeColor: 'bg-sky-100 text-sky-800 border-sky-200',
        icon: HelpCircle,
        title: '14. Preguntes Més Freqüents dels Mestres (FAQ)',
        subtitle: 'Respostes ràpides a dubtes habituals: funcionament sense internet, pèrdua de dades i marc legal.',
        keywords: [
          'faq',
          'preguntes',
          'freqüents',
          'dubtes',
          'internet',
          'offline',
          'legal',
          'lopd',
          'rgpd',
          'tancar',
          'pèrdua',
          'eliminar',
          'final curs'
        ],
        renderContent: () => (
          <div className="space-y-3 text-xs text-slate-700">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
              <span className="font-bold text-slate-900 text-xs block">
                ❓ Puc utilitzar Mestral si a l'aula no hi ha connexió a Internet?
              </span>
              <p className="text-slate-600 text-xs leading-relaxed">
                <strong>Sí, al 100%.</strong> Mestral ha estat dissenyada amb arquitectura <em>Local-First</em>.
                Totes les dades es guarden a la base de dades local del navegador (IndexedDB). No cal connexió per
                posar notes, fer rúbriques o gestionar taules. Quan torneu a tenir xarxa, se sincronitzarà amb el Drive.
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
              <span className="font-bold text-slate-900 text-xs block">
                ❓ Què passa si tanco la pestanya sense voler o l'ordinador es queda sense bateria?
              </span>
              <p className="text-slate-600 text-xs leading-relaxed">
                <strong>No es perd absolutament res.</strong> A diferència d'altres programes que demanen "Desar",
                Mestral grava cada nota en el mateix mil·lisegon que premeu la tecla o marqueu una casella.
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
              <span className="font-bold text-slate-900 text-xs block">
                ❓ I la protecció de dades (RGPD i LOPDGDD)?
              </span>
              <p className="text-slate-600 text-xs leading-relaxed">
                Mestral està pensat per posar-ho fàcil, però <strong>el compliment depèn de com s'usa</strong>. No hi
                ha cap servidor de Mestral amb dades de l'alumnat, ni publicitat ni rastreig: les dades es desen al
                vostre dispositiu i, si ho activau, al vostre Google Drive (Google és qui guarda aquests fitxers; el
                web de Mestral el lliura Cloudflare, que no veu cap dada de l'alumnat). El responsable del tractament
                és el <strong>centre</strong>: seguiu les indicacions de la direcció i del delegat de protecció de
                dades, i feu servir preferentment el compte corporatiu (@educaib.eu). Més detalls a la{' '}
                <a href="./privacitat.html" target="_blank" rel="noopener noreferrer" className="underline">política de privadesa</a>.
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
              <span className="font-bold text-slate-900 text-xs block">
                ❓ Com puc tancar o arxivar un grup a final de curs?
              </span>
              <p className="text-slate-600 text-xs leading-relaxed">
                Primer feu una còpia de seguretat (barra lateral → icona de descàrrega; va xifrada amb la vostra
                contrasenya) per guardar el curs. Després, a <strong>«Ajustos de la classe»</strong>, el botó
                <strong> «Eliminar aquesta classe»</strong> la treu d'aquest ordinador (es pot desfer just després).
                Si tenia còpia a Google Drive, el fitxer de Drive no s'esborra.
              </p>
            </div>
          </div>
        )
      }
    ],
    []
  );

  // Filtre intel·ligent per categoria i per text de cerca
  const filteredTutorials = useMemo(() => {
    return tutorialList.filter(tutorial => {
      // Filtre per categoria
      const matchesCategory = selectedCategory === 'ALL' || tutorial.category === selectedCategory;
      if (!matchesCategory) return false;

      // Filtre per text de cerca
      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase().trim();
      const inTitle = tutorial.title.toLowerCase().includes(q);
      const inSubtitle = tutorial.subtitle.toLowerCase().includes(q);
      const inKeywords = tutorial.keywords.some(k => k.toLowerCase().includes(q));

      return inTitle || inSubtitle || inKeywords;
    });
  }, [tutorialList, selectedCategory, searchQuery]);

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-16">
      {/* Capçalera Destacada */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 bg-gradient-to-r from-slate-900 via-sky-950 to-cyan-950 rounded-2xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden border border-sky-800/40">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-sky-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-start sm:items-center space-x-4 relative z-10 max-w-2xl">
          <MestralLogo size={62} className="shrink-0 drop-shadow-md hidden sm:block" />
          <div className="space-y-2">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-400/30">
              <BookOpen className="w-3.5 h-3.5" />
              <span>GUIA DOCENT I MANUAL D'ÚS</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Instruccions i Tutorials de Mestral
            </h1>

            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Guia oficial per a mestres i professorat: avaluació competencial LOMLOE, GestIB, plànol d'aula,
              equips cooperatius, dreceres de teclat, fórmules, rúbriques i dades al vostre dispositiu.
            </p>
          </div>
        </div>

        {/* Botons d'Acció Ràpida a la Capçalera */}
        <div className="relative z-10 shrink-0 flex flex-wrap sm:flex-nowrap items-center gap-2">
          {/* Descarregar PDF Oficial */}
          <a
            href="./Manual_Instruccions_Mestral.pdf"
            download="Manual_Instruccions_Mestral.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center space-x-2 px-4 py-3 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer"
            title="Descarregar el manual d'inici (14 pàgines) en PDF per imprimir"
          >
            <Download className="w-4 h-4" />
            <span>Manual d'inici (PDF)</span>
          </a>

          {/* Obrir versió HTML A4 */}
          <a
            href="./manual-docent-mestral.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center space-x-2 px-4 py-3 rounded-2xl bg-pure/10 hover:bg-pure/20 text-white font-bold text-xs border border-white/20 shadow-md transition-all active:scale-95 cursor-pointer"
            title="Obrir el manual d'inici al navegador"
          >
            <FileText className="w-4 h-4" />
            <span className="hidden sm:inline">Manual web</span>
          </a>

          {/* Tornar a la Graella */}
          <button
            onClick={onBackToGrading}
            className="inline-flex items-center justify-center space-x-2 px-4 py-3 rounded-2xl bg-white text-slate-900 font-bold text-xs hover:bg-sky-50 hover:text-sky-900 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
          >
            <span>← Graella de notes</span>
          </button>
        </div>
      </div>

      {/* Targetes d'Autoria i Privadesa RGPD */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Targeta d'Autoria */}
        <div className="bg-white rounded-2xl p-6 border border-sky-100 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-sky-600 to-cyan-500 flex items-center justify-center text-white shadow-md">
                <Sparkles className="w-6 h-6 text-amber-300" />
              </div>
              <div>
                <span className="text-xs font-bold text-sky-700 uppercase tracking-wider block">
                  Autoria i Desenvolupament
                </span>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Josep Bernat Sánchez Moner
                </h2>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Aquesta eina ha estat dissenyada i creada amb afecte per <strong>Josep Bernat Sánchez Moner</strong>{' '}
              per a la seva dona, mestra d'Educació Primària, i posada a disposició lliure i gratuïta de tota la
              comunitat educativa de les Illes Balears.
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-500 font-medium">
            <span> Eina docent autònoma i sense ànim de lucre</span>
            <span className="text-sky-700 font-bold">Avaluació Competencial Integral</span>
          </div>
        </div>

        {/* Targeta de Privadesa RGPD */}
        <div className="bg-white rounded-2xl p-6 border border-sky-100 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shadow-xs">
                <Shield className="w-6 h-6 text-sky-700" />
              </div>
              <div>
                <span className="text-xs font-bold text-sky-800 uppercase tracking-wider block">
                  Privadesa, Seguretat i RGPD
                </span>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Dades al vostre dispositiu i al vostre Drive
                </h2>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>Mestral no té cap servidor amb dades de l'alumnat.</strong> Tot es guarda en aquest
              dispositiu i, si activau la sincronització, a la vostra unitat de Google Drive. Us recomanam el
              compte corporatiu del professorat (<code className="text-xs bg-sky-50 text-sky-800 px-1 py-0.5 rounded font-mono">@educaib.eu</code>),
              que està cobert pel contracte del centre amb Google.
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-500 font-medium">
            <span className="flex items-center space-x-1 text-sky-900 font-bold">
              <Check className="w-3.5 h-3.5 text-sky-600" />
              <span>Sense servidor de dades de l'alumnat</span>
            </span>
            <span>Sense rastrejadors ni publicitat</span>
          </div>
        </div>
      </div>

      {/* Selector de Categories i Barra de Cerca Interactiva */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
        {/* Barra superior de cerca i accions de desplegament */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-96">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Cercar al manual (ex: GestIB, taules, rúbrica, backup)..."
              className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-600 p-1"
                title="Netejar cerca"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center space-x-2 self-end sm:self-center">
            <button
              onClick={expandAll}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
              title="Desplegar totes les seccions de tutorials"
            >
              Desplegar tots
            </button>
            <button
              onClick={collapseAll}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
              title="Plegar totes les seccions"
            >
              Plegar tots
            </button>
          </div>
        </div>

        {/* Pestanyes de categories filtrables */}
        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 text-xs font-bold scrollbar-thin">
          {[
            { id: 'ALL', label: 'Tots els tutorials (15)' },
            { id: 'NOVETATS', label: 'Novetats' },
            { id: 'INICI', label: '1. Classes' },
            { id: 'GESTIB', label: '2. GestIB' },
            { id: 'AVALUACIO', label: '3. Avaluació' },
            { id: 'TECLAT', label: '4. Teclat' },
            { id: 'RUBRIQUES', label: '5. Rúbriques' },
            { id: 'PLANOL', label: "6. Plànol d'aula" },
            { id: 'COOPERATIU', label: '7. Cooperatiu' },
            { id: 'FORMULES', label: '8. Fórmules' },
            { id: 'INSPECTOR', label: '9. Fitxa/Mòbil' },
            { id: 'INFORMES', label: '10. Butlletins' },
            { id: 'COTUTORIA', label: '11. Co-tutoria' },
            { id: 'SEGURETAT', label: '12. Núvol i còpies' },
            { id: 'FAQ', label: '13. FAQ' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setSelectedCategory(tab.id as TutorialCategory)}
              className={`px-3 py-1.5 rounded-xl transition whitespace-nowrap cursor-pointer ${
                selectedCategory === tab.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Indicador de resultats de cerca */}
        {searchQuery.trim() && (
          <div className="flex items-center justify-between px-2 pt-1 text-xs text-slate-500 border-t border-slate-100">
            <span>
              S'han trobat <strong>{filteredTutorials.length}</strong> tutorials que coincideixen amb «
              <span className="text-sky-700 font-bold">{searchQuery}</span>»
            </span>
            <button
              onClick={() => setSearchQuery('')}
              className="text-xs text-sky-700 font-bold hover:underline"
            >
              Mostrar tots els tutorials
            </button>
          </div>
        )}
      </div>

      {/* Llistat de Tutorials Desplegables */}
      <div className="space-y-4">
        {filteredTutorials.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto text-xl">
              🔍
            </div>
            <h3 className="text-base font-bold text-slate-800">
              Cap tutorial trobat per a «{searchQuery}»
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Proveu amb un altre terme com <em>"GestIB"</em>, <em>"rúbrica"</em>, <em>"taules"</em>,{' '}
              <em>"pes"</em>, <em>"pdf"</em> o seleccioneu <em>"Tots els Tutorials"</em>.
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('ALL');
              }}
              className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl hover:bg-slate-800 transition cursor-pointer"
            >
              Netejar cerca i filtres
            </button>
          </div>
        ) : (
          filteredTutorials.map(tutorial => {
            const isExpanded = !!expandedSections[tutorial.id] || !!searchQuery.trim();
            const IconComponent = tutorial.icon;

            return (
              <div
                key={tutorial.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden transition-all hover:border-slate-300"
              >
                <button
                  onClick={() => toggleSection(tutorial.id)}
                  className="w-full p-5 sm:p-6 flex items-center justify-between text-left hover:bg-slate-50/80 transition cursor-pointer"
                >
                  <div className="flex items-center space-x-3.5 min-w-0 pr-2">
                    <div className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-800 flex items-center justify-center font-bold shrink-0 shadow-2xs">
                      <IconComponent className="w-5 h-5 text-slate-700" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-full border ${tutorial.badgeColor}`}
                        >
                          {tutorial.badge}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate mt-1">
                        {tutorial.title}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                        {tutorial.subtitle}
                      </p>
                    </div>
                  </div>

                  <ChevronDown
                    className={`w-5 h-5 text-slate-500 shrink-0 transition-transform ${
                      isExpanded ? 'rotate-180 text-slate-700' : ''
                    }`}
                  />
                </button>

                {isExpanded && (
                  <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-slate-100">
                    {tutorial.renderContent()}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* SECCIÓ DETALLADA DE CONFORMITAT RGPD I PRIVADESA ALS COMPTES CORPORATIUS */}
      <div className="bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900 rounded-2xl p-6 sm:p-8 text-white border border-sky-500/20 shadow-xl space-y-5">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-2xl bg-sky-500/20 text-sky-400 border border-sky-500/30 flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
              PROTECCIÓ DE DADES
            </span>
            <h3 className="text-lg font-bold text-white tracking-tight">
              Com tracta Mestral les dades de l'alumnat
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-400">
          <div className="bg-pure/5 border border-white/10 rounded-2xl p-4 space-y-1.5">
            <span className="font-bold text-white block">1. Sense servidor de dades</span>
            <p className="text-xs leading-relaxed text-slate-400">
              Les dades es desen al vostre ordinador o tauleta. No hi ha cap servidor de Mestral que les rebi, ni
              analítiques ni publicitat. El web es lliura a través de Cloudflare, que només veu l'adreça IP i el
              fitxer demanat, mai les notes ni els noms de l'alumnat.
            </p>
          </div>

          <div className="bg-pure/5 border border-white/10 rounded-2xl p-4 space-y-1.5">
            <span className="font-bold text-white block">2. Google Drive, si ho activau</span>
            <p className="text-xs leading-relaxed text-slate-400">
              Cada classe es desa a la vostra unitat de Drive, amb un permís limitat als fitxers de Mestral. Amb el
              compte corporatiu (Google Workspace for Education) s'aplica el contracte del centre amb Google; amb un
              compte personal, no. Per això recomanam el corporatiu.
            </p>
          </div>

          <div className="bg-pure/5 border border-white/10 rounded-2xl p-4 space-y-1.5">
            <span className="font-bold text-white block">3. Responsabilitat del centre i del docent</span>
            <p className="text-xs leading-relaxed text-slate-400">
              El responsable del tractament és el centre. Mestral us dona les eines (còpies xifrades, esborrar una
              classe o totes les dades, permisos limitats), però no té contrasenya pròpia: en un ordinador compartit,
              esborrau les dades en acabar o protegiu la sessió de l'ordinador.
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
          <span>Mestral · Edició Balear</span>
          <span className="text-sky-300 font-medium">Desenvolupada per Josep Bernat Sánchez Moner</span>
        </div>
      </div>

      {/* Botons Inferiors d'Acció */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
        <a
          href="./Manual_Instruccions_Mestral.pdf"
          download="Manual_Instruccions_Mestral.pdf"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center space-x-2 px-6 py-3 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Descarregar Manual en PDF (Imprimible)</span>
        </a>

        <button
          onClick={onBackToGrading}
          className="inline-flex items-center space-x-2 px-6 py-3 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer"
        >
          <span>← Tornar a la Graella de notes</span>
        </button>
      </div>
    </div>
  );
};
