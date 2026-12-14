/**
 * Texture images for laminates.
 *
 * Until real scanned laminate photos are uploaded, every material gets a
 * texture drawn on a <canvas> (wood grain, linen weave, stone, fluted panels,
 * brushed metal …). The same image is used:
 *   - as the swatch in the Material Catalogue, and
 *   - as the colour map on the 3D model.
 *
 * Uploaded images (material.textureUrl) always take priority.
 * Results are cached so switching materials is instant.
 */
import * as THREE from 'three';
import type { Material } from '../../types';

const SIZE = 512;
const canvasCache = new Map<string, string>();
const textureCache = new Map<string, THREE.Texture>();

/** Simple seeded random so the same material always gets the same pattern. */
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string) {
  const v = parseInt(hex.replace('#', ''), 16);
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
}

function rgba(hex: string, a: number) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Draws the procedural pattern for a material and returns a data-URL (PNG). */
export function proceduralTextureUrl(m: Material): string {
  const key = `${m.id}|${m.color}|${m.accent}|${m.pattern}`;
  const cached = canvasCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const ctx = c.getContext('2d')!;
  const rand = rng(m.id);
  const accent = m.accent ?? m.color;
  ctx.fillStyle = m.color;
  ctx.fillRect(0, 0, SIZE, SIZE);

  switch (m.pattern) {
    case 'wood': {
      // Long vertical grain lines with gentle waves, plus a few knots.
      for (let i = 0; i < 140; i++) {
        const x = rand() * SIZE;
        const w = 0.5 + rand() * 2.5;
        ctx.strokeStyle = rgba(accent, 0.12 + rand() * 0.35);
        ctx.lineWidth = w;
        ctx.beginPath();
        const amp = 2 + rand() * 6;
        const freq = 0.004 + rand() * 0.01;
        const phase = rand() * 10;
        for (let y = 0; y <= SIZE; y += 8) {
          const xx = x + Math.sin(y * freq + phase) * amp;
          if (y === 0) ctx.moveTo(xx, y);
          else ctx.lineTo(xx, y);
        }
        ctx.stroke();
      }
      for (let k = 0; k < 2; k++) {
        const kx = rand() * SIZE;
        const ky = rand() * SIZE;
        for (let r = 4; r < 22; r += 3) {
          ctx.strokeStyle = rgba(accent, 0.25);
          ctx.beginPath();
          ctx.ellipse(kx, ky, r * 0.6, r * 1.8, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      break;
    }
    case 'linen': {
      for (let i = 0; i < SIZE; i += 3) {
        ctx.fillStyle = rgba(accent, 0.08 + rand() * 0.18);
        ctx.fillRect(i, 0, 1, SIZE);
        ctx.fillStyle = rgba(accent, 0.08 + rand() * 0.18);
        ctx.fillRect(0, i, SIZE, 1);
      }
      break;
    }
    case 'stone': {
      // Cloudy base + veins (works for concrete and marble).
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = rgba(rand() > 0.5 ? accent : '#ffffff', 0.04 + rand() * 0.06);
        const r = 6 + rand() * 40;
        ctx.beginPath();
        ctx.arc(rand() * SIZE, rand() * SIZE, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let v = 0; v < 5; v++) {
        ctx.strokeStyle = rgba(accent, 0.25 + rand() * 0.3);
        ctx.lineWidth = 0.6 + rand() * 1.6;
        ctx.beginPath();
        let x = rand() * SIZE;
        let y = 0;
        ctx.moveTo(x, y);
        while (y < SIZE) {
          x += (rand() - 0.5) * 40;
          y += 10 + rand() * 30;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    }
    case 'fluted': {
      // Vertical flutes: light/dark gradient per flute.
      const flute = 22;
      for (let x = 0; x < SIZE; x += flute) {
        const g = ctx.createLinearGradient(x, 0, x + flute, 0);
        g.addColorStop(0, 'rgba(0,0,0,0.28)');
        g.addColorStop(0.35, 'rgba(255,255,255,0.12)');
        g.addColorStop(0.7, 'rgba(255,255,255,0.02)');
        g.addColorStop(1, 'rgba(0,0,0,0.3)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, flute, SIZE);
      }
      for (let i = 0; i < 60; i++) {
        ctx.strokeStyle = rgba(accent, 0.15);
        const x = rand() * SIZE;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (rand() - 0.5) * 6, SIZE);
        ctx.stroke();
      }
      break;
    }
    case 'metal': {
      for (let y = 0; y < SIZE; y++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
        ctx.fillRect(0, y, SIZE, 1);
      }
      break;
    }
    case 'terrazzo': {
      // Stone chips of a few tones scattered on a light base.
      const tones = [accent, '#ffffff', '#8c8279', '#d9a58b', '#9fb3a6'];
      for (let i = 0; i < 520; i++) {
        ctx.fillStyle = rgba(tones[Math.floor(rand() * tones.length)], 0.55 + rand() * 0.4);
        const x = rand() * SIZE;
        const y = rand() * SIZE;
        const r = 1.5 + rand() * (rand() > 0.9 ? 14 : 6);
        ctx.beginPath();
        const sides = 5 + Math.floor(rand() * 4);
        for (let k = 0; k < sides; k++) {
          const a = (k / sides) * Math.PI * 2;
          const rr = r * (0.6 + rand() * 0.5);
          if (k === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
          else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'geometric': {
      // Hexagon tiles with thin lines.
      const r = 32;
      const h = Math.sqrt(3) * r;
      ctx.lineWidth = 2;
      for (let row = -1; row < SIZE / h + 2; row++) {
        for (let col = -1; col < SIZE / (r * 1.5) + 2; col++) {
          const cx = col * r * 1.5;
          const cy = row * h + (col % 2 ? h / 2 : 0);
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI / 3) * k;
            const px = cx + Math.cos(a) * r;
            const py = cy + Math.sin(a) * r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          if ((row + col) % 3 === 0) {
            ctx.fillStyle = rgba(accent, 0.22);
            ctx.fill();
          }
          ctx.strokeStyle = rgba(accent, 0.7);
          ctx.stroke();
        }
      }
      break;
    }
    case 'floral': {
      // Soft leaves on curved stems.
      for (let i = 0; i < 26; i++) {
        const x = rand() * SIZE;
        const y = rand() * SIZE;
        const len = 40 + rand() * 70;
        const ang = rand() * Math.PI * 2;
        ctx.strokeStyle = rgba(accent, 0.6);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(ang + 0.4) * len * 0.5, y + Math.sin(ang + 0.4) * len * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        ctx.stroke();
        for (let l = 0; l < 5; l++) {
          const t = (l + 1) / 6;
          const lx = x + Math.cos(ang) * len * t;
          const ly = y + Math.sin(ang) * len * t;
          ctx.fillStyle = rgba(accent, 0.35 + rand() * 0.3);
          ctx.beginPath();
          ctx.ellipse(lx, ly, 10 + rand() * 6, 4 + rand() * 2, ang + (l % 2 ? 0.9 : -0.9), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'marble': {
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = rgba(rand() > 0.6 ? accent : '#ffffff', 0.03 + rand() * 0.04);
        ctx.beginPath();
        ctx.arc(rand() * SIZE, rand() * SIZE, 10 + rand() * 50, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let v = 0; v < 9; v++) {
        ctx.strokeStyle = rgba(accent, 0.35 + rand() * 0.45);
        ctx.lineWidth = 0.5 + rand() * (v < 2 ? 3 : 1.2);
        ctx.beginPath();
        let x = rand() * SIZE;
        let y = -10;
        ctx.moveTo(x, y);
        while (y < SIZE + 10) {
          const nx = x + (rand() - 0.4) * 60;
          const ny = y + 20 + rand() * 40;
          ctx.quadraticCurveTo(x + (rand() - 0.5) * 40, (y + ny) / 2, nx, ny);
          x = nx;
          y = ny;
        }
        ctx.stroke();
      }
      break;
    }
    case 'cane': {
      // Woven rattan: octagon grid of strands.
      const step = 24;
      ctx.lineWidth = 4;
      for (let k = -SIZE; k < SIZE * 2; k += step) {
        ctx.strokeStyle = rgba(accent, 0.55);
        ctx.beginPath();
        ctx.moveTo(k, 0);
        ctx.lineTo(k + SIZE, SIZE);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(k + SIZE, 0);
        ctx.lineTo(k, SIZE);
        ctx.stroke();
      }
      ctx.lineWidth = 3;
      for (let k = 0; k < SIZE; k += step) {
        ctx.strokeStyle = rgba(accent, 0.4);
        ctx.beginPath();
        ctx.moveTo(k, 0);
        ctx.lineTo(k, SIZE);
        ctx.moveTo(0, k);
        ctx.lineTo(SIZE, k);
        ctx.stroke();
      }
      for (let x = 0; x < SIZE; x += step) {
        for (let y = 0; y < SIZE; y += step) {
          ctx.fillStyle = 'rgba(40,25,10,0.35)';
          ctx.beginPath();
          ctx.arc(x + step / 2, y + step / 2, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'concrete': {
      const img = ctx.getImageData(0, 0, SIZE, SIZE);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (rand() - 0.5) * 26;
        img.data[i] += n;
        img.data[i + 1] += n;
        img.data[i + 2] += n;
      }
      ctx.putImageData(img, 0, 0);
      for (let i = 0; i < 300; i++) {
        ctx.fillStyle = rgba(rand() > 0.5 ? accent : '#ffffff', 0.05 + rand() * 0.07);
        ctx.beginPath();
        ctx.arc(rand() * SIZE, rand() * SIZE, 4 + rand() * 40, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = 'rgba(30,30,30,0.25)';
        ctx.beginPath();
        ctx.arc(rand() * SIZE, rand() * SIZE, 0.8 + rand() * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'stripes': {
      const w = 32;
      for (let x = 0; x < SIZE; x += w * 2) {
        ctx.fillStyle = rgba(accent, 0.85);
        ctx.fillRect(x, 0, w, SIZE);
      }
      break;
    }
    case 'leather': {
      for (let i = 0; i < 2200; i++) {
        ctx.strokeStyle = rand() > 0.5 ? rgba(accent, 0.18) : 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 0.8;
        const x = rand() * SIZE;
        const y = rand() * SIZE;
        ctx.beginPath();
        ctx.arc(x, y, 2 + rand() * 5, rand() * 6, rand() * 6 + 1.5);
        ctx.stroke();
      }
      break;
    }
    case 'plain':
    default: {
      // Very fine noise so plain laminates don't look like flat plastic.
      const img = ctx.getImageData(0, 0, SIZE, SIZE);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (rand() - 0.5) * 6;
        img.data[i] += n;
        img.data[i + 1] += n;
        img.data[i + 2] += n;
      }
      ctx.putImageData(img, 0, 0);
    }
  }

  const url = c.toDataURL('image/png');
  canvasCache.set(key, url);
  return url;
}

/** URL of the image shown as a material's swatch / texture. */
export function textureUrlFor(m: Material): string {
  return m.textureUrl || proceduralTextureUrl(m);
}

/**
 * Returns a THREE texture for a material (cached).
 * Textures repeat every 600 mm (see geometry UVs), so a wood grain looks the
 * same scale on a small drawer front and on a tall door.
 */
export function getTexture(m: Material, onLoad?: () => void): THREE.Texture {
  const url = textureUrlFor(m);
  const hit = textureCache.get(url);
  if (hit) return hit;
  const tex = new THREE.TextureLoader().load(url, () => onLoad?.());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  textureCache.set(url, tex);
  return tex;
}
