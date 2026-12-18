/**
 * MATERIAL CATALOGUE
 * Everyone can browse. Administrators can add materials, upload texture
 * images, change prices and mark items in / out of stock.
 */
import { useRef, useState } from 'react';
import { Alert, Box, Button, Card, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, IconButton, InputAdornment, MenuItem, Slider, Stack, Switch, Tab, Tabs, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import UploadIcon from '@mui/icons-material/FileUploadOutlined';
import SearchIcon from '@mui/icons-material/SearchRounded';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { deleteMaterial, saveMaterial } from '../features/materials/materialsSlice';
import { CATEGORY_LABELS, HANDLE_FINISH_IDS } from '../features/materials/catalogue';
import { textureUrlFor } from '../three/materials/textures';
import { api } from '../services/api';
import { PageHeader } from '../components/common/PageHeader';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useNotify } from '../components/common/Notifier';
import { formatINR } from '../utils/format';
import { uid } from '../utils/id';
import type { FinishType, Material, MaterialCategory, TexturePattern } from '../types';

const FINISHES: FinishType[] = ['Matte', 'Super Matte', 'Suede', 'Gloss', 'High Gloss', 'Textured'];
const PATTERNS: TexturePattern[] = ['plain', 'wood', 'linen', 'stone', 'fluted', 'metal', 'terrazzo', 'geometric', 'floral', 'marble', 'cane', 'concrete', 'stripes', 'leather'];

