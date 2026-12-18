/**
 * SUPER ADMIN (The Cubik Spaces team only)
 * Every company using the app as a service: plan, trial, usage and status, with
 * actions to give more trial days, move plan, pause or restart, and keep notes.
 * The second tab edits the plans and their prices.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Card, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, InputAdornment, ListItemIcon, Menu, MenuItem, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip, Typography } from '@mui/material';
import MoreIcon from '@mui/icons-material/MoreVert';
import SearchIcon from '@mui/icons-material/SearchRounded';
import TimeIcon from '@mui/icons-material/MoreTimeRounded';
import PauseIcon from '@mui/icons-material/PauseCircleOutline';
import PlayIcon from '@mui/icons-material/PlayCircleOutline';
import NoteIcon from '@mui/icons-material/StickyNote2Outlined';
import SwapIcon from '@mui/icons-material/SwapHorizRounded';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { api } from '../services/api';
import { formatDate, formatINR } from '../utils/format';
import type { Company, PlatformCompany, SaasPlan } from '../types';

const STATE: Record<string, { label: string; color: 'default' | 'success' | 'warning' | 'error' | 'info' | 'secondary' }> = {
  owner: { label: 'Owner', color: 'secondary' },
  trial: { label: 'Trial', color: 'info' },
  active: { label: 'Paying', color: 'success' },
  grace: { label: 'Renewal due', color: 'warning' },
  expired: { label: 'Ended', color: 'error' },
  paused: { label: 'Paused', color: 'error' },
};

type Act = { kind: 'trial' | 'plan' | 'notes' | 'pause' | 'restore'; company: PlatformCompany } | null;

export default function PlatformPage() {
  const notify = useNotify();
  const [tab, setTab] = useState(0);
  const [companies, setCompanies] = useState<PlatformCompany[] | null>(null);
  const [plans, setPlans] = useState<SaasPlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState<{ el: HTMLElement; c: PlatformCompany } | null>(null);
  const [act, setAct] = useState<Act>(null);
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    Promise.all([api.platformCompanies(), api.platformPlans()])
      .then(([c, p]) => { setCompanies(c); setPlans(p); setError(null); })
      .catch((e) => setError((e as Error).message));
  }, []);
  useEffect(load, [load]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (companies ?? []).filter((c) => !t || [c.name, c.code, c.city, c.owner?.name, c.owner?.email].some((x) => (x ?? '').toLowerCase().includes(t)));
  }, [companies, q]);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!companies) return <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 300 }}><CircularProgress color="secondary" /></Box>;

  const others = companies.filter((c) => !c.isOwner);
  const count = (s: string) => others.filter((c) => c.access.state === s).length;
  const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? id;

  const open = (kind: NonNullable<Act>['kind'], c: PlatformCompany) => {
    setMenu(null);
    setAct({ kind, company: c });
    setVal(kind === 'trial' ? '7' : kind === 'plan' ? c.planId : kind === 'notes' ? c.notes ?? '' : '');
  };

  const apply = async () => {
    if (!act) return;
    const c = act.company;
    const body: Parameters<typeof api.platformUpdateCompany>[1] =
      act.kind === 'trial' ? { extendTrialDays: Number(val) }
      : act.kind === 'plan' ? { planId: val }
      : act.kind === 'notes' ? { notes: val }
      : act.kind === 'pause' ? { status: 'suspended' }
      : { status: (c.paidUntil && new Date(c.paidUntil) > new Date() ? 'active' : 'trial') as Company['status'], ...(c.paidUntil && new Date(c.paidUntil) > new Date() ? {} : { extendTrialDays: 7 }) };
    if (act.kind === 'trial' && !(Number(val) >= 1 && Number(val) <= 90)) return notify('Give between 1 and 90 days', 'error');
    setBusy(true);
    try {
      await api.platformUpdateCompany(c.id, body);
      notify(`${c.name} updated`, 'success');
      setAct(null);
      load();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Super Admin" subtitle="Companies using the app, their plans and trials" />
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          ['Companies', String(others.length)],
          ['On free trial', String(count('trial'))],
          ['Paying', String(count('active') + count('grace'))],
          ['Ended or paused', String(count('expired') + count('paused'))],
          ['Billed (test)', formatINR(others.reduce((a, c) => a + c.billed, 0))],
        ].map(([k, v]) => (
          <Grid item xs={6} md key={k}>
            <Card sx={{ p: 2.2 }}>
              <Typography variant="overline" color="text.secondary">{k}</Typography>
              <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 28, fontWeight: 700 }}>{v}</Typography>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab label="Companies" />
        <Tab label="Plans and prices" data-testid="plans-tab" />
      </Tabs>

      {tab === 0 && (
        <Card>
          <Box sx={{ p: 2 }}>
            <TextField size="small" placeholder="Search company, city or owner" value={q} onChange={(e) => setQ(e.target.value)} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} sx={{ width: { xs: '100%', sm: 320 } }} />
          </Box>
          <TableContainer>
            <Table size="small" data-testid="companies-table">
              <TableHead>
                <TableRow>
                  <TableCell>Company</TableCell>
                  <TableCell>Administrator</TableCell>
                  <TableCell>Plan</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Team</TableCell>
                  <TableCell align="right">Leads</TableCell>
                  <TableCell align="right">Quotes</TableCell>
                  <TableCell>Joined</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {list.map((c) => {
                  const st = STATE[c.access.state] ?? STATE.active;
                  return (
                    <TableRow key={c.id} hover>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{c.name}</Typography>
                        <Typography variant="caption" color="text.secondary">{c.code}{c.city ? ` · ${c.city}` : ''}</Typography>
                        {c.notes && <Tooltip title={c.notes}><NoteIcon sx={{ fontSize: 14, ml: 0.5, color: 'text.secondary', verticalAlign: 'middle' }} /></Tooltip>}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{c.owner?.name ?? '—'}</Typography>
                        <Typography variant="caption" color="text.secondary">{c.owner?.email}</Typography>
                      </TableCell>
                      <TableCell>{c.isOwner ? '—' : planName(c.planId)}</TableCell>
                      <TableCell>
                        <Chip size="small" label={st.label} color={st.color} />
                        {c.access.state === 'trial' && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{c.access.daysLeft} days left</Typography>}
                        {(c.access.state === 'active' || c.access.state === 'grace') && c.paidUntil && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>until {formatDate(c.paidUntil)}</Typography>}
                      </TableCell>
                      <TableCell align="right">{c.users}</TableCell>
                      <TableCell align="right">{c.leads}</TableCell>
                      <TableCell align="right">{c.quotations}</TableCell>
                      <TableCell>{formatDate(c.createdAt)}</TableCell>
                      <TableCell align="right">
                        {!c.isOwner && <IconButton size="small" aria-label={`Actions for ${c.name}`} onClick={(e) => setMenu({ el: e.currentTarget, c })}><MoreIcon fontSize="small" /></IconButton>}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {list.length === 0 && <TableRow><TableCell colSpan={9}><Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>No companies match.</Typography></TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {tab === 1 && <PlansEditor plans={plans} onSaved={load} />}

      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        {menu && [
          <MenuItem key="t" onClick={() => open('trial', menu.c)}><ListItemIcon><TimeIcon fontSize="small" /></ListItemIcon>Give more trial days</MenuItem>,
          <MenuItem key="p" onClick={() => open('plan', menu.c)}><ListItemIcon><SwapIcon fontSize="small" /></ListItemIcon>Change plan</MenuItem>,
          <MenuItem key="n" onClick={() => open('notes', menu.c)}><ListItemIcon><NoteIcon fontSize="small" /></ListItemIcon>Notes</MenuItem>,
          menu.c.access.state === 'paused'
            ? <MenuItem key="r" onClick={() => open('restore', menu.c)}><ListItemIcon><PlayIcon fontSize="small" /></ListItemIcon>Restart company</MenuItem>
            : <MenuItem key="s" onClick={() => open('pause', menu.c)} sx={{ color: 'error.main' }}><ListItemIcon><PauseIcon fontSize="small" color="error" /></ListItemIcon>Pause company</MenuItem>,
        ]}
      </Menu>

      <Dialog open={!!act} onClose={() => !busy && setAct(null)} maxWidth="xs" fullWidth>
        <DialogTitle>
          {act?.kind === 'trial' && 'Give more trial days'}
          {act?.kind === 'plan' && 'Change plan'}
          {act?.kind === 'notes' && 'Notes'}
          {act?.kind === 'pause' && 'Pause this company?'}
          {act?.kind === 'restore' && 'Restart this company?'}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{act?.company.name}</Typography>
          {act?.kind === 'trial' && <TextField autoFocus fullWidth type="number" label="Extra days" value={val} onChange={(e) => setVal(e.target.value)} helperText="Added to the trial end, or from today if it has ended. 1 to 90 days." inputProps={{ min: 1, max: 90 }} />}
          {act?.kind === 'plan' && (
            <TextField select fullWidth label="Plan" value={val} onChange={(e) => setVal(e.target.value)} helperText="Changes the limits only. It does not make a bill or change the paid-until date.">
              {plans.map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
            </TextField>
          )}
          {act?.kind === 'notes' && <TextField autoFocus fullWidth multiline minRows={4} label="Notes for your team" value={val} onChange={(e) => setVal(e.target.value)} inputProps={{ maxLength: 2000 }} />}
          {act?.kind === 'pause' && <Alert severity="warning">Their team will not be able to sign in until you restart the company. Their data stays as it is.</Alert>}
          {act?.kind === 'restore' && <Alert severity="info">Their team can sign in again. If their paid period has ended, they get 7 more trial days.</Alert>}
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setAct(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" color={act?.kind === 'pause' ? 'error' : 'primary'} onClick={apply} disabled={busy}>
            {act?.kind === 'pause' ? 'Pause' : act?.kind === 'restore' ? 'Restart' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function PlansEditor({ plans, onSaved }: { plans: SaasPlan[]; onSaved: () => void }) {
  const notify = useNotify();
  const [rows, setRows] = useState(() => plans.map((p) => ({ ...p, featuresText: p.features.join('\n') })));
  const [saving, setSaving] = useState<string | null>(null);
  useEffect(() => setRows(plans.map((p) => ({ ...p, featuresText: p.features.join('\n') }))), [plans]);

  const set = (id: string, patch: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const save = async (r: (typeof rows)[number]) => {
    setSaving(r.id);
    try {
      await api.platformUpdatePlan(r.id, {
        name: r.name.trim(),
        priceMonthly: Number(r.priceMonthly) || 0,
        priceYearly: Number(r.priceYearly) || 0,
        maxUsers: Math.max(0, Math.round(Number(r.maxUsers) || 0)),
        maxLeads: Math.max(0, Math.round(Number(r.maxLeads) || 0)),
        features: r.featuresText.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12),
        isActive: r.isActive,
      });
      notify(`${r.name} plan saved`, 'success');
      onSaved();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <Alert severity="info" sx={{ mb: 2 }}>Prices are before GST. 0 in a limit means no limit. Bills already made keep their amounts. Payments stay in test mode until a live payment account is added.</Alert>
      <Grid container spacing={2}>
        {rows.map((r) => (
          <Grid item xs={12} md={6} lg={3} key={r.id}>
            <Card sx={{ p: 2.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Typography variant="overline" color="text.secondary">{r.id}</Typography>
                <Tooltip title={r.isActive ? 'Shown to companies' : 'Hidden from companies'}><Switch size="small" checked={r.isActive} onChange={(e) => set(r.id, { isActive: e.target.checked })} inputProps={{ 'aria-label': `${r.name} shown` }} /></Tooltip>
              </Stack>
              <Stack spacing={1.5}>
                <TextField size="small" label="Name" value={r.name} onChange={(e) => set(r.id, { name: e.target.value })} />
                <Stack direction="row" spacing={1}>
                  <TextField size="small" type="number" label="Monthly ₹" value={r.priceMonthly} onChange={(e) => set(r.id, { priceMonthly: Number(e.target.value) })} />
                  <TextField size="small" type="number" label="Yearly ₹" value={r.priceYearly} onChange={(e) => set(r.id, { priceYearly: Number(e.target.value) })} />
                </Stack>
                <Stack direction="row" spacing={1}>
                  <TextField size="small" type="number" label="Team members" value={r.maxUsers} onChange={(e) => set(r.id, { maxUsers: Number(e.target.value) })} />
                  <TextField size="small" type="number" label="Leads" value={r.maxLeads} onChange={(e) => set(r.id, { maxLeads: Number(e.target.value) })} />
                </Stack>
                <TextField size="small" multiline minRows={3} label="Features (one per line)" value={r.featuresText} onChange={(e) => set(r.id, { featuresText: e.target.value })} />
                <Button variant="outlined" onClick={() => save(r)} disabled={saving === r.id || r.name.trim().length < 2}>{saving === r.id ? 'Saving…' : 'Save plan'}</Button>
              </Stack>
            </Card>
          </Grid>
        ))}
      </Grid>
    </>
  );
}
