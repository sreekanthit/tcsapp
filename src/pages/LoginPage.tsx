/**
 * Sign-in screen.
 * In demo mode (no server) two demo accounts are available and shown on screen.
 */
import fullLogoUrl from '../assets/brand/logo-full.png';
import { BRAND } from '../features/brand';
import { useState, type FormEvent } from 'react';
import { Link as RouterLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Card, CircularProgress, Link, Stack, TextField, Typography } from '@mui/material';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { login } from '../features/app/authSlice';
import { Logo } from '../components/layout/Logo';
import { brand } from '../theme';

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, error, backend } = useAppSelector((s) => s.auth);
  const [email, setEmail] = useState(backend === 'demo' ? 'admin@cubikspaces.in' : '');
  const [password, setPassword] = useState(backend === 'demo' ? 'admin123' : '');
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);

  if (user) return <Navigate to={(location.state as { from?: string })?.from ?? '/'} replace />;

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!emailOk || password.length < 4) return;
    setBusy(true);
    const res = await dispatch(login({ email, password }));
    setBusy(false);
    if (login.fulfilled.match(res)) navigate('/');
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr' } }}>
      <Box sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', justifyContent: 'space-between', p: 6, color: '#fff', background: `linear-gradient(150deg, ${brand.charcoal} 0%, #3a3329 60%, #5a4a36 100%)` }}>
        <Box component="img" src={fullLogoUrl} alt="The Cubik Spaces, Interiors & Architecture" sx={{ width: 230, height: 'auto', display: 'block' }} />
        <Box>
          <Typography variant="h2" sx={{ fontSize: 50, lineHeight: 1.05, mb: 2 }}>
            Design kitchens, wardrobes
            <br />
            and homes live, with your client.
          </Typography>
          <Typography sx={{ opacity: 0.75, maxWidth: 460 }}>
            Change sizes, finishes, lights and doors in real time, show the 3D design in presentation mode, and send a quotation before the meeting ends.
          </Typography>
        </Box>
        <Typography variant="caption" sx={{ opacity: 0.6 }}>© {new Date().getFullYear()} {BRAND.name} · {BRAND.phone}</Typography>
      </Box>

      <Box sx={{ display: 'grid', placeItems: 'center', p: 3 }}>
        <Card sx={{ width: '100%', maxWidth: 400, p: 4 }}>
          <Box sx={{ display: { md: 'none' }, mb: 3 }}>
            <Logo />
          </Box>
          <Typography variant="h4" sx={{ mb: 0.5 }}>Sign in</Typography>
          <Typography color="text.secondary" sx={{ mb: 3, fontSize: 14 }}>Designer & admin portal</Typography>
          <Stack component="form" spacing={2} onSubmit={submit} noValidate>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={touched && !emailOk} helperText={touched && !emailOk ? 'Enter a valid email address' : ' '} autoComplete="username" fullWidth />
            <TextField label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} error={touched && password.length < 4} helperText={touched && password.length < 4 ? 'Password is too short' : ' '} autoComplete="current-password" fullWidth />
            <Button type="submit" variant="contained" size="large" disabled={busy}>
              {busy ? <CircularProgress size={22} color="inherit" /> : 'Sign in'}
            </Button>
          </Stack>
          {backend === 'server' && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 3, textAlign: 'center' }}>
              New interiors company? <Link component={RouterLink} to="/signup" data-testid="signup-link">Create a company account</Link>
            </Typography>
          )}
          {backend === 'demo' && (
            <Alert severity="info" sx={{ mt: 3, fontSize: 13 }}>
              <b>Demo mode</b> (no server connected). Data is saved in this browser.
              <br />Admin: admin@cubikspaces.in / admin123
              <br />Designer: designer@cubikspaces.in / designer123
            </Alert>
          )}
        </Card>
      </Box>
    </Box>
  );
}
