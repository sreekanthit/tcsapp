/**
 * A slim line under the top bar for companies using the app as a service:
 * days left in the free trial, or that the plan has ended and work is read-only.
 * The Cubik Spaces itself never sees it.
 */
import { Alert, Button } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useAppSelector } from '../../hooks/store';

export function TrialBanner() {
  const company = useAppSelector((s) => s.auth.company);
  const navigate = useNavigate();
  if (!company || company.isOwner) return null;
  const a = company.access;
  const goPlan = (
    <Button size="small" color="inherit" variant="outlined" onClick={() => navigate('/subscription')} sx={{ whiteSpace: 'nowrap' }}>
      See plans
    </Button>
  );
  if (a.state === 'trial') {
    if ((a.daysLeft ?? 0) > 7) return null;
    return (
      <Alert severity="info" action={goPlan} sx={{ mx: { xs: 2, md: 3 }, mt: 2, borderRadius: 2 }} data-testid="trial-banner">
        Your free trial has {a.daysLeft} day{a.daysLeft === 1 ? '' : 's'} left. Pick a plan to keep working without a break.
      </Alert>
    );
  }
  if (a.state === 'expired' || a.state === 'grace' || a.state === 'paused') {
    return (
      <Alert severity={a.state === 'grace' ? 'warning' : 'error'} action={a.state === 'paused' ? undefined : goPlan} sx={{ mx: { xs: 2, md: 3 }, mt: 2, borderRadius: 2 }} data-testid="trial-banner">
        {a.message}
      </Alert>
    );
  }
  return null;
}
