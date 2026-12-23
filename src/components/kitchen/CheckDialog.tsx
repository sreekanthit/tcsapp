/** The kitchen's project check: problems first, each clickable to select its box, some with a fix. */
import { Box, Button, ButtonBase, Dialog, DialogContent, DialogTitle, IconButton, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/CloseRounded';
import ErrorIcon from '@mui/icons-material/ErrorOutlineRounded';
import WarnIcon from '@mui/icons-material/WarningAmberRounded';
import TipIcon from '@mui/icons-material/LightbulbOutlined';
import OkIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import { useAppDispatch } from '../../hooks/store';
import { kitchenActions } from '../../features/kitchen/kitchenSlice';
import type { CheckItem } from '../../features/kitchen/checks';

const LOOK = {
  problem: { icon: <ErrorIcon />, color: '#c0392b', label: 'Problem' },
  warning: { icon: <WarnIcon />, color: '#b7791f', label: 'Check this' },
  tip: { icon: <TipIcon />, color: '#4a6fa5', label: 'Tip' },
} as const;

export function CheckDialog({ open, onClose, items }: { open: boolean; onClose: () => void; items: CheckItem[] }) {
  const dispatch = useAppDispatch();
  const problems = items.filter((i) => i.level === 'problem').length;
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" data-testid="check-dialog">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
        <Box sx={{ flex: 1 }}>
          Check
          <Typography variant="body2" color="text.secondary">
            {problems ? `${problems} problem${problems > 1 ? 's' : ''} to fix before the drawings go to site` : 'No problems found'}
          </Typography>
        </Box>
        <IconButton onClick={onClose} aria-label="Close"><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        {!items.length && (
          <Stack alignItems="center" spacing={1} sx={{ p: 4, color: 'success.main' }}>
            <OkIcon sx={{ fontSize: 40 }} />
            <Typography>Everything looks right.</Typography>
          </Stack>
        )}
        {items.map((it, k) => {
          const look = LOOK[it.level];
          return (
            <Stack key={k} direction="row" spacing={1.2} alignItems="flex-start" sx={{ px: 2, py: 1.4, borderBottom: 1, borderColor: 'divider' }} data-testid="check-item">
              <Box sx={{ color: look.color, mt: 0.2, display: 'grid' }}>{look.icon}</Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <ButtonBase
                  disabled={!it.boxId}
                  onClick={() => {
                    if (!it.boxId) return;
                    dispatch(kitchenActions.selectBox(it.boxId));
                    onClose();
                  }}
                  sx={{ textAlign: 'left', display: 'block', borderRadius: 1 }}
                >
                  <Typography sx={{ fontSize: 13.5 }}>{it.text}</Typography>
                  {it.boxId && <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>Click to select the box</Typography>}
                </ButtonBase>
              </Box>
              {it.fix && (
                <Button size="small" variant="outlined" onClick={() => dispatch(kitchenActions.insertGapBefore({ id: it.fix!.boxId, width: it.fix!.width }))} sx={{ flexShrink: 0 }}>
                  {it.fix.label}
                </Button>
              )}
            </Stack>
          );
        })}
      </DialogContent>
    </Dialog>
  );
}
