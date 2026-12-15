/** Small line drawing for a quotation row, picked by the item's category. */
import type { QuoteKind } from './quoteRows';

const S = { fill: 'none', stroke: '#8a7350', strokeWidth: 1.4, strokeLinejoin: 'round' as const };

export function QuoteThumb({ kind, size = 46 }: { kind: QuoteKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden style={{ display: 'block', flexShrink: 0, background: '#faf6ef', borderRadius: 8, border: '1px solid #ece3d3' }}>
      {kind === 'kitchen' && (
        <g {...S}>
          <rect x="6" y="8" width="36" height="10" rx="1" />
          <line x1="18" y1="8" x2="18" y2="18" /><line x1="30" y1="8" x2="30" y2="18" />
          <rect x="6" y="25" width="36" height="16" rx="1" fill="#efe3cc" />
          <line x1="5" y1="25" x2="43" y2="25" strokeWidth={2.2} />
          <line x1="18" y1="25" x2="18" y2="41" /><line x1="30" y1="25" x2="30" y2="41" />
          <line x1="12" y1="29" x2="12" y2="33" /><line x1="24" y1="29" x2="24" y2="33" /><line x1="36" y1="29" x2="36" y2="33" />
        </g>
      )}
      {kind === 'wardrobe' && (
        <g {...S}>
          <rect x="9" y="5" width="30" height="7" rx="1" />
          <rect x="9" y="12" width="30" height="31" rx="1" fill="#efe3cc" />
          <line x1="19" y1="12" x2="19" y2="43" /><line x1="29" y1="12" x2="29" y2="43" />
          <line x1="17" y1="25" x2="17" y2="30" /><line x1="21" y1="25" x2="21" y2="30" /><line x1="27" y1="25" x2="27" y2="30" /><line x1="31" y1="25" x2="31" y2="30" />
        </g>
      )}
      {kind === 'tv' && (
        <g {...S}>
          <rect x="11" y="9" width="26" height="15" rx="1.5" />
          <rect x="5" y="31" width="38" height="9" rx="1" fill="#efe3cc" />
          <line x1="18" y1="31" x2="18" y2="40" /><line x1="30" y1="31" x2="30" y2="40" />
        </g>
      )}
      {kind === 'bed' && (
        <g {...S}>
          <rect x="6" y="12" width="36" height="10" rx="2" />
          <rect x="6" y="22" width="36" height="12" rx="1" fill="#efe3cc" />
          <rect x="10" y="17" width="10" height="5" rx="2" /><rect x="28" y="17" width="10" height="5" rx="2" />
          <line x1="8" y1="34" x2="8" y2="39" /><line x1="40" y1="34" x2="40" y2="39" />
        </g>
      )}
      {kind === 'study' && (
        <g {...S}>
          <line x1="5" y1="24" x2="43" y2="24" strokeWidth={2.2} />
          <rect x="30" y="24" width="11" height="16" fill="#efe3cc" />
          <line x1="8" y1="24" x2="8" y2="40" />
          <rect x="10" y="8" width="28" height="9" rx="1" />
        </g>
      )}
      {kind === 'ceiling' && (
        <g {...S}>
          <rect x="5" y="8" width="38" height="6" rx="1" fill="#efe3cc" />
          <line x1="16" y1="14" x2="16" y2="22" /><line x1="32" y1="14" x2="32" y2="22" />
          <circle cx="16" cy="25" r="3" /><circle cx="32" cy="25" r="3" />
          <line x1="16" y1="30" x2="16" y2="34" strokeDasharray="1.5 2" /><line x1="32" y1="30" x2="32" y2="34" strokeDasharray="1.5 2" />
        </g>
      )}
      {(kind === 'storage' || kind === 'other') && (
        <g {...S}>
          <rect x="10" y="7" width="28" height="35" rx="1" fill="#efe3cc" />
          <line x1="10" y1="18" x2="38" y2="18" /><line x1="10" y1="30" x2="38" y2="30" />
          <line x1="21" y1="12" x2="27" y2="12" /><line x1="21" y1="24" x2="27" y2="24" /><line x1="21" y1="36" x2="27" y2="36" />
        </g>
      )}
    </svg>
  );
}
