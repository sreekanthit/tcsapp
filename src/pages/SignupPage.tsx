/**
 * Company sign-up: an interiors company creates its own account and starts a
 * free trial. Its data is kept separate from every other company.
 */
import fullLogoUrl from '../assets/brand/logo-full.png';
import { useState, type FormEvent } from 'react';
import { Link as RouterLink, Navigate, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Card, CircularProgress, Grid, Link, Stack, TextField, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/CheckCircleRounded';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { signup } from '../features/app/authSlice';
import { brand } from '../theme';

const POINTS = [
  'Leads, follow ups, design codes and quotations in one place',
  'Kitchen, wardrobe and full house 3D designers',
  'Your own logo and colours on every screen and PDF',
  'Your data stays private to your company',
];

export default function SignupPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { user, error, backend } = useAppSelector((s) => s.auth);
  const [f, setF] = useState({ companyName: '', city: '', phone: '', name: '', email: '', password: '' });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const errs: Record<string, string> = {};
  if (f.companyName.trim().length < 2) errs.companyName = 'Please enter your company name';
  if (f.name.trim().length < 2) errs.name = 'Please enter your name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) errs.email = 'Enter a valid email address';
  if (f.password.length < 8) errs.password = 'Use at least 8 characters';
  if (f.phone && !/^[+\d][\d\s-]{6,18}$/.test(f.phone.trim())) errs.phone = 'Enter a valid phone number';
  const show = (k: string) => (touched && errs[k] ? errs[k] : ' ');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const res = await dispatch(signup({ ...f, companyName: f.companyName.trim(), name: f.name.trim(), email: f.email.trim(), city: f.city.trim() || undefined, phone: f.phone.trim() || undefined }));
    setBusy(false);
    if (signup.fulfilled.match(res)) navigate('/', { replace: true });
  };

  const field = (k: keyof typeof f, label: string, extra: Record<string, unknown> = {}) => (
    <TextField label={label} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} error={touched && !!errs[k]} helperText={show(k)} fullWidth {...extra} />
  );

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1.1fr' } }}>
      <Box sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', justifyContent: 'space-between', p: 6, color: '#fff', background: `linear-gradient(150deg, ${brand.charcoal} 0%, #3a3329 60%, #5a4a36 100%)` }}>
        <Box component="img" src={fullLogoUrl} alt="The Cubik Spaces, Interiors & Architecture" sx={{ width: 200, height: 'auto', display: 'block' }} />
        <Box>
          <Typography variant="overline" sx={{ color: brand.beige }}>For interior design companies</Typography>
          <Typography variant="h2" sx={{ fontSize: 44, lineHeight: 1.08, mb: 2.5 }}>
            Run your whole interiors business on one app.
          </Typography>
          <Stack spacing={1.2}>
            {POINTS.map((p) => (
              <Stack key={p} direction="row" spacing={1.2} alignItems="center">
                <CheckIcon sx={{ color: brand.beige, fontSize: 20 }} />
                <Typography sx={{ opacity: 0.85 }}>{p}</Typography>
              </Stack>
            ))}
          </Stack>
        </Box>
        <Typography variant="caption" sx={{ opacity: 0.6 }}>Free for 14 days. No card needed to start.</Typography>
      </Box>

      <Box sx={{ display: 'grid', placeItems: 'center', p: 3 }}>
        <Card sx={{ width: '100%', maxWidth: 520, p: { xs: 3, md: 4 } }}>
          <Typography variant="h4" sx={{ mb: 0.5 }}>Create your company account</Typography>
          <Typography color="text.secondary" sx={{ mb: 3, fontSize: 14 }}>Start a free 14 day trial. You become the administrator and can add your team after.</Typography>
          {backend !== 'server' ? (
            <Alert severity="info">Company sign-up needs the app's server. The online demo shows The Cubik Spaces only.</Alert>
          ) : (
            <Box component="form" onSubmit={submit} noValidate>
              {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
              <Typography variant="overline" color="text.secondary">Company</Typography>
              <Grid container columnSpacing={2}>
                <Grid item xs={12}>{field('companyName', 'Company name', { autoFocus: true, inputProps: { 'data-testid': 'signup-company' } })}</Grid>
                <Grid item xs={12} sm={6}>{field('city', 'City')}</Grid>
                <Grid item xs={12} sm={6}>{field('phone', 'Company phone', { type: 'tel' })}</Grid>
              </Grid>
              <Typography variant="overline" color="text.secondary">You (administrator)</Typography>
              <Grid container columnSpacing={2}>
                <Grid item xs={12}>{field('name', 'Your name', { autoComplete: 'name' })}</Grid>
                <Grid item xs={12} sm={6}>{field('email', 'Work email', { type: 'email', autoComplete: 'username' })}</Grid>
                <Grid item xs={12} sm={6}>{field('password', 'Password', { type: 'password', autoComplete: 'new-password' })}</Grid>
              </Grid>
              <Button type="submit" variant="contained" size="large" fullWidth disabled={busy} sx={{ mt: 1 }} data-testid="signup-submit">
                {busy ? <CircularProgress size={22} color="inherit" /> : 'Start free trial'}
              </Button>
            </Box>
          )}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 3, textAlign: 'center' }}>
            Already have an account? <Link component={RouterLink} to="/login">Sign in</Link>
          </Typography>
        </Card>
      </Box>
    </Box>
  );
}
