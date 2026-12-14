/**
 * Keeps a crash from leaving a blank screen. If a screen fails, this shows what went wrong
 * with Reload and Copy buttons. When the app was rebuilt while it was open, the old screen
 * files are gone; that case reloads once by itself so the new version opens.
 */
import { Component, type ReactNode } from 'react';
import { Box, Button, Paper, Stack, Typography } from '@mui/material';

const RELOAD_FLAG = 'tcs.reloadedForUpdate';

/** "Failed to fetch dynamically imported module" and friends: the app was rebuilt underneath. */
export function isStaleBuildError(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e ?? '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload CSS|ChunkLoadError|Loading chunk \d+ failed/i.test(m);
}

/** Reload once (per tab) to pick up the new build; returns false if we already tried. */
export function reloadForNewBuild(): boolean {
  try {
    if (sessionStorage.getItem(RELOAD_FLAG)) return false;
    sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
  } catch {
    /* storage blocked: still reload once */
  }
  window.location.reload();
  return true;
}

/** Call once at start: after a good load, allow the auto reload again for the next update. */
export function watchForNewBuild() {
  window.addEventListener('vite:preloadError', (event) => {
    // Reload once for the new build. If that was already tried, let the error reach the
    // error screen so the real message shows.
    if (reloadForNewBuild()) event.preventDefault();
    else console.error('A screen could not be loaded after an update.');
  });
  window.setTimeout(() => {
    try { sessionStorage.removeItem(RELOAD_FLAG); } catch { /* ignore */ }
  }, 15000);
}

interface State { error: Error | null; showDetails: boolean }

export class AppErrorBoundary extends Component<{ children: ReactNode; area?: string }, State> {
  state: State = { error: null, showDetails: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error('[Cubik Spaces] screen error:', error, info.componentStack);
    if (isStaleBuildError(error)) reloadForNewBuild();
  }

  render() {
    const { error, showDetails } = this.state;
    if (!error) return this.props.children;
    const stale = isStaleBuildError(error);
    const details = `${error.name}: ${error.message}\n${(error.stack ?? '').split('\n').slice(1, 6).join('\n')}\nPage: ${window.location.hash || '/'}`;
    return (
      <Box sx={{ p: { xs: 2, md: 5 }, display: 'grid', placeItems: 'center', minHeight: this.props.area ? 360 : '100vh' }}>
        <Paper variant="outlined" sx={{ p: 3, maxWidth: 560, width: '100%', borderRadius: 3 }}>
          <Typography variant="h5" sx={{ mb: 1 }}>{stale ? 'The app was updated' : 'This screen could not open'}</Typography>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            {stale
              ? 'The app was rebuilt while it was open. Press Reload to open the new version.'
              : 'Something went wrong on this screen. Press Reload to try again. If it happens again, send us the error below.'}
          </Typography>
          <Box sx={{ p: 1.5, mb: 2, borderRadius: 2, bgcolor: '#f6f2ec', fontFamily: 'monospace', fontSize: 12.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: showDetails ? 260 : 64, overflow: 'auto' }}>
            {showDetails ? details : `${error.name}: ${error.message}`}
          </Box>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button variant="contained" onClick={() => window.location.reload()}>Reload</Button>
            <Button onClick={() => { window.location.hash = '#/'; window.location.reload(); }}>Go to Dashboard</Button>
            <Button onClick={() => this.setState({ showDetails: !showDetails })}>{showDetails ? 'Hide details' : 'Show details'}</Button>
            <Button onClick={() => void navigator.clipboard?.writeText(details).catch(() => undefined)}>Copy error</Button>
          </Stack>
        </Paper>
      </Box>
    );
  }
}
