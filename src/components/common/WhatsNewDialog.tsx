/**
 * "What's new": a small icon at the top right of every page. A dot shows on it after an update
 * (a new entry in features/app/whatsNew.ts); a click opens a compact popover with the changes.
 * Nothing opens by itself, so it never covers the page.
 */
import { useState } from 'react';
import { Badge, Box, Button, IconButton, Popover, Stack, Tooltip, Typography } from '@mui/material';
import NewIcon from '@mui/icons-material/AutoAwesomeRounded';
import { APP_VERSION, RELEASES, markSeen, unseenReleases } from '../../features/app/whatsNew';

export function WhatsNewButton({ dark = false }: { dark?: boolean }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [unseen, setUnseen] = useState(() => unseenReleases().length > 0);
  const [all, setAll] = useState(false);
  const top = RELEASES[0];

  const open = (el: HTMLElement) => {
    setAnchor(el);
    if (unseen) { markSeen(); setUnseen(false); }
  };
  const list = all ? RELEASES.slice(0, 6) : [top];

  return (
    <>
      <Tooltip title={`What's new · Version ${APP_VERSION}`}>
        <IconButton size="small" aria-label="What's new" onClick={(e) => open(e.currentTarget)}
          sx={{ border: '1px solid', borderColor: dark ? 'rgba(255,255,255,0.2)' : 'divider', bgcolor: dark ? 'transparent' : '#fff', color: '#b08d57' }}>
          <Badge variant="dot" color="error" invisible={!unseen} overlap="circular">
            <NewIcon sx={{ fontSize: 18 }} />
          </Badge>
        </IconButton>
      </Tooltip>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => { setAnchor(null); setAll(false); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 300, mt: 1, borderRadius: 2.5 } } }}
      >
        <Box sx={{ px: 1.75, pt: 1.4, pb: 0.5 }}>
          <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.6, color: '#b08d57', textTransform: 'uppercase' }}>What's new · {APP_VERSION}</Typography>
        </Box>
        <Box sx={{ px: 1.75, pb: 0.5, maxHeight: 320, overflowY: 'auto' }}>
          {list.map((r) => (
            <Box key={r.version} sx={{ mb: 1 }}>
              <Typography sx={{ fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}>{r.title}</Typography>
              {r !== top && <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>Version {r.version} · {r.date}</Typography>}
              <Box component="ul" sx={{ m: 0, mt: 0.4, pl: 2, '& li': { fontSize: 12, lineHeight: 1.45, mb: 0.3, color: 'text.secondary' } }}>
                {r.items.map((t) => <li key={t}>{t}</li>)}
              </Box>
            </Box>
          ))}
        </Box>
        <Stack direction="row" justifyContent="flex-end" sx={{ px: 1, pb: 1 }}>
          <Button size="small" onClick={() => setAll((v) => !v)}>{all ? 'Show less' : 'Earlier updates'}</Button>
        </Stack>
      </Popover>
    </>
  );
}
