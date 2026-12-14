/**
 * Dashboard "Leads insight": totals, sales owner performance, dormant leads,
 * leads by stage and by source, and monthly goals per sales owner.
 * Numbers come from the server's leads (GET /leads/insights).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Avatar, Box, Button, ButtonBase, Card, Chip, CircularProgress, IconButton, LinearProgress, MenuItem, Popover, Stack, Tab, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import PeopleIcon from '@mui/icons-material/PeopleAltOutlined';
import ConvertIcon from '@mui/icons-material/MonitorHeartOutlined';
import TrendIcon from '@mui/icons-material/TrendingUpRounded';
import DormantIcon from '@mui/icons-material/BedtimeOutlined';
import CalendarIcon from '@mui/icons-material/CalendarMonthOutlined';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import SortIcon from '@mui/icons-material/SwapVertRounded';
import { callingApi, CallingError, needsServerMessage } from '../../features/calling/api';
import type { LeadInsights } from '../../features/calling/types';
import { SOURCE_LABEL, STATUS_LABEL } from '../../features/calling/labels';
import { formatINR } from '../../utils/format';
import { brand } from '../../theme';

type Period = 'all' | '3m' | 'month' | 'custom';
type View = 'leads' | 'teams' | 'goals';

const ACCENTS = { blue: '#4f6bd8', green: '#3f9a63', purple: '#7a5cc8', red: '#c8506a' };
const AVATAR_COLORS = ['#c8506a', '#d9822b', '#4f6bd8', '#7a5cc8', '#3f9a63', '#b08d57', '#2f8f9d'];
const SOURCE_COLORS = ['#5b6ee1', '#3f9a63', '#e0a030', '#d0546a', '#2f8f9d', '#9a6fd0', '#b08d57', '#7b746a'];
const STAGE_COLORS: Record<string, string> = {
  New: '#2fb5c8', Contacted: '#5b6ee1', Qualified: '#8a63d2', Appointment: '#e0a030', Converted: '#3f9a63', NotInterested: '#d0546a', DoNotCall: '#9b948a',
};

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const firstOfMonth = () => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), 1)); };
const monthsAgo = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() - n); return iso(d); };
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';
const colorFor = (s: string) => AVATAR_COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
const sourceLabel = (s: string) => SOURCE_LABEL[s] ?? s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const lakh = (v: number) => (v >= 100000 ? `₹${(v / 100000).toFixed(v >= 1000000 ? 1 : 2).replace(/\.?0+$/, '')} L` : formatINR(v));

const VIEW_KEY = 'tcs.leadInsight.view';
const GOALS_KEY = 'tcs.leadGoals';

function readLS<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeLS(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode */
  }
}

