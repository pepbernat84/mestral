/**
 * src/components/sync/ClassSafetyModal.tsx
 *
 * «Seguretat i sincronització» d'una classe:
 *  - Estat de la sincronització: quin fitxer de Drive fa servir, de qui és, qui hi
 *    té accés, des de quins dispositius s'hi desa i quan, i si n'hi ha còpies.
 *    Es pot copiar en text (sense dades d'alumnes) per demanar ajuda.
 *  - Còpies automàtiques de la classe dins Mestral, i recuperar-ne una.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { requestConfirm } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';
import { AlertTriangle, CheckCircle, Clipboard, Cloud, RefreshCw, Save, Shield, X } from '../icons/Icons';
import {
  ClassSyncDiagnostics, collectClassSyncDiagnostics, diagnosticsText, diagnosticsWarnings,
} from '../../services/gdrive/sync-diagnostics';
import { listSnapshots, restoreSnapshot, takeSnapshot } from '../../services/safety/class-snapshots';
import { ClassSnapshot, SnapshotKind } from '../../services/safety/snapshot-plan';
import {
  ClassVersion, describeClassVersion, listClassVersions, restoreClassVersion, startNewDriveFile,
} from '../../services/gdrive/class-file-actions';

interface ClassSafetyModalProps {
  groupId: string;
  groupName: string;
  onClose: () => void;
}

const KIND_LABEL: Record<SnapshotKind, string> = {
  DAILY: 'Còpia del dia',
  BEFORE_SYNC: 'Abans de rebre canvis d\'un altre dispositiu',
  BEFORE_RESTORE: 'Abans de recuperar una còpia',
  MANUAL: 'Feta a mà',
};

const when = (iso?: string) => {
  if (!iso) return 'mai';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('ca-ES', { dateStyle: 'medium', timeStyle: 'short' });
};

const ROLE_LABEL: Record<string, string> = { owner: 'propietari', writer: 'pot editar', reader: 'només veure', commenter: 'comentar' };

export const ClassSafetyModal: React.FC<ClassSafetyModalProps> = ({ groupId, groupName, onClose }) => {
  const { success, error } = useToast();
  const [diag, setDiag] = useState<ClassSyncDiagnostics | null>(null);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [loadingDiag, setLoadingDiag] = useState(true);
  const [snapshots, setSnapshots] = useState<ClassSnapshot[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [versions, setVersions] = useState<ClassVersion[] | null>(null);
  const [versionsError, setVersionsError] = useState<string | null>(null);

  const loadDiag = useCallback(async () => {
    setLoadingDiag(true);
    setDiagError(null);
    try {
      setDiag(await collectClassSyncDiagnostics(groupId));
    } catch (err) {
      setDiagError((err as Error)?.message ?? String(err));
    } finally {
      setLoadingDiag(false);
    }
  }, [groupId]);

  const loadSnapshots = useCallback(async () => {
    try {
      setSnapshots(await listSnapshots(groupId));
    } catch {
      setSnapshots([]);
    }
  }, [groupId]);

  useEffect(() => {
    void loadDiag();
    void loadSnapshots();
  }, [loadDiag, loadSnapshots]);

  const handleCopy = async () => {
    if (!diag) return;
    try {
      await navigator.clipboard.writeText(diagnosticsText(diag, new Date()));
      success('Estat copiat', 'Ja el pots enganxar en un correu o missatge. No hi ha cap dada d\'alumnes.');
    } catch {
      error('No s\'ha pogut copiar', 'El navegador no ha deixat copiar al porta-retalls.');
    }
  };

  // (els botons no es desactiven mentre treballen: el focus en sortiria i Esc ja no tancaria el panell)
  const handleSnapshotNow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const snap = await takeSnapshot(groupId, 'MANUAL');
      if (snap) success('Còpia feta', `«${groupName}» tal com és ara.`);
      else error('No s\'ha fet la còpia', 'La classe encara no té alumnes ni activitats.');
      await loadSnapshots();
    } catch (err) {
      error('No s\'ha pogut fer la còpia', (err as Error)?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (snap: ClassSnapshot) => {
    if (busy) return;
    const ok = await requestConfirm({
      title: `Recuperar «${groupName}» com estava el ${when(snap.takenAt)}?`,
      message:
        `La classe tornarà a tenir ${snap.counts.students} alumnes, ${snap.counts.activities} activitats i ${snap.counts.grades} notes, ` +
        'com en aquella còpia. El que s\'hagi fet després es desfà. ' +
        'Abans es desa una còpia de com és ara («Abans de recuperar una còpia»), per si t\'equivoques. ' +
        'Si la classe es desa a Drive o és compartida, els altres dispositius i docents també la veuran recuperada.',
      confirmLabel: 'Recuperar aquesta còpia',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await restoreSnapshot(snap.id);
      success('Classe recuperada', `«${groupName}» torna a estar com el ${when(snap.takenAt)}.`);
      await loadSnapshots();
    } catch (err) {
      error('No s\'ha pogut recuperar la còpia', (err as Error)?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleNewFile = async () => {
    if (busy) return;
    const ok = await requestConfirm({
      title: 'Crear un fitxer nou a Drive per a aquesta classe?',
      message:
        'Fes-ho només si el fitxer d\'abans s\'ha perdut de veritat (mira primer la paperera de Google Drive). ' +
        'Es crearà un fitxer nou amb les dades d\'aquest dispositiu. Si la classe era compartida, els altres docents ' +
        'l\'hauran de tornar a afegir: compartiu-la de nou des de «Co-tutoria».',
      confirmLabel: 'Crear un fitxer nou',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await startNewDriveFile(groupId);
      success('Fitxer nou creat', `«${groupName}» es torna a desar a Google Drive.`);
      await loadDiag();
    } catch (err) {
      error('No s\'ha pogut crear el fitxer', (err as Error)?.message);
    } finally {
      setBusy(false);
    }
  };

  const loadVersions = async () => {
    setVersionsError(null);
    try {
      setVersions(await listClassVersions(groupId));
    } catch (err) {
      setVersionsError((err as Error)?.message ?? String(err));
    }
  };

  const handleRestoreVersion = async (v: ClassVersion) => {
    if (busy) return;
    setBusy(true);
    try {
      const { counts } = await describeClassVersion(groupId, v);
      setBusy(false);
      const ok = await requestConfirm({
        title: `Recuperar «${groupName}» com estava a Drive el ${when(v.modifiedTime)}?`,
        message:
          `La classe tornarà a tenir ${counts.students} alumnes, ${counts.activities} activitats i ${counts.grades} notes, ` +
          'com en aquella versió de Google Drive. El que s\'hagi fet després es desfà. Abans es desa una còpia de com és ara. ' +
          'Si la classe és compartida, els altres docents també la veuran recuperada.',
        confirmLabel: 'Recuperar aquesta versió',
        danger: true,
      });
      if (!ok) return;
      setBusy(true);
      await restoreClassVersion(groupId, v);
      success('Classe recuperada', `«${groupName}» torna a estar com a Drive el ${when(v.modifiedTime)}.`);
      await loadSnapshots();
    } catch (err) {
      error('No s\'ha pogut recuperar la versió', (err as Error)?.message);
    } finally {
      setBusy(false);
    }
  };

  const warnings = diag ? diagnosticsWarnings(diag, new Date()) : [];
  const fileMissing = !!diag?.syncEnabled && diag.signedIn && !!diag.fileId && diag.file === null;

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl flex flex-col max-h-[90vh]" data-testid="class-safety">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <Shield className="w-6 h-6 text-sky-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-800">Seguretat i sincronització</h2>
              <p className="text-xs text-slate-500">{groupName}</p>
            </div>
          </div>
          <button aria-label="Tancar" onClick={onClose} className="p-2 text-slate-500 hover:text-slate-600 rounded-full hover:bg-slate-50 transition">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-6 text-sm text-slate-700">
          {/* ---------------- Sincronització ---------------- */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Cloud className="w-4 h-4" /> Còpia a Google Drive
              </h3>
              <div className="flex gap-2">
                <button type="button" onClick={() => { if (!loadingDiag) void loadDiag(); }} aria-busy={loadingDiag}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg aria-busy:opacity-50">
                  <RefreshCw className="w-3.5 h-3.5" /> Tornar a comprovar
                </button>
                {diag?.syncEnabled && (
                  <button type="button" onClick={() => void handleCopy()}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg">
                    <Clipboard className="w-3.5 h-3.5" /> Copiar l'estat
                  </button>
                )}
              </div>
            </div>

            {loadingDiag && <p className="text-slate-500">Comprovant…</p>}
            {diagError && <p className="text-rose-700">No s'ha pogut comprovar: {diagError}</p>}
            {diag && !loadingDiag && !diag.syncEnabled && (
              <p className="text-slate-600">Aquesta classe només es desa en aquest dispositiu (la còpia a Drive no està activada).</p>
            )}
            {diag && !loadingDiag && diag.syncEnabled && (
              <>
                {warnings.length === 0 ? (
                  <p className="flex items-center gap-2 text-emerald-700 font-semibold" data-testid="class-safety-ok">
                    <CheckCircle className="w-4 h-4" /> Tot correcte: tothom desa en el mateix fitxer.
                  </p>
                ) : (
                  <ul className="space-y-1.5" data-testid="class-safety-warnings">
                    {warnings.map((w, i) => (
                      <li key={i} className={`flex items-start gap-2 rounded-lg px-3 py-2 ${w.level === 'error' ? 'bg-rose-50 text-rose-900' : 'bg-amber-50 text-amber-900'}`}>
                        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> <span>{w.text}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {fileMissing && (
                  <button type="button" onClick={() => void handleNewFile()} aria-busy={busy}
                    className="px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg">
                    Crear un fitxer nou a Drive
                  </button>
                )}

                <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-xs">
                  <dt className="font-semibold text-slate-500">Sessió iniciada</dt>
                  <dd className="break-all">{diag.myEmail ?? '—'}</dd>
                  <dt className="font-semibold text-slate-500">Fitxer</dt>
                  <dd className="break-all">{diag.file ? `${diag.file.name}` : diag.fileId ?? 'encara no n\'hi ha'} {diag.fileId && <span className="text-slate-400">({diag.fileId.slice(0, 8)}…)</span>}</dd>
                  {diag.file && <>
                    <dt className="font-semibold text-slate-500">Propietari</dt>
                    <dd>{diag.file.ownedByMe ? 'Tu' : diag.file.owner ?? '?'}</dd>
                    <dt className="font-semibold text-slate-500">Darrer canvi</dt>
                    <dd>{when(diag.file.modifiedTime)}{diag.file.lastModifiedBy ? ` · ${diag.file.lastModifiedBy}` : ''}</dd>
                  </>}
                  <dt className="font-semibold text-slate-500">Aquest dispositiu</dt>
                  <dd>darrera sincronització: {when(diag.lastSyncedAt)}</dd>
                </dl>

                {diag.people.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold text-slate-600 mb-1">Docents amb accés</h4>
                    <ul className="text-xs space-y-0.5">
                      {diag.people.map(p => (
                        <li key={p.email}>
                          <strong>{p.name || p.email}</strong> <span className="text-slate-500">({ROLE_LABEL[p.role] ?? p.role})</span>
                          {' · '}darrer desat: {p.lastSeen ? when(p.lastSeen) : <em>cap de registrat</em>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {diag.devices.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold text-slate-600 mb-1">Dispositius que hi desen</h4>
                    <ul className="text-xs space-y-0.5">
                      {diag.devices.map(d => (
                        <li key={d.id}>
                          {d.label}{d.thisDevice && <strong> (aquest)</strong>} · {d.name || d.email} · {when(d.lastSyncedAt)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {diag.copies.length > 1 && (
                  <div>
                    <h4 className="text-xs font-bold text-slate-600 mb-1">Fitxers d'aquesta classe al Drive</h4>
                    <ul className="text-xs space-y-0.5">
                      {diag.copies.map(c => (
                        <li key={c.id} className="break-all">
                          {c.name} · {when(c.modifiedTime)}
                          {c.current && <strong className="text-emerald-700"> · en ús</strong>}
                          {c.merged && <span className="text-slate-500"> · ja fusionada</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </section>

          {/* ---------------- Historial de Drive ---------------- */}
          {diag?.syncEnabled && diag.signedIn && diag.fileId && diag.file && (
            <section className="space-y-3 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                  <Cloud className="w-4 h-4" /> Versions anteriors a Google Drive
                </h3>
                {versions === null && (
                  <button type="button" onClick={() => void loadVersions()}
                    className="px-2.5 py-1 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg">
                    Mostrar-les
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Drive guarda les versions anteriors del fitxer de la classe (les recents, i una per dia per sempre).
                Serveixen encara que aquest ordinador s'espatlli.
              </p>
              {versionsError && <p className="text-rose-700 text-xs">No s'han pogut llegir: {versionsError}</p>}
              {versions?.length === 0 && <p className="text-slate-500 text-xs">Encara no n'hi ha cap.</p>}
              {versions && versions.length > 0 && (
                <ul className="divide-y divide-slate-100 border border-slate-100 rounded-xl max-h-64 overflow-y-auto" data-testid="drive-versions">
                  {versions.map(v => (
                    <li key={v.id} className="flex items-center gap-3 px-3 py-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-slate-800">{when(v.modifiedTime)}</p>
                        <p className="text-xs text-slate-500">
                          {v.lastModifyingUser?.displayName || v.lastModifyingUser?.emailAddress || 'Desat'}
                          {v.keepForever ? ' · es guarda sempre' : ''}
                        </p>
                      </div>
                      <button type="button" onClick={() => void handleRestoreVersion(v)} aria-busy={busy}
                        className="px-2.5 py-1 text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg aria-busy:opacity-50 shrink-0">
                        Recuperar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* ---------------- Còpies automàtiques ---------------- */}
          <section className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Save className="w-4 h-4" /> Còpies d'aquesta classe
              </h3>
              <button type="button" onClick={() => void handleSnapshotNow()} aria-busy={busy}
                className="px-2.5 py-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg aria-busy:opacity-50">
                Fer-ne una ara
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Mestral en fa una cada dia (es guarden 30 dies) i una abans de rebre canvis d'un altre dispositiu o docent.
              Són en aquest dispositiu: serveixen per desfer un error, no substitueixen la còpia a Drive.
            </p>
            {snapshots === null && <p className="text-slate-500">Carregant…</p>}
            {snapshots?.length === 0 && <p className="text-slate-500">Encara no n'hi ha cap.</p>}
            {snapshots && snapshots.length > 0 && (
              <ul className="divide-y divide-slate-100 border border-slate-100 rounded-xl" data-testid="class-snapshots">
                {snapshots.map(s => (
                  <li key={s.id} className="flex items-center gap-3 px-3 py-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-800">{when(s.takenAt)}</p>
                      <p className="text-xs text-slate-500">
                        {KIND_LABEL[s.kind]} · {s.counts.students} alumnes · {s.counts.activities} activitats · {s.counts.grades} notes
                      </p>
                    </div>
                    <button type="button" onClick={() => void handleRestore(s)} aria-busy={busy}
                      className="px-2.5 py-1 text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg aria-busy:opacity-50 shrink-0">
                      Recuperar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </ModalOverlay>
  );
};
