/**
 * src/components/modals/AboutModal.tsx
 * "Sobre aquesta aplicació" modal with version info, authorship (Josep Bernat Sanchez Moner),
 * and comprehensive user manual for all application features.
 */

import React, { useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { X, BookOpen, Award, Sparkles, Shield, Cloud, MestralLogo, Download, Heart } from '../icons/Icons';
import { APP_VERSION, DONATION_URL } from '../../version';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFullInstructions?: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose, onOpenFullInstructions }) => {
  const [activeTab, setActiveTab] = useState<'INFO' | 'GESTIB' | 'AVALUACIO' | 'RUBRIQUES' | 'PLANOL' | 'COTUTORIA' | 'PRIVADESA'>('INFO');

  if (!isOpen) return null;

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full h-[88vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-900 via-sky-950 to-cyan-950 text-white">
          <div className="flex items-center space-x-3.5">
            <MestralLogo size={44} className="drop-shadow-md" />
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-lg font-black tracking-tight text-white">Mestral</h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-sky-500/30 text-sky-300 border border-sky-400/30">
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Quadern Docent · Plataforma Local-First d'Avaluació
              </p>
            </div>
          </div>

          <button aria-label="Tancar"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-white rounded-xl hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Subheader: Author Credit Badge */}
        <div className="px-6 py-2.5 bg-sky-50/80 border-b border-sky-100 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2 text-sky-950 font-semibold">
            <Sparkles className="w-4 h-4 text-sky-600 shrink-0" />
            <span>Desenvolupada per <strong>Josep Bernat Sánchez Moner</strong></span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-sky-800/80 font-medium hidden sm:inline">Gratuïta per a tota la comunitat educativa</span>
            {DONATION_URL && (
              <a
                href={DONATION_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] transition"
              >
                <Heart className="w-3.5 h-3.5" /> Fer una aportació
              </a>
            )}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 border-b border-slate-100 bg-slate-50 flex items-center space-x-2 overflow-x-auto text-xs font-bold py-2">
          {[
            { id: 'INFO', label: 'ℹ️ Visió General' },
            { id: 'GESTIB', label: 'Importació GestIB' },
            { id: 'AVALUACIO', label: 'Graella & Ponderació' },
            { id: 'RUBRIQUES', label: 'Banc de Rúbriques' },
            { id: 'PLANOL', label: 'Plànol & Equips' },
            { id: 'COTUTORIA', label: 'Co-tutoria & Drive' },
            { id: 'PRIVADESA', label: 'Privadesa & RGPD' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-xl transition whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-200/80 border border-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 text-slate-700 text-xs leading-relaxed">
          {/* TAB 1: VISIÓ GENERAL */}
          {activeTab === 'INFO' && (
            <div className="space-y-5">
              <div>
                <h4 className="text-base font-black text-slate-900 mb-2">Què és Mestral?</h4>
                <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">
                  <strong>Mestral</strong> és una eina d'avaluació i gestió d'aula dissenyada específicament per a mestres d'Educació Primària i Secundària. Està adaptada al model d'avaluació competencial i als fluxos de treball habituals de la comunitat docent de les Illes Balears (GestIB).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="p-2 bg-navy-900 text-sky-200 rounded-xl w-fit">
                    <Shield className="w-5 h-5" />
                  </div>
                  <h5 className="font-bold text-slate-900 text-xs">100% Local-First</h5>
                  <p className="text-[11px] text-slate-600">
                    Totes les dades i notes es guarden a la base de dades local del teu dispositiu (IndexedDB). Funciona sense internet de forma instantània.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-100 space-y-1.5">
                  <div className="p-2 bg-sky-100 text-sky-900 rounded-xl w-fit">
                    <Cloud className="w-5 h-5" />
                  </div>
                  <h5 className="font-bold text-slate-900 text-xs">Sincronització Visible</h5>
                  <p className="text-[11px] text-slate-600">
                    Sincronització directa amb la teva carpeta personal de Google Drive. Sense servidors privatius ni dependències externes.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-100 space-y-1.5">
                  <div className="p-2 bg-sky-100 text-sky-900 rounded-xl w-fit">
                    <Award className="w-5 h-5" />
                  </div>
                  <h5 className="font-bold text-slate-900 text-xs">Avaluació Competencial</h5>
                  <p className="text-[11px] text-slate-600">
                    Càlcul automàtic de notes finals ponderades, avaluació qualitativa (AE, AN, AS, NA) i banc integrat de rúbriques.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <h5 className="font-bold text-slate-800 text-xs">Detalls Tècnics de la Versió:</h5>
                <ul className="space-y-1 text-[11px] text-slate-600 list-disc list-inside">
                  <li><strong>Versió de l'aplicació</strong>: {APP_VERSION}</li>
                  <li><strong>Autor i Desenvolupador</strong>: Josep Bernat Sánchez Moner</li>
                  <li><strong>Contacte</strong>: <a href="mailto:contacte@mestral.online" className="text-sky-700 underline">contacte@mestral.online</a> (dubtes, errors, suggeriments)</li>
                  <li><strong>Arquitectura</strong>: Zero dependències d'execució, React 19 + IndexedDB natiu + Google Drive API v3</li>
                  <li><strong>Llicència</strong>: programari lliure, <a href="https://www.gnu.org/licenses/agpl-3.0.html" target="_blank" rel="noopener noreferrer" className="text-sky-700 underline">GNU AGPL 3.0</a> o posterior. Gratuït per a tothom. <a href="https://github.com/pepbernat84/mestral" target="_blank" rel="noopener noreferrer" className="text-sky-700 underline">Codi font</a> · <a href="./llicencies-tercers.txt" target="_blank" rel="noopener noreferrer" className="text-sky-700 underline">Llicències de les llibreries</a></li>
                </ul>
              </div>

              <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-100 space-y-1.5">
                <h5 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <Heart className="w-4 h-4 text-rose-600" /> Mestral és gratuïta
                </h5>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  L'ha feta un docent en el seu temps lliure i no té publicitat, subscripcions ni funcions de pagament.
                  Mantenir-la té un cost (domini, servidor, hores). Si t'és útil i vols donar-hi suport, pots fer una
                  aportació voluntària; no canvia res del que pots fer amb l'app.
                </p>
                {DONATION_URL && (
                  <a
                    href={DONATION_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 mt-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition"
                  >
                    <Heart className="w-3.5 h-3.5" /> Fer una aportació
                  </a>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: IMPORTACIÓ GESTIB */}
          {activeTab === 'GESTIB' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-slate-900">Com importar alumnes des de GestIB</h4>
              <p className="text-slate-600">
                Pots carregar la llista de la teva classe en qüestió de segons sense haver d'escriure els noms un per un:
              </p>

              <div className="space-y-3">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">Mètode 1: Enganxar text directe de la pantalla de GestIB (Recomanat)</span>
                  <p className="text-slate-600 text-[11px]">
                    1. Entra a GestIB a la llista d'alumnes del teu grup.<br />
                    2. Selecciona i copia el text de la taula d'alumnes (<kbd className="px-1 bg-white border rounded">Ctrl+C</kbd> o <kbd className="px-1 bg-white border rounded">Cmd+C</kbd>).<br />
                    3. A Mestral, prem el botó <strong>"Importar GestIB"</strong>, enganxa el text al requadre i prem <strong>"Analitzar i Importar"</strong>.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">Mètode 2: Pujar arxiu CSV o TSV exportat</span>
                  <p className="text-slate-600 text-[11px]">
                    Si descarregues l'arxiu de llista de classe en format CSV, arrossega'l directament a la finestra d'importació. L'aplicació detecta automàticament els delimitadors (punt i coma, comes o tabulacions).
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">Separació intel·ligent de llinatges i noms</span>
                  <p className="text-slate-600 text-[11px]">
                    L'algorisme natiu reconeix automàticament les partícules i llinatges compostos del català i castellà (ex: <em>"De la Torre Mas, Aina"</em> o <em>"Pons Coll, Miquel Àngel"</em>) i evita duplicats mitjançant el codi d'identificador regional.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">Fotografies dels Alumnes</span>
                  <p className="text-slate-600 text-[11px]">
                    Fent clic sobre l'avatar de qualsevol alumne a la graella, pots seleccionar una fotografia. L'aplicació la retalla en cercle i la comprimeix automàticament a menys de 30KB per mantenir la màxima velocitat i privadesa.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: AVALUACIÓ I PONDERACIÓ */}
          {activeTab === 'AVALUACIO' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-slate-900">Graella d'Avaluació & Ponderació</h4>

              <div className="space-y-3">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">1. Tipus d'Avaluació Suportats</span>
                  <ul className="list-disc list-inside space-y-1 text-slate-600 text-[11px] mt-1">
                    <li><strong>Numèrica (0-10)</strong>: Entrada ràpida de notes amb suport per a decimals.</li>
                    <li><strong>Qualitativa</strong>: Selector amb nivells d'assoliment <code>AE</code> (Assolit Excel·lent), <code>AN</code> (Notable), <code>AS</code> (Satisfactori) i <code>NA</code> (No Assolit).</li>
                    <li><strong>Rúbrica</strong>: Avaluació multicriteri basada en descriptors amb càlcul automàtic de percentatge i punts totals.</li>
                  </ul>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">2. Filtre per Trimestres (T1, T2, T3)</span>
                  <p className="text-slate-600 text-[11px]">
                    Utilitza les pestanyes de la barra superior per visualitzar només les activitats del trimestre actiu o veure l'històric complet del curs.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">3. Càlcul Automàtic de la Nota Final Ponderada</span>
                  <p className="text-slate-600 text-[11px]">
                    La columna destacada <strong>"Nota Final"</strong> calcula en temps real la mitjana ponderada de totes les tasques del trimestre seleccionat segons el pes assignat a cadascuna (ex: Control <code>x1.5</code>, Projecte <code>x2.0</code>, Tasques <code>x0.5</code>). Unifica automàticament notes numèriques, qualitatives i rúbriques.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">4. Edició d'Activitats Creades</span>
                  <p className="text-slate-600 text-[11px]">
                    Només has de <strong>fer clic sobre el títol de qualsevol columna</strong> a la capçalera de la graella per canviar el tipus de nota, modificar el pes ponderat, moure l'activitat de trimestre o editar la rúbrica.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: BANC DE RÚBRIQUES */}
          {activeTab === 'RUBRIQUES' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-slate-900">Banc & Repositori de Rúbriques</h4>
              <p className="text-slate-600">
                El repositori integrat et permet avaluar per competències sense haver de redactar descriptors des de zero cada vegada:
              </p>

              <div className="space-y-3">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">Propostes Pedagògiques Model Precarregades:</span>
                  <p className="text-slate-600 text-[11px]">
                    Disposes de 8 plantilles completes llestes per utilitzar: <em>Competencial General</em>, <em>Presentació Oral</em>, <em>Treball Cooperatiu</em>, <em>Projectes de Medi</em>, <em>Expressió Escrita</em>, <em>Resolució de Problemes Matemàtics</em>, <em>English Speaking</em> i <em>Educació Artística</em>.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">Desar i Reutilitzar Rúbriques Pròpies:</span>
                  <p className="text-slate-600 text-[11px]">
                    Quan creïs o modifiquis una rúbrica a qualsevol tasca, prem <strong>«Desar al banc»</strong> per afegir-la a la teva biblioteca personal. La podràs aplicar a qualsevol altre grup o curs amb 1 sol clic.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">Compartir Rúbriques amb Altres Mestres:</span>
                  <p className="text-slate-600 text-[11px]">
                    Des del Banc de Rúbriques pots exportar qualsevol plantilla a fitxer <code>.json</code> per enviar-la per correu a companys/es de cicle, els quals la podran importar directament al seu Mestral.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB: PLÀNOL & EQUIPS */}
          {activeTab === 'PLANOL' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-slate-900">Plànol d'Aula, Equips Cooperatius & Fórmules</h4>
              <p className="text-slate-600">
                Eines avançades de gestió física d'aula, aprenentatge cooperatiu estructurat i càlculs a mida:
              </p>

              <div className="space-y-3">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">1. Plànol d'Aula (Seating Chart):</span>
                  <p className="text-slate-600 text-[11px]">
                    Recrea la disposició de la teva aula en files, parelles, illes de 4 o ferradura en U. Mou taules i canvia alumnes de seient fàcilment. Pots posar notes directament tocant la taula mentre passeges per classe i imprimir el plànol en A4 per a mestres de substitució.
                  </p>
                </div>

                <div className="p-3.5 bg-sky-50/70 rounded-xl border border-sky-200 space-y-1">
                  <span className="font-bold text-sky-950 text-xs">2. Generador d'Equips Cooperatius & Rols:</span>
                  <p className="text-sky-900 text-[11px]">
                    Crea equips heterogenis equilibrats (mètode Pujolàs/Kagan), assigna els 4 rols cooperatius oficials (Coordinador/a, Secretari/ària, Portaveu i Material), imprimeix targetes d'equip per a les taules i aplica els grups directament al plànol d'aula amb un sol clic.
                  </p>
                </div>

                <div className="p-3.5 bg-blue-50/70 rounded-xl border border-blue-200 space-y-1">
                  <span className="font-bold text-blue-950 text-xs">3. Generador de Fórmules Personalitzades:</span>
                  <p className="text-blue-900 text-[11px]">
                    Si necessites càlculs complexos, pots definir fórmules amb variables (<code>A1</code>, <code>A2</code>...), mitjanes descartant la pitjor qualificació o combinant blocs competencials LOMLOE.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: CO-TUTORIA */}
          {activeTab === 'COTUTORIA' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-slate-900">Co-tutories & Sincronització amb Google Drive</h4>
              <p className="text-slate-600">
                Mestral facilita el treball compartit entre tutors, mestres especialistes (anglès, educació física, música) i mestres de suport (PT/AL):
              </p>

              <div className="space-y-3">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">Com convidar a un co-tutor/a:</span>
                  <p className="text-slate-600 text-[11px]">
                    1. A la barra superior, fes clic al botó <strong>«Co-tutoria»</strong>.<br />
                    2. Introdueix el correu de l'escola del company/a (ex: <code>mestre2@educaib.eu</code>) i tria el seu rol (Editor o Només Lectura).<br />
                    3. L'aplicació concedeix el permís directament a través de l'API de Google Drive sense haver d'anar a la web de Drive.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">Com ho veu l'altre docent?</span>
                  <p className="text-slate-600 text-[11px]">
                    Quan l'altre mestre iniciï sessió amb el seu compte de Google, l'aplicació consultarà automàticament la secció <em>"Compartit amb mi"</em> de Google Drive i <strong>la classe li apareixerà directament al seu selector de classes</strong>.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-800 text-xs">Fusió de Dades en Temps Real (LWW-CRDT):</span>
                  <p className="text-slate-600 text-[11px]">
                    Si dos docents afegeixen notes a activitats diferents, el motor de fusió integra els canvis de tots dos sense sobreescriure ni perdre feina.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: PRIVADESA */}
          {activeTab === 'PRIVADESA' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-slate-900">Privadesa, Seguretat & Compliment RGPD</h4>

              <div className="space-y-3">
                <div className="p-3.5 bg-sky-50 rounded-xl border border-sky-200 space-y-1">
                  <span className="font-bold text-sky-950 text-xs">Emmagatzematge Local Estricte i Sense Servidors Externs</span>
                  <p className="text-slate-700 text-[11px] leading-relaxed">
                    Les dades personals dels alumnes, codis GestIB, notes i fotografies <strong>no s'envien mai a cap servidor extern ni de tercers</strong>. Queden guardades exclusivament a la base de dades local del teu propi navegador o dispositiu (<code className="bg-emerald-100/80 px-1 py-0.5 rounded font-mono">IndexedDB</code>).
                  </p>
                </div>

                <div className="p-3.5 bg-sky-50 rounded-xl border border-sky-200 space-y-1">
                  <span className="font-bold text-sky-950 text-xs">Dades Dins dels Comptes Corporatius del Professorat</span>
                  <p className="text-sky-900 text-[11px] leading-relaxed">
                    Si activeu la sincronització de seguretat o la co-tutoria, la informació es gestiona directament i exclusivament dins de la unitat de Google Drive del <strong>compte corporatiu oficial del professorat</strong> (ex: <code className="bg-sky-100/80 px-1 py-0.5 rounded font-mono">@educaib.eu</code> o compte de centre). L'aplicació no té servidors propis ni bases de dades al núvol.
                  </p>
                </div>

                <div className="p-3.5 bg-rose-50 rounded-xl border border-rose-200 space-y-1">
                  <span className="font-bold text-rose-950 text-xs">Botó de Purga Segura per a Ordinadors Compartits</span>
                  <p className="text-rose-900 text-[11px] leading-relaxed">
                    Si utilitzes l'aplicació des d'un ordinador de sala de professors o d'aula compartida, pots utilitzar el botó de neteja o purga en acabar la sessió per esborrar immediatament totes les bases de dades locals i protegir la informació dels menors.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 font-medium">
            Mestral · Desenvolupat per <strong>Josep Bernat Sánchez Moner</strong>
          </div>
          <div className="flex flex-wrap items-center space-x-2">
            <a
              href="./Manual_Instruccions_Mestral.pdf"
              download="Manual_Instruccions_Mestral.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition flex items-center space-x-1.5 cursor-pointer"
              title="Descarregar Manual Oficial en PDF (Imprimible)"
            >
              <Download className="w-3.5 h-3.5 text-sky-600" />
              <span>Manual PDF</span>
            </a>
            {onOpenFullInstructions && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullInstructions();
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition flex items-center space-x-1.5 shadow-xs cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Obrir Guia & Tutorials</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition cursor-pointer"
            >
              Tancar
            </button>
          </div>
        </div>
      </div>
    </ModalOverlay>
  );
};
