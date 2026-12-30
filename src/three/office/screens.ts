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

/** The dark second monitor: who sits here and how far they are. */
export function drawSide(s: Screen, name: string, status: string, p: number) {
  const { ctx, w, h } = s;
  ctx.fillStyle = '#23252d';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.font = `700 46px ${FONT}`;
  ctx.fillText(name, 42, 92, w - 84);
  ctx.font = `600 38px ${FONT}`;
  ctx.fillStyle = tone(status);
  ctx.fillText(status, 42, 166);
  ctx.fillStyle = '#3a3d48';
  ctx.fillRect(42, 262, w - 84, 22);
  ctx.fillStyle = tone(status);
  ctx.fillRect(42, 262, (w - 84) * p, 22);
  s.texture.needsUpdate = true;
}

const tone = (status: string) => (status === 'Working' ? '#f0b04f' : status === 'Done' ? '#58c987' : '#9aa0ad');

const TILE: Record<string, string> = { lead: '#2f6fe4', followup: '#14a38b', quotation: '#e39a2d', visit: '#d6533c', closing: '#2f9e57' };

/** A simple white picture for each agent, drawn in a 100 x 100 box. */
function icon(ctx: CanvasRenderingContext2D, id: string) {
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (id === 'lead') {
    ctx.roundRect(20, 25, 60, 42, 10);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(32, 62);
    ctx.lineTo(32, 82);
    ctx.lineTo(52, 64);
    ctx.fill();
  } else if (id === 'followup') {
    ctx.arc(50, 50, 28, 0, Math.PI * 2);
    ctx.moveTo(50, 33);
    ctx.lineTo(50, 51);
    ctx.lineTo(62, 58);
    ctx.stroke();
  } else if (id === 'quotation') {
    ctx.font = `700 66px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('\u20B9', 50, 53);
  } else if (id === 'visit') {
    ctx.arc(50, 42, 23, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(50, 84);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = TILE.visit;
    ctx.beginPath();
    ctx.arc(50, 42, 9, 0, 7);
    ctx.fill();
  } else {
    ctx.moveTo(26, 52);
    ctx.lineTo(43, 69);
    ctx.lineTo(75, 33);
    ctx.stroke();
  }
}

interface Row {
  id: string;
  name: string;
  status: string;
}

function panel(s: Screen, title: string, sub: string) {
  const { ctx, w, h } = s;
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#f7f9ff');
  bg.addColorStop(1, '#e6ebfa');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#20242f';
  ctx.font = `700 84px ${FONT}`;
  ctx.fillText(title, 80, 108, w - 160);
  ctx.fillStyle = '#5b6274';
  ctx.font = `500 42px ${FONT}`;
  ctx.fillText(sub, 80, 190, w - 160);
}

/** Left wall: the five agents and what each is doing. */
export function drawTeamWall(s: Screen, company: string, rows: Row[], line: string) {
  const { ctx, w } = s;
  panel(s, 'Sales Agents', `${company}  \u00B7  ${line}`);
  const cw = (w - 160) / rows.length;
  rows.forEach((r, i) => {
    const x = 80 + i * cw;
    const size = 210;
    ctx.fillStyle = TILE[r.id];
    ctx.beginPath();
    ctx.roundRect(x, 268, size, size, 38);
    ctx.fill();
    ctx.save();
    ctx.translate(x, 268);
    ctx.scale(size / 100, size / 100);
    icon(ctx, r.id);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#20242f';
    ctx.font = `700 40px ${FONT}`;
    ctx.fillText(r.name.replace(' Agent', ''), x, 536, cw - 20);
    ctx.fillStyle = r.status === 'Idle' ? '#6b7180' : r.status === 'Working' ? '#b36b00' : '#1f8a4c';
    ctx.font = `600 40px ${FONT}`;
    ctx.fillText(r.status, x, 594, cw - 20);
    ctx.fillStyle = '#d3d9ea';
    ctx.fillRect(x, 636, size, 14);
    ctx.fillStyle = TILE[r.id];
    ctx.fillRect(x, 636, r.status === 'Done' ? size : r.status === 'Working' ? size / 2 : 0, 14);
  });
  s.texture.needsUpdate = true;
}

/** Right wall: the draft being written now, and the list of what is ready. */
export function drawDraftWall(s: Screen, company: string, c: ScreenContent | undefined, p: number, rows: Row[]) {
  const { ctx, w, h } = s;
  const all = rows.every((r) => r.status === 'Done');
  panel(s, c?.title ?? (all ? 'Drafts ready' : 'Drafts'), c ? 'Draft, not sent' : all ? 'Check, edit and copy them below' : 'Enter the customer details to start');
  const split = w - 640;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(80, 244, split - 130, h - 304, 28);
  ctx.fill();
  if (c?.kind === 'calendar' && c.date) {
    ctx.fillStyle = '#20242f';
    ctx.font = `700 92px ${FONT}`;
    ctx.fillText(c.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' }), 130, 400);
    ctx.fillStyle = '#5b6274';
    ctx.font = `500 54px ${FONT}`;
    ctx.fillText(c.date.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric' }), 130, 500);
  } else if (c) {
    ctx.fillStyle = '#20242f';
    ctx.font = `500 37px ${FONT}`;
    const lines = wrap(ctx, c.text, split - 230).filter((l, i, a) => l || a[i - 1]);
    let left = Math.floor(lines.join('').length * p);
    const shown: string[] = [];
    for (const l of lines) {
      if (left <= 0 && shown.length) break;
      shown.push(l.slice(0, Math.max(0, left)));
      left -= l.length;
    }
    shown.slice(-8).forEach((l, i) => ctx.fillText(l, 130, 292 + i * 47));
  } else {
    ctx.fillStyle = '#b08d57';
    ctx.textAlign = 'center';
    ctx.font = `600 104px "Cormorant Garamond", Georgia, serif`;
    ctx.fillText(company, 80 + (split - 130) / 2, 244 + (h - 304) / 2, split - 230);
    ctx.textAlign = 'left';
  }
  const ready: [string, string][] = [['lead', 'First message'], ['followup', 'Follow-up'], ['quotation', 'Quotation note'], ['visit', 'Visit invitation'], ['closing', 'Next step date']];
  ready.forEach(([id, label], i) => {
    const y = 286 + i * 82;
    const done = rows.find((r) => r.id === id)?.status === 'Done';
    ctx.fillStyle = done ? '#2f9e57' : '#cfd6e8';
    ctx.beginPath();
    ctx.arc(split + 30, y, 27, 0, 7);
    ctx.fill();
    if (done) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(split + 18, y + 1);
      ctx.lineTo(split + 27, y + 10);
      ctx.lineTo(split + 43, y - 10);
      ctx.stroke();
    }
    ctx.fillStyle = done ? '#20242f' : '#5b6274';
    ctx.font = `600 46px ${FONT}`;
    ctx.fillText(label, split + 82, y, 480);
  });
  s.texture.needsUpdate = true;
}

/** Two abstract pictures for the walls. */
export function wallArt(kind: 1 | 2) {
  const s = makeScreen(460, 610);
  const { ctx, w, h } = s;
  ctx.fillStyle = kind === 1 ? '#f3ece1' : '#e8a93a';
  ctx.fillRect(0, 0, w, h);
  if (kind === 1) {
    for (const [c, x, y, r] of [['#d9653b', 300, 210, 150], ['#23242a', 150, 380, 130], ['#e8a93a', 330, 470, 95]] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#f6f1e8';
    ctx.beginPath();
    ctx.ellipse(w * 0.55, h * 0.55, 185, 240, 0.3, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#23242a';
    ctx.lineWidth = 9;
    for (let r = 20; r < 175; r += 21) {
      ctx.beginPath();
      ctx.ellipse(w * 0.55, h * 0.55, r, r * 1.3, 0.3, 0, 7);
      ctx.stroke();
    }
  }
  s.texture.needsUpdate = true;
  return s.texture;
}
