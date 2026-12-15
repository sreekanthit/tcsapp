/**
 * CUSTOMER PRESENTATION MODE overlay.
 * Shown on top of a large 3D preview: branding, selected materials,
 * specifications and the estimated cost – no technical controls.
 */
import { BRAND } from '../../features/brand';
import { Box, Button, Chip, Divider, Stack, Typography } from '@mui/material';
import EditIcon from '@mui/icons-material/EditOutlined';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { designerActions } from '../../features/wardrobe/designerSlice';
import { usePrice } from '../../hooks/usePrice';
import { Logo } from '../layout/Logo';
import { MaterialSwatch } from '../materials/MaterialSwatch';
import { formatINR, ftIn } from '../../utils/format';
import { useShowDesignPrices } from '../../features/app/designPrices';

export function PresentationOverlay() {
  const dispatch = useAppDispatch();
  const { config, projectName, customerId } = useAppSelector((s) => s.designer);
  const materials = useAppSelector((s) => s.materials.items);
  const customer = useAppSelector((s) => s.customers.items.find((c) => c.id === customerId));
  const accessories = useAppSelector((s) => s.pricing.rules.accessories);
  const price = usePrice();
  const showPrices = useShowDesignPrices();

  const ext = materials.find((m) => m.id === config.externalMaterialId);
  const int = materials.find((m) => m.id === config.internalMaterialId);
  const hdl = materials.find((m) => m.id === config.handleFinishId);
  const drawers = config.sections.reduce((a, s) => a + s.drawers, 0);
  const shelves = config.sections.reduce((a, s) => a + s.shelves, 0);
  const hanging = config.sections.filter((s) => s.hanging).length;

  return (
    <>
      {/* Top branding bar */}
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

      {/* Specification card */}
      <Box sx={{ position: 'absolute', left: 24, bottom: 24, width: { xs: 'calc(100% - 48px)', md: 360 }, bgcolor: 'rgba(255,255,255,0.94)', backdropFilter: 'blur(8px)', borderRadius: 4, border: 1, borderColor: 'divider', p: 3, boxShadow: '0 20px 50px rgba(60,40,20,0.12)' }}>
        <Typography variant="overline" color="secondary">Your wardrobe</Typography>
        <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 24, fontWeight: 600, mb: 1.5 }}>{config.name}</Typography>
        <Stack spacing={1.2}>
          {[ext && { label: 'Shutter finish', m: ext }, int && { label: 'Interior finish', m: int }, hdl && { label: 'Handles & fittings', m: hdl }]
            .filter(Boolean)
            .map((row) => {
              const r = row as { label: string; m: NonNullable<typeof ext> };
              return (
                <Stack key={r.label} direction="row" spacing={1.5} alignItems="center">
                  <MaterialSwatch material={r.m} size={38} showLabel={false} />
                  <Box>
                    <Typography variant="caption" color="text.secondary">{r.label}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{r.m.name} <Typography component="span" variant="caption" color="text.secondary">· {r.m.finish}</Typography></Typography>
                  </Box>
                </Stack>
              );
            })}
        </Stack>
        <Divider sx={{ my: 2 }} />
        <Stack direction="row" flexWrap="wrap" gap={0.8}>
          <Chip size="small" label={`${ftIn(config.width)} × ${ftIn(config.height)} × ${ftIn(config.depth)}`} />
          <Chip size="small" label={`${config.shutterType === 'sliding' ? 'Sliding' : 'Hinged'} · ${config.shutterStyle}`} sx={{ textTransform: 'capitalize' }} />
          <Chip size="small" label={`${config.sections.length} sections`} />
          {hanging > 0 && <Chip size="small" label={`${hanging} hanging`} />}
          {shelves > 0 && <Chip size="small" label={`${shelves} shelves`} />}
          {drawers > 0 && <Chip size="small" label={`${drawers} drawers`} />}
          {config.loftHeight > 0 && <Chip size="small" label={`Loft ${ftIn(config.loftHeight)}`} />}
          {config.accessories.map((id) => {
            const a = accessories.find((x) => x.id === id);
            return a ? <Chip key={id} size="small" variant="outlined" label={a.name} /> : null;
          })}
        </Stack>
      </Box>

      {/* Price card */}
      {showPrices && (
        <Box sx={{ position: 'absolute', right: 24, bottom: 24, bgcolor: '#2b2a28', color: '#fff', borderRadius: 4, p: 3, minWidth: 260, boxShadow: '0 20px 50px rgba(30,20,10,0.25)' }}>
        <Typography variant="overline" sx={{ color: '#d9c7a7' }}>Estimated amount</Typography>
        <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 40, fontWeight: 700, lineHeight: 1.1 }}>{formatINR(price.total)}</Typography>
        <Typography variant="caption" sx={{ opacity: 0.7 }}>Including GST & installation · Estimate, subject to site measurement</Typography>
      </Box>
      )}

      {/* Back to editing */}
      <Button variant="contained" startIcon={<EditIcon />} onClick={() => dispatch(designerActions.setMode('edit'))} sx={{ position: 'absolute', right: 24, top: 90, bgcolor: 'rgba(43,42,40,0.85)' }}>
        Back to editing
      </Button>
    </>
  );
}
