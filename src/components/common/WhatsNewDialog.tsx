/**
 * "What's new" window: opens by itself once after the app is updated (a new
 * entry in features/app/whatsNew.ts) and can be opened again from the menu.
 */
import { useEffect, useState } from 'react';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, Stack, Typography } from '@mui/material';
import NewIcon from '@mui/icons-material/AutoAwesomeRounded';
import { RELEASES, markSeen, unseenReleases, type Release } from '../../features/app/whatsNew';

const OPEN_EVENT = 'tcs:whats-new';

/** Open the window from anywhere (the menu's "What's new"). */
export function openWhatsNew() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function WhatsNewDialog({ enabled }: { enabled: boolean }) {
  const [list, setList] = useState<Release[] | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const unseen = unseenReleases();
    if (unseen.length) setList(unseen);
  }, [enabled]);

  useEffect(() => {
    const show = () => setList(RELEASES.slice(0, 3));
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  const close = () => {
    markSeen();
    setList(null);
  };

  return (
    <Dialog open={!!list} onClose={close} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
      <Box sx={{ px: 3, pt: 2.6, pb: 1.4, background: 'linear-gradient(135deg, #2b2926 0%, #3a352d 100%)', color: '#fff' }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <NewIcon sx={{ color: '#d9b26a' }} />
          <Typography sx={{ fontSize: 19, fontWeight: 700 }}>What's new</Typography>
        </Stack>
        <Typography sx={{ fontSize: 12.5, color: 'rgba(255,255,255,0.7)', mt: 0.4 }}>The app was updated. Here is what changed.</Typography>
      </Box>
      <DialogContent sx={{ pt: 2 }}>
        <Stack spacing={2.2}>
          {list?.map((r, i) => (
            <Box key={r.version}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.8 }}>
                <Typography sx={{ fontSize: 15, fontWeight: 700 }}>{r.title}</Typography>
                {i === 0 && <Chip size="small" label="New" sx={{ height: 18, fontSize: 10.5, bgcolor: '#b8893b', color: '#fff' }} />}
              </Stack>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mb: 0.8 }}>
                Version {r.version} · {r.date}
              </Typography>
              <Box component="ul" sx={{ m: 0, pl: 2.4, '& li': { fontSize: 13.5, lineHeight: 1.5, mb: 0.6 } }}>
                {r.items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </Box>
            </Box>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="contained" onClick={close} sx={{ bgcolor: '#1f1d1a', '&:hover': { bgcolor: '#000' } }}>
          Got it
        </Button>
      </DialogActions>
    </Dialog>
  );
}
