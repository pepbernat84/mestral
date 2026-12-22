/** Carrega pdf.js (public/vendor/pdfjs) només quan fa falta. */
let pdfjsPromise: Promise<any> | null = null;

export function loadPdfJs(): Promise<any> {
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