export function LeadsInsight() {
  const navigate = useNavigate();
  const [view, setView] = useState<View>(() => readLS<View>(VIEW_KEY, 'teams'));
  const [period, setPeriod] = useState<Period>('all');
  const [custom, setCustom] = useState({ from: monthsAgo(1), to: iso(new Date()) });
  const [dateAnchor, setDateAnchor] = useState<HTMLElement | null>(null);
  const [owner, setOwner] = useState('');
  const [data, setData] = useState<LeadInsights | null>(null);
  const [month, setMonth] = useState<LeadInsights | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const range = useMemo(() => {
    if (period === '3m') return { from: monthsAgo(3), to: '' };
    if (period === 'month') return { from: firstOfMonth(), to: '' };
    if (period === 'custom') return custom;
    return { from: '', to: '' };
  }, [period, custom]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    callingApi
      .insights({ from: range.from, to: range.to, owner })
      .then((d) => live && (setData(d), setError(null)))
      .catch((e: unknown) => live && setError(e instanceof CallingError ? (e.message === needsServerMessage ? 'Leads insight reads your leads from the server, so it does not run in the offline demo. Start the backend and sign in to see it.' : e.message) : 'Could not load the leads insight.'))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [range.from, range.to, owner]);

  // Goals always look at this calendar month.
  useEffect(() => {
    if (view !== 'goals') return;
    callingApi.insights({ from: firstOfMonth(), by: 'converted' }).then(setMonth).catch(() => setMonth(null));
  }, [view]);

  const pickView = (v: View) => { setView(v); writeLS(VIEW_KEY, v); };

  const periodBtn = (p: Period, label: string) => (
    <ButtonBase
      onClick={() => setPeriod(p)}
      sx={{ px: 1.4, py: 0.6, fontSize: 12.5, fontWeight: 600, borderRadius: 1.5, color: period === p ? brand.ink : brand.muted, bgcolor: period === p ? '#fff' : 'transparent', boxShadow: period === p ? '0 1px 3px rgba(0,0,0,.12)' : 'none' }}
    >
      {label}
    </ButtonBase>
  );

  return (
    <Box>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} spacing={1.5} sx={{ mb: 2 }}>
        <Tabs value={view} onChange={(_, v: View) => pickView(v)} textColor="secondary" indicatorColor="secondary" sx={{ minHeight: 36, '& .MuiTab-root': { minHeight: 36, textTransform: 'none', fontWeight: 600, px: 1.5 } }}>
          <Tab value="leads" label="Leads" />
          <Tab value="teams" label="Teams" />
          <Tab value="goals" label="Goals" />
        </Tabs>
        {view !== 'goals' && (
          <Stack direction="row" spacing={1} alignItems="center">
            <Box sx={{ display: 'flex', gap: 0.3, p: 0.4, borderRadius: 2, bgcolor: brand.cream, border: `1px solid ${brand.line}` }}>
              {periodBtn('all', 'All time')}
              {periodBtn('3m', 'Past 3 months')}
              {periodBtn('month', 'This month')}
              {period === 'custom' && periodBtn('custom', `${custom.from} to ${custom.to}`)}
            </Box>
            <Tooltip title="Pick dates">
              <IconButton size="small" onClick={(e) => setDateAnchor(e.currentTarget)} sx={{ border: `1px solid ${brand.line}`, borderRadius: 2, color: period === 'custom' ? brand.gold : brand.muted }} aria-label="Pick dates">
                <CalendarIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Popover open={!!dateAnchor} anchorEl={dateAnchor} onClose={() => setDateAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
              <DateRange value={custom} onApply={(v) => { setCustom(v); setPeriod('custom'); setDateAnchor(null); }} />
            </Popover>
          </Stack>
        )}
      </Stack>

      {error ? (
        <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => navigate('/leads')}>Open leads</Button>}>
          {error}
        </Alert>
      ) : !data ? (
        <Box sx={{ py: 6, display: 'grid', placeItems: 'center' }}><CircularProgress color="secondary" /></Box>
      ) : view === 'goals' ? (
        <GoalsView data={month} owners={data.owners} />
      ) : (
        <Stack spacing={2} sx={{ opacity: loading ? 0.6 : 1, transition: 'opacity .2s' }}>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
            <StatCard label="Total leads" value={data.totals.totalLeads.toLocaleString('en-IN')} icon={<PeopleIcon />} color={ACCENTS.blue} />
            <StatCard label="Converted" value={data.totals.converted.toLocaleString('en-IN')} icon={<ConvertIcon />} color={ACCENTS.green} />
            <StatCard label="Avg conversion" value={`${data.totals.conversionRate}%`} icon={<TrendIcon />} color={ACCENTS.purple} />
            <StatCard label="Dormant leads" value={data.totals.dormant.toLocaleString('en-IN')} icon={<DormantIcon />} color={ACCENTS.red} hint={`No contact for ${data.dormantDays}+ days`} />
          </Box>
          {view === 'teams' && <TeamsCard data={data} onOpenLeads={() => navigate('/leads')} />}
          {view === 'leads' && data.dormant.length > 0 && <DormantTable rows={data.dormant.slice(0, 8)} more={data.dormant.length - 8} onOpenLeads={() => navigate('/leads')} />}
          <AnalyticsCard data={data} owner={owner} setOwner={setOwner} />
        </Stack>
      )}
    </Box>
  );
}

