/**
 * Shared pieces of the customer journey screens, drawn to the spec's cover
 * design: the 7-step icon stepper, the stage pills with ticks, source icons,
 * coloured stage chips and the white panels with warm-gold accents.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar, Box, Card, Chip, Stack, Typography, type SxProps, type Theme } from '@mui/material';
import FunnelIcon from '@mui/icons-material/FilterAltOutlined';
import PeopleIcon from '@mui/icons-material/PeopleAltOutlined';
import HelmetIcon from '@mui/icons-material/EngineeringOutlined';
import SofaIcon from '@mui/icons-material/WeekendOutlined';
import CodeIcon from '@mui/icons-material/CodeRounded';
import RupeeDocIcon from '@mui/icons-material/RequestQuoteOutlined';
import PhoneIcon from '@mui/icons-material/PhoneInTalkOutlined';
import ArrowIcon from '@mui/icons-material/ArrowRightAltRounded';
import ChevronIcon from '@mui/icons-material/ChevronRightRounded';
import CheckIcon from '@mui/icons-material/CheckRounded';
import InstagramIcon from '@mui/icons-material/Instagram';
import FacebookIcon from '@mui/icons-material/FacebookRounded';
import GoogleIcon from '@mui/icons-material/Google';
import WebIcon from '@mui/icons-material/WebOutlined';
import ReferralIcon from '@mui/icons-material/RecordVoiceOverOutlined';
import WalkinIcon from '@mui/icons-material/StorefrontOutlined';
import OtherIcon from '@mui/icons-material/MoreHorizRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { brand } from '../../theme';
import { SOURCE_LABEL } from '../calling/labels';
import type { Stage } from './types';

export const gold = '#b8893f';
export const goldSoft = '#f6ead3';
export const goldPale = '#fbf5ea';

export const STAGES: Stage[] = ['lead_source', 'consultation', 'site_visit', 'office_discussion', 'design_code', 'quotation', 'follow_up'];

export const STAGE_META: Record<Stage, { label: string; sub?: string; icon: ReactNode; path: string }> = {
  lead_source: { label: 'Lead Source', icon: <FunnelIcon />, path: '/leads' },
  consultation: { label: 'Consultation', icon: <PeopleIcon />, path: '/consultations' },
  site_visit: { label: 'Site Visit', icon: <HelmetIcon />, path: '/site-visits' },
  office_discussion: { label: 'Office Discussion', sub: 'Design & Requirements', icon: <SofaIcon />, path: '/design-studio' },
  design_code: { label: 'Generate Code', icon: <CodeIcon />, path: '/code-generator' },
  quotation: { label: 'Quotation', sub: 'Separate Module', icon: <RupeeDocIcon />, path: '/journey-quotations' },
  follow_up: { label: 'Follow Up', icon: <PhoneIcon />, path: '/follow-ups' },
};

export const stageIndex = (s: Stage) => STAGES.indexOf(s);

/** Page title on the left and the 7-step journey on the right, as in the cover design. */
export function JourneyHeader({ title, subtitle, current, actions }: { title: string; subtitle: string; current?: Stage; actions?: ReactNode }) {
  return (
    <Stack direction={{ xs: 'column', xl: 'row' }} spacing={{ xs: 1.5, xl: 2 }} alignItems={{ xl: 'center' }} sx={{ mb: 2.5 }}>
      <Box sx={{ minWidth: 230, flexShrink: 0 }}>
        <Typography sx={{ fontSize: 26, fontWeight: 700, letterSpacing: -0.4, color: brand.ink }}>{title}</Typography>
        <Typography sx={{ fontSize: 13.5, color: brand.muted }}>{subtitle}</Typography>
        {actions && <Box sx={{ mt: 1 }}>{actions}</Box>}
      </Box>
      <JourneyStepper current={current} />
    </Stack>
  );
}