export default function MaterialsPage() {
  const dispatch = useAppDispatch();
  const notify = useNotify();
  const materials = useAppSelector((s) => s.materials.items);
  // The catalogue is shared by every company; on the server only The Cubik Spaces team edits it.
  const isAdmin = useAppSelector((s) => s.auth.user?.role === 'admin' && (s.auth.backend !== 'server' || !!s.auth.user?.platformAdmin));
  const sharedNote = useAppSelector((s) => s.auth.backend === 'server' && !s.auth.user?.platformAdmin);
  const [cat, setCat] = useState<'all' | MaterialCategory>('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ m: Material; isNew: boolean } | null>(null);
  const [toDelete, setToDelete] = useState<Material | null>(null);

  const laminates = materials.filter((m) => !HANDLE_FINISH_IDS.includes(m.id));
  const q = query.trim().toLowerCase();
  const list = laminates.filter((m) => (cat === 'all' || m.category === cat) && (!q || `${m.name} ${m.brand} ${m.code}`.toLowerCase().includes(q)));

  const blank = (): Material => ({ id: uid('mat'), name: '', brand: '', code: '', category: cat === 'all' ? 'matte' : cat, finish: 'Matte', pricePerSqft: 0, available: true, color: '#d6c2a3', pattern: 'plain', roughness: 0.7 });

  return (
    <>
      <PageHeader
        title="Material Catalogue"
        subtitle={`${laminates.length} laminates & finishes${isAdmin ? ' · click a material to edit' : ''}`}
        actions={isAdmin && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({ m: blank(), isNew: true })}>Add material</Button>}
      />
      {sharedNote && <Alert severity="info" sx={{ mb: 2 }}>This material catalogue is shared by every company on the app and kept up to date by The Cubik Spaces. Your own rates are set in Price Management.</Alert>}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} sx={{ mb: 2 }}>
        <Tabs value={cat} onChange={(_, v) => setCat(v)} variant="scrollable" textColor="inherit" TabIndicatorProps={{ sx: { bgcolor: 'secondary.main' } }} sx={{ flex: 1 }}>
          <Tab value="all" label="All" />
          {(Object.keys(CATEGORY_LABELS) as MaterialCategory[]).map((c) => <Tab key={c} value={c} label={CATEGORY_LABELS[c]} />)}
        </Tabs>
        <TextField placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
      </Stack>

      <Grid container spacing={2}>
        {list.map((m) => (
          <Grid item xs={6} sm={4} md={3} lg={2.4} key={m.id}>
            <Card sx={{ height: '100%', opacity: m.available ? 1 : 0.6, cursor: isAdmin ? 'pointer' : 'default' }} onClick={() => isAdmin && setEditing({ m, isNew: false })}>
              <Box sx={{ aspectRatio: '1', backgroundImage: `url(${textureUrlFor(m)})`, backgroundSize: m.pattern === 'wood' ? '160%' : 'cover', position: 'relative' }}>
                {m.clearcoat ? <Box sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, rgba(255,255,255,0.45), rgba(255,255,255,0) 50%)' }} /> : null}
                <Chip size="small" label={m.available ? 'In stock' : 'Out of stock'} sx={{ position: 'absolute', left: 8, top: 8, height: 20, fontSize: 10.5, bgcolor: m.available ? 'rgba(77,124,90,0.9)' : 'rgba(120,120,120,0.9)', color: '#fff' }} />
                {isAdmin && (
                  <Stack direction="row" sx={{ position: 'absolute', right: 4, top: 4 }}>
                    <Tooltip title="Edit"><IconButton size="small" sx={{ bgcolor: 'rgba(255,255,255,0.85)' }} onClick={(e) => { e.stopPropagation(); setEditing({ m, isNew: false }); }}><EditIcon fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title="Delete"><IconButton size="small" sx={{ bgcolor: 'rgba(255,255,255,0.85)', ml: 0.5 }} onClick={(e) => { e.stopPropagation(); setToDelete(m); }}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
                  </Stack>
                )}
              </Box>
              <Box sx={{ p: 1.5 }}>
                <Typography sx={{ fontWeight: 600, fontSize: 14 }} noWrap>{m.name}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }} noWrap>{m.brand} · {m.code}</Typography>
                <Stack direction="row" justifyContent="space-between" sx={{ mt: 0.5 }}>
                  <Typography variant="caption">{m.finish}</Typography>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>{m.pricePerSqft ? `+${formatINR(m.pricePerSqft)}/sq.ft` : 'Included'}</Typography>
                </Stack>
              </Box>
            </Card>
          </Grid>
        ))}
        {!list.length && (
          <Grid item xs={12}>
            <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>No materials found.</Typography>
          </Grid>
        )}
      </Grid>

      {editing && (
        <MaterialEditor
          initial={editing.m}
          isNew={editing.isNew}
          onClose={() => setEditing(null)}
          onSave={async (m) => {
            const res = await dispatch(saveMaterial({ material: m, isNew: editing.isNew }));
            if (saveMaterial.fulfilled.match(res)) {
              notify('Material saved', 'success');
              setEditing(null);
            } else notify(res.error.message ?? 'Save failed', 'error');
          }}
        />
      )}
      <ConfirmDialog
        open={!!toDelete}
        title="Delete material?"
        message={`${toDelete?.name} will be removed from the catalogue. Saved designs using it will show the price without this laminate.`}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete) {
            const res = await dispatch(deleteMaterial(toDelete.id));
            notify(deleteMaterial.fulfilled.match(res) ? 'Material deleted' : res.error.message ?? 'Delete failed', deleteMaterial.fulfilled.match(res) ? 'success' : 'error');
          }
          setToDelete(null);
        }}
      />
    </>
  );
}

