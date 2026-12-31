/**
 * Top bar from the spec's cover design: search across leads, customers, codes
 * and quotations, "+ Create", notifications for due follow-ups, help, what's
 * new, and the signed-in user with their role.
 */
import { useEffect, useRef, useState } from 'react';
import { Avatar, Badge, Box, Button, ClickAwayListener, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, InputBase, ListItemIcon, Menu, MenuItem, Paper, Popper, Stack, Tooltip, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/SearchRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import BellIcon from '@mui/icons-material/NotificationsNoneRounded';
import HelpIcon from '@mui/icons-material/HelpOutlineRounded';
import MenuIcon from '@mui/icons-material/MenuRounded';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import LogoutIcon from '@mui/icons-material/LogoutRounded';
import LeadIcon from '@mui/icons-material/PersonAddAltOutlined';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import FollowIcon from '@mui/icons-material/EventRepeatOutlined';
import KitchenIcon from '@mui/icons-material/KitchenOutlined';
import WardrobeIcon from '@mui/icons-material/DoorSlidingOutlined';
import PeopleIcon from '@mui/icons-material/PeopleOutline';
import { useNavigate } from 'react-router-dom';
import { WhatsNewButton } from '../common/WhatsNewDialog';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { authActions } from '../../features/app/authSlice';
import { journeyApi } from '../../features/journey/api';
import type { FollowUp } from '../../features/journey/types';
import { STAGES, STAGE_META, fmtDateTime } from '../../features/journey/ui';
import { brand } from '../../theme';

type Results = Awaited<ReturnType<typeof journeyApi.search>>;

export function TopBar({ onMenu }: { onMenu?: () => void }) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const backend = useAppSelector((s) => s.auth.backend);
  const server = backend === 'server';
  const [create, setCreate] = useState<HTMLElement | null>(null);
  const [account, setAccount] = useState<HTMLElement | null>(null);
  const [bell, setBell] = useState<HTMLElement | null>(null);
  const [help, setHelp] = useState(false);
  const due = useDueFollowUps(server);

  const go = (to: string) => {
    setCreate(null);
    navigate(to);
  };

  return (
    <Box sx={{ position: 'sticky', top: 0, zIndex: 10, bgcolor: 'rgba(255,255,255,0.94)', backdropFilter: 'blur(8px)', borderBottom: '1px solid #ebe5da' }}>
      <Stack direction="row" alignItems="center" spacing={{ xs: 0.25, sm: 1.5 }} sx={{ px: { xs: 1.5, md: 3 }, py: 1.1, maxWidth: 1680, mx: 'auto' }}>
        {onMenu && <IconButton onClick={onMenu} aria-label="Open menu"><MenuIcon /></IconButton>}
        <GlobalSearch enabled={server} />
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" startIcon={<AddIcon />} endIcon={<ExpandIcon />} onClick={(e) => setCreate(e.currentTarget)} sx={{ bgcolor: brand.charcoal, '&:hover': { bgcolor: '#1c1b1a' }, borderRadius: '10px', px: 2 }}>Create</Button>
        <Tooltip title="Follow-ups due">
          <IconButton aria-label="Notifications" onClick={(e) => setBell(e.currentTarget)}>
            <Badge variant="dot" color="error" invisible={!due.length}><BellIcon /></Badge>
          </IconButton>
        </Tooltip>
        <Tooltip title="How the app works">
          <IconButton aria-label="Help" onClick={() => setHelp(true)}><HelpIcon /></IconButton>
        </Tooltip>
        <WhatsNewButton />
        <Divider orientation="vertical" flexItem sx={{ mx: 0.5, display: { xs: 'none', sm: 'block' } }} />
        <Stack direction="row" spacing={1.1} alignItems="center" role="button" tabIndex={0} onClick={(e) => setAccount(e.currentTarget)} sx={{ cursor: 'pointer', borderRadius: '10px', px: 0.8, py: 0.4, '&:hover': { bgcolor: '#f6f2ea' } }}>
          <Avatar sx={{ width: 34, height: 34, bgcolor: brand.gold, fontSize: 14 }}>{user?.name?.[0] ?? '?'}</Avatar>
          <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
            <Typography sx={{ fontSize: 13, fontWeight: 650, lineHeight: 1.2 }}>{user?.name}</Typography>
            <Typography sx={{ fontSize: 11.5, color: brand.muted, textTransform: 'capitalize' }}>{user?.role}{server ? '' : ' · Demo'}</Typography>
          </Box>
          <ExpandIcon sx={{ fontSize: 18, color: brand.muted }} />
        </Stack>
      </Stack>

      <Menu anchorEl={create} open={!!create} onClose={() => setCreate(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <MenuItem onClick={() => go('/leads?new=1')}><ListItemIcon><LeadIcon fontSize="small" /></ListItemIcon>New lead</MenuItem>
        <MenuItem onClick={() => go('/journey-quotations')}><ListItemIcon><QuoteIcon fontSize="small" /></ListItemIcon>New quotation from a code</MenuItem>
        <MenuItem onClick={() => go('/follow-ups')}><ListItemIcon><FollowIcon fontSize="small" /></ListItemIcon>Follow-ups due</MenuItem>
        <Divider />
        <MenuItem onClick={() => go('/kitchen')}><ListItemIcon><KitchenIcon fontSize="small" /></ListItemIcon>Kitchen design (3D)</MenuItem>
        <MenuItem onClick={() => go('/designer')}><ListItemIcon><WardrobeIcon fontSize="small" /></ListItemIcon>Wardrobe design (3D)</MenuItem>
        <MenuItem onClick={() => go('/customers')}><ListItemIcon><PeopleIcon fontSize="small" /></ListItemIcon>New client</MenuItem>
      </Menu>

      <Menu anchorEl={bell} open={!!bell} onClose={() => setBell(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { width: 320 } } }}>
        <Typography sx={{ px: 2, py: 1, fontWeight: 700, fontSize: 13.5 }}>Follow-ups due today and overdue</Typography>
        {due.slice(0, 8).map((f) => (
          <MenuItem key={f.id} onClick={() => { setBell(null); navigate(`/leads?lead=${f.leadId}`); }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography noWrap sx={{ fontSize: 13, fontWeight: 600 }}>{f.lead?.name}</Typography>
              <Typography noWrap sx={{ fontSize: 11.5, color: new Date(f.dueAt).getTime() < Date.now() ? '#b0392b' : brand.muted }}>{fmtDateTime(f.dueAt)} · {f.channel}</Typography>
            </Box>
          </MenuItem>
        ))}
        {!due.length && <Typography sx={{ px: 2, pb: 1.5, fontSize: 13, color: brand.muted }}>{server ? 'Nothing due. You are up to date.' : 'Follow-ups need the company server.'}</Typography>}
        {due.length > 0 && <MenuItem onClick={() => { setBell(null); navigate('/follow-ups'); }} sx={{ justifyContent: 'center', fontSize: 13, fontWeight: 600 }}>Open Follow Ups</MenuItem>}
      </Menu>

      <Menu anchorEl={account} open={!!account} onClose={() => setAccount(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Box sx={{ px: 2, py: 1 }}>
          <Typography sx={{ fontWeight: 700, fontSize: 13.5 }}>{user?.name}</Typography>
          <Typography sx={{ fontSize: 12, color: brand.muted }}>{user?.email}</Typography>
          <Typography sx={{ fontSize: 12, color: brand.muted }}>{server ? 'Connected to the company server' : 'Demo mode: saved in this browser only'}</Typography>
        </Box>
        <Divider />
        <MenuItem onClick={() => { setAccount(null); dispatch(authActions.logout()); navigate('/login'); }}><ListItemIcon><LogoutIcon fontSize="small" /></ListItemIcon>Sign out</MenuItem>
      </Menu>

      <Dialog open={help} onClose={() => setHelp(false)} maxWidth="sm" fullWidth>
        <DialogTitle>How a lead becomes a project</DialogTitle>
        <DialogContent>
          <Stack spacing={1.2}>
            {STAGES.map((s, i) => (
              <Stack key={s} direction="row" spacing={1.4} alignItems="flex-start">
                <Box sx={{ width: 26, height: 26, borderRadius: '50%', bgcolor: '#f6ead3', color: '#8a6328', display: 'grid', placeItems: 'center', fontSize: 12.5, fontWeight: 700, flex: 'none' }}>{i + 1}</Box>
                <Box>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>{STAGE_META[s].label}</Typography>
                  <Typography sx={{ fontSize: 12.5, color: brand.muted }}>{HELP[s]}</Typography>
                </Box>
              </Stack>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setHelp(false)}>Got it</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

const HELP: Record<string, string> = {
  lead_source: 'Record where the lead came from, assign an owner and note what the customer needs.',
  consultation: 'Talk to the customer: rooms, style, budget and timeline. Then schedule the site visit.',
  site_visit: 'Measure every room, add photos and site conditions, and submit the measurements.',
  office_discussion: 'Design with the customer in the studio using the real sizes. No prices are shown here.',
  design_code: 'Check the design and generate its permanent code. Saving never makes a code.',
  quotation: 'Build the quotation from the code: rates, charges, tax, terms and milestones. Revisions keep old versions.',
  follow_up: 'Log every call and meeting, schedule the next one, and mark the lead won or lost.',
};

function useDueFollowUps(enabled: boolean) {
  const [list, setList] = useState<FollowUp[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = () =>
      journeyApi
        .followUps('open')
        .then((all) => {
          const end = new Date();
          end.setHours(23, 59, 59, 999);
          if (live) setList(all.filter((f) => new Date(f.dueAt) <= end));
        })
        .catch(() => undefined);
    void load();
    const t = setInterval(load, 120000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [enabled]);
  return list;
}

function GlobalSearch({ enabled }: { enabled: boolean }) {
  const navigate = useNavigate();
  const anchor = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Results | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!enabled || q.trim().length < 2) {
      setRes(null);
      return;
    }
    const t = setTimeout(() => journeyApi.search(q.trim()).then(setRes).catch(() => setRes(null)), 220);
    return () => clearTimeout(t);
  }, [q, enabled]);
  const go = (to: string) => {
    setOpen(false);
    setQ('');
    navigate(to);
  };
  const count = res ? res.leads.length + res.codes.length + res.quotations.length : 0;
  return (
    <ClickAwayListener onClickAway={() => setOpen(false)}>
      <Box ref={anchor} sx={{ width: { xs: 200, sm: 300, md: 420 }, position: 'relative' }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 1.5, py: 0.6, borderRadius: '10px', bgcolor: '#f6f3ee', border: '1px solid #ebe5da' }}>
          <SearchIcon sx={{ fontSize: 19, color: brand.muted }} />
          <InputBase fullWidth placeholder={enabled ? 'Search leads, customers, projects…' : 'Search needs the company server'} disabled={!enabled} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} sx={{ fontSize: 13.5 }} inputProps={{ 'aria-label': 'Search' }} />
        </Stack>
        <Popper open={open && !!res} anchorEl={anchor.current} placement="bottom-start" sx={{ zIndex: 1300, width: anchor.current?.offsetWidth }}>
          <Paper sx={{ mt: 0.8, py: 0.8, borderRadius: '12px', maxHeight: 420, overflowY: 'auto' }}>
            {res && !count && <Typography sx={{ px: 2, py: 1, fontSize: 13, color: brand.muted }}>Nothing found for “{q}”.</Typography>}
            {res && res.leads.length > 0 && <Typography sx={{ px: 2, pt: 0.5, fontSize: 11, fontWeight: 700, color: brand.muted, textTransform: 'uppercase' }}>Leads & customers</Typography>}
            {res?.leads.map((l) => (
              <MenuItem key={l.id} onClick={() => go(`/leads?lead=${l.id}`)}>
                <Box>
                  <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{l.name}</Typography>
                  <Typography sx={{ fontSize: 11.5, color: brand.muted }}>{[l.leadCode, l.location, l.stage ? STAGE_META[l.stage]?.label : null].filter(Boolean).join(' · ')}</Typography>
                </Box>
              </MenuItem>
            ))}
            {res && res.codes.length > 0 && <Typography sx={{ px: 2, pt: 1, fontSize: 11, fontWeight: 700, color: brand.muted, textTransform: 'uppercase' }}>Design codes</Typography>}
            {res?.codes.map((c) => <MenuItem key={c.id} onClick={() => go(`/leads?lead=${c.leadId}`)} sx={{ fontSize: 13, fontFamily: 'ui-monospace, Menlo, monospace' }}>{c.code} · {c.status}</MenuItem>)}
            {res && res.quotations.length > 0 && <Typography sx={{ px: 2, pt: 1, fontSize: 11, fontWeight: 700, color: brand.muted, textTransform: 'uppercase' }}>Quotations</Typography>}
            {res?.quotations.map((x) => <MenuItem key={x.id} onClick={() => go(`/journey-quotations?id=${x.id}`)} sx={{ fontSize: 13 }}>{x.number} v{x.version} · {x.status}</MenuItem>)}
          </Paper>
        </Popper>
      </Box>
    </ClickAwayListener>
  );
}
