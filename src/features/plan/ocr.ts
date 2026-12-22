/**
 * READING THE WORDS ON A SCANNED FLOOR PLAN, FOR FREE.
 *
 * A plan saved as a picture (or a PDF made from lines, with no text inside) has its room names
 * and sizes only as drawn shapes. This reads them with Tesseract, a free text reader that runs
 * inside the app (its files are served from /ocr by our own server): no AI key, nothing is sent
 * anywhere. The result is the same list of words with their places that a text PDF gives, so
 * the usual plan reader (detectPlan) can use it.
 */
import type { PlanLabel } from '../../services/api';
import { parseRoomSize } from './detect';

type Line = { text: string; x0: number; y0: number; x1: number; y1: number };

const clean = (s: string) =>
  s
    .replace(/[—–]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”″]/g, '"')
    .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9'"]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Room words that a plan often splits over two lines ("BED" over "ROOM-1", "SIT" over "OUT"). */
const FIRST = /^(bed|master|m\.?|kids?|guest|sit|dining|drawing|living|family|pooja|puja|store|dress(ing)?|utility|wash)$/i;
const SECOND = /^(room|bed|out|area|hall|room\s*-?\s*\d|\w*room-?\d?|toilet)/i;

/** Joins two-line room names, so "BED" + "ROOM-1" reads "BED ROOM-1". */
function joinStacked(lines: Line[]): Line[] {
  const used = new Set<number>();
  const out: Line[] = [];
  lines.forEach((a, i) => {
    if (used.has(i)) return;
    if (FIRST.test(a.text)) {
      const h = a.y1 - a.y0;
      const cx = (a.x0 + a.x1) / 2;
      const j = lines.findIndex((b, k) => k !== i && !used.has(k) && SECOND.test(b.text) && b.y0 > a.y0 && b.y0 - a.y1 < h * 1.6 && Math.abs((b.x0 + b.x1) / 2 - cx) < Math.max(h * 3, (b.x1 - b.x0) * 0.6));
      if (j >= 0) {
        const b = lines[j];
        used.add(j);
        out.push({ text: `${a.text} ${b.text}`, x0: Math.min(a.x0, b.x0), y0: a.y0, x1: Math.max(a.x1, b.x1), y1: b.y1 });
        return;
      }
    }
    out.push(a);
  });
  return out;
}

