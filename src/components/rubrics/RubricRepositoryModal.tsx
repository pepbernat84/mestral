/**
 * src/components/rubrics/RubricRepositoryModal.tsx
 * Comprehensive Rubric Repository & Library: Browse pedagogical proposals, manage personal rubrics, export/import JSON
 */

import React, { useEffect, useRef, useState } from 'react';
import { useToast } from '../common/Toast';
import { requestConfirm, requestText } from '../common/ConfirmDialog';
import { GoogleAuthService } from '../../services/gdrive/auth';
import { shareRubric, importSharedRubric, isValidEmail } from '../../services/rubrics/rubric-share';
import { pickSharedFiles } from '../../services/gdrive/picker';
import { saveTextFile } from '../../services/native/platform';
import { explainSyncError } from '../../services/gdrive/sync-errors';
import { readXls, isXlsFile } from '../../services/import/xls-reader';
import { rubricFromGestibSheet } from '../../services/rubrics/gestib-rubric';
import { readDocumentTables } from '../../services/import/document-tables';
import { rubricFromDocumentTables } from '../../services/rubrics/document-rubric';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { Search, Download, Upload, Trash2, Check, Users, Cloud, Award, ChevronLeft } from '../icons/Icons';
import { RubricTemplate, RubricCriterionConfig } from '../../types/models';
import { DEFAULT_RUBRIC_TEMPLATES } from '../../services/rubrics/default-templates';
import { nativeDb, useNativeLiveQuery } from '../../db/native-db';

interface RubricRepositoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectRubric?: (criteria: RubricCriterionConfig[]) => void;
}

