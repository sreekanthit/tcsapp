/**
 * Subscription: the company's plan, trial days left, usage against the plan's
 * limits, plan cards (monthly or yearly) and past plan bills.
 *
 * Payments run in TEST MODE: no card is asked for and no money is taken.
 */
import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Card, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, LinearProgress, Stack, Table, TableBody, TableCell, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/CheckRounded';
import ScienceIcon from '@mui/icons-material/ScienceOutlined';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { authActions } from '../features/app/authSlice';
import { api } from '../services/api';
import { formatDate, formatINR } from '../utils/format';
import type { SaasPlan, SubscriptionInfo } from '../types';

const STATE_LABEL: Record<string, { label: string; color: 'default' | 'success' | 'warning' | 'error' | 'info' | 'secondary' }> = {
  owner: { label: 'App owner', color: 'secondary' },
  trial: { label: 'Free trial', color: 'info' },
  active: { label: 'Active', color: 'success' },
  grace: { label: 'Renewal due', color: 'warning' },
  expired: { label: 'Ended', color: 'error' },
  paused: { label: 'Paused', color: 'error' },
};

function Meter({ label, used, max }: { label: string; used: number; max: number }) {
  const pct = max ? Math.min(100, (used / max) * 100) : 0;
  return (
    <Box>
      <Stack direction="row" justifyContent="space-between"><Typography variant="body2">{label}</Typography><Typography variant="body2" sx={{ fontWeight: 600 }}>{max ? `${used} of ${max}` : `${used} (no limit)`}</Typography></Stack>
      <LinearProgress variant="determinate" value={max ? pct : 6} color={pct >= 90 ? 'warning' : 'secondary'} sx={{ height: 6, borderRadius: 3, mt: 0.5 }} />
    </Box>
  );
}

