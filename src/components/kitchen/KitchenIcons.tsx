/**
 * Small line drawings used by the kitchen designer panels: module fronts,
 * kitchen shapes, door styles and handle types. Pure SVG, no images.
 */
import type { HandleType, KitchenShape, ShutterStyle } from '../../types';
import type { ModuleIcon } from '../../features/kitchen/modules';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export function ModuleGlyph({ icon, size = 34 }: { icon: ModuleIcon; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      {glyph(icon)}
    </svg>
  );
}

function glyph(icon: ModuleIcon) {
  const box = <rect x="7" y="6" width="26" height="28" rx="1.5" {...S} />;
  switch (icon) {
    case 'door':
      return (
        <g>
          {box}
          <line x1="20" y1="6" x2="20" y2="34" {...S} />
          <line x1="17" y1="17" x2="17" y2="23" {...S} />
          <line x1="23" y1="17" x2="23" y2="23" {...S} />
        </g>
      );
    case 'panel':
      return (
        <g>
          <rect x="10" y="6" width="20" height="28" rx="1" {...S} />
          <line x1="13" y1="10" x2="13" y2="30" {...S} strokeDasharray="1.5 2.5" />
          <line x1="26" y1="17" x2="26" y2="23" {...S} />
        </g>
      );
    case 'drawers':
      return (
        <g>
          {box}
          <line x1="7" y1="14" x2="33" y2="14" {...S} />
          <line x1="7" y1="24" x2="33" y2="24" {...S} />
          <line x1="16" y1="10" x2="24" y2="10" {...S} />
          <line x1="16" y1="19" x2="24" y2="19" {...S} />
          <line x1="16" y1="29" x2="24" y2="29" {...S} />
        </g>
      );
    case 'sink':
      return (
        <g>
          {box}
          <path d="M11 6 v-1 h18 v1" {...S} />
          <path d="M17 5 v-2 h6" {...S} />
          <line x1="20" y1="10" x2="20" y2="34" {...S} />
          <circle cx="20" cy="8" r="0.8" fill="currentColor" />
        </g>
      );
    case 'hob':
      return (
        <g>
          {box}
          <circle cx="14" cy="4" r="1.6" {...S} />
          <circle cx="26" cy="4" r="1.6" {...S} />
          <line x1="7" y1="13" x2="33" y2="13" {...S} />
          <line x1="7" y1="23" x2="33" y2="23" {...S} />
        </g>
      );
    case 'corner':
      return (
        <g>
          <path d="M8 8 h24 v10 h-10 v14 h-14 z" {...S} />
          <path d="M14 20 a5 5 0 1 0 0.01 0" {...S} />
        </g>
      );
    case 'bottle':
      return (
        <g>
          <rect x="13" y="6" width="14" height="28" rx="1.5" {...S} />
          <path d="M18 12 v-3 h2 v3 l1 2 v7 h-4 v-7 z" {...S} />
          <path d="M18 24 v-1 h2 v1 l1 1.5 v6 h-4 v-6 z" {...S} />
          <line x1="15" y1="22" x2="25" y2="22" {...S} />
        </g>
      );
    case 'bin':
      return (
        <g>
          {box}
          <path d="M14 15 h12 l-1.5 14 h-9 z" {...S} />
          <line x1="13" y1="15" x2="27" y2="15" {...S} />
        </g>
      );
    case 'tall':
      return (
        <g>
          <rect x="11" y="2" width="18" height="36" rx="1.5" {...S} />
          <line x1="11" y1="20" x2="29" y2="20" {...S} />
          <line x1="25" y1="9" x2="25" y2="14" {...S} />
          <line x1="25" y1="25" x2="25" y2="30" {...S} />
        </g>
      );
    case 'pantry':
      return (
        <g>
          <rect x="11" y="2" width="18" height="36" rx="1.5" {...S} />
          <line x1="14" y1="9" x2="26" y2="9" {...S} />
          <line x1="14" y1="16" x2="26" y2="16" {...S} />
          <line x1="14" y1="23" x2="26" y2="23" {...S} />
          <line x1="14" y1="30" x2="26" y2="30" {...S} />
        </g>
      );
    case 'open':
      return (
        <g>
          <path d="M7 6 h26 v28 h-26 z" {...S} strokeDasharray="0" />
          <line x1="7" y1="16" x2="33" y2="16" {...S} />
          <line x1="7" y1="25" x2="33" y2="25" {...S} />
        </g>
      );
    case 'fridge':
      return (
        <g>
          <rect x="11" y="3" width="18" height="34" rx="2.5" {...S} strokeDasharray="3 2" />
          <line x1="11" y1="15" x2="29" y2="15" {...S} strokeDasharray="3 2" />
          <line x1="25" y1="8" x2="25" y2="12" {...S} />
          <line x1="25" y1="19" x2="25" y2="25" {...S} />
        </g>
      );
    case 'dishwasher':
      return (
        <g>
          {box}
          <line x1="7" y1="12" x2="33" y2="12" {...S} />
          <circle cx="12" cy="9" r="1" fill="currentColor" />
          <circle cx="20" cy="23" r="5" {...S} strokeDasharray="2 2" />
        </g>
      );
    case 'tv':
      return (
        <g>
          <rect x="5" y="9" width="30" height="18" rx="1.5" {...S} />
          <line x1="15" y1="32" x2="25" y2="32" {...S} />
          <line x1="20" y1="27" x2="20" y2="32" {...S} />
        </g>
      );
    case 'washer':
      return (
        <g>
          {box}
          <line x1="7" y1="12" x2="33" y2="12" {...S} />
          <circle cx="20" cy="23" r="7" {...S} />
        </g>
      );
    case 'cooker':
      return (
        <g>
          {box}
          <line x1="7" y1="13" x2="33" y2="13" {...S} />
          <circle cx="12" cy="9.5" r="1" fill="currentColor" />
          <circle cx="17" cy="9.5" r="1" fill="currentColor" />
          <circle cx="23" cy="9.5" r="1" fill="currentColor" />
          <circle cx="28" cy="9.5" r="1" fill="currentColor" />
          <rect x="11" y="17" width="18" height="12" rx="1" {...S} />
          <line x1="13" y1="15.5" x2="27" y2="15.5" {...S} strokeWidth={1.2} />
        </g>
      );
    case 'dishrack':
      return (
        <g>
          {box}
          <rect x="10" y="9" width="20" height="22" {...S} strokeWidth={1.1} />
          <line x1="10" y1="24" x2="30" y2="24" {...S} />
          {[13, 16, 19, 22, 25, 28].map((x) => <line key={x} x1={x} y1="24" x2={x} y2="19" {...S} strokeWidth={1.1} />)}
        </g>
      );
    case 'space':
      return <rect x="7" y="6" width="26" height="28" rx="1.5" {...S} strokeDasharray="3 2.5" />;
    case 'glass':
      return (
        <g>
          {box}
          <rect x="10" y="9" width="20" height="22" {...S} />
          <line x1="13" y1="14" x2="17" y2="10" {...S} />
          <line x1="13" y1="19" x2="21" y2="11" {...S} />
          <line x1="10" y1="20" x2="30" y2="20" {...S} strokeWidth={1} />
        </g>
      );
    case 'liftup':
      return (
        <g>
          {box}
          <path d="M20 26 v-12 M15 19 l5 -5 l5 5" {...S} />
        </g>
      );
    case 'rolling':
      return (
        <g>
          {box}
          {[11, 15, 19, 23].map((y) => (
            <line key={y} x1="7" y1={y} x2="33" y2={y} {...S} strokeWidth={1.1} />
          ))}
        </g>
      );
    case 'chimney':
      return (
        <g>
          <path d="M16 3 h8 v14 l8 8 h-24 l8 -8 z" {...S} />
          <line x1="8" y1="25" x2="32" y2="25" {...S} />
        </g>
      );
    case 'window':
      return (
        <g>
          <rect x="7" y="6" width="26" height="28" {...S} />
          <line x1="20" y1="6" x2="20" y2="34" {...S} />
          <line x1="7" y1="20" x2="33" y2="20" {...S} />
        </g>
      );
  }
}