export const RubricRepositoryModal: React.FC<RubricRepositoryModalProps> = ({
  isOpen,
  onClose,
  onSelectRubric,
}) => {
  const { success, error } = useToast();
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  /** Al mòbil no hi caben la llista i la rúbrica: se'n veu una o l'altra. (A l'ordinador, totes dues.) */
  const [showDetail, setShowDetail] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (showDetail) backRef.current?.focus(); }, [showDetail]);
  const openTemplate = (id: string) => { setSelectedTemplateId(id); setShowDetail(true); };
  const isSignedIn = !!GoogleAuthService.getStoredUser();

  // Custom user templates from IndexedDB
  const customTemplates = useNativeLiveQuery(async () => {
    const list = await nativeDb.getAll<RubricTemplate>('rubric_templates');
    return list.filter(t => !t.isDeleted);
  }, []) || [];

  // Combine default proposals + user custom templates
  const allTemplates: RubricTemplate[] = [...DEFAULT_RUBRIC_TEMPLATES, ...customTemplates];

  // Set default selected template
  useEffect(() => {
    if (!selectedTemplateId && allTemplates.length > 0) {
      setSelectedTemplateId(allTemplates[0].id);
    }
  }, [allTemplates, selectedTemplateId]);

  if (!isOpen) return null;

  // Filter templates
  const filteredTemplates = allTemplates.filter(t => {
    if (activeCategory === 'CUSTOM' && t.isDefault) return false;
    if (activeCategory === 'OFFICIAL' && !t.isDefault) return false;
    if (activeCategory !== 'ALL' && activeCategory !== 'CUSTOM' && activeCategory !== 'OFFICIAL' && t.category !== activeCategory) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const inTitle = t.title.toLowerCase().includes(q);
      const inDesc = (t.description || '').toLowerCase().includes(q);
      const inCriteria = t.criteria.some(c => c.title.toLowerCase().includes(q));
      return inTitle || inDesc || inCriteria;
    }
    return true;
  });

  const selectedTemplate = allTemplates.find(t => t.id === selectedTemplateId) || filteredTemplates[0];

  const handleExportJson = (template: RubricTemplate) => {
    saveTextFile(
      JSON.stringify(template, null, 2),
      `Rubrica_${template.title.replace(/\s+/g, '_')}.json`,
      'application/json'
    ).catch(err => error('No s\'ha pogut desar la rúbrica en un fitxer', (err as Error)?.message));
  };

  /** Comparteix la rúbrica seleccionada amb un company a través de Drive. */
  const handleShare = async (template: RubricTemplate) => {
    const email = await requestText({
      title: `Compartir «${template.title}»`,
      message:
        'Escriu el correu de Google del company o companya. Rebrà un correu de Google i, a Mestral, ' +
        'la podrà afegir al seu banc des de «Rebudes per Drive».\n\nSi la modifiques més endavant, torna-la a compartir perquè li arribi la versió nova.',
      placeholder: 'nom@educaib.eu',
      confirmLabel: 'Compartir',
    });
    if (!email) return;
    if (!isValidEmail(email)) {
      error('Correu no vàlid', `«${email}» no té forma de correu.`);
      return;
    }
    setIsSharing(true);
    try {
      await shareRubric(template, email);
      success('Rúbrica compartida', `${email} ja hi té accés. Google li enviarà un correu.`);
    } catch (err) {
      const ex = explainSyncError(err, navigator.onLine);
      error(ex.kind === 'UNKNOWN' ? 'No s\'ha pogut compartir' : ex.title, (err as Error)?.message && ex.kind === 'UNKNOWN' ? (err as Error).message : ex.hint);
    } finally {
      setIsSharing(false);
    }
  };

  /** Afegeix al banc rúbriques que altres docents han compartit amb tu. */
  const handleImportFromDrive = async () => {
    try {
      const picked = await pickSharedFiles('Tria les rúbriques que t\'han compartit');
      if (picked.length === 0) return;
      let ok = 0;
      const failed: string[] = [];
      for (const f of picked) {
        try {
          const t = await importSharedRubric(f.id);
          openTemplate(t.id);
          ok++;
        } catch {
          failed.push(f.name);
        }
      }
      if (ok > 0) success(ok === 1 ? 'Rúbrica afegida al teu banc' : `${ok} rúbriques afegides al teu banc`);
      if (failed.length > 0) error('Alguns fitxers no són rúbriques de Mestral', failed.join(', '));
    } catch (err) {
      error('No s\'ha pogut obrir el Drive', (err as Error)?.message ?? '');
    }
  };

  /** Rúbrica exportada del GestIB (.xls): es mostra un resum i es desa al banc. */
  const importGestibXls = async (file: File) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!isXlsFile(bytes)) {
        const isXlsx = bytes[0] === 0x50 && bytes[1] === 0x4b;
        error(
          'Format no compatible',
          isXlsx
            ? 'Aquest fitxer és .xlsx (Excel modern). Exporta la rúbrica de nou des del GestIB, o a Excel desa-la com a «Llibre d\'Excel 97-2003 (.xls)».'
            : 'No és un fitxer Excel .xls. Exporta la rúbrica des del GestIB i tria el fitxer .xls descarregat.'
        );
        return;
      }
      const sheets = readXls(bytes);
      const sheet = sheets.find(s => s.rows.some(r => r.some(c => c !== null && c !== '')));
      if (!sheet) throw new Error('El fitxer no té cap full amb contingut.');
      const template = rubricFromGestibSheet(sheet, file.name.replace(/\.xls$/i, ''));
      await confirmAndSave(
        template,
        'El GestIB no exporta els noms ni la puntuació dels nivells: s\'hi posen els habituals, del millor al pitjor. Els pots canviar després editant la rúbrica.',
        'Rúbrica del GestIB importada'
      );
    } catch (err) {
      error('No s\'ha pogut importar la rúbrica', (err as Error)?.message ?? '');
    }
  };

  /** Rúbrica feta amb Word, Google Docs (baixada en .docx) o LibreOffice (.odt). */
  const importDocument = async (file: File) => {
    if (/\.doc$/i.test(file.name)) {
      error(
        'Format no compatible',
        'Aquest fitxer és .doc (Word antic). Obre\'l amb Word i fes «Desa com a → Document de Word (.docx)», o amb LibreOffice, «Desa com a… → .odt».'
      );
      return;
    }
    try {
      const tables = await readDocumentTables(new Uint8Array(await file.arrayBuffer()));
      const template = rubricFromDocumentTables(tables, file.name.replace(/\.(docx|odt)$/i, ''));
      await confirmAndSave(
        template,
        'Comprova que els nivells hagin quedat bé (el primer ha de ser el millor). Si no, la pots retocar després editant la rúbrica.',
        'Rúbrica importada'
      );
    } catch (err) {
      error('No s\'ha pogut importar la rúbrica', (err as Error)?.message ?? '');
    }
  };

  /** Resum de la rúbrica llegida i, si el docent hi està d'acord, al banc. */
  const confirmAndSave = async (template: RubricTemplate, note: string, successTitle: string) => {
    const levels = template.criteria[0].levels.map(l => l.title).join(' · ');
    const ok = await requestConfirm({
      title: `Importar «${template.title}»?`,
      message:
        `${template.criteria.length} criteris amb ${template.criteria[0].levels.length} nivells (${levels}):\n\n` +
        template.criteria.map(c => `• ${c.title}`).join('\n') +
        `\n\n${note}`,
      confirmLabel: 'Afegir al meu banc',
    });
    if (!ok) return;
    await nativeDb.put('rubric_templates', template);
    setActiveCategory('ALL');
    openTemplate(template.id);
    success(successTitle, `«${template.title}» ja és al teu banc.`);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) {
      void importGestibXls(file);
      e.target.value = '';
      return;
    }
    if (/\.(docx?|odt)$/i.test(file.name)) {
      void importDocument(file);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async evt => {
      try {
        const parsed = JSON.parse(evt.target?.result as string);
        if (parsed.title && Array.isArray(parsed.criteria) && parsed.criteria.length > 0) {
          const sanitizedCriteria: RubricCriterionConfig[] = parsed.criteria.map((c: any, cIdx: number) => ({
            id: c.id ? String(c.id) : ('crit-' + Math.random().toString(36).substring(2, 9)),
            title: c.title ? String(c.title).trim() : `Criteri ${cIdx + 1}`,
            description: c.description ? String(c.description) : undefined,
            weight: typeof c.weight === 'number' && c.weight > 0 ? c.weight : 1,
            levels: Array.isArray(c.levels) && c.levels.length > 0
              ? c.levels.map((l: any, lIdx: number) => ({
                  title: l.title ? String(l.title).trim() : `Nivell ${lIdx + 1}`,
                  points: typeof l.points === 'number' ? l.points : Math.max(1, 4 - lIdx),
                  description: l.description ? String(l.description).trim() : '',
                }))
              : [
                  { title: 'Excel·lent (4p)', points: 4, description: 'Demostra un domini complet del criteri.' },
                  { title: 'Notable (3p)', points: 3, description: 'Assoleix la major part dels aspectes del criteri.' },
                  { title: 'Satisfactori (2p)', points: 2, description: 'Assoleix els aspectes bàsics amb suport.' },
                  { title: 'No Assolit (1p)', points: 1, description: 'Presenta mancances significatives.' },
                ],
          }));

          const newTemplate: RubricTemplate = {
            id: 'tmpl-user-' + Math.random().toString(36).substring(2, 9),
            title: parsed.title + ' (Importada)',
            category: parsed.category || 'PERSONAL',
            description: parsed.description || 'Importada des de fitxer extern',
            isDefault: false,
            criteria: sanitizedCriteria,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            isDeleted: false,
          };
          await nativeDb.put('rubric_templates', newTemplate);
          openTemplate(newTemplate.id);
          success('Rúbrica importada', `«${newTemplate.title}» ja és al teu banc.`);
        } else {
          error('Fitxer no reconegut', 'El fitxer seleccionat no té el format de rúbrica de Mestral.');
        }
      } catch (err) {
        error('No s\'ha pogut llegir el fitxer', 'Comprova que és un JSON vàlid.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDeleteCustomTemplate = async (templateId: string) => {
    const ok = await requestConfirm({ title: 'Eliminar aquesta rúbrica del teu banc?', confirmLabel: 'Eliminar', danger: true });
    if (!ok) return;
    // Marcada com a esborrada (no esborrada del tot): així també s'esborra
    // del banc dels altres ordinadors (rubric-bank-sync.ts)
    try {
      await nativeDb.update<RubricTemplate>('rubric_templates', templateId, template => ({ ...template, isDeleted: true }));
      setSelectedTemplateId(DEFAULT_RUBRIC_TEMPLATES[0].id);
      setShowDetail(false);
    } catch (err) {
      error('No s\'ha pogut eliminar la rúbrica', (err as Error)?.message);
    }
  };

  const handleDuplicateToPersonal = async (template: RubricTemplate) => {
    const newTemplate: RubricTemplate = {
      id: 'tmpl-user-' + Math.random().toString(36).substring(2, 9),
      title: `${template.title} (La meva còpia)`,
      category: 'PERSONAL',
      description: `Còpia adaptada de "${template.title}"`,
      isDefault: false,
      criteria: JSON.parse(JSON.stringify(template.criteria)),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDeleted: false,
    };
    await nativeDb.put('rubric_templates', newTemplate);
    setSelectedTemplateId(newTemplate.id);
    setActiveCategory('CUSTOM');
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full h-[88vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <ModalHeader
          icon={Award}
          title={<>Banc de rúbriques <span className="ml-1 align-middle px-2 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-sky-900">{allTemplates.length} plantilles</span></>}
          subtitle="Rúbriques i propostes reutilitzables per a les teves activitats"
          onClose={onClose}
          actions={
            <div className="flex items-center gap-2 mr-1">
              {isSignedIn && (
                <button
                  type="button"
                  onClick={handleImportFromDrive}
                  className="btn btn-secondary btn-sm"
                  title="Afegir al teu banc rúbriques que altres docents t'han compartit per Google Drive"
                >
                  <Cloud className="w-4 h-4 text-sky-600" />
                  <span className="hidden sm:inline">Rebudes per Drive</span>
                </button>
              )}
              <label
                className="btn btn-secondary btn-sm"
                title="Word (.docx), LibreOffice (.odt), Excel exportat del GestIB (.xls) o fitxer JSON de Mestral"
              >
                <Upload className="w-4 h-4 text-slate-500" />
                <span className="hidden sm:inline">Importar</span>
                <input
                  type="file"
                  accept=".json,.xls,.xlsx,.docx,.doc,.odt,application/json,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,application/vnd.oasis.opendocument.text"
                  onChange={handleImportJson}
                  className="hidden"
                  aria-label="Importar rúbrica: Word (.docx), LibreOffice (.odt), Excel exportat del GestIB (.xls) o fitxer JSON de Mestral"
                />
              </label>
            </div>
          }
        />

        {/* Category Pills & Search Bar */}
        <div className={`p-3 border-b border-slate-100 bg-white flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:flex ${showDetail ? 'hidden' : 'flex'}`}>
          <div className="flex items-center space-x-1 overflow-x-auto pb-1 sm:pb-0 text-xs font-bold">
            {[
              { id: 'ALL', label: 'Totes' },
              { id: 'OFFICIAL', label: 'Propostes model' },
              { id: 'CUSTOM', label: 'Les meves rúbriques' },
              { id: 'ORAL', label: 'Oral' },
              { id: 'COOP', label: 'Cooperatiu' },
              { id: 'PROJECTES', label: 'Projectes' },
              { id: 'LLENGUA', label: 'Llengües' },
              { id: 'MATES', label: 'Mates' },
              { id: 'ARTS', label: 'Arts' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                className={`px-3 py-1.5 rounded-xl transition whitespace-nowrap ${
                  activeCategory === tab.id
                    ? 'bg-sky-700 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px]">
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Cercar rúbrica..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-sky-500"
            />
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>

        {/* Main Grid: Left Template List / Right Matrix Preview */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left: Template Catalog Cards */}
          <div className={`w-full sm:w-80 shrink-0 border-r border-slate-200 overflow-y-auto p-3 space-y-2 bg-slate-50/50 sm:block ${showDetail ? 'hidden' : ''}`} tabIndex={0} role="group" aria-label="Plantilles de rúbrica">
            {filteredTemplates.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                No s'ha trobat cap rúbrica amb aquest filtre.
              </div>
            ) : (
              filteredTemplates.map(tmpl => {
                const isSelected = selectedTemplate?.id === tmpl.id;
                return (
                  <button
                    key={tmpl.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => openTemplate(tmpl.id)}
                    className={`w-full p-3 rounded-2xl border text-left cursor-pointer transition flex flex-col justify-between space-y-1.5 ${
                      isSelected
                        ? 'bg-sky-50/80 border-sky-500 shadow-2xs ring-1 ring-sky-300'
                        : 'bg-white border-slate-200/80 hover:bg-slate-100/60'
                    }`}
                  >
                    <span className="flex items-start justify-between gap-1">
                      <span className="font-bold text-xs text-slate-900 leading-snug">
                        {tmpl.title}
                      </span>
                      {tmpl.isDefault ? (
                        <span className="px-1.5 py-0.5 bg-sky-100 text-sky-900 text-xs font-bold rounded shrink-0">
                          Model
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 bg-amber-100 text-amber-900 text-xs font-bold rounded shrink-0">
                          Pròpia
                        </span>
                      )}
                    </span>
                    {tmpl.description && (
                      <span className="text-xs text-slate-500 line-clamp-2 leading-tight">
                        {tmpl.description}
                      </span>
                    )}
                    <span className="flex items-center space-x-2 text-xs text-slate-500 font-bold pt-1">
                      <span>{tmpl.criteria.length} criteris</span>
                      <span>·</span>
                      <span>{tmpl.criteria[0]?.levels.length || 4} nivells</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Selected Rubric Matrix Preview */}
          <div className={`flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 bg-white flex-col sm:flex sm:justify-between ${showDetail ? 'flex' : 'hidden'}`}>
            <button ref={backRef} type="button" onClick={() => setShowDetail(false)} className="sm:hidden btn btn-secondary shrink-0 self-start mb-4">
              <ChevronLeft className="w-4 h-4" /> Totes les rúbriques
            </button>
            {selectedTemplate ? (
              <div className="space-y-6">
                {/* Template Info & Action Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <div className="flex items-center space-x-2">
                      <h3 className="text-lg font-bold text-slate-900">{selectedTemplate.title}</h3>
                      {selectedTemplate.isDefault && (
                        <span className="px-2 py-0.5 rounded text-xs font-bold bg-sky-100 text-sky-900">
                          Plantilla model
                        </span>
                      )}
                    </div>
                    {selectedTemplate.description && (
                      <p className="text-xs text-slate-500 mt-0.5">{selectedTemplate.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isSignedIn && (
                      <button
                        type="button"
                        onClick={() => handleShare(selectedTemplate)}
                        disabled={isSharing}
                        className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition disabled:opacity-50"
                        title="Compartir aquesta rúbrica amb un altre docent per Google Drive"
                      >
                        <Users className="w-4 h-4" />
                        <span>{isSharing ? 'Compartint...' : 'Compartir'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleExportJson(selectedTemplate)}
                      className="p-2 text-slate-500 hover:text-sky-800 hover:bg-sky-50 rounded-xl border border-slate-200 transition"
                      title="Descarregar fitxer JSON d'aquesta rúbrica"
                    >
                      <Download className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDuplicateToPersonal(selectedTemplate)}
                      className="px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                      title="Duplicar aquesta plantilla per personalitzar-la"
                    >
                      Duplicar a les meves rúbriques
                    </button>

                    {!selectedTemplate.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomTemplate(selectedTemplate.id)}
                        className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition"
                        title="Eliminar plantilla"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Rubric Criteria Matrix Table */}
                <div className="space-y-4">
                  <h4 className="font-bold text-xs text-slate-500 uppercase tracking-wider">
                    Matriu de criteris i descriptors ({selectedTemplate.criteria.length} criteris)
                  </h4>

                  <div className="space-y-3">
                    {selectedTemplate.criteria.map((crit, idx) => (
                      <div key={crit.id || idx} className="border border-slate-200 rounded-2xl p-4 bg-slate-50/40 space-y-3">
                        <div className="flex items-center justify-between">
                          <h5 className="font-bold text-xs text-slate-900">
                            {idx + 1}. {crit.title}
                          </h5>
                          <span className="text-xs font-bold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                            Pes: x{crit.weight || 1}
                          </span>
                        </div>

                        {/* Una columna per nivell (3, 4, 5…) */}
                        <div
                          className="grid grid-cols-1 md:[grid-template-columns:repeat(var(--levels),minmax(0,1fr))] gap-2"
                          style={{ '--levels': crit.levels.length } as React.CSSProperties}
                        >
                          {crit.levels.map((lvl, lIdx) => (
                            <div
                              key={lIdx}
                              className="p-2.5 rounded-xl border border-slate-200/80 bg-white space-y-1"
                            >
                              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                                <span>{lvl.title}</span>
                                <span className="text-sky-800">{lvl.points}p</span>
                              </div>
                              <p className="text-xs text-slate-600 leading-snug">
                                {lvl.description}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-12 text-center text-slate-500">Selecciona una rúbrica per veure'n la matriu.</div>
            )}

            {/* Footer Bottom Action */}
            {selectedTemplate && onSelectRubric && (
              <div className="pt-4 mt-6 border-t border-slate-100 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onSelectRubric(JSON.parse(JSON.stringify(selectedTemplate.criteria)));
                    onClose();
                  }}
                  className="px-6 py-2.5 bg-gradient-to-r from-sky-700 to-sky-700 hover:from-sky-800 hover:to-sky-800 text-white font-bold text-xs rounded-xl shadow-md flex items-center space-x-2 transition"
                >
                  <Check className="w-4 h-4" />
                  <span>Aplicar aquesta Rúbrica a l'Activitat</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalOverlay>
  );
};