export default function SubscriptionPage() {
  const notify = useNotify();
  const dispatch = useAppDispatch();
  const isAdmin = useAppSelector((s) => s.auth.user?.role === 'admin');
  const [info, setInfo] = useState<SubscriptionInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [pick, setPick] = useState<SaasPlan | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.subscription().then((r) => { setInfo(r); setError(null); }).catch((e) => setError((e as Error).message));
  }, []);
  useEffect(load, [load]);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!info) return <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 300 }}><CircularProgress color="secondary" /></Box>;

  const c = info.company;
  const plan = info.plans.find((p) => p.id === c.planId);
  const st = STATE_LABEL[c.access.state] ?? STATE_LABEL.active;
  const price = (p: SaasPlan) => (cycle === 'monthly' ? p.priceMonthly : p.priceYearly);
  const gst = (n: number) => Math.round(n * info.gstPercent) / 100;

  const confirm = async () => {
    if (!pick) return;
    setBusy(true);
    try {
      const r = await api.checkout(pick.id, cycle);
      dispatch(authActions.setCompany(r.company));
      notify(`${pick.name} plan is on. Test bill ${r.invoice.number} saved. No money was taken.`, 'success');
      setPick(null);
      load();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (c.isOwner) {
    return (
      <>
        <PageHeader title="Subscription" subtitle="Plans for companies that use the app" />
        <Alert severity="info">The Cubik Spaces owns the app, so it needs no plan. Other companies' plans and prices are managed under Super Admin.</Alert>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Subscription" subtitle="Your plan, usage and plan bills" />
      {info.paymentsMode === 'test' && (
        <Alert severity="warning" icon={<ScienceIcon />} sx={{ mb: 2 }} data-testid="test-mode-note">
          Payments are in test mode. Choosing a plan switches it on straight away and saves a test bill, but no card is asked for and no money is taken.
        </Alert>
      )}
      {c.access.message && <Alert severity={c.access.state === 'grace' ? 'warning' : 'error'} sx={{ mb: 2 }}>{c.access.message}</Alert>}

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={5}>
          <Card sx={{ p: 3, height: '100%' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
              <Box>
                <Typography variant="overline" color="text.secondary">Current plan</Typography>
                <Typography variant="h4">{plan?.name ?? c.planId}</Typography>
              </Box>
              <Chip label={st.label} color={st.color} data-testid="plan-state" />
            </Stack>
            <Typography color="text.secondary" sx={{ mt: 1, mb: 2.5 }}>
              {c.access.state === 'trial' && `${c.access.daysLeft} day${c.access.daysLeft === 1 ? '' : 's'} of your free trial left${c.trialEndsAt ? `, until ${formatDate(c.trialEndsAt)}` : ''}.`}
              {(c.access.state === 'active' || c.access.state === 'grace') && c.paidUntil && `Paid ${c.billingCycle === 'yearly' ? 'yearly' : 'monthly'} until ${formatDate(c.paidUntil)}.`}
              {c.access.state === 'expired' && 'Your work is safe and can still be viewed. Pick a plan to keep adding work.'}
              {c.access.state === 'paused' && 'Please contact The Cubik Spaces.'}
            </Typography>
            <Stack spacing={1.8}>
              <Meter label="Team members" used={info.usage.users} max={plan?.maxUsers ?? 0} />
              <Meter label="Leads" used={info.usage.leads} max={plan?.maxLeads ?? 0} />
              <Typography variant="body2" color="text.secondary">{info.usage.quotations} quotations made</Typography>
            </Stack>
          </Card>
        </Grid>
        <Grid item xs={12} md={7}>
          <Card sx={{ p: 3, height: '100%' }}>
            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Plan bills</Typography>
            {info.invoices.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No plan bills yet.</Typography>
            ) : (
              <Table size="small">
                <TableHead><TableRow><TableCell>Bill</TableCell><TableCell>Plan</TableCell><TableCell>Period</TableCell><TableCell align="right">Total</TableCell><TableCell>Status</TableCell></TableRow></TableHead>
                <TableBody>
                  {info.invoices.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell>{i.number}</TableCell>
                      <TableCell sx={{ textTransform: 'capitalize' }}>{i.planId} · {i.cycle}</TableCell>
                      <TableCell>{formatDate(i.periodStart)} to {formatDate(i.periodEnd)}</TableCell>
                      <TableCell align="right">{formatINR(i.total)}</TableCell>
                      <TableCell><Chip size="small" label={i.status === 'test_paid' ? 'Test, no money taken' : i.status} color={i.status === 'paid' ? 'success' : 'default'} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </Grid>
      </Grid>

      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
        <Typography variant="h5">Plans</Typography>
        <ToggleButtonGroup size="small" exclusive value={cycle} onChange={(_, v) => v && setCycle(v)}>
          <ToggleButton value="monthly">Monthly</ToggleButton>
          <ToggleButton value="yearly">Yearly (2 months free)</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <Grid container spacing={2.5}>
        {info.plans.filter((p) => p.id !== 'trial').map((p) => {
          const current = p.id === c.planId && c.access.state !== 'trial' && c.access.state !== 'expired';
          const popular = p.id === 'professional';
          return (
            <Grid item xs={12} sm={6} lg={4} key={p.id}>
              <Card sx={{ p: 3, height: '100%', display: 'flex', flexDirection: 'column', borderColor: popular ? 'secondary.main' : undefined, borderWidth: popular ? 2 : 1 }} data-testid={`plan-${p.id}`}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="h5">{p.name}</Typography>
                  {popular && <Chip size="small" color="secondary" label="Most chosen" />}
                </Stack>
                <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 36, fontWeight: 700, mt: 1 }}>
                  {formatINR(price(p))}
                  <Typography component="span" color="text.secondary" sx={{ fontSize: 14, ml: 0.5 }}>/{cycle === 'monthly' ? 'month' : 'year'} + GST</Typography>
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  {p.maxUsers ? `Up to ${p.maxUsers} team members` : 'Any number of team members'} · {p.maxLeads ? `${p.maxLeads} leads` : 'no lead limit'}
                </Typography>
                <Stack spacing={0.8} sx={{ flex: 1, mb: 2 }}>
                  {p.features.map((ft) => (
                    <Stack key={ft} direction="row" spacing={1} alignItems="flex-start"><CheckIcon sx={{ fontSize: 18, color: 'success.main', mt: 0.2 }} /><Typography variant="body2">{ft}</Typography></Stack>
                  ))}
                </Stack>
                <Button variant={popular ? 'contained' : 'outlined'} color={popular ? 'secondary' : 'primary'} disabled={!isAdmin || (current && c.billingCycle === cycle)} onClick={() => setPick(p)} data-testid={`choose-${p.id}`}>
                  {current && c.billingCycle === cycle ? 'Your plan' : current ? `Switch to ${cycle}` : `Choose ${p.name}`}
                </Button>
              </Card>
            </Grid>
          );
        })}
      </Grid>
      {!isAdmin && <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Only your company's administrators can change the plan.</Typography>}

      <Dialog open={!!pick} onClose={() => !busy && setPick(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Switch to {pick?.name}</DialogTitle>
        <DialogContent>
          {pick && (
            <Stack spacing={1.2}>
              <Alert severity="warning" icon={<ScienceIcon />}>Test mode: no card is asked for and no money is taken. A test bill is saved so you can see how billing works.</Alert>
              <Stack direction="row" justifyContent="space-between"><Typography>Plan ({cycle})</Typography><Typography>{formatINR(price(pick))}</Typography></Stack>
              <Stack direction="row" justifyContent="space-between"><Typography>GST {info.gstPercent}%</Typography><Typography>{formatINR(gst(price(pick)))}</Typography></Stack>
              <Stack direction="row" justifyContent="space-between" sx={{ borderTop: '1px solid', borderColor: 'divider', pt: 1 }}><Typography sx={{ fontWeight: 700 }}>Total</Typography><Typography sx={{ fontWeight: 700 }}>{formatINR(price(pick) + gst(price(pick)))}</Typography></Stack>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setPick(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={confirm} disabled={busy} data-testid="confirm-plan">{busy ? 'Switching…' : 'Switch plan (test)'}</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
