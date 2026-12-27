/**
 * src/components/attachments/AttachmentsSection.tsx
 *
 * Adjunts d'una nota o d'un alumne: llista, afegir (càmera o fitxer), obrir i
 * treure. Cada canvi es desa a l'instant, sense esperar el botó «Desar» de la finestra.
 */

import React, { useEffect, useRef, useState } from 'react';
import type { AttachmentMeta, Group } from '../../types/models';
import { AttachmentOwner, ATTACHMENTS_CHANGED_EVENT, addAttachment, attachmentPlaces, removeAttachment } from '../../services/attachments/attachment-service';
import { MAX_PER_OWNER, attachmentsOf, formatSize, kindOf } from '../../services/attachments/attachments';
import { attachmentSpace, type Space } from '../../services/safety/storage-space';
import { isCloudSyncEnabled } from '../../services/gdrive/sync-policy';
import { requestConfirm } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';
import { FileText, Paperclip, Trash2 } from '../icons/Icons';
import { AttachmentViewer } from './AttachmentViewer';

interface Props {
  owner: AttachmentOwner;
  items: AttachmentMeta[] | undefined;
  group: Group;
  userEmail?: string;
}

export const AttachmentsSection: React.FC<Props> = ({ owner, items, group, userEmail }) => {
  const { error } = useToast();
  const list = attachmentsOf({ attachments: items });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<AttachmentMeta | null>(null);
  const [places, setPlaces] = useState<Map<string, 'HERE' | 'HERE_AND_DRIVE'>>(new Map());
  const [space, setSpace] = useState<Space | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const synced = isCloudSyncEnabled(group);
  const ids = list.map(a => a.id).join();

  useEffect(() => {
    let alive = true;
    const load = () => {
      void attachmentPlaces(ids ? ids.split(',') : []).then(p => { if (alive) setPlaces(p); });
      void attachmentSpace.status().then(s => { if (alive) setSpace(s); });
    };
    load();
    window.addEventListener(ATTACHMENTS_CHANGED_EVENT, load);
    return () => { alive = false; window.removeEventListener(ATTACHMENTS_CHANGED_EVENT, load); };
  }, [ids]);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    let count = list.length;
    for (const file of Array.from(files)) {
      try {
        await addAttachment(owner, file, count, userEmail);
        count++;
      } catch (err: any) {
        error(`No s'ha pogut adjuntar «${file.name}»`, err?.message);
      }
    }
    if (input.current) input.current.value = '';
    setBusy(false);
  };

  const remove = async (a: AttachmentMeta) => {
    const ok = await requestConfirm({
      title: `Treure «${a.name}»?`,
      message: `S'esborra el fitxer${synced ? ', també del teu Google Drive' : ''}. No es pot desfer.`,
      confirmLabel: 'Treure el fitxer',
      danger: true,
    });
    if (!ok) return;
    try { await removeAttachment(owner, a, userEmail); }
    catch (err: any) { error('No s\'ha pogut treure', err?.message); }
  };

  const where = (a: AttachmentMeta) => {
    const p = places.get(a.id);
    if (p === 'HERE_AND_DRIVE') return 'Desat a Drive';
    if (p === 'HERE') return synced ? 'Encara no és a Drive' : 'Només en aquest dispositiu';
    return 'Es baixa en obrir-lo';
  };

  return (
    <section data-testid="attachments" aria-label="Adjunts">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <h4 className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"><Paperclip size={14} /> Adjunts{list.length > 0 && ` (${list.length})`}</h4>
        <button type="button" disabled={busy || list.length >= MAX_PER_OWNER} onClick={() => input.current?.click()} className="btn btn-secondary btn-sm">
          {busy ? 'Desant…' : 'Foto o PDF'}
        </button>
        <input ref={input} type="file" accept="image/*,application/pdf" multiple hidden onChange={e => { void add(e.target.files); }} data-testid="attachment-input" />
      </div>
      {list.length === 0 ? (
        <p className="text-xs text-slate-500">Fes una foto de l'examen o tria un PDF (fins a 10 MB).</p>
      ) : (
        <ul className="rounded-lg border border-slate-200 divide-y divide-slate-100">
          {list.map(a => (
            <li key={a.id} className="flex items-center gap-1" data-testid="attachment">
              <button type="button" onClick={() => setOpen(a)} aria-label={`Obrir ${a.name}`} className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 text-left hover:bg-slate-50 rounded-lg">
                <span className="shrink-0 w-8 h-8 rounded-md bg-sky-50 text-sky-700 flex items-center justify-center">{kindOf(a.mime) === 'pdf' ? <FileText size={16} /> : <Paperclip size={16} />}</span>
                <span className="min-w-0">
                  <span className="block text-sm text-slate-900 truncate">{a.name}</span>
                  <span className="block text-xs text-slate-500">{formatSize(a.size)} · {where(a)}</span>
                </span>
              </button>
              <button type="button" onClick={() => { void remove(a); }} aria-label={`Treure ${a.name}`} className="icon-btn mr-1"><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      {space?.low && (
        <p className="mt-1 text-xs text-amber-800" data-testid="low-space">
          Queda poc espai en aquest navegador{space.free !== null && ` (uns ${formatSize(space.free)})`}. Allibera espai al dispositiu o treu adjunts que ja no necessitis: els darrers MB es guarden per a les notes.
        </p>
      )}
      {list.length > 0 && !synced && (
        <p className="mt-1 text-xs text-amber-800">Aquesta classe no es desa a Drive: si esborres les dades del navegador, els adjunts es perden. Pots fer una còpia de seguretat.</p>
      )}
      {open && <AttachmentViewer meta={open} owner={owner} userEmail={userEmail} onClose={() => setOpen(null)} />}
    </section>
  );
};