export function ShapeGlyph({ shape, size = 34, mirrored = false }: { shape: KitchenShape; size?: number; mirrored?: boolean }) {
  const p = { ...S, strokeWidth: 4 };
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      {shape === 'straight' && <line x1="6" y1="10" x2="34" y2="10" {...p} />}
      {shape === 'l-shape' && <path d={mirrored ? 'M6 10 h28 M34 10 v24' : 'M6 10 h28 M6 10 v24'} {...p} />}
      {shape === 'u-shape' && <path d="M6 34 v-24 h28 v24" {...p} />}
      {shape === 'parallel' && <path d="M6 10 h28 M6 30 h28" {...p} />}
    </svg>
  );
}

export function DoorStyleGlyph({ style, size = 30 }: { style: ShutterStyle; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <rect x="9" y="4" width="22" height="32" rx="1" {...S} />
      {style === 'grooved' && [13, 17, 21, 25, 29].map((y) => <line key={y} x1="9" y1={y} x2="31" y2={y} {...S} strokeWidth={1} />)}
      {style === 'framed' && <rect x="13" y="8" width="14" height="24" {...S} />}
      {style === 'glass' && (
        <g>
          <rect x="12" y="7" width="16" height="26" {...S} />
          <line x1="15" y1="13" x2="20" y2="8" {...S} strokeWidth={1} />
        </g>
      )}
    </svg>
  );
}

export function HandleGlyph({ handle, size = 30 }: { handle: HandleType | 'knob-loft'; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <rect x="9" y="6" width="22" height="30" rx="1" {...S} />
      {handle === 'profile' && <line x1="9" y1="9" x2="31" y2="9" {...S} strokeWidth={3} />}
      {handle === 'gola' && <rect x="9" y="6" width="22" height="4" fill="currentColor" opacity={0.75} />}
      {handle === 'concealed' && <rect x="24" y="15" width="3.2" height="10" rx="0.8" fill="currentColor" opacity={0.7} />}
      {handle === 'bar' && <line x1="26" y1="14" x2="26" y2="26" {...S} strokeWidth={2.4} />}
      {(handle === 'knob' || handle === 'knob-loft') && <circle cx="26" cy="20" r="2" fill="currentColor" />}
    </svg>
  );
}
