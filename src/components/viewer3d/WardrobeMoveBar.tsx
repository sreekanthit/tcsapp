/**
 * Moving a placed wardrobe made obvious: a small bar at the bottom of the 3D
 * view (arrows, corner buttons, how far from each wall) and a "How to move"
 * card that shows by itself after a wardrobe is placed. The keyboard ← and →
 * keys nudge it too (Shift for 6").
 */
import { useEffect, useRef, useState } from 'react';
import { Box, Button, ButtonBase, Checkbox, Divider, FormControlLabel, IconButton, Paper, Stack, Tooltip, Typography } from '@mui/material';
import LeftIcon from '@mui/icons-material/ChevronLeftRounded';
import RightIcon from '@mui/icons-material/ChevronRightRounded';
import FastLeftIcon from '@mui/icons-material/KeyboardDoubleArrowLeftRounded';
import FastRightIcon from '@mui/icons-material/KeyboardDoubleArrowRightRounded';
import HelpIcon from '@mui/icons-material/HelpOutlineRounded';
import PanIcon from '@mui/icons-material/PanToolOutlined';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { designerActions } from '../../features/wardrobe/designerSlice';
import { roomWidthOf, wardrobePlacement } from '../../features/wardrobe/room';
import { ftIn } from '../../utils/format';

const TIP_OFF = 'tcs.moveTip.off';
const GOLD = '#b8893b';

function tipOff(): boolean {
  try {
    return localStorage.getItem(TIP_OFF) === '1';
  } catch {
    return false;
  }
}