export function JourneyStepper({ current }: { current?: Stage }) {
  return (
    <Stack direction="row" alignItems="flex-start" sx={{ flex: 1, justifyContent: 'space-between', overflowX: 'auto', pb: 0.5 }}>
      {STAGES.map((s, i) => {
        const m = STAGE_META[s];
        const on = current === s;
        return (
          <Stack key={s} direction="row" alignItems="flex-start" sx={{ flex: i < STAGES.length - 1 ? 1 : 'none', minWidth: 0 }}>
            <Stack alignItems="center" sx={{ minWidth: 84, flexShrink: 0, textAlign: 'center' }}>
              <Box
                sx={{
                  width: { xs: 46, xl: 52 },
                  height: { xs: 46, xl: 52 },
                  borderRadius: '50%',
                  display: 'grid',
                  placeItems: 'center',
                  bgcolor: on ? gold : goldSoft,
                  color: on ? '#fff' : '#8a6328',
                  boxShadow: on ? '0 8px 18px -8px rgba(184,137,63,0.9)' : 'none',
                  '& svg': { fontSize: { xs: 24, xl: 27 } },
                }}
              >
                {m.icon}
              </Box>
              <Typography sx={{ mt: 0.8, fontSize: 12.5, fontWeight: 700, color: brand.ink, lineHeight: 1.2, whiteSpace: 'nowrap' }}>
                <Box component="span" sx={{ color: gold, mr: 0.6 }}>{i + 1}</Box>
                {m.label}
              </Typography>
              {m.sub && <Typography sx={{ fontSize: 10.5, color: brand.muted, whiteSpace: 'nowrap' }}>({m.sub})</Typography>}
            </Stack>
            {i < STAGES.length - 1 && <ArrowIcon sx={{ mt: 1.6, mx: 'auto', px: 0.5, color: '#a9a296', fontSize: 22, flexShrink: 0, boxSizing: 'content-box' }} />}
          </Stack>
        );
      })}
    </Stack>
  );
}

/** The pill stepper inside a lead: done stages get a tick, the open one is gold with its status. */
export function StagePills({ stage, statuses, selected, onSelect }: { stage: Stage; statuses?: Partial<Record<Stage, string>>; selected?: Stage; onSelect?: (s: Stage) => void }) {
  const cur = stageIndex(stage);
  return (
    <Stack direction="row" alignItems="center" sx={{ flexWrap: 'wrap', columnGap: 0.5, rowGap: 0.75, py: 0.5 }}>
      {STAGES.map((s, i) => {
        const done = i < cur;
        const isCur = i === cur;
        const sel = selected === s;
        const short = done && !sel;
        const status = statuses?.[s];
        return (
          <Stack key={s} direction="row" alignItems="center" spacing={0.5}>
            <Box
              role="button"
              tabIndex={0}
              title={STAGE_META[s].label}
              onClick={() => onSelect?.(s)}
              onKeyDown={(e) => e.key === 'Enter' && onSelect?.(s)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.8,
                pl: 0.5,
                pr: short ? { xs: 0.8, xl: 1.2 } : 1.2,
                py: 0.5,
                borderRadius: 999,
                cursor: onSelect ? 'pointer' : 'default',
                border: '1px solid',
                borderColor: sel ? gold : isCur ? '#e9cf9d' : '#ece6db',
                bgcolor: isCur ? '#f3dfb5' : sel ? goldPale : '#fff',
                outline: sel && !isCur ? `1px solid ${gold}` : 'none',
                transition: 'background-color .15s, border-color .15s',
                '&:hover': onSelect ? { borderColor: gold } : undefined,
                whiteSpace: 'nowrap',
              }}
            >
              <Box sx={{ width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 11.5, fontWeight: 700, bgcolor: isCur ? '#fff' : done ? '#8a6328' : '#ece6db', color: isCur ? '#8a6328' : done ? '#fff' : brand.muted }}>{i + 1}</Box>
              <Box sx={{ lineHeight: 1.1, display: short ? { xs: 'none', xl: 'block' } : 'block' }}>
                <Typography sx={{ fontSize: 11.5, fontWeight: isCur ? 700 : 600, color: isCur ? '#6b4a1a' : brand.ink }}>{STAGE_META[s].label}</Typography>
                {isCur && status && <Typography sx={{ fontSize: 10, color: '#7a5a2a' }}>({status})</Typography>}
              </Box>
              {done && <CheckIcon sx={{ fontSize: 16, color: '#4d7c5a' }} />}
            </Box>
            {i < STAGES.length - 1 && <ChevronIcon sx={{ fontSize: 16, color: '#c9c1b3' }} />}
          </Stack>
        );
      })}
    </Stack>
  );
}

