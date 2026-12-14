/** New order: pick the client and (optionally) the quotation; the total and a 50/40/10 schedule fill in. */
import { useEffect, useMemo, useState } from 'react';
import { Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, TextField, Typography } from '@mui/material';
import { api } from '../../services/api';
import type { Customer, Quotation } from '../../types';
import { billingApi, defaultSteps, inr, type Order, type StepInput } from './api';
import { ScheduleEditor, stepsTotal } from './ScheduleEditor';

export function NewOrderDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (o: Order) => void }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [quotationId, setQuotationId] = useState('');
  const [title, setTitle] = useState('');
  const [total, setTotal] = useState(0);
  const [startDate, setStartDate] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [steps, setSteps] = useState<StepInput[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCustomer(null); setQuotationId(''); setTitle(''); setTotal(0); setStartDate(''); setSiteAddress(''); setSteps([]); setError('');
    api.listCustomers().then(setCustomers).catch(() => setCustomers([]));
    api.listQuotations().then(setQuotations).catch(() => setQuotations([]));
  }, [open]);

  const theirQuotes = useMemo(() => quotations.filter((q) => q.customerId === customer?.id), [quotations, customer]);

  const pickCustomer = (c: Customer | null) => {
    setCustomer(c);
    setQuotationId('');
    setSiteAddress(c?.address ?? '');
    if (c && !title) setTitle(`Interiors for ${c.name}`);
  };
  const pickQuote = (id: string) => {
    setQuotationId(id);
    const q = quotations.find((x) => x.id === id);
    if (q) {
      setTotal(q.breakdown.total);
      setSteps(defaultSteps(q.breakdown.total));
    }
  };
  const changeTotal = (t: number) => {
    setTotal(t);
    if (!steps.length || stepsTotal(steps) === stepsTotal(defaultSteps(total))) setSteps(t > 0 ? defaultSteps(t) : []);
  };

  const save = async () => {
    if (!customer) return setError('Pick the client');
    if (!(total > 0)) return setError('Enter the total contract value');
    setBusy(true);
    setError('');
    try {
      onCreated(await billingApi.createOrder({ customerId: customer.id, quotationId: quotationId || null, title: title.trim() || undefined, total, startDate: startDate || null, siteAddress: siteAddress.trim() || null, instalments: steps.length ? steps : undefined }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>New order</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} sx={{ mt: 0 }}>
          <Grid item xs={12} sm={6}>
            <Autocomplete options={customers} value={customer} onChange={(_, c) => pickCustomer(c)} getOptionLabel={(c) => `${c.name} · ${c.phone}`} isOptionEqualToValue={(a, b) => a.id === b.id}
              renderInput={(p) => <TextField {...p} label="Client" helperText="Add new clients on the Customers page" />} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField select fullWidth label="Quotation (optional)" value={quotationId} onChange={(e) => pickQuote(e.target.value)} disabled={!customer}
              helperText={customer && !theirQuotes.length ? 'No quotations for this client yet' : 'The total comes from the quotation'}>
              <MenuItem value="">No quotation</MenuItem>
              {theirQuotes.map((q) => <MenuItem key={q.id} value={q.id}>{q.number} · {inr(q.breakdown.total)}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={8}><TextField fullWidth label="Work" placeholder="3BHK interiors, Kokapet" value={title} onChange={(e) => setTitle(e.target.value)} /></Grid>
          <Grid item xs={12} sm={4}><TextField fullWidth label="Total contract value (₹, incl. GST)" type="number" value={total || ''} onChange={(e) => changeTotal(Number(e.target.value))} /></Grid>
          <Grid item xs={12} sm={8}><TextField fullWidth label="Site address" value={siteAddress} onChange={(e) => setSiteAddress(e.target.value)} /></Grid>
          <Grid item xs={12} sm={4}><TextField fullWidth label="Planned start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
          <Grid item xs={12}>
            <Typography variant="subtitle2" gutterBottom>Payment schedule</Typography>
            {total > 0 ? <ScheduleEditor steps={steps} total={total} onChange={setSteps} /> : <Typography variant="body2" color="text.secondary">Enter the total (or pick a quotation) to set the payment steps.</Typography>}
          </Grid>
        </Grid>
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy}>Create order</Button>
      </DialogActions>
    </Dialog>
  );
}
