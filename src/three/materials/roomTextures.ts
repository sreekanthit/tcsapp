/**
 * Canvas textures for the room around a kitchen: floor tiles, wall tiles
 * (backsplash) and painted walls. Drawn once and cached, no downloads.
 */
import * as THREE from 'three';

const cache = new Map<string, THREE.CanvasTexture>();

function make(key: string, size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  cache.set(key, tex);
  return tex;
}

function noise(ctx: CanvasRenderingContext2D, s: number, amount: number, seed = 7) {
  let h = seed;
  const rand = () => {
    h = (h * 16807) % 2147483647;
    return h / 2147483647;
  };
  const img = ctx.getImageData(0, 0, s, s);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

/** 2 ft × 2 ft vitrified floor tiles (one texture repeat = 2 × 2 tiles = 4 ft). */
export function floorTileTexture(): THREE.CanvasTexture {
  return make('floor', 512, (ctx, s) => {
    ctx.fillStyle = '#e6ddd0';
    ctx.fillRect(0, 0, s, s);
    noise(ctx, s, 10, 11);
    // soft marble clouds
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(${i % 2 ? '255,255,255' : '180,165,145'},0.05)`;
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 20 + Math.random() * 70, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(120,105,90,0.55)';
    ctx.lineWidth = 2;
    for (let k = 0; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(0, (k * s) / 2);
      ctx.lineTo(s, (k * s) / 2);
      ctx.moveTo((k * s) / 2, 0);
      ctx.lineTo((k * s) / 2, s);
      ctx.stroke();
    }
  });
}

/** Glossy subway tiles for the wall between the counter and the overhead units. */
export function subwayTileTexture(): THREE.CanvasTexture {
  return make('subway', 512, (ctx, s) => {
    ctx.fillStyle = '#d9d4cb';
    ctx.fillRect(0, 0, s, s);
    const rows = 8;
    const th = s / rows;
    const tw = th * 2;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? tw / 2 : 0;
      for (let x = -tw; x < s + tw; x += tw) {
        const g = ctx.createLinearGradient(0, r * th, 0, r * th + th);
        g.addColorStop(0, '#fbf9f5');
        g.addColorStop(1, '#ece7df');
        ctx.fillStyle = g;
        ctx.fillRect(x + off + 2, r * th + 2, tw - 4, th - 4);
      }
    }
  });
}

/** Painted wall with a very light texture. */
export function wallPaintTexture(): THREE.CanvasTexture {
  return make('paint', 256, (ctx, s) => {
    ctx.fillStyle = '#f1ebe1';
    ctx.fillRect(0, 0, s, s);
    noise(ctx, s, 7, 3);
  });
}

/** Warm oak floor planks (one texture repeat = 4 ft × 4 ft, 8" planks). */
export function woodFloorTexture(): THREE.CanvasTexture {
  return make('wood-floor', 512, (ctx, s) => {
    const rows = 6; // 8" planks across 4 ft
    const ph = s / rows;
    let h = 11;
    const rand = () => {
      h = (h * 16807) % 2147483647;
      return h / 2147483647;
    };
    for (let r = 0; r < rows; r++) {
      // Each row has planks of random length with staggered joints.
      let x = -rand() * s * 0.5;
      while (x < s) {
        const len = s * (0.45 + rand() * 0.5);
        const tone = 168 + Math.round(rand() * 26);
        ctx.fillStyle = `rgb(${tone + 22}, ${tone - 8}, ${tone - 52})`;
        ctx.fillRect(x, r * ph, len, ph);
        // grain
        ctx.strokeStyle = `rgba(90, 55, 25, ${0.06 + rand() * 0.06})`;
        ctx.lineWidth = 1;
        for (let k = 0; k < 7; k++) {
          const y = r * ph + 4 + rand() * (ph - 8);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.bezierCurveTo(x + len * 0.3, y + (rand() - 0.5) * 6, x + len * 0.7, y + (rand() - 0.5) * 6, x + len, y);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(60, 38, 20, 0.35)';
        ctx.fillRect(x, r * ph, 1.5, ph);
        x += len;
      }
      ctx.fillStyle = 'rgba(60, 38, 20, 0.4)';
      ctx.fillRect(0, r * ph, s, 1.5);
    }
    noise(ctx, s, 10, 5);
  });
}
