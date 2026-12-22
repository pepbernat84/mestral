/**
 * src/components/attachments/AttachmentViewer.tsx
 *
 * Mostra un adjunt dins Mestral. Les fotos, com a «data:» (la política de
 * seguretat no permet imatges «blob:»); els PDF es dibuixen pàgina a pàgina
 * amb pdf.js, que no n'executa res.
 */

import React, { useEffect, useRef, useState } from 'react';
import type { AttachmentMeta } from '../../types/models';
import { AttachmentOwner, openAttachment } from '../../services/attachments/attachment-service';
import { formatSize, kindOf, sniffMime, toBase64 } from '../../services/attachments/attachments';
import { loadPdfJs } from '../../services/import/pdfjs';
import { saveBinaryFile } from '../../services/native/platform';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { useToast } from '../common/Toast';
import { Download, Paperclip } from '../icons/Icons';

const MAX_PAGES = 40;

interface Props {
  meta: AttachmentMeta;
  owner: AttachmentOwner;
  userEmail?: string;
  onClose: () => void;
}

export const AttachmentViewer: React.FC<Props> = ({ meta, owner, userEmail, onClose }) => {
  const { error } = useToast();
  const [data, setData] = useState<ArrayBuffer | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    openAttachment(meta, owner).then(r => {
      if (!alive) return;
      if (r.status === 'OK') { setData(r.data); return; }
      const other = meta.addedBy && meta.addedBy.toLowerCase() !== userEmail?.toLowerCase() ? meta.addedBy : null;
      setProblem(other
        ? `L'ha adjuntat ${other} i és al seu Google Drive. Mestral no hi pot entrar des del teu compte: demana-li que te l'enviï.`
        : r.status === 'NO_SESSION'
          ? 'Aquest fitxer no és en aquest dispositiu. Inicia la sessió de Google per baixar-lo del teu Drive.'
          : 'Aquest fitxer no és ni aquí ni al teu Drive. Si l\'acabes d\'adjuntar en un altre dispositiu, obre-hi Mestral perquè l\'acabi de pujar.');
    }).catch(err => { if (alive) setProblem(`No s'ha pogut obrir: ${err?.message ?? 'error desconegut'}.`); });
    return () => { alive = false; };
  }, [meta.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const mime = data ? sniffMime(new Uint8Array(data)) : null;
  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/80 p-2 sm:p-6">
      <div data-testid="attachment-viewer" className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl h-full max-h-[94vh] flex flex-col overflow-hidden border border-slate-200">
        <ModalHeader icon={Paperclip} title={meta.name} subtitle={formatSize(meta.size)} onClose={onClose}
          actions={data ? (
            <button type="button" className="btn btn-secondary btn-sm mr-1" onClick={() => { saveBinaryFile(data, meta.name, mime ?? meta.mime).catch(err => error('No s\'ha pogut desar', err?.message)); }}>
              <Download size={14} /> <span className="hidden sm:inline">Baixar</span>
            </button>
          ) : undefined}
        />
        <div className="flex-1 overflow-auto bg-slate-100 p-2 sm:p-4">
          {problem ? <p role="alert" className="max-w-md mx-auto mt-10 text-sm text-slate-700 text-center">{problem}</p>
            : !data ? <p className="mt-10 text-sm text-slate-600 text-center">Obrint…</p>
            : kindOf(mime ?? '') === 'pdf' ? <PdfPages data={data} onError={setProblem} />
            : <img src={`data:${mime};base64,${toBase64(data)}`} alt={meta.name} className="max-w-full mx-auto rounded" />}
        </div>
      </div>
    </ModalOverlay>
  );
};

const PdfPages: React.FC<{ data: ArrayBuffer; onError: (text: string) => void }> = ({ data, onError }) => {
  const box = useRef<HTMLDivElement>(null);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    let alive = true;
    let task: any;
    void (async () => {
      try {
        const pdfjs = await loadPdfJs();
        // (una còpia: pdf.js es queda la memòria que rep)
        task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), isEvalSupported: false });
        const doc = await task.promise;
        if (!alive) return;
        setTotal(doc.numPages);
        const width = Math.min(900, (box.current?.clientWidth || 800));
        for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES) && alive; n++) {
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const ratio = Math.min(2, window.devicePixelRatio || 1);
          const viewport = page.getViewport({ scale: (width / base.width) * ratio });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width; canvas.height = viewport.height;
          canvas.className = 'mx-auto mb-3 bg-pure shadow-sm max-w-full';
          canvas.style.width = `${width}px`;
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', `Pàgina ${n}`);
          await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
          if (alive) box.current?.appendChild(canvas);
        }
      } catch {
        if (alive) onError('No s\'ha pogut mostrar aquest PDF. Prova de baixar-lo.');
      }
    })();
    return () => { alive = false; task?.destroy?.(); box.current?.replaceChildren(); };
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div ref={box} data-testid="pdf-pages" />
      {total > MAX_PAGES && <p className="text-xs text-slate-600 text-center">Es mostren les {MAX_PAGES} primeres pàgines de {total}. Baixa'l per veure'l sencer.</p>}
    </>
  );
};
