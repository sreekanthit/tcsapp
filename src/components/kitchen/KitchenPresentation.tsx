/** Customer presentation overlay for kitchens: finishes, what's inside, and the price. */
import { BRAND } from '../../features/brand';
import { Box, Button, Chip, Divider, Stack, Typography } from '@mui/material';
import EditIcon from '@mui/icons-material/EditOutlined';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { kitchenActions } from '../../features/kitchen/kitchenSlice';
import { kitchenSummary } from '../../features/kitchen/pricing';
import { ACCESSORY_SPECS, COUNTERTOPS, kindLabel } from '../../features/kitchen/models';
import { useKitchenPrice } from '../../hooks/useKitchen';
import { Logo } from '../layout/Logo';
import { MaterialSwatch } from '../materials/MaterialSwatch';
import { formatINR } from '../../utils/format';
import { useShowDesignPrices } from '../../features/app/designPrices';

export function KitchenPresentation() {
  const dispatch = useAppDispatch();
  const { config, projectName, customerId } = useAppSelector((s) => s.kitchen);
  const materials = useAppSelector((s) => s.materials.items);
  const customer = useAppSelector((s) => s.customers.items.find((c) => c.id === customerId));
  const price = useKitchenPrice();
  const showPrices = useShowDesignPrices();
  const find = (id: string) => materials.find((m) => m.id === id);
  const rows = [
    { label: 'Bottom units', m: find(config.baseMaterialId) },
    ...(config.wallMaterialId !== config.baseMaterialId ? [{ label: 'Overhead units', m: find(config.wallMaterialId) }] : []),
    { label: 'Inside', m: find(config.internalMaterialId) },
  ].filter((r) => r.m);
  const drawers = config.cabinets.reduce((a, c) => a + c.drawers.length, 0);
  const accs = Array.from(new Set(config.cabinets.flatMap((c) => c.accessories)));
  const ct = COUNTERTOPS.find((c) => c.id === config.countertopId);

  return (
    <>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ position: 'absolute', top: 0, left: 0, right: 0, px: 4, py: 2.5, background: 'linear-gradient(180deg, rgba(245,241,234,0.95) 0%, rgba(245,241,234,0) 100%)', pointerEvents: 'none' }}>
        <Box>
          <Logo />
          <Typography variant="caption" sx={{ display: 'block', mt: 0.6, ml: 0.2, color: '#7a6a52', fontWeight: 600, letterSpacing: 0.5 }}>Call {BRAND.phone}</Typography>
        </Box>
        <Box sx={{ textAlign: 'right' }}>
          <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 26, fontWeight: 600, lineHeight: 1.1 }}>{projectName}</Typography>
          {customer && <Typography variant="body2" color="text.secondary">Designed for {customer.name}</Typography>}
        </Box>
      </Stack>
      <Box sx={{ position: 'absolute', left: 24, bottom: 24, width: { xs: 'calc(100% - 48px)', md: 380 }, bgcolor: 'rgba(255,255,255,0.94)', backdropFilter: 'blur(8px)', borderRadius: 4, border: 1, borderColor: 'divider', p: 3, boxShadow: '0 20px 50px rgba(60,40,20,0.12)' }}>
        <Typography variant="overline" color="secondary">{`Your ${kindLabel(config).toLowerCase()}`}</Typography>
        <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 22, fontWeight: 600, mb: 1.5 }}>{kitchenSummary(config)}</Typography>
        <Stack spacing={1.2}>
          {rows.map((r) => (
            <Stack key={r.label} direction="row" spacing={1.5} alignItems="center">
              <MaterialSwatch material={r.m!} size={38} showLabel={false} />
              <Box>
                <Typography variant="caption" color="text.secondary">{r.label}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{r.m!.name}</Typography>
              </Box>
            </Stack>
          ))}
        </Stack>
        <Divider sx={{ my: 2 }} />
        <Stack direction="row" flexWrap="wrap" gap={0.8}>
          {drawers > 0 && <Chip size="small" label={`${drawers} soft-close drawers`} />}
          {ct && <Chip size="small" label={ct.name} />}
          {accs.map((id) => (
            <Chip key={id} size="small" variant="outlined" label={ACCESSORY_SPECS.find((a) => a.id === id)?.name ?? id} />
          ))}
        </Stack>
      </Box>
      {showPrices && (
        <Box sx={{ position: 'absolute', right: 24, bottom: 24, bgcolor: '#2b2a28', color: '#fff', borderRadius: 4, p: 3, minWidth: 260, boxShadow: '0 20px 50px rgba(30,20,10,0.25)' }}>
        <Typography variant="overline" sx={{ color: '#d9c7a7' }}>Estimated amount</Typography>
        <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 40, fontWeight: 700, lineHeight: 1.1 }}>{formatINR(price.total)}</Typography>
        <Typography variant="caption" sx={{ opacity: 0.7 }}>Including GST & installation · Estimate, subject to site measurement</Typography>
      </Box>
      )}
      <Button variant="contained" startIcon={<EditIcon />} onClick={() => dispatch(kitchenActions.setMode('edit'))} sx={{ position: 'absolute', right: 24, top: 90, bgcolor: 'rgba(43,42,40,0.85)' }}>
        Back to editing
      </Button>
    </>
  );
}
