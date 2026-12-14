/** Small line drawings of each light kind, for tiles and lists. */
import type { LightKind } from '../../types';

export function LightGlyph({ kind, size = 30, glow = '#f2b84b' }: { kind: LightKind; size?: number; glow?: string }) {
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const ceiling = <path d="M3 5 H29" {...s} />;
  const beam = (x: number, y: number, w: number, h = 14) => <path d={`M${x - 2} ${y} L${x - w} ${y + h} H${x + w} L${x + 2} ${y} Z`} fill={glow} opacity={0.35} />;
  let body;
  switch (kind) {
    case 'downlight':
      body = (
        <>
          {ceiling}
          {beam(16, 7, 9)}
          <rect x="11" y="5" width="10" height="2.5" rx="1" fill="currentColor" />
        </>
      );
      break;
    case 'cob-spot':
      body = (
        <>
          {ceiling}
          {beam(16, 10, 4, 16)}
          <path d="M12.5 5 V8.5 Q12.5 10.5 16 10.5 Q19.5 10.5 19.5 8.5 V5" {...s} />
        </>
      );
      break;
    case 'panel':
      body = (
        <>
          {ceiling}
          {beam(16, 8, 12, 12)}
          <rect x="7" y="5" width="18" height="3" rx="0.6" fill="currentColor" />
        </>
      );
      break;
    case 'pendant':
      body = (
        <>
          {ceiling}
          <path d="M16 5 V13" {...s} />
          {beam(16, 19, 7, 9)}
          <path d="M10 19 Q10 13 16 13 Q22 13 22 19 Z" fill="currentColor" />
        </>
      );
      break;
    case 'track':
      body = (
        <>
          {ceiling}
          <rect x="5" y="6" width="22" height="2" rx="1" fill="currentColor" />
          {[9, 16, 23].map((x) => (
            <g key={x}>
              {beam(x, 12, 3, 12)}
              <rect x={x - 2} y="8" width="4" height="4.5" rx="1" fill="currentColor" />
            </g>
          ))}
        </>
      );
      break;
    case 'cove':
      body = (
        <>
          <path d="M3 5 H29 M3 5 V11 H9 V8 H29" {...s} />
          <path d="M9 8 Q16 2 29 6" stroke={glow} strokeWidth="2.4" fill="none" opacity={0.8} />
          <path d="M10 8 H28" stroke={glow} strokeWidth="1.2" />
        </>
      );
      break;
    case 'under-cabinet':
      body = (
        <>
          <rect x="4" y="4" width="24" height="9" rx="1" {...s} />
          <path d="M6 14 H26" stroke={glow} strokeWidth="2.2" />
          {beam(16, 14, 12, 10)}
          <path d="M3 27 H29" {...s} />
        </>
      );
      break;
    case 'wall-light':
      body = (
        <>
          <path d="M5 3 V29" {...s} />
          <path d="M16 4 L11 9 H21 Z M11 23 L16 28 L21 23 Z" fill={glow} opacity={0.4} />
          <rect x="12" y="10" width="8" height="12" rx="2" fill="currentColor" />
          <path d="M5 16 H12" {...s} />
        </>
      );
      break;
    case 'wall-washer':
      body = (
        <>
          {ceiling}
          <path d="M28 5 V29" {...s} />
          <path d="M14 9 L27 9 L27 29 Z" fill={glow} opacity={0.35} />
          <rect x="10" y="5" width="6" height="4" rx="1" fill="currentColor" />
        </>
      );
      break;
    case 'profile-strip':
    default:
      body = (
        <>
          <rect x="4" y="4" width="24" height="24" rx="1.5" {...s} />
          <path d="M4 16 H28" {...s} />
          <path d="M6 6 H26 M6 18 H26" stroke={glow} strokeWidth="2.2" />
          <path d="M8 7 L5 15 H27 L24 7 Z" fill={glow} opacity={0.25} />
        </>
      );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      {body}
    </svg>
  );
}
