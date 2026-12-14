/**
 * PRICE MANAGEMENT (admin only)
 * Change the base rate (default ₹1,450/sq.ft for BWP 303 plywood), fittings,
 * hardware, accessories, installation %, GST and quotation details.
 * A live example shows the effect of changes before saving.
 */
import { DEFAULT_HANDLE_PRICES, HANDLE_INFO, HANDLE_ORDER } from '../features/handles';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Box, Button, Card, Grid, IconButton, InputAdornment, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { savePricing } from '../features/pricing/pricingSlice';
import { calculatePrice, DEFAULT_PRICING } from '../features/pricing/engine';
import { calculateKitchenPrice, withKitchenDefaults } from '../features/kitchen/pricing';
import { getLightSpec } from '../features/lights/lights';
import { buildPreset, INSERTS } from '../features/kitchen/models';
import { configFromModel, getModel } from '../features/wardrobe/models';
import { fitSectionsToWidth } from '../features/wardrobe/layout';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { formatINR } from '../utils/format';
import { uid } from '../utils/id';
import type { AccessoryItem, KitchenPricingRules, PricingRules, ShutterStyle } from '../types';

export default function PricingPage() {
  const dispatch = useAppDispatch();
  const notify = useNotify();
  const saved = useAppSelector((s) => s.pricing.rules);
  const materials = useAppSelector((s) => s.materials.items);
  const [r, setR] = useState<PricingRules>(saved);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => setR(saved), [saved]);
  const dirty = JSON.stringify(r) !== JSON.stringify(saved);

  // Example: the standard 3-door wardrobe priced with the rules being edited.
  const example = useMemo(() => {
    const c = configFromModel(getModel('hinged-3door'));
    const cfg = { ...c, sections: fitSectionsToWidth(c.sections, c.width) };
    try {
      return calculatePrice(cfg, r, materials, 0).total;
    } catch {
      return 0;
    }
  }, [r, materials]);

  const num = (path: string, value: number, set: (n: number) => void, opts: { min?: number; max?: number; prefix?: string; suffix?: string; label: string; helper?: string }) => (
    <TextField
      fullWidth
      type="number"
      label={opts.label}
      value={Number.isFinite(value) ? value : ''}
      onChange={(e) => set(e.target.value === '' ? NaN : Number(e.target.value))}
      error={!!errors[path]}
      helperText={errors[path] ?? opts.helper ?? ' '}
      InputProps={{
        startAdornment: opts.prefix ? <InputAdornment position="start">{opts.prefix}</InputAdornment> : undefined,
        endAdornment: opts.suffix ? <InputAdornment position="end">{opts.suffix}</InputAdornment> : undefined,
      }}
    />
  );

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    const check = (path: string, v: number, min: number, max: number) => {
      if (!Number.isFinite(v) || v < min || v > max) e[path] = `Enter ${min} – ${max}`;
    };
    check('base', r.baseRatePerSqft, 100, 20000);
    check('loft', r.loftRatePerSqft, 0, 20000);
    check('drawer', r.drawerPrice, 0, 100000);
    check('shelf', r.shelfPrice, 0, 50000);
    check('rod', r.hangingRodPrice, 0, 50000);
    check('partition', r.partitionPrice, 0, 50000);
    check('hinge', r.hingeSetPrice, 0, 20000);
    check('sliding', r.slidingSystemPerFt, 0, 50000);
    check('install', r.installationPercent, 0, 50);
    check('gst', r.gstPercent, 0, 40);
    check('discount', r.maxDiscountPercent, 0, 100);
    check('validity', r.quotationValidityDays, 1, 365);
    HANDLE_ORDER.forEach((k) => check(`handle-${k}`, r.handlePrices[k] ?? DEFAULT_HANDLE_PRICES[k], 0, 20000));
    (Object.keys(r.shutterStyleSurcharge) as ShutterStyle[]).forEach((k) => check(`style-${k}`, r.shutterStyleSurcharge[k], 0, 10000));
    r.accessories.forEach((a) => {
      if (!a.name.trim()) e[`acc-${a.id}`] = 'Name required';
      check(`accp-${a.id}`, a.price, 0, 500000);
    });
    const kv = withKitchenDefaults(r.kitchen);
    (['baseRatePerSqft', 'wallRatePerSqft', 'loftRatePerSqft', 'tallRatePerSqft'] as const).forEach((k) => check(`k-${{ baseRatePerSqft: 'base', wallRatePerSqft: 'wall', loftRatePerSqft: 'loft', tallRatePerSqft: 'tall' }[k]}`, kv[k], 100, 20000));
    check('k-open', kv.openUnitPercent, 0, 100);
    check('k-panel', kv.doorOnlyRatePerSqft, 0, 20000);
    check('k-tandem', kv.tandemDrawerPrice, 0, 100000);
    check('k-basket', kv.basketDrawerPrice, 0, 100000);
    check('k-shelf', kv.shelfPrice, 0, 50000);
    check('k-hinge', kv.hingePrice, 0, 20000);
    check('k-sink', kv.sinkUnitExtra, 0, 100000);
    check('k-ct', kv.countertopPerRft, 0, 50000);
    Object.entries(kv.insertPrices).forEach(([k, v]) => check(`k-ins-${k}`, v, 0, 50000));
    kv.lights.forEach((l) => check(`k-light-${l.id}`, l.price, 0, 200000));
    kv.accessories.forEach((a) => {
      check(`k-acc-b-${a.id}`, a.basePrice, 0, 500000);
      check(`k-acc-i-${a.id}`, a.perInch, 0, 50000);
      check(`k-acc-s-${a.id}`, a.perSqft, 0, 50000);
    });
    if (!r.baseMaterialLabel.trim()) e.label = 'Required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async () => {
    if (!validate()) return notify('Please fix the highlighted fields', 'error');
    setBusy(true);
    const res = await dispatch(savePricing({ ...r, quotationTerms: r.quotationTerms.map((t) => t.trim()).filter(Boolean) }));
    setBusy(false);
    notify(savePricing.fulfilled.match(res) ? 'Prices updated – all designs now use the new rates' : res.error.message ?? 'Save failed', savePricing.fulfilled.match(res) ? 'success' : 'error');
  };

  const kr = withKitchenDefaults(r.kitchen);
  const setK = (patch: Partial<KitchenPricingRules>) => setR({ ...r, kitchen: { ...kr, ...patch } });
  const kitchenExample = useMemo(() => {
    try {
      return calculateKitchenPrice(buildPreset('l-10x4'), { ...r, kitchen: kr }, materials, 0).total;
    } catch {
      return 0;
    }
  }, [r, kr, materials]);

  const setAcc = (id: string, patch: Partial<AccessoryItem>) => setR({ ...r, accessories: r.accessories.map((a) => (a.id === id ? { ...a, ...patch } : a)) });

  return (
    <>
      <PageHeader
        title="Price Management"
        subtitle="Rates used for every live estimate and quotation"
        actions={
          <>
            <Button color="inherit" disabled={!dirty || busy} onClick={() => setR(saved)}>Discard</Button>
            <Button variant="contained" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save prices'}</Button>
          </>
        }
      />
      <Alert severity="info" sx={{ mb: 3 }}>
        Example: the standard <b>3-door hinged wardrobe with loft</b> (6' × 7') costs <b>{formatINR(example)}</b>, and the <b>L-shape kitchen 10' + 4'</b> costs <b>{formatINR(kitchenExample)}</b> with these rates (incl. GST).
      </Alert>

      <Grid container spacing={3}>
        <Block title="Base rate (carcass & shutters)" xs={12} md={6}>
          <Grid container spacing={1.5}>
            <Grid item xs={12} sm={6}>{num('base', r.baseRatePerSqft, (n) => setR({ ...r, baseRatePerSqft: n }), { label: 'Base rate', prefix: '₹', suffix: '/sq.ft', helper: `Default ₹${DEFAULT_PRICING.baseRatePerSqft} (BWP 303)` })}</Grid>
            <Grid item xs={12} sm={6}>{num('loft', r.loftRatePerSqft, (n) => setR({ ...r, loftRatePerSqft: n }), { label: 'Loft rate', prefix: '₹', suffix: '/sq.ft' })}</Grid>
            <Grid item xs={12}>
              <TextField fullWidth label="Base material description (printed on quotations)" value={r.baseMaterialLabel} onChange={(e) => setR({ ...r, baseMaterialLabel: e.target.value })} error={!!errors.label} helperText={errors.label ?? ' '} />
            </Grid>
          </Grid>
        </Block>

        <Block title="Internal fittings" xs={12} md={6}>
          <Grid container spacing={1.5}>
            <Grid item xs={6}>{num('drawer', r.drawerPrice, (n) => setR({ ...r, drawerPrice: n }), { label: 'Drawer', prefix: '₹', suffix: 'each' })}</Grid>
            <Grid item xs={6}>{num('shelf', r.shelfPrice, (n) => setR({ ...r, shelfPrice: n }), { label: 'Shelf', prefix: '₹', suffix: 'each' })}</Grid>
            <Grid item xs={6}>{num('rod', r.hangingRodPrice, (n) => setR({ ...r, hangingRodPrice: n }), { label: 'Hanging rod', prefix: '₹', suffix: 'each' })}</Grid>
            <Grid item xs={6}>{num('partition', r.partitionPrice, (n) => setR({ ...r, partitionPrice: n }), { label: 'Partition', prefix: '₹', suffix: 'each' })}</Grid>
          </Grid>
        </Block>

        <Block title="Hardware & handles" xs={12} md={6}>
          <Grid container spacing={1.5}>
            <Grid item xs={6}>{num('hinge', r.hingeSetPrice, (n) => setR({ ...r, hingeSetPrice: n }), { label: 'Hinges per shutter', prefix: '₹' })}</Grid>
            <Grid item xs={6}>{num('sliding', r.slidingSystemPerFt, (n) => setR({ ...r, slidingSystemPerFt: n }), { label: 'Sliding track', prefix: '₹', suffix: '/ft' })}</Grid>
            {HANDLE_ORDER.filter((k) => k !== 'none').map((k) => (
              <Grid item xs={6} sm={3} key={k}>{num(`handle-${k}`, r.handlePrices[k] ?? DEFAULT_HANDLE_PRICES[k], (n) => setR({ ...r, handlePrices: { ...r.handlePrices, [k]: n } }), { label: `${HANDLE_INFO[k].label} handle${HANDLE_INFO[k].refLength ? ` (${HANDLE_INFO[k].refLength} mm)` : ''}`, prefix: '₹' })}</Grid>
            ))}
          </Grid>
        </Block>

        <Block title="Shutter style surcharge (per sq.ft of shutter)" xs={12} md={6}>
          <Grid container spacing={1.5}>
            {(Object.keys(r.shutterStyleSurcharge) as ShutterStyle[]).map((k) => (
              <Grid item xs={6} sm={3} key={k}>{num(`style-${k}`, r.shutterStyleSurcharge[k], (n) => setR({ ...r, shutterStyleSurcharge: { ...r.shutterStyleSurcharge, [k]: n } }), { label: `${k[0].toUpperCase()}${k.slice(1)}`, prefix: '₹' })}</Grid>
            ))}
          </Grid>
        </Block>

        <Block title="Accessories" xs={12}>
          <Stack spacing={1}>
            {r.accessories.map((a) => (
              <Stack key={a.id} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'flex-start' }}>
                <TextField label="Name" value={a.name} onChange={(e) => setAcc(a.id, { name: e.target.value })} error={!!errors[`acc-${a.id}`]} helperText={errors[`acc-${a.id}`] ?? ' '} sx={{ flex: 2 }} />
                <TextField label="Price" type="number" value={Number.isFinite(a.price) ? a.price : ''} onChange={(e) => setAcc(a.id, { price: Number(e.target.value) })} error={!!errors[`accp-${a.id}`]} helperText={errors[`accp-${a.id}`] ?? ' '} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} sx={{ flex: 1 }} />
                <TextField select label="Charged" value={a.per} onChange={(e) => setAcc(a.id, { per: e.target.value as AccessoryItem['per'] })} helperText=" " sx={{ flex: 1 }}>
                  <MenuItem value="unit">Once</MenuItem>
                  <MenuItem value="section">Per section</MenuItem>
                  <MenuItem value="shutter">Per shutter</MenuItem>
                </TextField>
                <IconButton color="error" onClick={() => setR({ ...r, accessories: r.accessories.filter((x) => x.id !== a.id) })} aria-label={`Remove ${a.name}`} sx={{ mt: 0.5 }}><DeleteIcon /></IconButton>
              </Stack>
            ))}
            <Box><Button startIcon={<AddIcon />} onClick={() => setR({ ...r, accessories: [...r.accessories, { id: uid('acc'), name: '', price: 0, per: 'unit' }] })}>Add accessory</Button></Box>
          </Stack>
        </Block>


        <Block title="Modular kitchen rates" xs={12}>
          <Grid container spacing={1.5}>
            <Grid item xs={6} sm={3}>{num('k-base', kr.baseRatePerSqft, (n) => setK({ baseRatePerSqft: n }), { label: 'Bottom units', prefix: '₹', suffix: '/sq.ft' })}</Grid>
            <Grid item xs={6} sm={3}>{num('k-wall', kr.wallRatePerSqft, (n) => setK({ wallRatePerSqft: n }), { label: 'Overhead units', prefix: '₹', suffix: '/sq.ft' })}</Grid>
            <Grid item xs={6} sm={3}>{num('k-loft', kr.loftRatePerSqft, (n) => setK({ loftRatePerSqft: n }), { label: 'Loft units', prefix: '₹', suffix: '/sq.ft' })}</Grid>
            <Grid item xs={6} sm={3}>{num('k-tall', kr.tallRatePerSqft, (n) => setK({ tallRatePerSqft: n }), { label: 'Tall units', prefix: '₹', suffix: '/sq.ft' })}</Grid>
            <Grid item xs={6} sm={3}>{num('k-open', kr.openUnitPercent, (n) => setK({ openUnitPercent: n }), { label: 'Open box', suffix: '% of rate' })}</Grid>
            <Grid item xs={6} sm={3}>{num('k-panel', kr.doorOnlyRatePerSqft, (n) => setK({ doorOnlyRatePerSqft: n }), { label: 'Door only', prefix: '₹', suffix: '/sq.ft' })}</Grid>
            <Grid item xs={6} sm={3}>{num('k-tandem', kr.tandemDrawerPrice, (n) => setK({ tandemDrawerPrice: n }), { label: 'Tandem drawer', prefix: '₹', suffix: 'each' })}</Grid>
            <Grid item xs={6} sm={3}>{num('k-basket', kr.basketDrawerPrice, (n) => setK({ basketDrawerPrice: n }), { label: 'Tandem basket', prefix: '₹', suffix: 'each' })}</Grid>
            <Grid item xs={6} sm={3}>{num('k-shelf', kr.shelfPrice, (n) => setK({ shelfPrice: n }), { label: 'Shelf', prefix: '₹', suffix: 'each' })}</Grid>
            <Grid item xs={6} sm={3}>{num('k-hinge', kr.hingePrice, (n) => setK({ hingePrice: n }), { label: 'One hinge (inside box price)', prefix: '₹' })}</Grid>
            <Grid item xs={6} sm={3}>{num('k-sink', kr.sinkUnitExtra, (n) => setK({ sinkUnitExtra: n }), { label: 'Sink unit extra', prefix: '₹' })}</Grid>
            <Grid item xs={6} sm={3}>{num('k-ct', kr.countertopPerRft, (n) => setK({ countertopPerRft: n }), { label: 'Counter top', prefix: '₹', suffix: '/running ft' })}</Grid>
          </Grid>
          <Typography variant="subtitle2" sx={{ mt: 1, mb: 1.5 }}>Drawer trays</Typography>
          <Grid container spacing={1.5}>
            {(Object.keys(kr.insertPrices) as (keyof KitchenPricingRules['insertPrices'])[]).map((k) => (
              <Grid item xs={6} sm={4} md={2.4} key={k}>{num(`k-ins-${k}`, kr.insertPrices[k], (n) => setK({ insertPrices: { ...kr.insertPrices, [k]: n } }), { label: INSERTS[k].label, prefix: '₹' })}</Grid>
            ))}
          </Grid>
          <Typography variant="subtitle2" sx={{ mt: 1, mb: 1.5 }}>Kitchen accessories (price = fixed + per inch of size + per sq.ft of door)</Typography>
          <Stack spacing={1}>
            {kr.accessories.map((a) => {
              const setA = (patch: Partial<typeof a>) => setK({ accessories: kr.accessories.map((x) => (x.id === a.id ? { ...x, ...patch } : x)) });
              return (
                <Stack key={a.id} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
                  <Typography variant="body2" sx={{ flex: 2, fontWeight: 500 }}>{a.name}</Typography>
                  <Box sx={{ flex: 1 }}>{num(`k-acc-b-${a.id}`, a.basePrice, (n) => setA({ basePrice: n }), { label: 'Fixed', prefix: '₹' })}</Box>
                  <Box sx={{ flex: 1 }}>{num(`k-acc-i-${a.id}`, a.perInch, (n) => setA({ perInch: n }), { label: 'Per inch', prefix: '₹' })}</Box>
                  <Box sx={{ flex: 1 }}>{num(`k-acc-s-${a.id}`, a.perSqft, (n) => setA({ perSqft: n }), { label: 'Per sq.ft', prefix: '₹' })}</Box>
                </Stack>
              );
            })}
          </Stack>
          <Typography variant="subtitle2" sx={{ mt: 2, mb: 1.5 }}>Lighting (with driver and fitting; strips per running ft)</Typography>
          <Grid container spacing={1.5}>
            {kr.lights.map((l) => (
              <Grid item xs={12} sm={6} md={4} key={l.id}>
                {num(`k-light-${l.id}`, l.price, (n) => setK({ lights: kr.lights.map((x) => (x.id === l.id ? { ...x, price: n } : x)) }), { label: l.name, prefix: '₹', suffix: getLightSpec(l.id).strip ? '/rft' : 'each' })}
              </Grid>
            ))}
          </Grid>
        </Block>

        <Block title="Installation, GST & discount" xs={12} md={6}>
          <Grid container spacing={1.5}>
            <Grid item xs={6}>{num('install', r.installationPercent, (n) => setR({ ...r, installationPercent: n }), { label: 'Installation & transport', suffix: '%' })}</Grid>
            <Grid item xs={6}>{num('gst', r.gstPercent, (n) => setR({ ...r, gstPercent: n }), { label: 'GST', suffix: '%', helper: 'Split as CGST + SGST on quotes' })}</Grid>
            <Grid item xs={6}>{num('discount', r.maxDiscountPercent, (n) => setR({ ...r, maxDiscountPercent: n }), { label: 'Max designer discount', suffix: '%', helper: 'Admins can go higher' })}</Grid>
            <Grid item xs={6}>{num('validity', r.quotationValidityDays, (n) => setR({ ...r, quotationValidityDays: n }), { label: 'Quotation valid for', suffix: 'days' })}</Grid>
          </Grid>
        </Block>

        <Block title="Company details on quotations" xs={12} md={6}>
          <Grid container spacing={1.5}>
            {(['name', 'phone', 'email', 'gstin', 'state'] as const).map((k) => (
              <Grid item xs={12} sm={6} key={k}>
                <TextField fullWidth label={{ name: 'Company name', phone: 'Phone', email: 'Email', gstin: 'GSTIN', state: 'State' }[k]} value={r.company[k]} onChange={(e) => setR({ ...r, company: { ...r.company, [k]: e.target.value } })} />
              </Grid>
            ))}
            <Grid item xs={12}>
              <TextField fullWidth multiline minRows={2} label="Address" value={r.company.address} onChange={(e) => setR({ ...r, company: { ...r.company, address: e.target.value } })} />
            </Grid>
          </Grid>
        </Block>

        <Block title="Terms & conditions (one per line)" xs={12}>
          <TextField fullWidth multiline minRows={6} value={r.quotationTerms.join('\n')} onChange={(e) => setR({ ...r, quotationTerms: e.target.value.split('\n') })} />
        </Block>
      </Grid>
    </>
  );
}

function Block({ title, children, xs, md }: { title: string; children: ReactNode; xs: number; md?: number }) {
  return (
    <Grid item xs={xs} md={md}>
      <Card sx={{ p: 2.5, height: '100%' }}>
        <Typography variant="subtitle2" sx={{ mb: 2 }}>{title}</Typography>
        {children}
      </Card>
    </Grid>
  );
}
