/**
 * "Getting started" card for a company that has just joined the app: five steps
 * from adding its logo to sending its first quotation. Hidden for The Cubik
 * Spaces, once every step is done, or when the company closes it.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Card, IconButton, LinearProgress, Stack, Tooltip, Typography } from '@mui/material';
import DoneIcon from '@mui/icons-material/CheckCircleRounded';
import TodoIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { authActions, refreshCompany } from '../../features/app/authSlice';
import { api } from '../../services/api';
import type { CompanyUsage } from '../../types';

export function GettingStarted() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const company = useAppSelector((s) => s.auth.company);
  const isAdmin = useAppSelector((s) => s.auth.user?.role === 'admin');
  const gstin = useAppSelector((s) => s.pricing.rules.company?.gstin ?? '');
  const [usage, setUsage] = useState<CompanyUsage | null>(null);
  const show = !!company && !company.isOwner && !company.onboarding?.dismissed;

  useEffect(() => {
    if (!show) return;
    dispatch(refreshCompany());
    api.getCompany().then((r) => setUsage(r.usage)).catch(() => undefined);
  }, [show, dispatch]);

  if (!show || !usage) return null;
  const ob = company.onboarding ?? {};
  const steps = [
    { key: 'brand', title: 'Add your logo and colours', text: 'They show on every screen and on quotation PDFs', done: !!(ob.brand || company.logo), to: '/company', admin: true },
    { key: 'prices', title: 'Set your rates and company details', text: 'Address, GSTIN, rates per sq.ft and quotation terms', done: !!(ob.prices || (gstin.trim() && !/not set/i.test(gstin))), to: '/pricing', admin: true },
    { key: 'team', title: 'Add a team member', text: 'Designers and sales people sign in with their own email', done: usage.users > 1, to: '/admin', admin: true },
    { key: 'lead', title: 'Add your first lead', text: 'Type one in, or import your list', done: usage.leads > 0, to: '/leads' },
    { key: 'quote', title: 'Send your first quotation', text: 'From a design code, with your own logo on the PDF', done: usage.quotations > 0, to: '/journey-quotations' },
  ];
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;

  const dismiss = async () => {
    try {
      dispatch(authActions.setCompany(await api.updateCompany({ onboarding: { dismissed: true } })));
    } catch {
      /* ignore */
    }
  };

  return (
    <Card sx={{ p: 2.5 }} data-testid="getting-started">
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ mb: 1 }}>
        <Box>
          <Typography variant="h6">Welcome to the app, {company.name}</Typography>
          <Typography variant="body2" color="text.secondary">{done} of {steps.length} steps done. These take about ten minutes.</Typography>
        </Box>
        <Tooltip title="Hide this card"><IconButton size="small" onClick={dismiss} aria-label="Hide getting started"><CloseIcon fontSize="small" /></IconButton></Tooltip>
      </Stack>
      <LinearProgress variant="determinate" value={(done / steps.length) * 100} color="secondary" sx={{ height: 6, borderRadius: 3, mb: 2 }} />
      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={1.5}>
        {steps.map((s) => (
          <Box key={s.key} sx={{ flex: 1, p: 1.5, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: s.done ? 'rgba(77,124,90,0.06)' : '#fff', display: 'flex', flexDirection: 'column', gap: 0.8 }}>
            <Stack direction="row" spacing={1} alignItems="center">
              {s.done ? <DoneIcon sx={{ color: 'success.main', fontSize: 20 }} /> : <TodoIcon sx={{ color: 'text.disabled', fontSize: 20 }} />}
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{s.title}</Typography>
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>{s.text}</Typography>
            {!s.done && (!s.admin || isAdmin) && <Button size="small" variant="outlined" onClick={() => navigate(s.to)} sx={{ alignSelf: 'flex-start' }}>Start</Button>}
            {!s.done && s.admin && !isAdmin && <Typography variant="caption" color="text.secondary">Your administrator does this</Typography>}
          </Box>
        ))}
      </Stack>
    </Card>
  );
}
