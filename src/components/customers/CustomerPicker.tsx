/**
 * Dialog to choose an existing customer or add a new one.
 */
import { useState } from 'react';
import { Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, Stack, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { saveCustomer } from '../../features/customers/customersSlice';
import { validateCustomer } from '../../utils/validation';
import { uid } from '../../utils/id';
import type { Customer } from '../../types';

interface Props {
  open: boolean;
  title?: string;
  onClose: () => void;
  onPicked: (customer: Customer) => void;
}

export function CustomerPicker({ open, title = 'Choose customer', onClose, onPicked }: Props) {
  const dispatch = useAppDispatch();
  const customers = useAppSelector((s) => s.customers.items);
  const [mode, setMode] = useState<'existing' | 'new'>(customers.length ? 'existing' : 'new');
  const [picked, setPicked] = useState<Customer | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', city: '', address: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const confirm = async () => {
    if (mode === 'existing') {
      if (!picked) return setErrors({ picked: 'Choose a customer' });
      return onPicked(picked);
    }
    const errs = validateCustomer(form);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const res = await dispatch(saveCustomer({ customer: { id: uid('cus'), ...form, createdAt: new Date().toISOString() }, isNew: true }));
    if (saveCustomer.fulfilled.match(res)) onPicked(res.payload);
    else setErrors({ name: res.error.message ?? 'Could not save' });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <ToggleButtonGroup exclusive size="small" value={mode} onChange={(_, v) => v && setMode(v)}>
            <ToggleButton value="existing" disabled={!customers.length}>Existing</ToggleButton>
            <ToggleButton value="new">New customer</ToggleButton>
          </ToggleButtonGroup>
          {mode === 'existing' ? (
            <Autocomplete options={customers} value={picked} onChange={(_, v) => setPicked(v)} getOptionLabel={(c) => `${c.name} · ${c.phone}`} renderInput={(p) => <TextField {...p} label="Customer" error={!!errors.picked} helperText={errors.picked ?? ' '} />} />
          ) : (
            <Grid container spacing={1.5}>
              {(['name', 'phone', 'email', 'city'] as const).map((k) => (
                <Grid item xs={12} sm={6} key={k}>
                  <TextField fullWidth label={{ name: 'Name *', phone: 'Mobile *', email: 'Email', city: 'City' }[k]} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} error={!!errors[k]} helperText={errors[k] ?? ' '} />
                </Grid>
              ))}
            </Grid>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={confirm}>Continue</Button>
      </DialogActions>
    </Dialog>
  );
}
