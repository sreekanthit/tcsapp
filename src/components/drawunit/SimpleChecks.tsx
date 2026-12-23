/** A plain list of check results (problem, check this, tip), each optionally clickable. */
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import ErrorIcon from '@mui/icons-material/ErrorOutlineRounded';
import WarnIcon from '@mui/icons-material/WarningAmberRounded';
import TipIcon from '@mui/icons-material/LightbulbOutlined';
import OkIcon from '@mui/icons-material/CheckCircleOutlineRounded';

export interface SimpleCheck {
  level: 'problem' | 'warning' | 'tip';
  text: string;
  id?: string;
}

const LOOK = {
  problem: { icon: <ErrorIcon />, color: '#c0392b' },
  warning: { icon: <WarnIcon />, color: '#b7791f' },
  tip: { icon: <TipIcon />, color: '#4a6fa5' },
} as const;

export function CheckDialogList({ items, onPick }: { items: SimpleCheck[]; onPick: (id?: string) => void }) {
  if (!items.length)
    return (
      <Stack alignItems="center" spacing={1} sx={{ p: 4, color: 'success.main' }}>
        <OkIcon sx={{ fontSize: 40 }} />
        <Typography>Everything looks right.</Typography>
      </Stack>
    );
  return (
    <>
      {items.map((it, k) => (
        <ButtonBase key={k} onClick={() => onPick(it.id)} sx={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'flex-start', gap: 1.2, px: 2, py: 1.4, borderBottom: 1, borderColor: 'divider' }}>
          <Box sx={{ color: LOOK[it.level].color, display: 'grid', mt: 0.2 }}>{LOOK[it.level].icon}</Box>
          <Box>
            <Typography sx={{ fontSize: 13.5 }}>{it.text}</Typography>
            {it.id && <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>Click to pick it on the drawing</Typography>}
          </Box>
        </ButtonBase>
      ))}
    </>
  );
}
