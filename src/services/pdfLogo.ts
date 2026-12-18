/**
 * The logo printed at the top of quotation PDFs: the signed-in company's own logo
 * when it has one, otherwise The Cubik Spaces gold cube mark.
 */
import type { jsPDF } from 'jspdf';
import { LOGO_MARK_PNG, LOGO_MARK_RATIO } from '../assets/brand/logoMarkData';
import { BRAND } from '../features/brand';

/** Draws the logo h mm tall at (x, y) and returns its width in mm (at most 3 × h). */
export function addBrandLogo(doc: jsPDF, x: number, y: number, h: number): number {
  const logo = BRAND.logo;
  if (logo && /^data:image\/(png|jpe?g)/.test(logo)) {
    try {
      const p = doc.getImageProperties(logo);
      const ratio = p.width && p.height ? p.width / p.height : 1;
      let w = h * ratio;
      let hh = h;
      if (w > h * 3) {
        w = h * 3;
        hh = w / ratio;
      }
      doc.addImage(logo, /^data:image\/png/.test(logo) ? 'PNG' : 'JPEG', x, y + (h - hh) / 2, w, hh);
      return w;
    } catch {
      /* fall back to the cube mark */
    }
  }
  if (!BRAND.isOwner) return 0;
  doc.addImage(LOGO_MARK_PNG, 'PNG', x, y, h * LOGO_MARK_RATIO, h);
  return h * LOGO_MARK_RATIO;
}
