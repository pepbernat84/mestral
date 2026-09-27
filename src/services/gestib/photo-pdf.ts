/**
 * src/services/gestib/photo-pdf.ts
 *
 * Llegeix el PDF de fotos del GestIB al navegador (pdf.js) i en treu cada foto
 * amb la seva etiqueta. Tot passa en aquest dispositiu: el PDF no s'envia enlloc.
 *
 * pdf.js es publica a part (public/vendor/pdfjs, vegeu scripts/copy-pdfjs.mjs)
 * i només es carrega aquí, quan el docent importa fotos.
 */

import { Box, TextPiece, PhotoLabel, pairPhotoLabels } from './photo-matching';

export interface ExtractedPhoto extends PhotoLabel {
  /** Foto retallada i comprimida (JPEG, data URI). */
  dataUrl: string;
  page: number;
}

/** Amplada de la foto desada (px). Les del GestIB són de 150×200. */
const PHOTO_WIDTH = 150;
/** Resolució de renderitzat: prou per no perdre detall en retallar. */
const RENDER_SCALE = 3;

let pdfjsPromise: Promise<any> | null = null;

function loadPdfJs(): Promise<any> {
  if (!pdfjsPromise) {
    const base = new URL('vendor/pdfjs/', document.baseURI);
    pdfjsPromise = import(/* @vite-ignore */ new URL('pdf.min.js', base).href).then(pdfjs => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.js', base).href;
      return pdfjs;
    });
    pdfjsPromise.catch(() => { pdfjsPromise = null; });
  }
  return pdfjsPromise;
}

type Matrix = [number, number, number, number, number, number];
const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/**
 * Punt del PDF (origen a baix) a la pantalla (origen a dalt), amb la matriu
 * de la vista. No es fan servir els mètodes convertTo... de pdf.js perquè han
 * canviat entre versions.
 */
function toScreen(viewport: any, x: number, y: number): [number, number] {
  const m: number[] | undefined = viewport.transform;
  if (m && m.length === 6) return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const [, , , top] = viewport.viewBox ?? [0, 0, 0, viewport.height];
  return [x, top - y];
}

/** On es dibuixa cada imatge de la pàgina (espai del PDF, origen a baix). */
function imageRectsFromOperators(pdfjs: any, opList: { fnArray: number[]; argsArray: any[] }): number[][] {
  const OPS = pdfjs.OPS;
  const rects: number[][] = [];
  let ctm: Matrix = [1, 0, 0, 1, 0, 0];
  const stack: Matrix[] = [];
  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.transform) ctm = multiply(ctm, Array.from(args as ArrayLike<number>) as Matrix);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(ctm);
      const m = args?.[0];
      if (m && m.length === 6) ctm = multiply(ctm, Array.from(m as ArrayLike<number>) as Matrix);
    } else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      // La imatge ocupa el quadrat unitat transformat per la matriu actual
      const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]]);
      const xs = pts.map(p => p[0]);
      const ys = pts.map(p => p[1]);
      rects.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
    }
  }
  return rects;
}

/**
 * Totes les fotos amb etiqueta del PDF. `onProgress` rep la pàgina que es llegeix.
 * Llança un error entenedor si el fitxer no és un PDF o no té fotos del GestIB.
 */
export async function extractPhotosFromPdf(
  file: File,
  onProgress?: (page: number, total: number) => void
): Promise<ExtractedPhoto[]> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data, isEvalSupported: false });
  let doc: any;
  try {
    doc = await task.promise;
  } catch {
    task.destroy?.();
    throw new Error("No s'ha pogut obrir el fitxer. Ha de ser el PDF de fotos que imprimeix el GestIB.");
  }

  const photos: ExtractedPhoto[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      onProgress?.(n, doc.numPages);
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: 1 });

      // Imatges i text, en coordenades de pantalla (punts, origen a dalt)
      const opList = await page.getOperatorList();
      const images: Box[] = imageRectsFromOperators(pdfjs, opList)
        .map(r => {
          const [x0, y0] = toScreen(viewport, r[0], r[1]);
          const [x1, y1] = toScreen(viewport, r[2], r[3]);
          return { x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) };
        })
        // Fotos de carnet: més altes que amples i d'una mida raonable
        .filter(b => b.x1 - b.x0 > 30 && b.y1 - b.y0 > (b.x1 - b.x0) * 1.05);

      const content = await page.getTextContent();
      const texts: TextPiece[] = content.items
        .filter((it: any) => typeof it.str === 'string')
        .map((it: any) => {
          const [x, y] = toScreen(viewport, it.transform[4], it.transform[5]);
          return { str: it.str, x, y, width: it.width ?? 0 };
        });

      const labels = pairPhotoLabels(images, texts);
      if (labels.length === 0) {
        page.cleanup();
        continue;
      }

      // Renderitza la pàgina i retalla cada foto
      const big = page.getViewport({ scale: RENDER_SCALE });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(big.width);
      canvas.height = Math.ceil(big.height);
      const ctx = canvas.getContext('2d')!;
      await page.render({ canvasContext: ctx, viewport: big, canvas }).promise;

      for (const label of labels) {
        const { x0, y0, x1, y1 } = label.box;
        const w = (x1 - x0) * RENDER_SCALE;
        const h = (y1 - y0) * RENDER_SCALE;
        const out = document.createElement('canvas');
        out.width = PHOTO_WIDTH;
        out.height = Math.round(PHOTO_WIDTH * (h / w));
        out.getContext('2d')!.drawImage(canvas, x0 * RENDER_SCALE, y0 * RENDER_SCALE, w, h, 0, 0, out.width, out.height);
        photos.push({ ...label, dataUrl: out.toDataURL('image/jpeg', 0.85), page: n });
      }
      canvas.width = canvas.height = 0; // allibera memòria (iPad)
      page.cleanup();
    }
  } finally {
    task.destroy?.();
  }

  if (photos.length === 0) {
    throw new Error(
      "No s'hi ha trobat cap foto amb nom. Comprova que és el PDF «Fotos alumnat» del GestIB " +
      '(imprès des del navegador com a PDF).'
    );
  }
  return photos;
}
