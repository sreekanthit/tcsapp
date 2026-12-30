/** Pictures drawn on the office computers, mobiles and the wall TV while the agents work. */
import * as THREE from 'three';

export type ScreenKind = 'message' | 'details' | 'calendar';
export interface ScreenContent {
  kind: ScreenKind;
  title: string;
  text: string;
  /** Day to mark on the calendar. */
  date?: Date;
}

const FONT = '"Inter", "Segoe UI", system-ui, sans-serif';

export function makeScreen(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { ctx: canvas.getContext('2d')!, texture, w, h };
}
export type Screen = ReturnType<typeof makeScreen>;

/** Splits the text into lines that fit, keeping its own line breaks. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

export function drawIdle(s: Screen, name: string, done: boolean) {
  const { ctx, w, h } = s;
  ctx.fillStyle = '#1d1c1a';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const size = Math.min(w / 11, h / 7);
  if (done) {
    ctx.strokeStyle = '#7fc796';
    ctx.lineWidth = size * 0.28;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w / 2 - size, h / 2);
    ctx.lineTo(w / 2 - size * 0.25, h / 2 + size * 0.75);
    ctx.lineTo(w / 2 + size * 1.1, h / 2 - size * 0.8);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#c6a77b';
    ctx.font = `600 ${size * 0.8}px "Cormorant Garamond", Georgia, serif`;
    wrap(ctx, name, w * 0.8).forEach((l, i, a) => ctx.fillText(l, w / 2, h / 2 + (i - (a.length - 1) / 2) * size));
  }
  s.texture.needsUpdate = true;
}

/** @param p how much is written, 0 to 1 */
export function drawWork(s: Screen, c: ScreenContent, p: number) {
  const { ctx, w, h } = s;
  const phone = h > w;
  const u = phone ? w / 15 : w / 26;
  ctx.fillStyle = '#fbf9f5';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#2b2a28';
  ctx.fillRect(0, 0, w, u * 2.8);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.font = `600 ${u * 1.15}px ${FONT}`;
  ctx.fillText(c.title, u, u * 1.45, w - u * 2);
  const top = u * 4;
  if (c.kind === 'calendar' && c.date) {
    const d = c.date;
    ctx.fillStyle = '#1d1c1a';
    ctx.font = `600 ${u * 1.2}px ${FONT}`;
    ctx.fillText(d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }), u, top + u * 0.4);
    const first = new Date(d.getFullYear(), d.getMonth(), 1).getDay();
    const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const cw = (w - u * 2) / 7;
    const ch = (h - top - u * 2.4) / 6;
    ctx.textAlign = 'center';
    ctx.font = `500 ${u}px ${FONT}`;
    for (let n = 1; n <= days; n++) {
      const i = first + n - 1;
      const x = u + (i % 7) * cw;
      const y = top + u * 1.8 + Math.floor(i / 7) * ch;
      const on = n === d.getDate() && p > 0.45;
      ctx.fillStyle = on ? '#b08d57' : i % 7 === 0 ? '#eee7da' : '#fff';
      ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
      ctx.fillStyle = on ? '#fff' : '#3a3733';
      ctx.fillText(String(n), x + cw / 2, y + ch / 2);
    }
  } else {
    ctx.font = `500 ${u * (phone ? 0.95 : 1)}px ${FONT}`;
    const lines = wrap(ctx, c.text, w - u * (phone ? 3 : 4));
    const lh = u * 1.5;
    const room = Math.floor((h - top - u * 1.5) / lh);
    let left = Math.floor(lines.join('').length * p);
    const shown: string[] = [];
    for (const l of lines) {
      if (left <= 0 && shown.length) break;
      shown.push(l.slice(0, Math.max(0, left)));
      left -= l.length;
    }
    const view = shown.slice(-room);
    ctx.fillStyle = c.kind === 'message' ? '#e2f3dc' : '#fff';
    ctx.beginPath();
    ctx.roundRect(u, top - u * 0.4, w - u * 2, view.length * lh + u, u * 0.6);
    ctx.fill();
    ctx.fillStyle = '#1d1c1a';
    view.forEach((l, i) => ctx.fillText(l, u * (phone ? 1.6 : 2), top + u * 0.9 + i * lh));
  }
  s.texture.needsUpdate = true;
}

export function drawTv(s: Screen, name: string, rows: { name: string; status: string }[], line: string) {
  const { ctx, w, h } = s;
  ctx.fillStyle = '#1d1c1a';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#c6a77b';
  ctx.font = `600 40px "Cormorant Garamond", Georgia, serif`;
  ctx.fillText(name, 36, 48, w - 72);
  ctx.font = `600 27px ${FONT}`;
  rows.forEach((r, i) => {
    const y = 112 + i * 47;
    ctx.fillStyle = r.status === 'Working' ? '#e3a94c' : r.status === 'Done' ? '#7fc796' : '#6f6a62';
    ctx.beginPath();
    ctx.arc(48, y, 10, 0, 7);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.fillText(r.name, 78, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cfc8bb';
    ctx.fillText(r.status, w - 36, y);
  });
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8dcc6';
  ctx.font = `500 23px ${FONT}`;
  ctx.fillText(line, 36, h - 28, w - 72);
  s.texture.needsUpdate = true;
}

/** Daylight and a city skyline for the office window. */
export function skyline() {
  const s = makeScreen(1024, 512);
  const { ctx, w, h } = s;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#a9cbe6');
  sky.addColorStop(0.7, '#e6eef1');
  sky.addColorStop(1, '#f4ead9');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [base, tone] of [[230, '#c3d0d8'], [320, '#a3b2bb']] as const) {
    for (let x = -20; x < w; ) {
      const bw = 45 + rnd() * 70;
      const top = base + rnd() * 110;
      ctx.fillStyle = tone;
      ctx.fillRect(x, top, bw, h);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (let y = top + 12; y < h; y += 20) for (let k = 8; k < bw - 10; k += 15) ctx.fillRect(x + k, y, 8, 10);
      x += bw + rnd() * 16;
    }
  }
  return s.texture;
}