function MaterialEditor({ initial, isNew, onClose, onSave }: { initial: Material; isNew: boolean; onClose: () => void; onSave: (m: Material) => Promise<void> }) {
  const [m, setM] = useState<Material>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Material>(k: K, v: Material[K]) => setM((prev) => ({ ...prev, [k]: v }));

  const upload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      set('textureUrl', await api.uploadTexture(file));
    } catch (e) {
      setUploadError((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    const e: Record<string, string> = {};
    if (m.name.trim().length < 2) e.name = 'Required';
    if (!m.brand.trim()) e.brand = 'Required';
    if (!m.code.trim()) e.code = 'Required';
    if (!Number.isFinite(m.pricePerSqft) || m.pricePerSqft < 0 || m.pricePerSqft > 5000) e.price = '0 – 5000';
    if (!/^#[0-9a-f]{6}$/i.test(m.color)) e.color = 'Use #RRGGBB';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    await onSave({ ...m, name: m.name.trim(), brand: m.brand.trim(), code: m.code.trim() });
    setSaving(false);
  };

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{isNew ? 'Add material' : `Edit ${initial.name}`}</DialogTitle>
      <DialogContent>
        <Grid container spacing={3} sx={{ pt: 1 }}>
          <Grid item xs={12} md={4}>
            <Box sx={{ aspectRatio: '1', borderRadius: 2, backgroundImage: `url(${textureUrlFor(m)})`, backgroundSize: 'cover', border: 1, borderColor: 'divider', mb: 1.5 }} />
            <Button fullWidth variant="outlined" startIcon={uploading ? <CircularProgress size={16} /> : <UploadIcon />} disabled={uploading} onClick={() => fileRef.current?.click()}>
              Upload texture image
            </Button>
            {m.textureUrl && <Button fullWidth size="small" color="inherit" sx={{ mt: 0.5 }} onClick={() => set('textureUrl', undefined)}>Use generated texture</Button>}
            <input ref={fileRef} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
            {uploadError && <Alert severity="error" sx={{ mt: 1 }}>{uploadError}</Alert>}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Use a square, seamless photo of the laminate (approx. 600 × 600 mm area), JPG/PNG up to 8 MB.</Typography>
          </Grid>
          <Grid item xs={12} md={8}>
            <Grid container spacing={1.5}>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Material name *" value={m.name} onChange={(e) => set('name', e.target.value)} error={!!errors.name} helperText={errors.name ?? ' '} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Brand *" value={m.brand} onChange={(e) => set('brand', e.target.value)} error={!!errors.brand} helperText={errors.brand ?? ' '} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Material code *" value={m.code} onChange={(e) => set('code', e.target.value)} error={!!errors.code} helperText={errors.code ?? ' '} /></Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth select label="Category" value={m.category} onChange={(e) => set('category', e.target.value as MaterialCategory)} helperText=" ">
                  {(Object.keys(CATEGORY_LABELS) as MaterialCategory[]).map((c) => <MenuItem key={c} value={c}>{CATEGORY_LABELS[c]}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth select label="Finish type" value={m.finish} onChange={(e) => set('finish', e.target.value as FinishType)} helperText=" ">
                  {FINISHES.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Extra price" type="number" value={m.pricePerSqft} onChange={(e) => set('pricePerSqft', Number(e.target.value))} error={!!errors.price} helperText={errors.price ?? 'Added on top of base rate, per sq.ft'} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment>, endAdornment: <InputAdornment position="end">/sq.ft</InputAdornment> }} />
              </Grid>
              <Grid item xs={6} sm={3}>
                <TextField fullWidth label="Colour" value={m.color} onChange={(e) => set('color', e.target.value)} error={!!errors.color} helperText={errors.color ?? ' '} InputProps={{ endAdornment: <input type="color" value={/^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#000000'} onChange={(e) => set('color', e.target.value)} style={{ width: 28, height: 28, border: 0, background: 'none', padding: 0 }} aria-label="Pick colour" /> }} />
              </Grid>
              <Grid item xs={6} sm={3}>
                <TextField fullWidth select label="Pattern" value={m.pattern} onChange={(e) => set('pattern', e.target.value as TexturePattern)} helperText="If no image">
                  {PATTERNS.map((p) => <MenuItem key={p} value={p} sx={{ textTransform: 'capitalize' }}>{p}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <Typography variant="caption" color="text.secondary">Surface: gloss ← → matte</Typography>
                <Slider size="small" color="secondary" min={0.03} max={1} step={0.01} value={m.roughness} onChange={(_, v) => set('roughness', v as number)} />
                <FormControlLabel control={<Switch checked={!!m.clearcoat} onChange={(e) => set('clearcoat', e.target.checked ? 1 : 0)} />} label={<Typography variant="body2">High-gloss clear coat</Typography>} />
              </Grid>
              <Grid item xs={12}>
                <FormControlLabel control={<Switch color="success" checked={m.available} onChange={(e) => set('available', e.target.checked)} />} label="Available (in stock)" />
              </Grid>
            </Grid>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={saving || uploading}>{saving ? 'Saving…' : 'Save material'}</Button>
      </DialogActions>
    </Dialog>
  );
}
