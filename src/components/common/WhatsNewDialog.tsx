/**
 * "What's new" note: a small card in the corner that opens by itself once after the app is updated (a new
 * entry in features/app/whatsNew.ts) and can be opened again from the menu.
 */
import { useEffect, useState } from 'react';
import { Box, Button, IconButton, Paper, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/CloseRounded';
import NewIcon from '@mui/icons-material/AutoAwesomeRounded';
import { RELEASES, markSeen, unseenReleases, type Release } from '../../features/app/whatsNew';

const OPEN_EVENT = 'tcs:whats-new';

/** Open the window from anywhere (the menu's "What's new"). */
export function openWhatsNew() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function WhatsNewDialog({ enabled }: { enabled: boolean }) {
  const [list, setList] = useState<Release[] | null>(null);
  const [expanded, setExpanded] = useState(false);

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
    setExpanded(false);
  };

  if (!list) return null;
  const top = list[0];
  const shown = expanded ? list : [top];

  // A small note in the corner, not a window over the page.
  return (
    <Paper
      elevation={8}
      role="dialog"
      aria-label="What's new"
      sx={{ position: 'fixed', right: { xs: 12, sm: 20 }, bottom: { xs: 12, sm: 20 }, zIndex: 1400, width: { xs: 'calc(100vw - 24px)', sm: 340 }, borderRadius: 3, overflow: 'hidden', border: '1px solid rgba(0,0,0,0.06)' }}
    >
      <Stack direction="row" spacing={1} alignItems="center" sx={{ px: 1.75, py: 1.1, background: 'linear-gradient(135deg, #2b2926 0%, #3a352d 100%)', color: '#fff' }}>
        <NewIcon sx={{ color: '#d9b26a', fontSize: 19 }} />
        <Typography sx={{ fontSize: 14, fontWeight: 700, flex: 1 }}>What's new · {top.version}</Typography>
        <IconButton size="small" onClick={close} aria-label="Close" sx={{ color: 'rgba(255,255,255,0.8)' }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>
      <Box sx={{ px: 1.75, py: 1.25, maxHeight: expanded ? '50vh' : 'none', overflowY: 'auto' }}>
        {shown.map((r) => (
          <Box key={r.version} sx={{ mb: 1 }}>
            <Typography sx={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.35 }}>{r.title}</Typography>
            {expanded ? (
              <>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', mb: 0.5 }}>Version {r.version} · {r.date}</Typography>
                <Box component="ul" sx={{ m: 0, pl: 2.2, '& li': { fontSize: 12.5, lineHeight: 1.45, mb: 0.4 } }}>
                  {r.items.map((t) => <li key={t}>{t}</li>)}
                </Box>
              </>
            ) : (
              <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 0.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{r.items[0]}</Typography>
            )}
          </Box>
        ))}
      </Box>
      <Stack direction="row" justifyContent="space-between" sx={{ px: 1, pb: 1 }}>
        <Button size="small" onClick={() => setExpanded((v) => !v)}>{expanded ? 'Show less' : 'See all changes'}</Button>
        <Button size="small" variant="contained" onClick={close} sx={{ bgcolor: '#1f1d1a', '&:hover': { bgcolor: '#000' } }}>Got it</Button>
      </Stack>
    </Paper>
  );
}
