/** Dialogs shared by the operations pages: purchase order, payment, vendor and expense. */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import {
  CallingError, opsApi, opsError, rupees, type Expense, type PoItem, type ProjectListItem, type PurchaseOrder, type Vendor,
} from '../../features/ops/api';

const num = (v: string) => (v === '' ? 0 : Number(v));

export function PurchaseDialog({ open, onClose, onSaved, orderId, edit }: {
  open: boolean; onClose: () => void; onSaved: (po: PurchaseOrder) => void; orderId?: string | null; edit?: PurchaseOrder | null;
}) {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [title, setTitle] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [project, setProject] = useState<string>('');
  const [delivery, setDelivery] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<PoItem[]>([{ name: '', qty: 1, unit: 'nos', rate: 0 }]);
  const [newVendor, setNewVendor] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setTitle(edit?.title ?? '');
    setVendorId(edit?.vendor.id ?? '');
    setProject(edit ? edit.orderId ?? '' : orderId ?? '');
    setDelivery(edit?.deliveryDate?.slice(0, 10) ?? '');
    setNotes(edit?.notes ?? '');
    setItems(edit?.items.length ? edit.items : [{ name: '', qty: 1, unit: 'nos', rate: 0 }]);
    setNewVendor('');
    opsApi.vendors().then(setVendors).catch((e) => setError(opsError(e)));
    if (!orderId) opsApi.projects().then(setProjects).catch(() => undefined);
  }, [open, edit, orderId]);

  const total = items.reduce((a, i) => a + (i.qty || 0) * (i.rate || 0), 0);
  const setItem = (k: number, patch: Partial<PoItem>) => setItems((list) => list.map((it, i) => (i === k ? { ...it, ...patch } : it)));

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      let vid = vendorId;
      if (vid === '__new') {
        if (!newVendor.trim()) throw new Error('Type the new vendor name');
        vid = (await opsApi.createVendor({ name: newVendor.trim() })).id;
      }
      const clean = items.filter((i) => i.name.trim());
      const body = { title, vendorId: vid, orderId: project || null, items: clean, deliveryDate: delivery || null, notes };
      const po = edit ? await opsApi.updatePurchase(edit.id, body) : await opsApi.createPurchase(body);
      onSaved(po);
    } catch (e) {
      setError(e instanceof CallingError ? opsError(e) : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{edit ? `Edit ${edit.number}` : 'New purchase order'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="warning">{error}</Alert>}
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}><TextField label="Order name" placeholder="Modular kitchen hardware" fullWidth value={title} onChange={(e) => setTitle(e.target.value)} /></Grid>
            <Grid item xs={12} sm={6}>
              <TextField select label="Vendor" fullWidth value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
                {vendors.map((v) => <MenuItem key={v.id} value={v.id}>{v.name}{v.category ? ` · ${v.category}` : ''}</MenuItem>)}
                <MenuItem value="__new">+ Add a new vendor</MenuItem>
              </TextField>
            </Grid>
            {vendorId === '__new' && <Grid item xs={12}><TextField label="New vendor name" fullWidth value={newVendor} onChange={(e) => setNewVendor(e.target.value)} /></Grid>}
            {!orderId && (
              <Grid item xs={12} sm={6}>
                <TextField select label="Site project" fullWidth value={project} onChange={(e) => setProject(e.target.value)}>
                  <MenuItem value="">Office stock (no project)</MenuItem>
                  {projects.map((p) => <MenuItem key={p.id} value={p.id}>{p.title} · {p.customer.name}</MenuItem>)}
                </TextField>
              </Grid>
            )}
            <Grid item xs={12} sm={6}><TextField type="date" label="Delivery date" fullWidth value={delivery} onChange={(e) => setDelivery(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
          </Grid>
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Items</Typography>
            <Stack spacing={1}>
              {items.map((it, k) => (
                <Stack key={k} direction="row" spacing={1} alignItems="center">
                  <TextField size="small" label="Item" sx={{ flex: 3 }} value={it.name} onChange={(e) => setItem(k, { name: e.target.value })} />
                  <TextField size="small" label="Qty" type="number" sx={{ flex: 1 }} value={it.qty} onChange={(e) => setItem(k, { qty: num(e.target.value) })} />
                  <TextField size="small" label="Unit" sx={{ flex: 1 }} value={it.unit ?? ''} onChange={(e) => setItem(k, { unit: e.target.value })} />
                  <TextField size="small" label="Rate ₹" type="number" sx={{ flex: 1.4 }} value={it.rate} onChange={(e) => setItem(k, { rate: num(e.target.value) })} />
                  <Typography variant="body2" sx={{ width: 96, textAlign: 'right' }}>{rupees((it.qty || 0) * (it.rate || 0))}</Typography>
                  <IconButton size="small" onClick={() => setItems((l) => (l.length > 1 ? l.filter((_, i) => i !== k) : l))}><CloseIcon fontSize="small" /></IconButton>
                </Stack>
              ))}
            </Stack>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 1 }}>
              <Button size="small" startIcon={<AddIcon />} onClick={() => setItems((l) => [...l, { name: '', qty: 1, unit: 'nos', rate: 0 }])}>Add item</Button>
              <Typography sx={{ fontWeight: 700 }}>Total {rupees(total)}</Typography>
            </Stack>
          </Box>
          <TextField label="Notes" multiline minRows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={busy} onClick={save}>{edit ? 'Save' : 'Create order'}</Button>
      </DialogActions>
    </Dialog>
  );
}

