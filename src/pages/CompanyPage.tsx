/**
 * Company profile: the name, logo and colours shown on every screen and printed
 * on quotation PDFs. Administrators of each company manage their own.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Card, CircularProgress, Grid, Stack, TextField, Tooltip, Typography } from '@mui/material';
import UploadIcon from '@mui/icons-material/FileUploadOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import PriceIcon from '@mui/icons-material/PriceChangeOutlined';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { authActions } from '../features/app/authSlice';
import { api } from '../services/api';
import { alpha, initials } from '../features/brand';
import type { Company } from '../types';

const SWATCHES: { name: string; primary: string; accent: string }[] = [
  { name: 'Charcoal & gold', primary: '#252525', accent: '#C6A77B' },
  { name: 'Navy & sand', primary: '#1F2A44', accent: '#D4B483' },
  { name: 'Forest & brass', primary: '#1E3B32', accent: '#C9A45C' },
  { name: 'Plum & rose', primary: '#3B2338', accent: '#D9A5A0' },
  { name: 'Slate & teal', primary: '#2B3440', accent: '#5FB3A8' },
  { name: 'Walnut & cream', primary: '#3E2C23', accent: '#E3C9A0' },
];

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Shrinks a picture to at most 480 px wide and returns a PNG (or JPEG if still large). */
async function logoDataUrl(file: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error('Please choose a PNG or JPG picture.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Could not read that picture.'));
      i.src = url;
    });
    const scale = Math.min(1, 480 / img.width, 240 / img.height);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    let out = c.toDataURL('image/png');
    if (out.length > 400_000) out = c.toDataURL('image/jpeg', 0.88);
    if (out.length > 400_000) throw new Error('That logo is too large. Please use a smaller picture.');
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function CompanyPage() {
  const notify = useNotify();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const company = useAppSelector((s) => s.auth.company);
  const [f, setF] = useState<Pick<Company, 'name' | 'tagline' | 'email' | 'phone' | 'city' | 'logo' | 'primaryColor' | 'accentColor'> | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .getCompany()
      .then(({ company: c }) => setF({ name: c.name, tagline: c.tagline, email: c.email, phone: c.phone, city: c.city, logo: c.logo, primaryColor: c.primaryColor, accentColor: c.accentColor }))
      .catch((e) => notify((e as Error).message, 'error'));
  }, [notify]);

  if (!f) return <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 300 }}><CircularProgress color="secondary" /></Box>;

  const nameOk = f.name.trim().length >= 2;
  const coloursOk = HEX.test(f.primaryColor) && HEX.test(f.accentColor);

  const pickLogo = async (file?: File) => {
    if (!file) return;
    try {
      setF({ ...f, logo: await logoDataUrl(file) });
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const save = async () => {
    if (!nameOk || !coloursOk) return;
    setBusy(true);
    try {
      const saved = await api.updateCompany({ ...f, name: f.name.trim(), tagline: f.tagline.trim(), onboarding: { brand: true } });
      dispatch(authActions.setCompany(saved));
      notify('Company profile saved. Screens and PDFs now use it.', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const colourField = (k: 'primaryColor' | 'accentColor', label: string, help: string) => (
    <Stack direction="row" spacing={1.5} alignItems="center">
      <Box component="input" type="color" value={HEX.test(f[k]) ? f[k] : '#000000'} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value.toUpperCase() })} aria-label={label} sx={{ width: 48, height: 40, border: 0, p: 0, bgcolor: 'transparent', cursor: 'pointer' }} />
      <TextField size="small" label={label} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value.trim() })} error={!HEX.test(f[k])} helperText={HEX.test(f[k]) ? help : 'Use a colour like #C6A77B'} sx={{ flex: 1 }} />
    </Stack>
  );

  return (
    <>
      <PageHeader
        title="Company Profile"
        subtitle="Your name, logo and colours on every screen and quotation PDF"
        actions={<Button variant="contained" onClick={save} disabled={busy || !nameOk || !coloursOk} data-testid="company-save">{busy ? 'Saving…' : 'Save changes'}</Button>}
      />
      {company?.isOwner && <Alert severity="info" sx={{ mb: 2 }}>This is The Cubik Spaces, the company that owns the app. Leave the logo empty to keep the gold cube mark.</Alert>}
      <Grid container spacing={3}>
        <Grid item xs={12} md={7}>
          <Card sx={{ p: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 2 }}>Logo</Typography>
            <Stack direction="row" spacing={2.5} alignItems="center" sx={{ mb: 3 }}>
              <Box sx={{ width: 150, height: 90, borderRadius: 2, border: '1px dashed', borderColor: 'divider', display: 'grid', placeItems: 'center', bgcolor: '#faf8f4', overflow: 'hidden' }}>
                {f.logo ? <Box component="img" src={f.logo} alt="Company logo" sx={{ maxWidth: '90%', maxHeight: '80%', objectFit: 'contain' }} /> : <Typography variant="caption" color="text.secondary">No logo yet</Typography>}
              </Box>
              <Stack spacing={1}>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { pickLogo(e.target.files?.[0]); e.target.value = ''; }} data-testid="logo-input" />
                <Button variant="outlined" startIcon={<UploadIcon />} onClick={() => fileRef.current?.click()}>Upload logo</Button>
                {f.logo && <Button color="inherit" startIcon={<DeleteIcon />} onClick={() => setF({ ...f, logo: null })}>Remove</Button>}
                <Typography variant="caption" color="text.secondary">PNG or JPG. A wide logo on a plain background prints best.</Typography>
              </Stack>
            </Stack>

            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Details</Typography>
            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={12} sm={7}><TextField fullWidth label="Company name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={!nameOk} helperText={nameOk ? ' ' : 'Please enter the company name'} inputProps={{ maxLength: 120 }} /></Grid>
              <Grid item xs={12} sm={5}><TextField fullWidth label="Tagline" value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} helperText="Under the name, e.g. Interiors & Architecture" inputProps={{ maxLength: 60 }} /></Grid>
              <Grid item xs={12} sm={5}><TextField fullWidth label="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputProps={{ maxLength: 20 }} /></Grid>
              <Grid item xs={12} sm={3}><TextField fullWidth label="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Grid>
            </Grid>

            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Colours</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
              {SWATCHES.map((s) => {
                const on = f.primaryColor.toLowerCase() === s.primary.toLowerCase() && f.accentColor.toLowerCase() === s.accent.toLowerCase();
                return (
                  <Tooltip key={s.name} title={s.name}>
                    <Box component="button" type="button" onClick={() => setF({ ...f, primaryColor: s.primary, accentColor: s.accent })} aria-label={s.name} aria-pressed={on} sx={{ width: 44, height: 44, borderRadius: '12px', border: on ? '2px solid' : '1px solid', borderColor: on ? 'text.primary' : 'divider', p: 0.5, cursor: 'pointer', bgcolor: 'transparent' }}>
                      <Box sx={{ width: '100%', height: '100%', borderRadius: '8px', background: `linear-gradient(135deg, ${s.primary} 55%, ${s.accent} 55%)` }} />
                    </Box>
                  </Tooltip>
                );
              })}
            </Stack>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>{colourField('primaryColor', 'Main colour', 'Menu and buttons')}</Grid>
              <Grid item xs={12} sm={6}>{colourField('accentColor', 'Highlight colour', 'Selected menu item and badges')}</Grid>
            </Grid>
          </Card>
        </Grid>

        <Grid item xs={12} md={5}>
          <Card sx={{ p: 3, position: 'sticky', top: 16 }}>
            <Typography variant="subtitle2" sx={{ mb: 2 }}>Preview</Typography>
            <Box sx={{ borderRadius: 3, overflow: 'hidden', display: 'flex', border: '1px solid', borderColor: 'divider', minHeight: 220 }}>
              <Box sx={{ width: 170, bgcolor: HEX.test(f.primaryColor) ? f.primaryColor : '#252525', color: '#fff', p: 1.5 }}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
                  {f.logo ? <Box component="img" src={f.logo} alt="" sx={{ height: 28, maxWidth: 60, objectFit: 'contain', borderRadius: '4px' }} /> : <Box sx={{ width: 28, height: 28, borderRadius: '8px', bgcolor: alpha(f.accentColor, 0.2), color: f.accentColor, display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 800 }}>{initials(f.name || 'C')}</Box>}
                  <Typography noWrap sx={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8 }}>{f.name || 'Your company'}</Typography>
                </Stack>
                {['Dashboard', 'Leads', 'Quotations', 'Payments'].map((t, i) => (
                  <Box key={t} sx={{ fontSize: 11.5, px: 1, py: 0.7, mb: 0.4, borderRadius: '6px', color: i === 1 ? '#fff' : 'rgba(255,255,255,0.65)', bgcolor: i === 1 ? alpha(f.accentColor, 0.18) : 'transparent', borderLeft: i === 1 ? `3px solid ${f.accentColor}` : '3px solid transparent' }}>{t}</Box>
                ))}
              </Box>
              <Box sx={{ flex: 1, p: 2, bgcolor: '#F8F7F4' }}>
                <Box sx={{ height: 10, width: '60%', bgcolor: '#e8e2d8', borderRadius: 1, mb: 1.5 }} />
                <Box sx={{ height: 54, bgcolor: '#fff', borderRadius: 2, mb: 1.5, border: '1px solid #eee' }} />
                <Box sx={{ display: 'inline-block', px: 1.5, py: 0.6, borderRadius: '8px', bgcolor: f.primaryColor, color: '#fff', fontSize: 11, fontWeight: 600 }}>New quotation</Box>
                <Box sx={{ display: 'inline-block', ml: 1, px: 1, py: 0.3, borderRadius: '10px', bgcolor: f.accentColor, color: f.primaryColor, fontSize: 10, fontWeight: 700 }}>3 new</Box>
              </Box>
            </Box>
            <Alert severity="info" icon={<PriceIcon />} sx={{ mt: 2 }} action={<Button size="small" color="inherit" onClick={() => navigate('/pricing')}>Open</Button>}>
              The address, GSTIN and bank details printed on quotations are set in Price Management.
            </Alert>
          </Card>
        </Grid>
      </Grid>
    </>
  );
}
