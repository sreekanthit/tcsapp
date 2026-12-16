/**
 * Quick quotation: customer, a few lines and a total in one dialog. It saves
 * as a normal draft, so it can be opened in the full builder later.
 */
import { useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, InputAdornment, MenuItem, Stack, TextField, Typography, useMediaQuery } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import BoltIcon from '@mui/icons-material/BoltRounded';
import { journeyApi } from '../journey/api';
import type { QuoteItem } from '../journey/types';
import { inr } from '../journey/ui';
import { useNotify } from '../../components/common/Notifier';
import { PALETTE as P, UNITS, blankItem, liveTotals } from './model';

type Line = { description: string; quantity: number; unit: string; rate: number };

export function QuickQuote({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const notify = useNotify();
  const phone = !useMediaQuery('(min-width:700px)');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [project, setProject] = useState('');
  const [tax, setTax] = useState(18);
  const [discount, setDiscount] = useState(0);
  const [lines, setLines] = useState<Line[]>([{ description: '', quantity: 1, unit: 'sqft', rate: 0 }]);
  const [busy, setBusy] = useState(false);
  const items: QuoteItem[] = lines.filter((l) => l.description.trim()).map((l) => ({ ...blankItem('Items', l.unit), name: l.description.trim(), quantity: l.quantity, rate: l.rate }));
  const t = liveTotals({ items, labour: 0, installation: 0, transport: 0, discount, taxPercent: tax, gstMode: 'exclusive' });
  const digits = mobile.replace(/\D/g, '').slice(-10);
  const ok = name.trim() && digits.length === 10 && items.length > 0;
  const set = (i: number, p: Partial<Line>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...p } : l)));
  const reset = () => {
    setName(''); setMobile(''); setProject(''); setTax(18); setDiscount(0);
    setLines([{ description: '', quantity: 1, unit: 'sqft', rate: 0 }]);
  };
  const create = async () => {
    if (!ok) return notify(!name.trim() ? 'Please enter the customer name' : digits.length !== 10 ? 'Please enter a valid 10 digit mobile number' : 'Add at least one item', 'error');
    setBusy(true);
    try {
      const q = await journeyApi.createManualQuotation({ customer: { name: name.trim(), phone: digits, email: '' }, projectName: project.trim(), projectLocation: '', projectType: 'custom', bhk: '', items, taxPercent: tax, gstMode: 'exclusive' });
      if (discount) await journeyApi.updateQuotation(q.id, { discount });
      notify(`Quotation ${q.number} saved as a draft`, 'success');
      reset();
      onCreated(q.id);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth fullScreen={phone}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><BoltIcon sx={{ color: P.beige }} />Quick quotation</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 0.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.2}>
            <TextField label="Customer name" value={name} onChange={(e) => setName(e.target.value)} fullWidth autoFocus inputProps={{ 'data-testid': 'qq-name' }} />
            <TextField label="Mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} fullWidth error={!!mobile && digits.length !== 10} helperText={mobile && digits.length !== 10 ? '10 digit mobile number' : ' '} inputProps={{ inputMode: 'tel', 'data-testid': 'qq-phone' }} />
            <TextField label="Project (optional)" value={project} onChange={(e) => setProject(e.target.value)} fullWidth />
          </Stack>
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 650, mb: 1 }}>Items</Typography>
            <Stack spacing={1}>
              {lines.map((l, i) => (
                <Stack key={i} direction="row" spacing={1} alignItems="center" flexWrap={phone ? 'wrap' : 'nowrap'} useFlexGap>
                  <TextField size="small" placeholder="What is it? e.g. Wardrobe with loft" value={l.description} onChange={(e) => set(i, { description: e.target.value })} sx={{ flex: 3, minWidth: phone ? '100%' : 0 }} inputProps={{ 'data-testid': `qq-desc-${i}` }} />
                  <TextField size="small" type="number" label="Qty" value={l.quantity} onChange={(e) => set(i, { quantity: Number(e.target.value) || 0 })} sx={{ width: 84 }} />
                  <TextField size="small" select value={l.unit} onChange={(e) => set(i, { unit: e.target.value })} sx={{ width: 90 }}>
                    {UNITS.map((u) => <MenuItem key={u.id} value={u.id}>{u.label}</MenuItem>)}
                  </TextField>
                  <TextField size="small" type="number" label="Rate" value={l.rate || ''} onChange={(e) => set(i, { rate: Number(e.target.value) || 0 })} sx={{ width: 120 }} inputProps={{ 'data-testid': `qq-rate-${i}` }}
                    onKeyDown={(e) => { if (e.key === 'Enter' && i === lines.length - 1) setLines([...lines, { description: '', quantity: 1, unit: l.unit, rate: 0 }]); }} />
                  <Typography sx={{ width: 110, textAlign: 'right', fontWeight: 650, fontSize: 13.5 }}>{inr(l.quantity * l.rate)}</Typography>
                  <IconButton size="small" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, k) => k !== i))}><DeleteIcon fontSize="small" /></IconButton>
                </Stack>
              ))}
              <Button startIcon={<AddIcon />} onClick={() => setLines([...lines, { description: '', quantity: 1, unit: 'sqft', rate: 0 }])} sx={{ alignSelf: 'flex-start', color: P.charcoal }}>Add item</Button>
            </Stack>
          </Box>
          <Divider />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'flex-start' }}>
            <Stack direction="row" spacing={1.2} sx={{ flex: 1 }}>
              <TextField size="small" type="number" label="Discount" value={discount || ''} onChange={(e) => setDiscount(Number(e.target.value) || 0)} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} sx={{ width: 160 }} />
              <TextField size="small" select label="GST" value={tax} onChange={(e) => setTax(Number(e.target.value))} sx={{ width: 110 }}>
                {[0, 5, 12, 18, 28].map((g) => <MenuItem key={g} value={g}>{g}%</MenuItem>)}
              </TextField>
            </Stack>
            <Box sx={{ minWidth: 240, p: 1.6, bgcolor: P.beigePale, borderRadius: '12px', fontSize: 13.5 }} data-testid="qq-total">
              <Stack direction="row" justifyContent="space-between"><span>Subtotal</span><span>{inr(t.subtotal)}</span></Stack>
              {discount > 0 && <Stack direction="row" justifyContent="space-between"><span>Discount</span><span>− {inr(discount)}</span></Stack>}
              <Stack direction="row" justifyContent="space-between"><span>GST {tax}%</span><span>{inr(t.tax)}</span></Stack>
              <Divider sx={{ my: 0.8 }} />
              <Stack direction="row" justifyContent="space-between" sx={{ fontWeight: 750, fontSize: 16 }}><span>Total</span><span>{inr(t.grandTotal)}</span></Stack>
            </Box>
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={busy} onClick={() => void create()} sx={{ bgcolor: P.charcoal }} data-testid="qq-save">Save and preview</Button>
      </DialogActions>
    </Dialog>
  );
}
