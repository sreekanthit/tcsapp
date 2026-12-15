/**
 * The right-hand side of the cover design: the customer header, the stage
 * pills with ticks, and the screen for the chosen stage.
 */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Link, ListItemIcon, Menu, MenuItem, Skeleton, Stack, TextField, Typography } from '@mui/material';
import MoreIcon from '@mui/icons-material/MoreVertRounded';
import PhoneIcon from '@mui/icons-material/PhoneOutlined';
import MailIcon from '@mui/icons-material/MailOutline';
import UndoIcon from '@mui/icons-material/ReplayRounded';
import PauseIcon from '@mui/icons-material/PauseCircleOutline';
import PlayIcon from '@mui/icons-material/PlayCircleOutline';
import HistoryIcon from '@mui/icons-material/HistoryRounded';
import { journeyApi } from './api';
import type { JLeadFull, Stage } from './types';
import { LeadAvatar, Panel, STAGES, STAGE_META, StagePills, roomLabel, stageIndex, useLoad } from './ui';
import { LeadPanel, PROPERTY_TYPES } from './panels/LeadPanel';
import { ConsultationPanel } from './panels/ConsultationPanel';
import { SiteVisitPanel } from './panels/SiteVisitPanel';
import { OfficeDiscussionPanel } from './panels/OfficeDiscussionPanel';
import { CodePanel } from './panels/CodePanel';
import { QuotationSummaryPanel } from './panels/QuotationSummaryPanel';
import { FollowUpPanel, Timeline } from './panels/FollowUpPanel';
import { useAppSelector } from '../../hooks/store';
import { useNotify } from '../../components/common/Notifier';
import { brand } from '../../theme';

export function LeadWorkspace({ leadId, initialStage, onLeadChanged }: { leadId: string; initialStage?: Stage; onLeadChanged?: () => void }) {
  const { data: lead, error, loading, reload } = useLoad(() => journeyApi.lead(leadId), [leadId]);
  const [stage, setStage] = useState<Stage | undefined>(initialStage);
  useEffect(() => setStage(initialStage), [leadId, initialStage]);

  if (error && !lead) return <Panel><Alert severity="error">{error}</Alert></Panel>;
  if (!lead) return <Panel><Stack spacing={1.5}><Skeleton height={60} /><Skeleton height={44} /><Skeleton variant="rounded" height={380} /></Stack></Panel>;

  const selected = stage ?? lead.stage;
  const refresh = () => {
    void reload();
    onLeadChanged?.();
  };
  const goTo = (s: Stage) => {
    setStage(s);
    refresh();
  };

  return (
    <Panel pad={2.2} sx={{ opacity: loading ? 0.96 : 1 }}>
      <LeadHeader lead={lead} onChange={refresh} />
      <Box sx={{ my: 1.8 }}>
        <StagePills stage={lead.stage} statuses={lead.statuses} selected={selected} onSelect={setStage} />
      </Box>
      <Box sx={{ borderTop: '1px solid #efe9df', pt: 2 }}>
        {selected === 'lead_source' && <LeadPanel lead={lead} onChange={refresh} onGoTo={goTo} />}
        {selected === 'consultation' && <ConsultationPanel lead={lead} onChange={refresh} onGoTo={goTo} />}
        {selected === 'site_visit' && <SiteVisitPanel lead={lead} onChange={refresh} onGoTo={goTo} />}
        {selected === 'office_discussion' && <OfficeDiscussionPanel lead={lead} onChange={refresh} onGoTo={goTo} />}
        {selected === 'design_code' && <CodePanel lead={lead} onChange={refresh} onGoTo={goTo} />}
        {selected === 'quotation' && <QuotationSummaryPanel lead={lead} onChange={refresh} onGoTo={goTo} />}
        {selected === 'follow_up' && <FollowUpPanel lead={lead} onChange={refresh} onGoTo={goTo} />}
      </Box>
    </Panel>
  );
}