const PILL_COLOR: Record<string, [string, string]> = {
  New: ['#fbefd8', '#9a6a1f'],
  Consultation: ['#e3efff', '#2f63b5'],
  'Site Visit': ['#e1f3e6', '#2f7a46'],
  'Office Discussion': ['#efe6fb', '#6b46b0'],
  'Generate Code': ['#efe6fb', '#6b46b0'],
  'Code Generated': ['#dff3e3', '#24733d'],
  Quotation: ['#e3efff', '#2f63b5'],
  'Follow Up': ['#fbefd8', '#9a6a1f'],
  Won: ['#dff3e3', '#24733d'],
  Lost: ['#fde5e2', '#b0392b'],
  'On Hold': ['#eeeeec', '#5e5b55'],
};

export function StageChip({ label, size = 'small' }: { label: string; size?: 'small' | 'medium' }) {
  const [bg, fg] = PILL_COLOR[label] ?? ['#efede8', brand.muted];
  return <Chip size={size} label={label} sx={{ bgcolor: bg, color: fg, fontWeight: 600, fontSize: 11.5, height: 22, borderRadius: '7px' }} />;
}

const STATUS_TONE: Record<string, [string, string]> = {
  Completed: ['#dff3e3', '#24733d'], Generated: ['#dff3e3', '#24733d'], Accepted: ['#dff3e3', '#24733d'], Approved: ['#e3f1e6', '#2f6b3f'], Won: ['#dff3e3', '#24733d'], 'Measurements Submitted': ['#dff3e3', '#24733d'], Submitted: ['#dff3e3', '#24733d'], Qualified: ['#dff3e3', '#24733d'], 'Design Reviewed': ['#dff3e3', '#24733d'], Verified: ['#dff3e3', '#24733d'],
  Scheduled: ['#e3efff', '#2f63b5'], Shared: ['#e3efff', '#2f63b5'], Sent: ['#ecebf7', '#4a4a8a'], Viewed: ['#e8f0f4', '#3c6577'], Assigned: ['#e3efff', '#2f63b5'], Contacted: ['#e3efff', '#2f63b5'],
  'In Progress': ['#fbefd8', '#9a6a1f'], InProgress: ['#fbefd8', '#9a6a1f'], Draft: ['#f1efea', '#5f5a52'], Negotiation: ['#fbefd8', '#9a6a1f'], Revised: ['#fbefd8', '#9a6a1f'], Due: ['#fbefd8', '#9a6a1f'], 'Customer Approval Pending': ['#fbefd8', '#9a6a1f'], 'Needs More Information': ['#fbefd8', '#9a6a1f'], Reschedule: ['#fbefd8', '#9a6a1f'],
  Rejected: ['#fde5e2', '#b0392b'], Lost: ['#fde5e2', '#b0392b'], Disqualified: ['#fde5e2', '#b0392b'], Overdue: ['#fde5e2', '#b0392b'], Superseded: ['#eeeeec', '#5e5b55'], Expired: ['#f3e9e4', '#8a5a45'],
};

export function StatusChip({ label }: { label: string }) {
  const [bg, fg] = STATUS_TONE[label] ?? ['#efede8', '#5e5b55'];
  return <Chip size="small" label={label || '—'} sx={{ bgcolor: bg, color: fg, fontWeight: 600, fontSize: 11, height: 21, borderRadius: '6px' }} />;
}

const SOURCE_ICON: Record<string, [ReactNode, string]> = {
  instagram: [<InstagramIcon key="i" />, '#d62976'],
  facebook: [<FacebookIcon key="f" />, '#1877f2'],
  google: [<GoogleIcon key="g" />, '#ea4335'],
  website: [<WebIcon key="w" />, '#3b82c4'],
  referral: [<ReferralIcon key="r" />, '#6b6458'],
  walkin: [<WalkinIcon key="k" />, '#6b6458'],
  whatsapp: [<WhatsAppIcon key="wa" />, '#25d366'],
  other: [<OtherIcon key="o" />, '#6b6458'],
};

export function SourceIcon({ source, size = 20 }: { source: string; size?: number }) {
  const [icon, color] = SOURCE_ICON[source] ?? SOURCE_ICON.other;
  return <Box sx={{ display: 'grid', placeItems: 'center', color, '& svg': { fontSize: size } }}>{icon}</Box>;
}

