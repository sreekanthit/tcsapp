/**
 * Live price summary. Recalculates on every design change (see usePrice).
 * Always labelled ESTIMATE – only an approved quotation is a final price.
 */
import { useEffect, useState } from 'react';
import { Box, Chip, Collapse, Divider, InputAdornment, Stack, TextField, Typography, Button } from '@mui/material';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import { usePrice } from '../../hooks/usePrice';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { designerActions } from '../../features/wardrobe/designerSlice';
import { kitchenActions } from '../../features/kitchen/kitchenSlice';
import { useKitchenPrice } from '../../hooks/useKitchen';
import { formatINR } from '../../utils/format';
import { useShowDesignPrices } from '../../features/app/designPrices';

export function PriceSummary({ compact = false, kitchen = false }: { compact?: boolean; kitchen?: boolean }) {
  const wardrobePrice = usePrice();
  const kitchenPrice = useKitchenPrice();
  const price = kitchen ? kitchenPrice : wardrobePrice;
  const showPrices = useShowDesignPrices();
  const dispatch = useAppDispatch();
  const rules = useAppSelector((s) => s.pricing.rules);
  const role = useAppSelector((s) => s.auth.user?.role);
  const discount = useAppSelector((s) => (kitchen ? s.kitchen.discountPercent : s.designer.discountPercent));
  const [open, setOpen] = useState(!compact);
  const [discText, setDiscText] = useState(String(discount));
  const [discErr, setDiscErr] = useState<string | null>(null);
  const maxDiscount = role === 'admin' ? 100 : rules.maxDiscountPercent;

  useEffect(() => setDiscText(String(discount)), [discount]);

  const commitDiscount = () => {
    const n = Number(discText);
    if (!Number.isFinite(n) || n < 0) return setDiscErr('Enter 0 or more');
    if (n > maxDiscount) return setDiscErr(`Max ${maxDiscount}% without admin approval`);
    setDiscErr(null);
    dispatch(kitchen ? kitchenActions.setDiscount(n) : designerActions.setDiscount(n));
  };

  if (!showPrices) {
    return <Typography variant="body2" color="text.secondary">No prices in design. Prices are made in Quotations, from the design code.</Typography>;
  }

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="overline" color="text.secondary">Estimated amount</Typography>
        <Chip size="small" label="ESTIMATE" sx={{ bgcolor: '#f6ecd9', color: '#8a6d3b', height: 20, fontSize: 10, letterSpacing: 1 }} />
      </Stack>
      <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 34, fontWeight: 700, lineHeight: 1.1 }} aria-live="polite">
        {formatINR(price.total)}
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
        incl. {rules.gstPercent}% GST · {Math.round(price.frontAreaSqft * 10) / 10} sq.ft · {price.shutterCount} {kitchen ? 'doors and fronts' : 'shutters'}
      </Typography>

      <Button size="small" onClick={() => setOpen(!open)} endIcon={<ExpandIcon sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: '.2s' }} />} sx={{ mt: 1, px: 0 }}>
        {open ? 'Hide breakdown' : 'Show breakdown'}
      </Button>
      <Collapse in={open}>
        <Stack spacing={0.6} sx={{ mt: 1 }}>
          {price.lines.map((l, i) => (
            <Box key={l.label}>
              {l.group && price.lines[i - 1]?.group !== l.group && (
                <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{l.group === 'lights' ? 'Lighting' : 'Accessories'}</Typography>
              )}
              <Stack direction="row" justifyContent="space-between" spacing={1}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" noWrap title={l.label}>{l.label}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {l.included ? `${l.qty} ${l.unit}` : `${l.qty} ${l.unit} × ${formatINR(l.rate)}`}
                  </Typography>
                </Box>
                <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap', color: l.included ? 'text.secondary' : undefined }}>{l.included ? 'Included' : formatINR(l.amount)}</Typography>
              </Stack>
            </Box>
          ))}
          <Divider sx={{ my: 0.5 }} />
          <Row label="Subtotal" value={price.subtotal} />
          <Row label={`Installation & transport (${rules.installationPercent}%)`} value={price.installation} />
          <Stack direction="row" alignItems="center" justifyContent="space-between">
            <Typography variant="body2">Discount</Typography>
            <TextField
              value={discText}
              onChange={(e) => setDiscText(e.target.value.replace(/[^\d.]/g, ''))}
              onBlur={commitDiscount}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              error={!!discErr}
              inputProps={{ 'aria-label': 'Discount percent', style: { textAlign: 'right', padding: '4px 6px', width: 40 } }}
              InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
            />
          </Stack>
          {discErr && <Typography variant="caption" color="error">{discErr}</Typography>}
          {price.discount > 0 && <Row label="Discount amount" value={-price.discount} />}
          <Row label="Taxable value" value={price.taxable} />
          <Row label={`GST (${rules.gstPercent}%)`} value={price.gst} />
          <Divider sx={{ my: 0.5 }} />
          <Row label="Estimated amount" value={price.total} bold />
        </Stack>
      </Collapse>
    </Box>
  );
}

function Row({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <Stack direction="row" justifyContent="space-between">
      <Typography variant="body2" sx={{ fontWeight: bold ? 700 : 400 }}>{label}</Typography>
      <Typography variant="body2" sx={{ fontWeight: bold ? 700 : 500 }}>{formatINR(value)}</Typography>
    </Stack>
  );
}