function DateRange({ value, onApply }: { value: { from: string; to: string }; onApply: (v: { from: string; to: string }) => void }) {
  const [v, setV] = useState(value);
  return (
    <Stack spacing={1.5} sx={{ p: 2, width: 260 }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>Leads that came in between</Typography>
      <TextField size="small" type="date" label="From" value={v.from} onChange={(e) => setV({ ...v, from: e.target.value })} InputLabelProps={{ shrink: true }} />
      <TextField size="small" type="date" label="To" value={v.to} onChange={(e) => setV({ ...v, to: e.target.value })} InputLabelProps={{ shrink: true }} />
      <Button variant="contained" color="secondary" disabled={!v.from || !v.to || v.from > v.to} onClick={() => onApply(v)}>Show</Button>
    </Stack>
  );
}

function StatCard({ label, value, icon, color, hint }: { label: string; value: string; icon: ReactNode; color: string; hint?: string }) {
  return (
    <Card sx={{ p: 2, borderLeft: `4px solid ${color}`, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <Box>
        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>{label}</Typography>
        <Typography sx={{ fontSize: 26, fontWeight: 700, mt: 0.5, lineHeight: 1.2 }}>{value}</Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </Box>
      <Box sx={{ width: 36, height: 36, borderRadius: 2, display: 'grid', placeItems: 'center', color, bgcolor: `${color}1a` }}>{icon}</Box>
    </Card>
  );
}

function OwnerName({ name }: { name: string }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <Avatar sx={{ width: 24, height: 24, fontSize: 11, fontWeight: 700, bgcolor: colorFor(name) }}>{initials(name)}</Avatar>
      <Typography variant="body2" noWrap>{name}</Typography>
    </Stack>
  );
}

const head = { fontWeight: 600, color: brand.muted, fontSize: 12.5, bgcolor: brand.ivory, whiteSpace: 'nowrap' } as const;

function TeamsCard({ data, onOpenLeads }: { data: LeadInsights; onOpenLeads: () => void }) {
  const [tab, setTab] = useState<'owners' | 'dormant'>('owners');
  return (
    <Card sx={{ p: 2 }}>
      <Box sx={{ display: 'inline-flex', p: 0.4, borderRadius: 2, bgcolor: brand.cream, mb: 1.5 }}>
        {([['owners', 'Sales owner performance'], ['dormant', `Dormant leads (${data.totals.dormant})`]] as const).map(([id, label]) => (
          <ButtonBase key={id} onClick={() => setTab(id)} sx={{ px: 2, py: 0.7, borderRadius: 1.5, fontSize: 13, fontWeight: 600, color: tab === id ? brand.ink : brand.muted, bgcolor: tab === id ? '#fff' : 'transparent', boxShadow: tab === id ? '0 1px 3px rgba(0,0,0,.12)' : 'none' }}>
            {label}
          </ButtonBase>
        ))}
      </Box>
      {tab === 'owners' ? (
        data.ownerRows.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 2 }}>No leads in this period.</Typography>
        ) : (
          <TableContainer sx={{ border: `1px solid ${brand.line}`, borderRadius: 2 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  {['S. no.', 'Sales owner', 'Assigned', 'Converted', 'Lost', 'Junk', 'Contacted', 'Conversion rate', 'Total (all time)'].map((h) => (
                    <TableCell key={h} sx={head} align={h === 'Sales owner' ? 'left' : 'center'}>{h}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {data.ownerRows.map((r, i) => (
                  <TableRow key={r.owner} hover>
                    <TableCell align="center">{i + 1}.</TableCell>
                    <TableCell><OwnerName name={r.owner} /></TableCell>
                    <TableCell align="center">{r.assigned}</TableCell>
                    <TableCell align="center">
                      <Stack direction="row" spacing={0.5} justifyContent="center">
                        <Tooltip title={`Converted within ${data.freshDays} days of coming in`}><Chip size="small" label={`Fresh: ${r.fresh}`} sx={{ bgcolor: '#e6f4ea', color: '#2e7d4f', fontWeight: 600, height: 22 }} /></Tooltip>
                        <Tooltip title={`Converted after ${data.freshDays} days of follow-up`}><Chip size="small" label={`Nurtured: ${r.nurtured}`} sx={{ bgcolor: '#fdeee3', color: '#b5652a', fontWeight: 600, height: 22 }} /></Tooltip>
                      </Stack>
                    </TableCell>
                    <TableCell align="center"><Chip size="small" label={r.lost} sx={{ bgcolor: r.lost ? '#fdecef' : brand.cream, color: r.lost ? '#c8506a' : brand.muted, fontWeight: 700, height: 22, minWidth: 32 }} /></TableCell>
                    <TableCell align="center">{r.junk}</TableCell>
                    <TableCell align="center">{r.contacted}</TableCell>
                    <TableCell align="center" sx={{ minWidth: 150 }}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <LinearProgress variant="determinate" value={Math.min(100, r.conversionRate)} sx={{ flex: 1, height: 6, borderRadius: 3, bgcolor: brand.cream, '& .MuiLinearProgress-bar': { bgcolor: r.conversionRate >= 25 ? ACCENTS.green : ACCENTS.red } }} />
                        <Typography variant="body2" sx={{ width: 42, textAlign: 'right' }}>{r.conversionRate}%</Typography>
                      </Stack>
                    </TableCell>
                    <TableCell align="center">{r.totalAllTime.toLocaleString('en-IN')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )
      ) : (
        <DormantTable rows={data.dormant} more={0} onOpenLeads={onOpenLeads} bare />
      )}
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        Sales owner is the "Sales executive" on each lead. Lost = not interested, Junk = do not call or opted out.
      </Typography>
    </Card>
  );
}

function DormantTable({ rows, more, onOpenLeads, bare }: { rows: LeadInsights['dormant']; more: number; onOpenLeads: () => void; bare?: boolean }) {
  const body = rows.length === 0 ? (
    <Typography color="text.secondary" sx={{ py: 2 }}>No dormant leads. Every open lead was contacted recently.</Typography>
  ) : (
    <TableContainer sx={{ border: `1px solid ${brand.line}`, borderRadius: 2, maxHeight: bare ? 420 : undefined }}>
      <Table size="small" stickyHeader>
        <TableHead>
          <TableRow>
            {['Lead', 'Sales owner', 'Stage', 'Source', 'Last contact', 'Idle'].map((h) => <TableCell key={h} sx={head}>{h}</TableCell>)}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id} hover onClick={onOpenLeads} sx={{ cursor: 'pointer' }}>
              <TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell>
              <TableCell><OwnerName name={r.owner} /></TableCell>
              <TableCell>{STATUS_LABEL[r.status] ?? r.status}</TableCell>
              <TableCell>{sourceLabel(r.source)}</TableCell>
              <TableCell>{r.lastContactedAt ? new Date(r.lastContactedAt).toLocaleDateString('en-IN') : 'Never'}</TableCell>
              <TableCell><Chip size="small" label={`${r.daysIdle} days`} sx={{ bgcolor: '#fdecef', color: '#c8506a', fontWeight: 600, height: 22 }} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
  if (bare) return body;
  return (
    <Card sx={{ p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
        <Typography sx={{ fontWeight: 600 }}>Dormant leads to call back</Typography>
        <Button size="small" onClick={onOpenLeads}>{more > 0 ? `See all (${more} more)` : 'Open leads'}</Button>
      </Stack>
      {body}
    </Card>
  );
}

function AnalyticsCard({ data, owner, setOwner }: { data: LeadInsights; owner: string; setOwner: (o: string) => void }) {
  const [measure, setMeasure] = useState<'count' | 'value'>('count');
  const [sorted, setSorted] = useState(false);
  const stages = useMemo(() => {
    const list = data.stages.filter((s) => s.count > 0 || ['New', 'Contacted', 'Qualified', 'Appointment', 'Converted'].includes(s.stage));
    return sorted ? [...list].sort((a, b) => (measure === 'count' ? b.count - a.count : b.value - a.value)) : list;
  }, [data.stages, sorted, measure]);
  const max = Math.max(1, ...stages.map((s) => (measure === 'count' ? s.count : s.value)));
  const estimated = data.stages.reduce((a, s) => a + s.estimatedCount, 0);

  const exportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines: (string | number)[][] = [
      ['Leads insight', data.range.from ? `${data.range.from} to ${data.range.to ?? 'today'}` : 'All time'],
      [],
      ['Total leads', data.totals.totalLeads], ['Converted', data.totals.converted], ['Avg conversion %', data.totals.conversionRate], ['Dormant leads', data.totals.dormant],
      [],
      ['Sales owner', 'Assigned', 'Converted fresh', 'Converted nurtured', 'Lost', 'Junk', 'Contacted', 'Conversion %', 'Total (all time)'],
      ...data.ownerRows.map((r) => [r.owner, r.assigned, r.fresh, r.nurtured, r.lost, r.junk, r.contacted, r.conversionRate, r.totalAllTime]),
      [],
      [`Stage${data.chartOwner ? ` (${data.chartOwner})` : ''}`, 'Leads', 'Project value (Rs)'],
      ...data.stages.map((s) => [s.label, s.count, s.value]),
      [],
      ['Source', 'Leads', '%'],
      ...data.sources.map((s) => [sourceLabel(s.source), s.count, s.percent]),
      [],
      ['Dormant lead', 'Sales owner', 'Stage', 'Source', 'Days idle'],
      ...data.dormant.map((d) => [d.name, d.owner, STATUS_LABEL[d.status] ?? d.status, sourceLabel(d.source), d.daysIdle]),
    ];
    const blob = new Blob(['﻿' + lines.map((l) => l.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cubik-leads-insight-${iso(new Date())}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  return (
    <Card sx={{ p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2, flexWrap: 'wrap', rowGap: 1 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography sx={{ fontWeight: 600 }}>Lead analytics and insights</Typography>
          <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={exportCsv} sx={{ py: 0.2 }}>Export</Button>
        </Stack>
        <TextField select size="small" value={owner} onChange={(e) => setOwner(e.target.value)} sx={{ minWidth: 200 }} SelectProps={{ displayEmpty: true }}>
          <MenuItem value="">All sales owners</MenuItem>
          {data.owners.map((o) => <MenuItem key={o} value={o}><OwnerName name={o} /></MenuItem>)}
        </TextField>
      </Stack>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '3fr 2fr' } }}>
        <Box sx={{ border: `1px solid ${brand.line}`, borderRadius: 2, p: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Box sx={{ display: 'inline-flex', p: 0.4, borderRadius: 2, bgcolor: brand.cream }}>
              {([['count', 'Project no.'], ['value', 'Project value']] as const).map(([id, label]) => (
                <ButtonBase key={id} onClick={() => setMeasure(id)} sx={{ px: 1.5, py: 0.5, borderRadius: 1.5, fontSize: 12.5, fontWeight: 600, color: measure === id ? brand.ink : brand.muted, bgcolor: measure === id ? '#fff' : 'transparent', boxShadow: measure === id ? '0 1px 3px rgba(0,0,0,.12)' : 'none' }}>
                  {label}
                </ButtonBase>
              ))}
            </Box>
            <Button size="small" variant="outlined" endIcon={<SortIcon />} onClick={() => setSorted((s) => !s)} sx={{ color: brand.muted, borderColor: brand.line }}>
              {sorted ? 'Sort: highest first' : 'Sort: by stage'}
            </Button>
          </Stack>
          <Stack spacing={1.2}>
            {stages.map((s) => {
              const v = measure === 'count' ? s.count : s.value;
              const pct = Math.max(v ? 8 : 0, (v / max) * 100);
              return (
                <Box key={s.stage} sx={{ textAlign: 'center' }}>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: brand.muted }}>{s.label}</Typography>
                  <Box sx={{ height: 26, display: 'flex', justifyContent: 'center', alignItems: 'center', bgcolor: v ? 'transparent' : brand.ivory, borderRadius: 1 }}>
                    {v > 0 ? (
                      <Box sx={{ width: `${pct}%`, height: '100%', borderRadius: 1, bgcolor: STAGE_COLORS[s.stage] ?? brand.gold, color: '#fff', fontSize: 12.5, fontWeight: 700, display: 'grid', placeItems: 'center', minWidth: 44, transition: 'width .3s' }}>
                        {measure === 'count' ? s.count : lakh(s.value)}
                      </Box>
                    ) : (
                      <Typography variant="caption" color="text.secondary">0</Typography>
                    )}
                  </Box>
                </Box>
              );
            })}
          </Stack>
          {measure === 'value' && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
              Value is the latest quotation for the client{estimated ? `; ${estimated} lead${estimated === 1 ? '' : 's'} without a quotation use the middle of their budget` : ''}.
            </Typography>
          )}
        </Box>
        <Box sx={{ border: `1px solid ${brand.line}`, borderRadius: 2, p: 2 }}>
          <Typography sx={{ fontWeight: 600, mb: 2 }}>Where leads come from</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2.5} alignItems="center">
            <Donut total={data.chartTotal} parts={data.sources.map((s, i) => ({ value: s.count, color: SOURCE_COLORS[i % SOURCE_COLORS.length] }))} />
            <Stack spacing={1} sx={{ flex: 1, width: '100%' }}>
              {data.sources.length === 0 && <Typography variant="body2" color="text.secondary">No leads yet.</Typography>}
              {data.sources.map((s, i) => (
                <Stack key={s.source} direction="row" alignItems="center" spacing={1}>
                  <Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: SOURCE_COLORS[i % SOURCE_COLORS.length], flexShrink: 0 }} />
                  <Typography variant="body2" sx={{ flex: 1 }} noWrap>{sourceLabel(s.source)}</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ width: 48, textAlign: 'right' }}>{s.percent}%</Typography>
                  <Typography variant="body2" sx={{ width: 44, textAlign: 'right', fontWeight: 600 }}>{s.count}</Typography>
                </Stack>
              ))}
            </Stack>
          </Stack>
        </Box>
      </Box>
    </Card>
  );
}

function Donut({ total, parts }: { total: number; parts: { value: number; color: string }[] }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const sum = parts.reduce((a, p) => a + p.value, 0);
  let offset = 0;
  return (
    <Box sx={{ position: 'relative', width: 150, height: 150, flexShrink: 0 }}>
      <svg width="150" height="150" viewBox="0 0 150 150" aria-hidden>
        <circle cx="75" cy="75" r={r} fill="none" stroke={brand.cream} strokeWidth="20" />
        {sum > 0 && parts.map((p, i) => {
          const len = (p.value / sum) * c;
          const el = <circle key={i} cx="75" cy="75" r={r} fill="none" stroke={p.color} strokeWidth="20" strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-offset} transform="rotate(-90 75 75)" />;
          offset += len;
          return el;
        })}
      </svg>
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <Box>
          <Typography variant="caption" color="text.secondary">Total</Typography>
          <Typography sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1 }}>{total.toLocaleString('en-IN')}</Typography>
        </Box>
      </Box>
    </Box>
  );
}

function GoalsView({ data, owners }: { data: LeadInsights | null; owners: string[] }) {
  const [goals, setGoals] = useState<Record<string, number>>(() => readLS(GOALS_KEY, {}));
  const setGoal = (o: string, v: number) => {
    const next = { ...goals, [o]: Math.max(0, Math.round(v) || 0) };
    setGoals(next);
    writeLS(GOALS_KEY, next);
  };
  const monthName = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const done = (o: string) => data?.ownerRows.find((r) => r.owner === o)?.converted ?? 0;
  owners = owners.filter((o) => o !== 'Unassigned');
  const teamGoal = owners.reduce((a, o) => a + (goals[o] ?? 0), 0);
  const teamDone = data?.totals.converted ?? 0;

  return (
    <Stack spacing={2}>
      <Card sx={{ p: 2.5 }}>
        <Typography variant="overline" color="text.secondary">Conversions in {monthName}</Typography>
        <Stack direction="row" alignItems="baseline" spacing={1}>
          <Typography sx={{ fontSize: 30, fontWeight: 700 }}>{teamDone}</Typography>
          <Typography color="text.secondary">{teamGoal ? `of ${teamGoal} goal` : 'set goals below'}</Typography>
        </Stack>
        {teamGoal > 0 && <LinearProgress variant="determinate" value={Math.min(100, (teamDone / teamGoal) * 100)} color="secondary" sx={{ height: 8, borderRadius: 4, mt: 1 }} />}
      </Card>
      <Card sx={{ p: 2 }}>
        <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Monthly goal per sales owner</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Type how many clients each person should convert this month. Progress counts leads marked Converted this month. Goals are saved on this computer.</Typography>
        {owners.length === 0 ? (
          <Typography color="text.secondary">Assign a sales executive on the Leads page to set goals.</Typography>
        ) : (
          <Stack spacing={1.5}>
            {owners.map((o) => {
              const g = goals[o] ?? 0;
              const d = done(o);
              const pct = g ? Math.min(100, (d / g) * 100) : 0;
              return (
                <Stack key={o} direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
                  <Box sx={{ width: 200 }}><OwnerName name={o} /></Box>
                  <TextField size="small" type="number" label="Goal" value={g || ''} onChange={(e) => setGoal(o, Number(e.target.value))} sx={{ width: 100 }} inputProps={{ min: 0 }} />
                  <Box sx={{ flex: 1 }}>
                    <LinearProgress variant="determinate" value={pct} sx={{ height: 8, borderRadius: 4, bgcolor: brand.cream, '& .MuiLinearProgress-bar': { bgcolor: pct >= 100 ? ACCENTS.green : brand.gold } }} />
                  </Box>
                  <Typography variant="body2" sx={{ width: 150, textAlign: 'right' }}>{d} converted{g ? ` (${Math.round(pct)}%)` : ''}</Typography>
                </Stack>
              );
            })}
          </Stack>
        )}
      </Card>
    </Stack>
  );
}