export function WardrobeMoveBar() {
  const dispatch = useAppDispatch();
  const config = useAppSelector((s) => s.designer.config);
  const emptyRoom = useAppSelector((s) => s.designer.emptyRoom);
  const place = wardrobePlacement(config);
  const room = roomWidthOf(config);
  const w = config.width / 25.4;
  const [help, setHelp] = useState(false);
  const [never, setNever] = useState(false);

  // Show the "How to move" card each time a wardrobe is placed in an empty room.
  const wasEmpty = useRef(emptyRoom);
  useEffect(() => {
    if (wasEmpty.current && !emptyRoom && !tipOff()) setHelp(true);
    wasEmpty.current = emptyRoom;
  }, [emptyRoom]);

  const nudge = (inches: number) => dispatch(designerActions.moveWardrobe({ x: place.x + inches, snapshot: true, exact: true }));
  const setLeft = (inches: number) => dispatch(designerActions.moveWardrobe({ x: inches + w / 2 - room / 2, snapshot: true }));

  // Keyboard ← / → (Shift: 6") while the cursor isn't in a text box.
  const nudgeRef = useRef(nudge);
  nudgeRef.current = nudge;
  useEffect(() => {
    if (emptyRoom) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, select, [contenteditable="true"], [role="slider"], [role="dialog"]') || t.isContentEditable)) return;
      e.preventDefault();
      nudgeRef.current((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 6 : 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [emptyRoom]);

  if (emptyRoom) return null;
  const atLeft = place.left < 0.5;
  const atRight = place.right < 0.5;
  const atMiddle = Math.abs(place.x) < 0.5;
  const closeHelp = () => {
    if (never) {
      try {
        localStorage.setItem(TIP_OFF, '1');
      } catch {
        /* private mode */
      }
    }
    setHelp(false);
  };

  return (
    <>
      {help && (
        <Paper elevation={4} sx={{ position: 'absolute', zIndex: 21, left: '50%', bottom: 74, transform: 'translateX(-50%)', width: 'min(440px, calc(100% - 120px))', p: 2, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.97)' }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
            <PanIcon sx={{ color: GOLD, fontSize: 22 }} />
            <Typography sx={{ fontSize: 15, fontWeight: 700 }}>How to move your wardrobe</Typography>
          </Stack>
          <Box component="ol" sx={{ m: 0, pl: 2.4, '& li': { fontSize: 13, mb: 0.7, lineHeight: 1.45 } }}>
            <li><b>Drag it:</b> hold the mouse button down on the wardrobe and slide left or right. Let go where you want it. It snaps to the walls and the middle.</li>
            <li><b>Arrows:</b> use ‹ › below to move 1" at a time, or « » for 6". The keyboard ← → keys work too.</li>
            <li><b>Corners:</b> Left, Middle or Right below puts it straight there.</li>
            <li><b>One box:</b> click the box first, then drag it sideways.</li>
          </Box>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.4 }}>Dragging on the empty room turns the view. Undo (Ctrl + Z) puts it back.</Typography>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 1.2 }}>
            <FormControlLabel control={<Checkbox size="small" checked={never} onChange={(e) => setNever(e.target.checked)} />} label={<Typography sx={{ fontSize: 12.5 }}>Don't show this again</Typography>} />
            <Button variant="contained" size="small" onClick={closeHelp} sx={{ bgcolor: '#1f1d1a', '&:hover': { bgcolor: '#000' } }}>
              Got it
            </Button>
          </Stack>
        </Paper>
      )}

      <Paper elevation={0} sx={{ position: 'absolute', zIndex: 20, left: '50%', bottom: 14, transform: 'translateX(-50%)', borderRadius: 99, border: 1, borderColor: 'divider', bgcolor: 'rgba(255,255,255,0.94)', backdropFilter: 'blur(6px)', px: 0.8, py: 0.4, maxWidth: 'calc(100% - 120px)' }}>
        <Stack direction="row" alignItems="center" spacing={0.3}>
          <Typography sx={{ fontSize: 12, fontWeight: 700, px: 0.8, whiteSpace: 'nowrap' }}>Move</Typography>
          <Tooltip title={'6" left'}><span><IconButton size="small" disabled={atLeft} onClick={() => nudge(-6)} aria-label="Move 6 inches left"><FastLeftIcon fontSize="small" /></IconButton></span></Tooltip>
          <Tooltip title={'1" left'}><span><IconButton size="small" disabled={atLeft} onClick={() => nudge(-1)} aria-label="Move 1 inch left"><LeftIcon /></IconButton></span></Tooltip>
          <Box sx={{ textAlign: 'center', px: 0.6, minWidth: 116 }}>
            <Typography sx={{ fontSize: 11.5, lineHeight: 1.25, whiteSpace: 'nowrap' }}>
              <Box component="span" sx={{ color: 'text.secondary' }}>Left wall </Box>
              <b>{ftIn(Math.round(place.left * 25.4))}</b>
            </Typography>
            <Typography sx={{ fontSize: 11.5, lineHeight: 1.25, whiteSpace: 'nowrap' }}>
              <Box component="span" sx={{ color: 'text.secondary' }}>Right wall </Box>
              <b>{ftIn(Math.round(place.right * 25.4))}</b>
            </Typography>
          </Box>
          <Tooltip title={'1" right'}><span><IconButton size="small" disabled={atRight} onClick={() => nudge(1)} aria-label="Move 1 inch right"><RightIcon /></IconButton></span></Tooltip>
          <Tooltip title={'6" right'}><span><IconButton size="small" disabled={atRight} onClick={() => nudge(6)} aria-label="Move 6 inches right"><FastRightIcon fontSize="small" /></IconButton></span></Tooltip>
          <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
          {([
            ['Left', atLeft, 0],
            ['Middle', atMiddle, (room - w) / 2],
            ['Right', atRight, room - w],
          ] as const).map(([label, on, left]) => (
            <ButtonBase
              key={label}
              onClick={() => setLeft(left)}
              sx={{ fontSize: 12, fontWeight: 600, px: 1.1, py: 0.6, borderRadius: 99, whiteSpace: 'nowrap', bgcolor: on ? '#1f1d1a' : 'transparent', color: on ? '#fff' : 'text.primary', '&:hover': { bgcolor: on ? '#1f1d1a' : '#f3efe8' } }}
            >
              {label}
            </ButtonBase>
          ))}
          <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
          <Tooltip title="How to move"><IconButton size="small" onClick={() => setHelp((h) => !h)} aria-label="How to move the wardrobe"><HelpIcon fontSize="small" /></IconButton></Tooltip>
        </Stack>
      </Paper>
    </>
  );
}