/** Fixes room sizes that the reader cut short ("3050x366" for 3050x3660). */
function fixSize(text: string): string {
  // 5'0" read as 50": put the lost foot mark back when the other side is in feet.
  text = text.replace(/(^|[^\d'])(\d{1,2})(\d|1[01])"\s*([xX×])\s*(\d{1,2})'/, "$1$2'$3\"$4$5'");
  // Letters read in place of a final 0 ("244Q", "244O") and a stray digit after a 4-digit size ("24403").
  const t = text.replace(/\b(\d{3,4})\s*([xX×*])\s*(\d{3})[QOoD]\b/, '$1$2$30').replace(/\b(\d{3,4})\s*([xX×*])\s*(\d{4})\d\b/, '$1$2$3');
  // Millimetre room sizes are 4 digits and end in 0. A 3-digit one lost a digit: at the end
  // ("366" of 3660) or, when it already ends in 0 and would be too long with one more, at the front
  // ("530" of 1530).
  const four = (n: string) => (n.endsWith('0') && Number(n) * 10 > 4500 ? `1${n}` : `${n}0`);
  return t.replace(/\b(\d{3,4})\s*[xX×*]\s*(\d{3,4})\b/, (m, a: string, b: string) => {
    if (a.length === 4 && b.length === 3) return `${a}x${four(b)}`;
    if (a.length === 3 && b.length === 4) return `${four(a)}x${b}`;
    return m;
  });
}

let workerP: Promise<import('tesseract.js').Worker> | null = null;
async function getWorker(progress?: (p: number) => void) {
  if (!workerP) {
    workerP = (async () => {
      const { createWorker } = await import('tesseract.js');
      const base = new URL('./ocr/', window.location.href).href;
      const w = await createWorker('eng', 1, {
        workerPath: `${base}worker.min.js`,
        corePath: base,
        langPath: base,
        workerBlobURL: false,
        gzip: true,
        logger: (m: { status: string; progress: number }) => {
          if (m.status === 'recognizing text') progress?.(m.progress);
        },
      });
      // Words scattered over a drawing: find text anywhere, not in paragraphs.
      await w.setParameters({ tessedit_pageseg_mode: '11' as never });
      return w;
    })().catch((e) => {
      workerP = null;
      throw e;
    });
  }
  return workerP;
}

/** Draws the plan large enough for small labels to be read. */
async function bigCanvas(src: string, w: number, h: number): Promise<{ canvas: HTMLCanvasElement; scale: number }> {
  const img = new Image();
  await new Promise<void>((ok, bad) => {
    img.onload = () => ok();
    img.onerror = () => bad(new Error('The plan picture could not be read.'));
    img.src = src;
  });
  const scale = Math.min(3, Math.max(1, 3600 / Math.max(w, h)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { canvas, scale };
}

/**
 * The words on a plan picture, in the picture's own pixels (w x h).
 * `hiRes` may be a sharper copy of the same plan (a PDF drawn larger) to read from.
 */
export async function readPlanText(image: string, w: number, h: number, progress?: (p: number) => void, hiRes?: { src: string; w: number; h: number }): Promise<PlanLabel[]> {
  const worker = await getWorker(progress);
  const source = hiRes ?? { src: image, w, h };
  const { canvas, scale } = await bigCanvas(source.src, source.w, source.h);
  const k = (w / source.w) / scale; // reading pixels → plan pixels
  const { data } = await worker.recognize(canvas);
  const lines: Line[] = (data.lines ?? [])
    .map((l) => ({ text: clean(fixSize(l.text)), x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1 }))
    .filter((l) => l.text.length >= 1 && /[A-Za-z0-9]/.test(l.text));
  const joined = joinStacked(lines);
  await rereadSizes(worker, canvas, joined).catch(() => undefined);
  return joined.map((l) => ({ text: l.text, x: l.x0 * k, y: l.y0 * k, w: (l.x1 - l.x0) * k, h: (l.y1 - l.y0) * k }));
}

const NAME = /\b(bed|room|master|kitchen|living|dining|drawing|hall|toilet|bath|puja|pooja|utility|sit\s*out|study|store|dress)/i;

/**
 * A room name whose size under it was not read (or read as nonsense) gets a second, closer look:
 * the strip under the name is read on its own, as one line of digits and foot and inch marks.
 */
async function rereadSizes(worker: import('tesseract.js').Worker, canvas: HTMLCanvasElement, lines: Line[]) {
  const names = lines.filter((l) => NAME.test(l.text) && !parseRoomSize(l.text));
  const under = (n: Line, l: Line) => {
    const h = n.y1 - n.y0;
    return l !== n && l.y0 >= n.y0 + h * 0.5 && l.y0 < n.y1 + h * 2 && l.x1 > n.x0 - h * 2 && l.x0 < n.x1 + h * 2;
  };
  const todo = names.filter((n) => !lines.some((l) => under(n, l) && parseRoomSize(l.text)));
  if (!todo.length) return;
  await worker.setParameters({ tessedit_pageseg_mode: '7' as never, tessedit_char_whitelist: `0123456789'"xX ` });
  try {
    for (const n of todo.slice(0, 20)) {
      const h = n.y1 - n.y0;
      const old = lines.find((l) => under(n, l) && /\d/.test(l.text));
      const x0 = Math.max(0, Math.min(n.x0, old?.x0 ?? n.x0) - h * 1.5);
      const x1 = Math.min(canvas.width, Math.max(n.x1, old?.x1 ?? n.x1) + h * 1.5);
      const y0 = Math.max(0, n.y1);
      const y1 = Math.min(canvas.height, old ? Math.max(old.y1 + h * 0.3, n.y1 + h * 1.4) : n.y1 + h * 1.8);
      if (x1 - x0 < 8 || y1 - y0 < 8) continue;
      const crop = document.createElement('canvas');
      crop.width = Math.round((x1 - x0) * 2);
      crop.height = Math.round((y1 - y0) * 2);
      const ctx = crop.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, crop.width, crop.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, x0, y0, x1 - x0, y1 - y0, 0, 0, crop.width, crop.height);
      const { data } = await worker.recognize(crop);
      const text = clean(fixSize((data.text ?? '').replace(/\s+/g, ' ')));
      if (!parseRoomSize(text)) continue;
      if (old) old.text = text;
      else lines.push({ text, x0, y0, x1, y1 });
    }
  } finally {
    await worker.setParameters({ tessedit_pageseg_mode: '11' as never, tessedit_char_whitelist: '' });
  }
}

/** Page 1 of a PDF drawn large (for reading small labels), as a picture. */
export async function renderPdfLarge(file: File, maxSide = 4200): Promise<{ src: string; w: number; h: number }> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const page = await doc.getPage(1);
  const vp1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: maxSide / Math.max(vp1.width, vp1.height) });
  const c = document.createElement('canvas');
  c.width = Math.round(vp.width);
  c.height = Math.round(vp.height);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return { src: c.toDataURL('image/png'), w: c.width, h: c.height };
}
