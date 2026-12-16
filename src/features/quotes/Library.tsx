/**
 * Templates and reusable items. Templates hold rooms and item names only, so
 * starting from one never forces a price. Changing a saved item's rate never
 * touches quotations that already used it.
 */
import { useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, InputAdornment, MenuItem, Skeleton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import CopyIcon from '@mui/icons-material/ContentCopyRounded';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import PlayIcon from '@mui/icons-material/ArrowForwardRounded';
import SearchIcon from '@mui/icons-material/SearchRounded';
import { journeyApi } from '../journey/api';
import type { ProjectType, QuoteItem, QuotePreset, QuoteTemplate } from '../journey/types';
import { inr, useLoad } from '../journey/ui';
import { useNotify } from '../../components/common/Notifier';
import { Card } from './Wizard';
import { BHK_OPTIONS, PALETTE as P, PROJECT_TYPES, UNITS, blankItem, byRoom, projectTypeLabel, unitLabel } from './model';

export function Library({ onUse }: { onUse: (templateId: string) => void }) {
  return (
    <Grid container spacing={2.5}>
      <Grid item xs={12} lg={7}><Templates onUse={onUse} /></Grid>
      <Grid item xs={12} lg={5}><Presets /></Grid>
    </Grid>
  );
}

function Templates({ onUse }: { onUse: (id: string) => void }) {
  const notify = useNotify();
  const list = useLoad(() => journeyApi.quoteTemplates(), []);
  const [edit, setEdit] = useState<Partial<QuoteTemplate> | null>(null);
  const [del, setDel] = useState<QuoteTemplate | null>(null);
  const copy = async (t: QuoteTemplate) => {
    try {
      const r = await journeyApi.createQuoteTemplate({ name: `${t.name} (copy)`, projectType: t.projectType, bhk: t.bhk, items: t.items });
      notify('Template copied. You can change it now.', 'success');
      await list.reload();
      setEdit(r);
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  return (
    <Card title="Templates" sub="Rooms and items to start from. Prices stay yours to fill in." actions={<Button size="small" startIcon={<AddIcon />} onClick={() => setEdit({ name: '', projectType: 'full_home', bhk: '2BHK', items: [] })} sx={{ color: P.charcoal }}>New template</Button>}>
      {list.error && <Alert severity="error">{list.error}</Alert>}
      {!list.data && !list.error && <Stack spacing={1}>{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} variant="rounded" height={64} />)}</Stack>}
      <Stack spacing={1}>
        {(list.data ?? []).map((t) => {
          const rooms = byRoom(t.items);
          return (
            <Stack key={t.id} direction={{ xs: 'column', sm: 'row' }} spacing={1.2} alignItems={{ sm: 'center' }} sx={{ p: 1.4, border: `1px solid ${P.line}`, borderRadius: '12px', '&:hover': { borderColor: P.beige } }} data-testid={`tpl-${t.id}`}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography sx={{ fontWeight: 650, fontSize: 14.5 }}>{t.name}</Typography>
                  {t.builtin ? <Chip size="small" label="Ready made" sx={{ height: 20, fontSize: 11, bgcolor: P.beigeSoft }} /> : <Chip size="small" label="Yours" sx={{ height: 20, fontSize: 11, bgcolor: P.greenSoft, color: P.green }} />}
                </Stack>
                <Typography noWrap sx={{ fontSize: 12, color: P.grey }}>{projectTypeLabel(t.projectType)}{t.bhk ? ` · ${t.bhk}` : ''} · {rooms.length} rooms · {t.items.length} items{rooms.length ? `: ${rooms.map((r) => r.room).join(', ')}` : ''}</Typography>
              </Box>
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Tooltip title="Make a copy you can change"><IconButton size="small" onClick={() => void copy(t)}><CopyIcon fontSize="small" /></IconButton></Tooltip>
                {!t.builtin && <Tooltip title="Edit"><IconButton size="small" onClick={() => setEdit(t)}><EditIcon fontSize="small" /></IconButton></Tooltip>}
                {!t.builtin && <Tooltip title="Delete"><IconButton size="small" onClick={() => setDel(t)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>}
                <Button size="small" variant="contained" endIcon={<PlayIcon />} onClick={() => onUse(t.id)} sx={{ bgcolor: P.charcoal, ml: 0.5 }}>Use</Button>
              </Stack>
            </Stack>
          );
        })}
      </Stack>
      <TemplateDialog value={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void list.reload(); }} />
      <Dialog open={!!del} onClose={() => setDel(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete the template {del?.name}?</DialogTitle>
        <DialogContent><Typography variant="body2">Quotations made from it stay as they are.</Typography></DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setDel(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={async () => {
            const t = del!;
            setDel(null);
            try { await journeyApi.deleteQuoteTemplate(t.id); notify('Template deleted', 'success'); void list.reload(); } catch (e) { notify((e as Error).message, 'error'); }
          }}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}

function TemplateDialog({ value, onClose, onSaved }: { value: Partial<QuoteTemplate> | null; onClose: () => void; onSaved: () => void }) {
  const notify = useNotify();
  const [t, setT] = useState<Partial<QuoteTemplate> | null>(null);
  const [seen, setSeen] = useState<Partial<QuoteTemplate> | null>(null);
  if (value !== seen) {
    setSeen(value);
    setT(value ? { ...value, items: (value.items ?? []).map((i) => ({ ...i })) } : null);
  }
  if (!t) return null;
  const items = t.items ?? [];
  const setItem = (i: number, patch: Partial<QuoteItem>) => setT({ ...t, items: items.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  const save = async () => {
    const body = { name: (t.name ?? '').trim(), projectType: (t.projectType ?? 'custom') as ProjectType, bhk: t.bhk ?? '', items: items.filter((i) => (i.name || i.description).trim()) };
    if (!body.name) return notify('Give the template a name', 'error');
    try {
      if (t.id) await journeyApi.updateQuoteTemplate(t.id, body);
      else await journeyApi.createQuoteTemplate(body);
      notify('Template saved', 'success');
      onSaved();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{t.id ? 'Edit template' : 'New template'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 0.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.2}>
            <TextField label="Name" value={t.name ?? ''} onChange={(e) => setT({ ...t, name: e.target.value })} fullWidth autoFocus />
            <TextField select label="Project" value={t.projectType ?? 'custom'} onChange={(e) => setT({ ...t, projectType: e.target.value as ProjectType })} sx={{ minWidth: 190 }}>
              {PROJECT_TYPES.map((p) => <MenuItem key={p.id} value={p.id}>{p.label}</MenuItem>)}
            </TextField>
            <TextField select label="BHK" value={t.bhk ?? ''} onChange={(e) => setT({ ...t, bhk: e.target.value })} sx={{ minWidth: 120 }}>
              <MenuItem value="">None</MenuItem>
              {BHK_OPTIONS.map((b) => <MenuItem key={b} value={b}>{b}</MenuItem>)}
            </TextField>
          </Stack>
          <Typography sx={{ fontSize: 13, color: P.grey }}>Rates are optional. Leave them at 0 to fill in for each customer.</Typography>
          <Stack spacing={1}>
            {items.map((it, i) => (
              <Stack key={i} direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField size="small" label="Room" value={it.room} onChange={(e) => setItem(i, { room: e.target.value })} sx={{ minWidth: 160 }} />
                <TextField size="small" label="Item" value={it.name ?? ''} onChange={(e) => setItem(i, { name: e.target.value })} fullWidth />
                <TextField size="small" select label="Unit" value={it.unit} onChange={(e) => setItem(i, { unit: e.target.value })} sx={{ minWidth: 90 }}>
                  {UNITS.map((u) => <MenuItem key={u.id} value={u.id}>{u.label}</MenuItem>)}
                </TextField>
                <TextField size="small" type="number" label="Rate" value={it.rate || ''} onChange={(e) => setItem(i, { rate: Number(e.target.value) || 0 })} sx={{ minWidth: 110 }} />
                <IconButton size="small" onClick={() => setT({ ...t, items: items.filter((_, k) => k !== i) })}><DeleteIcon fontSize="small" /></IconButton>
              </Stack>
            ))}
            <Button startIcon={<AddIcon />} onClick={() => setT({ ...t, items: [...items, blankItem(items[items.length - 1]?.room || 'Living Room')] })} sx={{ alignSelf: 'flex-start', color: P.charcoal }}>Add item</Button>
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" sx={{ bgcolor: P.charcoal }} onClick={() => void save()}>Save template</Button>
      </DialogActions>
    </Dialog>
  );
}

function Presets() {
  const notify = useNotify();
  const list = useLoad(() => journeyApi.quotePresets(), []);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Partial<QuotePreset> | null>(null);
  const rows = (list.data ?? []).filter((p) => `${p.name} ${p.description}`.toLowerCase().includes(q.toLowerCase()));
  const save = async () => {
    const p = edit!;
    const body = { name: (p.name ?? '').trim(), description: p.description ?? '', unit: p.unit ?? 'sqft', rate: Number(p.rate) || 0 };
    if (!body.name) return notify('Give the item a name', 'error');
    try {
      if (p.id) await journeyApi.updateQuotePreset(p.id, body);
      else await journeyApi.createQuotePreset(body);
      notify('Item saved', 'success');
      setEdit(null);
      void list.reload();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  return (
    <Card title="Reusable items" sub="Pick these by name while adding items. Changing a rate here never changes a saved quotation." actions={<Button size="small" startIcon={<AddIcon />} onClick={() => setEdit({ name: '', description: '', unit: 'sqft', rate: 0 })} sx={{ color: P.charcoal }}>Add item</Button>}>
      <TextField size="small" fullWidth placeholder="Search items" value={q} onChange={(e) => setQ(e.target.value)} sx={{ mb: 1.5 }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
      {!list.data && !list.error && <Stack spacing={1}>{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} variant="rounded" height={44} />)}</Stack>}
      {list.data && !rows.length && <Typography sx={{ py: 4, textAlign: 'center', color: P.grey, fontSize: 13 }}>{q ? 'No item matches' : 'No saved items yet. Use "Save as reusable item" on any row, or add one here.'}</Typography>}
      <Stack spacing={0.5}>
        {rows.map((p) => (
          <Stack key={p.id} direction="row" spacing={1} alignItems="center" sx={{ py: 1, borderBottom: `1px solid ${P.line}` }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap sx={{ fontWeight: 600, fontSize: 13.5 }}>{p.name}</Typography>
              {p.description && <Typography noWrap sx={{ fontSize: 12, color: P.grey }}>{p.description}</Typography>}
            </Box>
            <Typography sx={{ fontSize: 13, fontWeight: 650, whiteSpace: 'nowrap' }}>{inr(p.rate)} / {unitLabel(p.unit)}</Typography>
            <IconButton size="small" onClick={() => setEdit(p)}><EditIcon fontSize="small" /></IconButton>
            <IconButton size="small" onClick={async () => { try { await journeyApi.deleteQuotePreset(p.id); notify('Item removed', 'success'); void list.reload(); } catch (e) { notify((e as Error).message, 'error'); } }}><DeleteIcon fontSize="small" /></IconButton>
          </Stack>
        ))}
      </Stack>
      <Dialog open={!!edit} onClose={() => setEdit(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{edit?.id ? 'Edit item' : 'New reusable item'}</DialogTitle>
        <DialogContent>
          {edit && (
            <Stack spacing={1.6} sx={{ mt: 0.5 }}>
              <TextField label="Item name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus />
              <TextField label="Description" multiline minRows={2} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
              <Stack direction="row" spacing={1}>
                <TextField select label="Unit" value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })} sx={{ minWidth: 100 }}>
                  {UNITS.map((u) => <MenuItem key={u.id} value={u.id}>{u.label}</MenuItem>)}
                </TextField>
                <TextField label="Rate" type="number" value={edit.rate || ''} onChange={(e) => setEdit({ ...edit, rate: Number(e.target.value) || 0 })} fullWidth InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
              </Stack>
              {edit.id && <Alert severity="info" sx={{ py: 0 }}>Quotations already made keep their own rate.</Alert>}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setEdit(null)}>Cancel</Button>
          <Button variant="contained" sx={{ bgcolor: P.charcoal }} onClick={() => void save()}>Save</Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