export function PayDialog({ open, onClose, po, onSaved }: { open: boolean; onClose: () => void; po: PurchaseOrder | null; onSaved: (po: PurchaseOrder) => void }) {
  const [amount, setAmount] = useState('');
  const [tds, setTds] = useState('');
  const [error, setError] = useState('');
  const due = po ? Math.max(0, po.amount - po.paidAmount - po.tdsAmount) : 0;
  useEffect(() => { if (open) { setAmount(String(due)); setTds(''); setError(''); } }, [open, due]);
  const save = async () => {
    if (!po) return;
    try { onSaved(await opsApi.payPurchase(po.id, num(amount), num(tds))); } catch (e) { setError(opsError(e)); }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Record a vendor payment</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {po && <Typography variant="body2" color="text.secondary">{po.number} · {po.vendor.name} · due {rupees(due)}</Typography>}
          {error && <Alert severity="warning">{error}</Alert>}
          <TextField label="Amount paid ₹" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <TextField label="TDS deducted ₹" type="number" value={tds} onChange={(e) => setTds(e.target.value)} helperText="Leave empty if no TDS was cut" />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save}>Save payment</Button>
      </DialogActions>
    </Dialog>
  );
}

export function VendorDialog({ open, onClose, onSaved, edit }: { open: boolean; onClose: () => void; onSaved: (v: Vendor) => void; edit?: Vendor | null }) {
  const [v, setV] = useState<Partial<Vendor>>({});
  const [error, setError] = useState('');
  useEffect(() => { if (open) { setV(edit ?? {}); setError(''); } }, [open, edit]);
  const set = (k: keyof Vendor) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  const save = async () => {
    try {
      const body = { name: v.name ?? '', category: v.category || null, phone: v.phone || null, email: v.email || null, gstin: v.gstin || null, notes: v.notes ?? '' };
      onSaved(edit ? await opsApi.updateVendor(edit.id, body) : await opsApi.createVendor(body));
    } catch (e) { setError(opsError(e)); }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{edit ? 'Edit vendor' : 'New vendor'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="warning">{error}</Alert>}
          <TextField label="Vendor name" value={v.name ?? ''} onChange={set('name')} />
          <TextField label="What they supply" placeholder="Plywood, hardware, lights" value={v.category ?? ''} onChange={set('category')} />
          <Stack direction="row" spacing={2}>
            <TextField label="Phone" fullWidth value={v.phone ?? ''} onChange={set('phone')} />
            <TextField label="Email" fullWidth value={v.email ?? ''} onChange={set('email')} />
          </Stack>
          <TextField label="GSTIN" value={v.gstin ?? ''} onChange={set('gstin')} />
          <TextField label="Notes" multiline minRows={2} value={v.notes ?? ''} onChange={set('notes')} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}

const EXPENSE_CATS = [['labour', 'Labour'], ['transport', 'Transport'], ['site', 'Site'], ['design', 'Design'], ['other', 'Other']] as const;
export const EXPENSE_LABEL: Record<string, string> = Object.fromEntries(EXPENSE_CATS);

export function ExpenseDialog({ open, onClose, orderId, onSaved }: { open: boolean; onClose: () => void; orderId: string; onSaved: (e: Expense) => void }) {
  const [f, setF] = useState({ title: '', category: 'labour', amount: '', paidAmount: '', dueDate: '' });
  const [error, setError] = useState('');
  useEffect(() => { if (open) { setF({ title: '', category: 'labour', amount: '', paidAmount: '', dueDate: '' }); setError(''); } }, [open]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async () => {
    try {
      onSaved(await opsApi.addExpense(orderId, { title: f.title, category: f.category, amount: num(f.amount), paidAmount: num(f.paidAmount), dueDate: f.dueDate || null }));
    } catch (e) { setError(opsError(e)); }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Add a site expense</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="warning">{error}</Alert>}
          <TextField label="What was it for?" placeholder="Carpenter labour, week 2" value={f.title} onChange={set('title')} />
          <TextField select label="Type" value={f.category} onChange={set('category')}>
            {EXPENSE_CATS.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
          </TextField>
          <Stack direction="row" spacing={2}>
            <TextField label="Amount ₹" type="number" fullWidth value={f.amount} onChange={set('amount')} />
            <TextField label="Paid ₹" type="number" fullWidth value={f.paidAmount} onChange={set('paidAmount')} />
          </Stack>
          <TextField type="date" label="Due date" value={f.dueDate} onChange={set('dueDate')} slotProps={{ inputLabel: { shrink: true } }} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save}>Add</Button>
      </DialogActions>
    </Dialog>
  );
}
