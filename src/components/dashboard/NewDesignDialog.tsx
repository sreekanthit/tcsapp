/**
 * "New Customer Design" dialog: pick or create a customer, name the project,
 * choose a starting wardrobe, then open the designer.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Autocomplete, Button, Card, CardActionArea, Dialog, DialogActions, DialogContent, DialogTitle, Grid, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { saveCustomer } from '../../features/customers/customersSlice';
import { kitchenActions } from '../../features/kitchen/kitchenSlice';
import { KIND_INFO, KITCHEN_PRESETS, presetsFor, UNIT_KINDS } from '../../features/kitchen/models';
import type { UnitKind } from '../../types';
import { designerActions } from '../../features/wardrobe/designerSlice';
import { WARDROBE_MODELS } from '../../features/wardrobe/models';
import { uid } from '../../utils/id';
import { ftIn } from '../../utils/format';
import { validateCustomer } from '../../utils/validation';
import { useNotify } from '../common/Notifier';
import type { Customer } from '../../types';

export function NewDesignDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const notify = useNotify();
  const customers = useAppSelector((s) => s.customers.items);
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [existing, setExisting] = useState<Customer | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', city: '', address: '' });
  const [projectName, setProjectName] = useState('');
  const [modelId, setModelId] = useState(WARDROBE_MODELS[1].id);
  const [room, setRoom] = useState<'wardrobe' | UnitKind>('wardrobe');
  const [presetId, setPresetId] = useState(KITCHEN_PRESETS[0].id);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setErrors({});
      setMode(customers.length ? 'existing' : 'new');
    }
  }, [open, customers.length]);

  const start = async () => {
    let customer: Customer | null = existing;
    if (mode === 'new') {
      const errs = validateCustomer(form);
      if (!projectName.trim()) errs.projectName = 'Give the project a name';
      setErrors(errs);
      if (Object.keys(errs).length) return;
      setBusy(true);
      const c: Customer = { id: uid('cus'), ...form, name: form.name.trim(), createdAt: new Date().toISOString() };
      const res = await dispatch(saveCustomer({ customer: c, isNew: true }));
      setBusy(false);
      if (!saveCustomer.fulfilled.match(res)) {
        notify(res.error.message ?? 'Could not save customer', 'error');
        return;
      }
      customer = res.payload;
    } else {
      const errs: Record<string, string> = {};
      if (!existing) errs.existing = 'Choose a customer';
      if (!projectName.trim()) errs.projectName = 'Give the project a name';
      setErrors(errs);
      if (Object.keys(errs).length) return;
    }
    onClose();
    if (room !== 'wardrobe') {
      const pid = presetsFor(room).some((p) => p.id === presetId) ? presetId : KIND_INFO[room].defaultPreset;
      dispatch(kitchenActions.newDesign({ customerId: customer!.id, name: projectName.trim(), presetId: pid, kind: room }));
      navigate('/kitchen');
      return;
    }
    dispatch(designerActions.newDesign({ customerId: customer!.id, projectName: projectName.trim(), modelId }));
    navigate('/designer');
  };

  const field = (key: keyof typeof form, label: string, extra: object = {}) => (
    <TextField label={label} fullWidth value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} error={!!errors[key]} helperText={errors[key] ?? ' '} {...extra} />
  );

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 28 }}>New customer design</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          <ToggleButtonGroup exclusive size="small" value={mode} onChange={(_, v) => v && setMode(v)}>
            <ToggleButton value="new">New customer</ToggleButton>
            <ToggleButton value="existing" disabled={!customers.length}>Existing customer</ToggleButton>
          </ToggleButtonGroup>

          {mode === 'new' ? (
            <Grid container spacing={1.5}>
              <Grid item xs={12} sm={6}>{field('name', 'Customer name *', { autoFocus: true })}</Grid>
              <Grid item xs={12} sm={6}>{field('phone', 'Mobile number *', { inputProps: { inputMode: 'tel' } })}</Grid>
              <Grid item xs={12} sm={6}>{field('email', 'Email')}</Grid>
              <Grid item xs={12} sm={6}>{field('city', 'City')}</Grid>
              <Grid item xs={12}>{field('address', 'Site address')}</Grid>
            </Grid>
          ) : (
            <Autocomplete
              options={customers}
              value={existing}
              onChange={(_, v) => setExisting(v)}
              getOptionLabel={(c) => `${c.name} · ${c.phone}`}
              renderInput={(p) => <TextField {...p} label="Customer *" error={!!errors.existing} helperText={errors.existing ?? ' '} />}
            />
          )}

          <TextField label="Project name *" placeholder="e.g. Master bedroom wardrobe – Villa 12" value={projectName} onChange={(e) => setProjectName(e.target.value)} error={!!errors.projectName} helperText={errors.projectName ?? ' '} fullWidth />

          <ToggleButtonGroup exclusive size="small" value={room} onChange={(_, v) => { if (!v) return; setRoom(v); if (v !== 'wardrobe') setPresetId(KIND_INFO[v as UnitKind].defaultPreset); }} sx={{ flexWrap: 'wrap' }}>
            <ToggleButton value="wardrobe">Wardrobe</ToggleButton>
            {UNIT_KINDS.map((k) => (
              <ToggleButton key={k} value={k}>{KIND_INFO[k].label}</ToggleButton>
            ))}
          </ToggleButtonGroup>

          {room !== 'wardrobe' ? (
            <div>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Start from a layout</Typography>
              <Grid container spacing={1.2}>
                {presetsFor(room).map((p) => (
                  <Grid item xs={6} sm={4} key={p.id}>
                    <Card sx={{ borderColor: presetId === p.id ? 'secondary.main' : 'divider', borderWidth: presetId === p.id ? 2 : 1, height: '100%' }}>
                      <CardActionArea onClick={() => setPresetId(p.id)} sx={{ p: 1.5, height: '100%' }}>
                        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{p.name}</Typography>
                        <Typography variant="caption" color="text.secondary">{p.description}</Typography>
                      </CardActionArea>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            </div>
          ) : (
          <div>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Start from a design</Typography>
            <Grid container spacing={1.2}>
              {WARDROBE_MODELS.map((m) => (
                <Grid item xs={6} sm={4} key={m.id}>
                  <Card sx={{ borderColor: modelId === m.id ? 'secondary.main' : 'divider', borderWidth: modelId === m.id ? 2 : 1, height: '100%' }}>
                    <CardActionArea onClick={() => setModelId(m.id)} sx={{ p: 1.5, height: '100%' }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{m.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {ftIn(m.config.width)} × {ftIn(m.config.height)} · {m.config.shutterType}
                      </Typography>
                    </CardActionArea>
                  </Card>
                </Grid>
              ))}
            </Grid>
          </div>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} color="inherit">Cancel</Button>
        <Button variant="contained" onClick={start} disabled={busy}>Open designer</Button>
      </DialogActions>
    </Dialog>
  );
}
