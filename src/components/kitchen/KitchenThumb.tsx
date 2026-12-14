/**
 * A small front view of the main wall of a kitchen type design, drawn from
 * its boxes. Used as the card picture for a design that has not been opened
 * in the 3D designer yet (so it has no snapshot).
 */
import { useMemo } from 'react';
import type { KitchenConfig } from '../../types/kitchen';
import type { Material } from '../../types';
import { computeKitchenLayout } from '../../features/kitchen/layout';

export function KitchenThumb({ cfg, materials }: { cfg: KitchenConfig; materials: Material[] }) {
  const layout = useMemo(() => computeKitchenLayout(cfg), [cfg]);
  const color = (id?: string, fallback = '#e9e2d6') => materials.find((m) => m.id === id)?.color ?? fallback;
  const len = cfg.walls[0] ?? 96;
  const top = Math.max(cfg.ceiling || 108, ...layout.boxes.map((b) => b.bottom + b.height));
  const pad = 6;
  const W = len + pad * 2;
  const H = top + pad * 2;
  const tierColor = { base: color(cfg.baseMaterialId), wall: color(cfg.wallMaterialId), loft: color(cfg.loftMaterialId) };
  const counterTop = cfg.base.legs + cfg.base.height + cfg.base.counter;
  const boxes = layout.boxes.filter((b) => b.cab.wall === 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
      <rect x={0} y={0} width={W} height={H} fill="#f3eee6" />
      <line x1={0} x2={W} y1={H - pad} y2={H - pad} stroke="#bdb3a3" strokeWidth={1} />
      {cfg.base.counter > 0 && boxes.some((b) => b.cab.tier === 'base') && (
        <rect x={pad} y={H - pad - counterTop} width={len} height={cfg.base.counter} fill="#5a524a" />
      )}
      {boxes.map((b) => {
        const x = pad + b.offset;
        const y = H - pad - b.bottom - b.height;
        const fill = b.cab.materialId ? color(b.cab.materialId) : tierColor[b.cab.tier];
        const open = b.cab.type === 'open';
        return (
          <g key={b.cab.id}>
            <rect x={x + 0.4} y={y + 0.4} width={b.width - 0.8} height={b.height - 0.8} rx={0.6} fill={open ? '#d9cfc0' : fill} stroke="#3a342e" strokeOpacity={0.35} strokeWidth={0.6} />
            {b.drawerFronts.map((d) => (
              <rect key={d.id} x={x + 1.2} y={y + b.height - d.y - d.h + 0.4} width={b.width - 2.4} height={d.h - 0.8} fill="none" stroke="#3a342e" strokeOpacity={0.3} strokeWidth={0.5} />
            ))}
            {b.door && b.door.count > 1 && (
              <line x1={x + (b.door.x0 + b.door.x1) / 2} x2={x + (b.door.x0 + b.door.x1) / 2} y1={y + b.height - b.door.y - b.door.h + 1} y2={y + b.height - b.door.y - 1} stroke="#3a342e" strokeOpacity={0.3} strokeWidth={0.5} />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** A small front view of a wardrobe: bays with doors, drawers and the loft. */
export function WardrobeThumb({ cfg, materials }: { cfg: import('../../types').WardrobeConfig; materials: Material[] }) {
  const fill = materials.find((m) => m.id === cfg.externalMaterialId)?.color ?? '#e9e2d6';
  const pad = 120;
  const W = cfg.width + pad * 2;
  const H = cfg.height + pad * 2;
  const body = cfg.height - (cfg.loftHeight || 0);
  const total = cfg.sections.reduce((a, s) => a + s.width, 0) || cfg.width;
  const k = cfg.width / total;
  let x = pad;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
      <rect x={0} y={0} width={W} height={H} fill="#f3eee6" />
      <line x1={0} x2={W} y1={H - pad} y2={H - pad} stroke="#bdb3a3" strokeWidth={8} />
      {cfg.loftHeight > 0 && (
        <rect x={pad + 6} y={pad + 6} width={cfg.width - 12} height={cfg.loftHeight - 12} rx={8} fill={fill} stroke="#3a342e" strokeOpacity={0.35} strokeWidth={6} />
      )}
      {cfg.sections.map((s) => {
        const w = s.width * k;
        const x0 = x;
        x += w;
        const top = pad + (cfg.loftHeight || 0);
        const drawerH = 180;
        const dz = Math.min(s.drawers, 4) * drawerH;
        return (
          <g key={s.id}>
            <rect x={x0 + 6} y={top + 6} width={w - 12} height={body - 12} rx={8} fill={fill} stroke="#3a342e" strokeOpacity={0.35} strokeWidth={6} />
            {Array.from({ length: Math.min(s.drawers, 4) }, (_, i) => (
              <rect key={i} x={x0 + 24} y={top + body - dz + i * drawerH + 6} width={w - 48} height={drawerH - 18} fill="none" stroke="#3a342e" strokeOpacity={0.3} strokeWidth={5} />
            ))}
            <line x1={x0 + w / 2} x2={x0 + w / 2} y1={top + 24} y2={top + body - dz - 24} stroke="#3a342e" strokeOpacity={0.3} strokeWidth={5} />
          </g>
        );
      })}
    </svg>
  );
}
