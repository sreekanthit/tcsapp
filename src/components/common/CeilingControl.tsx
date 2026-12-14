/**
 * The room's ceiling: the slab is fixed at 9' 6"; a switch adds a false
 * ceiling 5" lower (a cove strip needs one, so it is on while a cove is used).
 */
import { Box, ButtonBase, Stack, Switch, Typography } from '@mui/material';
import type { RoomLight } from '../../types/kitchen';
import { FALSE_CEILING_DROP, finishedCeiling, hasCove, SLAB_CEILING } from '../../features/ceiling';
import { inchesText } from '../../utils/format';

interface Props {
  falseCeiling?: boolean;
  lights?: RoomLight[];
  onChange: (on: boolean) => void;
}

export function CeilingControl({ falseCeiling, lights, onChange }: Props) {
  const cove = hasCove(lights);
  const on = !!falseCeiling || cove;
  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="baseline" sx={{ mb: 0.6 }}>
        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Ceiling height</Typography>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: 'secondary.main' }}>
          {inchesText(finishedCeiling(falseCeiling, lights))}
          {on && <Box component="span" sx={{ fontWeight: 500, color: 'text.secondary', fontSize: 12 }}> (slab {inchesText(SLAB_CEILING)})</Box>}
        </Typography>
      </Stack>
      <ButtonBase
        onClick={() => !cove && onChange(!on)}
        aria-pressed={on}
        disabled={cove}
        sx={{ width: '100%', justifyContent: 'flex-start', gap: 1.2, px: 1.2, py: 0.9, borderRadius: 1.5, border: 1.5, borderColor: on ? '#c8a96a' : 'divider', bgcolor: on ? '#fbf3e4' : '#fff', textAlign: 'left' }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>False ceiling</Typography>
          <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
            {cove ? `On for the cove lights, ${FALSE_CEILING_DROP}" below the slab` : `${FALSE_CEILING_DROP}" below the ${inchesText(SLAB_CEILING)} slab`}
          </Typography>
        </Box>
        <Switch size="small" checked={on} tabIndex={-1} sx={{ pointerEvents: 'none' }} />
      </ButtonBase>
    </Box>
  );
}