function LeadHeader({ lead, onChange }: { lead: JLeadFull; onChange: () => void }) {
  const notify = useNotify();
  const isAdmin = useAppSelector((s) => s.auth.user?.role) === 'admin';
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [reopen, setReopen] = useState(false);
  const [history, setHistory] = useState(false);
  const rooms = lead.consultations[0]?.rooms ?? [];
  const sub = [[lead.bhk, PROPERTY_TYPES.find(([v]) => v === lead.propertyType)?.[1] ?? lead.propertyType].filter(Boolean).join(' ') || null, [lead.location, lead.community].filter(Boolean).join(', ') || null].filter(Boolean).join(' | ');

  const outcome = async (o: 'on_hold' | 'open') => {
    setAnchor(null);
    try {
      await journeyApi.setOutcome(lead.id, o);
      notify(o === 'on_hold' ? 'Lead put on hold' : 'Lead reopened', 'success');
      onChange();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  return (
    <Stack direction="row" spacing={1.6} alignItems="center" flexWrap="wrap" useFlexGap>
      <LeadAvatar name={lead.name} size={52} />
      <Box sx={{ flex: 1, minWidth: 200 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography sx={{ fontSize: 19, fontWeight: 700 }}>{lead.name}</Typography>
          {lead.leadCode && <Typography sx={{ fontSize: 12, color: brand.muted, fontFamily: 'ui-monospace, Menlo, monospace' }}>{lead.leadCode}</Typography>}
        </Stack>
        <Typography sx={{ fontSize: 13, color: brand.muted }}>{sub || 'Property details not added yet'}{rooms.length ? ` · ${rooms.map(roomLabel).join(', ')}` : ''}</Typography>
      </Box>
      <Stack direction="row" spacing={2.2} alignItems="center" sx={{ color: brand.muted, fontSize: 13 }}>
        {lead.phone && <Stack direction="row" spacing={0.6} alignItems="center"><PhoneIcon sx={{ fontSize: 17 }} /><Link href={`tel:${lead.phone}`} underline="hover" color="inherit">{lead.phone}</Link></Stack>}
        {lead.email && <Stack direction="row" spacing={0.6} alignItems="center"><MailIcon sx={{ fontSize: 17 }} /><Link href={`mailto:${lead.email}`} underline="hover" color="inherit">{lead.email}</Link></Stack>}
        <IconButton aria-label="More actions" onClick={(e) => setAnchor(e.currentTarget)}><MoreIcon /></IconButton>
      </Stack>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        <MenuItem onClick={() => { setAnchor(null); setHistory(true); }}><ListItemIcon><HistoryIcon fontSize="small" /></ListItemIcon>Change history</MenuItem>
        {lead.outcome === 'open' && <MenuItem onClick={() => outcome('on_hold')}><ListItemIcon><PauseIcon fontSize="small" /></ListItemIcon>Put on hold</MenuItem>}
        {lead.outcome !== 'open' && <MenuItem onClick={() => outcome('open')}><ListItemIcon><PlayIcon fontSize="small" /></ListItemIcon>Reopen lead</MenuItem>}
        {isAdmin && stageIndex(lead.stage) > 0 && <MenuItem onClick={() => { setAnchor(null); setReopen(true); }}><ListItemIcon><UndoIcon fontSize="small" /></ListItemIcon>Reopen an earlier stage</MenuItem>}
      </Menu>
      <ReopenStageDialog open={reopen} lead={lead} onClose={() => setReopen(false)} onDone={() => { setReopen(false); onChange(); }} />
      <Dialog open={history} onClose={() => setHistory(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Change history · {lead.name}</DialogTitle>
        <DialogContent><Timeline items={lead.activity} /></DialogContent>
        <DialogActions><Button onClick={() => setHistory(false)}>Close</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}

function ReopenStageDialog({ open, lead, onClose, onDone }: { open: boolean; lead: JLeadFull; onClose: () => void; onDone: () => void }) {
  const notify = useNotify();
  const earlier = STAGES.slice(0, stageIndex(lead.stage));
  const [to, setTo] = useState<Stage>(earlier[earlier.length - 1] ?? 'lead_source');
  const [reason, setReason] = useState('');
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Reopen an earlier stage?</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ mt: 0.8 }}>
          <TextField select label="Move back to" value={to} onChange={(e) => setTo(e.target.value as Stage)}>
            {earlier.map((s) => <MenuItem key={s} value={s}>{STAGE_META[s].label}</MenuItem>)}
          </TextField>
          <TextField multiline minRows={2} label="Reason (kept in the history)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Typography variant="body2" color="text.secondary">Codes and quotations already made stay as they are.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={reason.trim().length < 3} onClick={async () => {
          try {
            await journeyApi.moveStage(lead.id, to, reason.trim());
            notify(`Moved back to ${STAGE_META[to].label}`, 'success');
            onDone();
          } catch (e) {
            notify((e as Error).message, 'error');
          }
        }}>Reopen</Button>
      </DialogActions>
    </Dialog>
  );
}
