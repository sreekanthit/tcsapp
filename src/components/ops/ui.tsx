/** Small shared pieces for the operations pages (cards, pills, page header, empty and error states). */
import type { ReactNode } from 'react';
import { Alert, Avatar, Box, ButtonBase, Card, CircularProgress, Stack, Typography } from '@mui/material';
import { brand } from '../../theme';

export const ACCENT = { blue: '#4f6bd8', green: '#3f9a63', purple: '#7a5cc8', red: '#c8506a', amber: '#d9822b', teal: '#2f8f9d' };
const AVATAR_COLORS = ['#c8506a', '#d9822b', '#4f6bd8', '#7a5cc8', '#3f9a63', '#b08d57', '#2f8f9d'];
export const colorFor = (s: string) => AVATAR_COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
export const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'flex-end' }} spacing={1.5} sx={{ mb: 3 }}>
      <Box>
        <Typography variant="h4" sx={{ fontSize: { xs: 26, md: 32 } }}>{title}</Typography>
        {sub && <Typography color="text.secondary">{sub}</Typography>}
      </Box>
      {actions && <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>{actions}</Stack>}
    </Stack>
  );
}

export function StatCard({ label, value, icon, color, hint }: { label: string; value: ReactNode; icon?: ReactNode; color: string; hint?: ReactNode }) {
  return (
    <Card sx={{ p: 2, borderLeft: `4px solid ${color}`, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', height: '100%' }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>{label}</Typography>
        <Typography sx={{ fontSize: 24, fontWeight: 700, mt: 0.5, lineHeight: 1.2 }}>{value}</Typography>
        {hint && <Typography variant="caption" color="text.secondary" component="div">{hint}</Typography>}
      </Box>
      {icon && <Box sx={{ width: 36, height: 36, flexShrink: 0, borderRadius: 2, display: 'grid', placeItems: 'center', color, bgcolor: `${color}1a` }}>{icon}</Box>}
    </Card>
  );
}

/** A group of figures in one card, like "Inflow: receivables, received, dues". */
export function FigureGroup({ title, color, items }: { title: string; color: string; items: { label: string; value: string; tone?: string }[] }) {
  return (
    <Card sx={{ p: 2, height: '100%' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
        <Typography variant="overline" color="text.secondary">{title}</Typography>
        <Box sx={{ px: 1, py: 0.2, borderRadius: 1, fontSize: 11, fontWeight: 700, color, bgcolor: `${color}1a` }}>{title}</Box>
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${items.length}, 1fr)`, gap: 1.5 }}>
        {items.map((i) => (
          <Box key={i.label}>
            <Typography sx={{ fontSize: 19, fontWeight: 700, color: i.tone ?? 'text.primary' }}>{i.value}</Typography>
            <Typography variant="caption" color="text.secondary">{i.label}</Typography>
          </Box>
        ))}
      </Box>
    </Card>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <Box sx={{ display: 'inline-flex', flexWrap: 'wrap', p: 0.4, borderRadius: 2, bgcolor: brand.cream, border: `1px solid ${brand.line}` }}>
      {options.map((o) => (
        <ButtonBase key={o.id} onClick={() => onChange(o.id)} sx={{ px: 1.6, py: 0.6, borderRadius: 1.5, fontSize: 13, fontWeight: 600, color: value === o.id ? brand.ink : brand.muted, bgcolor: value === o.id ? '#fff' : 'transparent', boxShadow: value === o.id ? '0 1px 3px rgba(0,0,0,.12)' : 'none' }}>
          {o.label}
        </ButtonBase>
      ))}
    </Box>
  );
}

export function Pill({ label, color }: { label: ReactNode; color: string }) {
  return <Box component="span" sx={{ display: 'inline-block', px: 1, py: 0.2, borderRadius: 1, fontSize: 12, fontWeight: 600, color, bgcolor: `${color}1a`, whiteSpace: 'nowrap' }}>{label}</Box>;
}

export function Person({ name, sub }: { name: string; sub?: ReactNode }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
      <Avatar sx={{ width: 28, height: 28, fontSize: 12, fontWeight: 700, bgcolor: colorFor(name) }}>{initials(name)}</Avatar>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{name}</Typography>
        {sub && <Typography variant="caption" color="text.secondary" noWrap component="div">{sub}</Typography>}
      </Box>
    </Stack>
  );
}

export function Loading() {
  return <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress color="secondary" /></Box>;
}

export function ErrorNote({ text }: { text: string }) {
  return <Alert severity="info">{text}</Alert>;
}

export const tableHead = { fontWeight: 600, color: brand.muted, fontSize: 12.5, bgcolor: brand.ivory, whiteSpace: 'nowrap' } as const;
export const STAGE_COLOR: Record<string, string> = { design: ACCENT.purple, production: ACCENT.amber, installation: ACCENT.blue, handover: ACCENT.teal, completed: ACCENT.green };
