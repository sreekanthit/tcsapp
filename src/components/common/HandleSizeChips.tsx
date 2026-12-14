/**
 * Handle size picker, shared by the wardrobe and kitchen designers.
 * Shows the sizes the chosen style comes in and the price of one handle.
 */
import { Box, Chip, Stack, Typography } from '@mui/material';
import { HANDLE_INFO, handlePrice, handleSize } from '../../features/handles';
import { useAppSelector } from '../../hooks/store';
import { formatINR } from '../../utils/format';
import type { HandleType } from '../../types';

export function HandleSizeChips({ type, value, onChange, doorMm }: { type: HandleType; value?: number; onChange: (mm: number) => void; doorMm?: number }) {
  const rules = useAppSelector((s) => s.pricing.rules);
  const info = HANDLE_INFO[type];
  const current = handleSize(type, value);
  return (
    <Box sx={{ mt: 1.2 }}>
      <Stack direction="row" alignItems="baseline" justifyContent="space-between">
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{info.hint}</Typography>
      </Stack>
      {info.lengths.length > 0 && (
        <>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 1 }}>Handle size</Typography>
          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
            {info.lengths.map((l) => (
              <Chip
                key={l}
                size="small"
                label={l === 0 ? 'Full height' : `${l} mm`}
                onClick={() => onChange(l)}
                color={current === l ? 'primary' : 'default'}
                variant={current === l ? 'filled' : 'outlined'}
                sx={{ height: 24, fontSize: 11.5 }}
              />
            ))}
          </Stack>
        </>
      )}
      {type !== 'none' && rules && (
        <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: 0.8 }}>{formatINR(handlePrice(rules, type, value, doorMm))} per handle</Typography>
      )}
    </Box>
  );
}
