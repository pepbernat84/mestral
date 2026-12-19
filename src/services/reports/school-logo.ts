/**
 * src/services/reports/school-logo.ts
 *
 * Logotip del centre per al butlletí (Group.schoolLogo).
 *
 * Es desa dins la classe com una imatge petita en text (data URL), perquè viatgi
 * amb la classe: a la còpia de Google Drive, al co-tutor i a les còpies de
 * seguretat. Per això es redueix abans de desar-lo (un logotip de 3 MB faria
 * lenta cada sincronització) i sempre es torna a dibuixar en PNG o JPEG: mai es
 * desa el fitxer original (un SVG o un format estrany no passa tal qual).
 */

/** Mida màxima en píxels: el doble del que ocupa al butlletí, perquè s'imprimeixi nítid. */
export const LOGO_MAX_WIDTH = 600;
export const LOGO_MAX_HEIGHT = 240;
/** Mida màxima del text desat (≈ 225 KB d'imatge). La validació de les còpies accepta fins a 400.000. */
export const LOGO_MAX_CHARS = 300_000;
export const LOGO_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** Mida que cap dins del màxim sense deformar ni ampliar. */
export function fitWithin(width: number, height: number, maxW = LOGO_MAX_WIDTH, maxH = LOGO_MAX_HEIGHT): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, maxW / width, maxH / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Si un text desat és un logotip vàlid (per no posar res estrany en un <img>). */
export function isValidLogo(value: unknown): value is string {
  return typeof value === 'string' && value.length <= LOGO_MAX_CHARS * 1.34 && LOGO_DATA_URL.test(value);
}

export class LogoError extends Error {}

/**
 * Llegeix una imatge triada pel docent i la torna reduïda. PNG si és prou
 * petita (conserva la transparència); si no, JPEG sobre fons blanc.
 */
export async function prepareSchoolLogo(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new LogoError('El fitxer no és una imatge (tria un PNG, JPG o SVG).');
  if (file.size > 10 * 1024 * 1024) throw new LogoError('La imatge és massa gran (més de 10 MB).');
  // Es llegeix com a «data:» i no amb URL.createObjectURL: la política de seguretat
  // del web (img-src) no permet imatges «blob:», i el logotip no es podia llegir.
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new LogoError('No s\'ha pogut llegir el fitxer.'));
    reader.readAsDataURL(file);
  });
  {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new LogoError('No s\'ha pogut llegir la imatge.'));
      el.src = url;
    });
    // Un SVG sense mida pròpia es dibuixa a l'amplada màxima
    const natW = img.naturalWidth || LOGO_MAX_WIDTH;
    const natH = img.naturalHeight || Math.round(LOGO_MAX_WIDTH / 2.5);
    const { width, height } = fitWithin(natW, natH);
    if (!width || !height) throw new LogoError('La imatge no té mida.');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new LogoError('Aquest navegador no pot preparar la imatge.');
    ctx.drawImage(img, 0, 0, width, height);
    let data = canvas.toDataURL('image/png');
    if (data.length > LOGO_MAX_CHARS) {
      const flat = document.createElement('canvas');
      flat.width = width;
      flat.height = height;
      const fctx = flat.getContext('2d')!;
      fctx.fillStyle = '#ffffff';
      fctx.fillRect(0, 0, width, height);
      fctx.drawImage(canvas, 0, 0);
      for (const q of [0.9, 0.8, 0.65, 0.5]) {
        data = flat.toDataURL('image/jpeg', q);
        if (data.length <= LOGO_MAX_CHARS) break;
      }
    }
    if (data.length > LOGO_MAX_CHARS) throw new LogoError('La imatge és massa detallada fins i tot reduïda: prova\'n una de més senzilla.');
    return data;
  }
}