export const sourceLabel = (s: string) => SOURCE_LABEL[s] ?? s;
export const JOURNEY_SOURCES = ['instagram', 'facebook', 'google', 'website', 'referral', 'walkin', 'other'] as const;

const AVATAR_TONES = ['#f6ead3', '#e8eefb', '#e6f4ea', '#f3e8fb', '#fdeceb', '#eef0f2'];
export function LeadAvatar({ name, size = 34 }: { name: string; size?: number }) {
  const n = name.charCodeAt(0) || 0;
  return <Avatar sx={{ width: size, height: size, fontSize: size * 0.45, fontWeight: 600, bgcolor: AVATAR_TONES[n % AVATAR_TONES.length], color: brand.ink }}>{name.trim()[0]?.toUpperCase() ?? '?'}</Avatar>;
}

/** White panel with an optional title row, matching the cover design's cards. */
export function Panel({ title, icon, actions, children, sx, pad = 2 }: { title?: ReactNode; icon?: ReactNode; actions?: ReactNode; children: ReactNode; sx?: SxProps<Theme>; pad?: number }) {
  return (
    <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 2px rgba(43,42,40,0.04)', borderColor: '#ebe5da', ...sx }}>
      {(title || actions) && (
        <Stack direction="row" alignItems="center" spacing={1} sx={{ px: pad, pt: pad, pb: 1 }}>
          {icon && <Box sx={{ color: brand.muted, display: 'grid', '& svg': { fontSize: 20 } }}>{icon}</Box>}
          <Typography sx={{ fontWeight: 700, fontSize: 15.5, flex: 1, color: brand.ink }}>{title}</Typography>
          {actions}
        </Stack>
      )}
      <Box sx={{ px: pad, pb: pad, pt: title ? 0.5 : pad }}>{children}</Box>
    </Card>
  );
}

export function SectionLabel({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: brand.ink, mb: 0.8, ...sx }}>{children}</Typography>;
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <Stack alignItems="center" spacing={1} sx={{ py: 6, px: 2, textAlign: 'center', color: brand.muted }}>
      {icon && <Box sx={{ '& svg': { fontSize: 40 }, color: '#c9bda8' }}>{icon}</Box>}
      <Typography sx={{ fontWeight: 700, color: brand.ink }}>{title}</Typography>
      {text && <Typography variant="body2" sx={{ maxWidth: 380 }}>{text}</Typography>}
      {action}
    </Stack>
  );
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

const IST = 'Asia/Kolkata';
export const fmtDate = (iso?: string | null) => (iso ? new Intl.DateTimeFormat('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)) : '—');
export const fmtDateTime = (iso?: string | null) => (iso ? new Intl.DateTimeFormat('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)) : '—');
export const fmtTime = (iso?: string | null) => (iso ? new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)) : '—');
export const inr = (n?: number | null) => (n == null ? '—' : '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n)));
export const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} d ago` : fmtDate(iso);
};

/** ISO string ↔ value for an <input type="datetime-local"> in India time. */
export function toLocalInput(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 330 * 60000);
  return d.toISOString().slice(0, 16);
}
export function fromLocalInput(v: string) {
  if (!v) return null;
  return new Date(new Date(v + ':00Z').getTime() - 330 * 60000).toISOString();
}

export const ROOM_TYPES = [
  { id: 'wardrobe', label: 'Wardrobes' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'tv_unit', label: 'TV Unit' },
  { id: 'pooja_unit', label: 'Pooja Unit' },
  { id: 'bedroom', label: 'Bedrooms' },
  { id: 'living_dining', label: 'Living / Dining' },
  { id: 'other', label: 'Other Requirements' },
];
export const roomLabel = (id: string) => ROOM_TYPES.find((r) => r.id === id)?.label ?? id;

/* ------------------------------------------------------------------ */
/* Data loading                                                        */
/* ------------------------------------------------------------------ */

/** Loads data, keeps the last good value while reloading, and reports errors as text. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const reload = useCallback(async () => {
    const n = ++seq.current;
    setLoading(true);
    try {
      const v = await run();
      if (n === seq.current) {
        setData(v);
        setError(null);
      }
    } catch (e) {
      if (n === seq.current) setError((e as Error).message);
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, [run]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, loading, reload, setData };
}
