/**
 * Screen 7, Lead Follow-up: due follow-ups, a timeline of everything that
 * happened with the customer, and Log Activity, Schedule, Won and Lost.
 */
import { useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Stack, TextField, Typography } from '@mui/material';
import PhoneIcon from '@mui/icons-material/PhoneInTalkOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import MailIcon from '@mui/icons-material/MailOutline';
import MeetIcon from '@mui/icons-material/Groups2Outlined';
import TrophyIcon from '@mui/icons-material/EmojiEventsOutlined';
import LostIcon from '@mui/icons-material/HighlightOffRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import BackIcon from '@mui/icons-material/ChevronLeftRounded';
import { journeyApi } from '../api';
import type { Activity, FollowUp, JLeadFull } from '../types';
import { Panel, StatusChip, fmtDateTime, fromLocalInput, gold, toLocalInput } from '../ui';
import { useTeam } from '../hooks';
import { useNotify } from '../../../components/common/Notifier';
import { brand } from '../../../theme';

export const OUTCOMES: { id: string; label: string }[] = [
  { id: 'no_answer', label: 'No answer' },
  { id: 'interested', label: 'Interested' },
  { id: 'callback', label: 'Callback requested' },
  { id: 'visit_requested', label: 'Visit requested' },
  { id: 'quotation_discussion', label: 'Quotation discussion' },
  { id: 'negotiation', label: 'Negotiation' },
];
export const outcomeLabel = (id?: string | null) => OUTCOMES.find((o) => o.id === id)?.label ?? '';
export const LOST_REASONS = ['Budget too high', 'Chose a competitor', 'Project postponed', 'Not reachable', 'Design not liked', 'Timeline did not fit', 'Other'];
export const CHANNELS = [
  { id: 'phone', label: 'Phone', icon: <PhoneIcon /> },
  { id: 'whatsapp', label: 'WhatsApp', icon: <WhatsAppIcon /> },
  { id: 'email', label: 'Email', icon: <MailIcon /> },
  { id: 'meeting', label: 'Meeting', icon: <MeetIcon /> },
] as const;
export const channelIcon = (c: string) => CHANNELS.find((x) => x.id === c)?.icon ?? <PhoneIcon />;
const tomorrow11 = () => {
  const d = new Date(Date.now() + 86400000);
  const ist = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return fromLocalInput(`${ist}T11:00`);
};
export const isOverdue = (f: FollowUp) => f.status !== 'Completed' && new Date(f.dueAt).getTime() < Date.now();

export function FollowUpPanel({ lead, onChange, onGoTo }: { lead: JLeadFull; onChange: () => void; onGoTo: (s: 'quotation') => void }) {
  const [log, setLog] = useState<FollowUp | null | 'new'>(null);
  const [schedule, setSchedule] = useState(false);
  const [lost, setLost] = useState(false);
  const notify = useNotify();
  const open = lead.followUps.filter((f) => f.status !== 'Completed').sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const closed = lead.outcome === 'won' || lead.outcome === 'lost';

  const won = async () => {
    try {
      await journeyApi.setOutcome(lead.id, 'won');
      notify(`${lead.name} marked as won`, 'success');
      onChange();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  return (
    <Stack spacing={1.6}>
      <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
        <Typography sx={{ fontSize: 18, fontWeight: 700, flex: 1 }}>Lead Follow-up</Typography>
        {lead.outcome !== 'open' && <StatusChip label={({ won: 'Won', lost: 'Lost', on_hold: 'On Hold' } as Record<string, string>)[lead.outcome]} />}
      </Stack>
      {lead.outcome === 'lost' && <Alert severity="error">Lost: {lead.lostReason}{lead.lostFeedback ? `. ${lead.lostFeedback}` : ''}</Alert>}
      {lead.outcome === 'won' && <Alert severity="success">Won. This lead is now a customer.</Alert>}

      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setLog(open[0] ?? 'new')}>Log Activity</Button>
        <Button variant="outlined" onClick={() => setSchedule(true)}>Schedule Follow-up</Button>
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" color="success" startIcon={<TrophyIcon />} disabled={closed} onClick={won}>Mark Won</Button>
        <Button variant="outlined" color="error" startIcon={<LostIcon />} disabled={closed} onClick={() => setLost(true)}>Mark Lost</Button>
      </Stack>

      <Grid container spacing={1.6}>
        <Grid item xs={12} md={5}>
          <Panel title={`Open follow-ups (${open.length})`} pad={1.8} sx={{ height: '100%' }}>
            <Stack spacing={0.8}>
              {open.map((f) => (
                <Stack key={f.id} direction="row" spacing={1.2} alignItems="center" sx={{ p: 1.2, borderRadius: '10px', border: '1px solid', borderColor: isOverdue(f) ? '#f2c7c0' : '#ece6db', bgcolor: isOverdue(f) ? '#fdf3f1' : '#fff' }}>
                  <Box sx={{ color: brand.muted, display: 'grid', '& svg': { fontSize: 20 } }}>{channelIcon(f.channel)}</Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{fmtDateTime(f.dueAt)}</Typography>
                    <Typography noWrap sx={{ fontSize: 12, color: brand.muted }}>{[f.owner, f.priority + ' priority', f.notes].filter(Boolean).join(' · ')}</Typography>
                  </Box>
                  {isOverdue(f) ? <StatusChip label="Overdue" /> : <StatusChip label={f.status} />}
                  <Button size="small" onClick={() => setLog(f)}>Log</Button>
                </Stack>
              ))}
              {!open.length && <Typography variant="body2" color="text.secondary">No follow-ups due. Schedule one to keep in touch.</Typography>}
            </Stack>
          </Panel>
        </Grid>
        <Grid item xs={12} md={7}>
          <Panel title="Activity timeline" pad={1.8} sx={{ height: '100%' }}>
            <Timeline items={lead.activity} />
          </Panel>
        </Grid>
      </Grid>

      <Stack direction="row">
        <Button color="inherit" startIcon={<BackIcon />} onClick={() => onGoTo('quotation')}>Back</Button>
      </Stack>

      <LogActivityDialog open={log !== null} followUp={log === 'new' ? null : log} leadId={lead.id} leadName={lead.name} onClose={() => setLog(null)} onSaved={() => { setLog(null); onChange(); }} />
      <ScheduleFollowUpDialog open={schedule} leadId={lead.id} leadName={lead.name} defaultOwner={lead.assignedTo} onClose={() => setSchedule(false)} onSaved={() => { setSchedule(false); onChange(); }} />
      <MarkLostDialog open={lost} leadId={lead.id} leadName={lead.name} onClose={() => setLost(false)} onSaved={() => { setLost(false); onChange(); }} />
    </Stack>
  );
}

const ENTITY_DOT: Record<string, string> = { lead: '#8a7d6b', consultation: '#3d7bd1', site_visit: '#2e8b4b', design: '#9a6a1f', design_code: gold, quotation: '#7b4fc9', follow_up: '#d4572a', call: '#25a0a0' };

export function Timeline({ items, showLead }: { items: Activity[]; showLead?: boolean }) {
  if (!items.length) return <Typography variant="body2" color="text.secondary">Nothing yet. Every change, code, quotation and contact is recorded here with who did it.</Typography>;
  return (
    <Stack sx={{ maxHeight: 420, overflowY: 'auto', pr: 1 }}>
      {items.map((a, i) => (
        <Stack key={a.id} direction="row" spacing={1.4}>
          <Stack alignItems="center" sx={{ pt: 0.6 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: ENTITY_DOT[a.entity] ?? '#9b958b', flex: 'none' }} />
            {i < items.length - 1 && <Box sx={{ width: '1.5px', flex: 1, bgcolor: '#ece6db', my: 0.4 }} />}
          </Stack>
          <Box sx={{ pb: 1.6, minWidth: 0 }}>
            <Typography sx={{ fontSize: 13 }}>{showLead && a.lead ? <b>{a.lead.name}: </b> : null}{a.summary}</Typography>
            <Typography sx={{ fontSize: 11.5, color: brand.muted }}>{a.userName} · {fmtDateTime(a.createdAt)}</Typography>
          </Box>
        </Stack>
      ))}
    </Stack>
  );
}

export function LogActivityDialog({ open, followUp, leadId, leadName, onClose, onSaved }: { open: boolean; followUp: FollowUp | null; leadId: string; leadName: string; onClose: () => void; onSaved: () => void }) {
  const notify = useNotify();
  const [f, setF] = useState({ outcome: 'interested', notes: '', objections: '', competitor: '', requestedChanges: '', decisionTimeline: '', next: '' as string | null, channel: 'phone' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const save = async () => {
    setBusy(true);
    try {
      const body = { outcome: f.outcome as FollowUp['outcome'], notes: f.notes, objections: f.objections, competitor: f.competitor, requestedChanges: f.requestedChanges, decisionTimeline: f.decisionTimeline, next: f.next ? { dueAt: f.next, channel: f.channel as FollowUp['channel'] } : undefined };
      // With no follow-up due, log one now so the activity is still on record.
      const target = followUp ?? (await journeyApi.createFollowUp(leadId, { dueAt: new Date().toISOString(), channel: f.channel as FollowUp['channel'] }));
      await journeyApi.updateFollowUp(target.id, body);
      notify(`Activity logged for ${leadName}`, 'success');
      setF((p) => ({ ...p, notes: '', objections: '', competitor: '', requestedChanges: '', decisionTimeline: '', next: '' }));
      onSaved();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Log activity · {leadName}</DialogTitle>
      <DialogContent>
        <Grid container spacing={1.5} sx={{ mt: 0.2 }}>
          <Grid item xs={6}><TextField select fullWidth label="Outcome" value={f.outcome} onChange={set('outcome')}>{OUTCOMES.map((o) => <MenuItem key={o.id} value={o.id}>{o.label}</MenuItem>)}</TextField></Grid>
          <Grid item xs={6}><TextField select fullWidth label="Channel" value={f.channel} onChange={set('channel')}>{CHANNELS.map((o) => <MenuItem key={o.id} value={o.id}>{o.label}</MenuItem>)}</TextField></Grid>
          <Grid item xs={12}><TextField fullWidth multiline minRows={2} label="Notes" value={f.notes} onChange={set('notes')} /></Grid>
          <Grid item xs={6}><TextField fullWidth label="Objections" value={f.objections} onChange={set('objections')} /></Grid>
          <Grid item xs={6}><TextField fullWidth label="Competitor" value={f.competitor} onChange={set('competitor')} /></Grid>
          <Grid item xs={6}><TextField fullWidth label="Requested changes" value={f.requestedChanges} onChange={set('requestedChanges')} /></Grid>
          <Grid item xs={6}><TextField fullWidth label="Decision timeline" value={f.decisionTimeline} onChange={set('decisionTimeline')} /></Grid>
          <Grid item xs={12}><TextField fullWidth type="datetime-local" label="Next follow-up (optional)" InputLabelProps={{ shrink: true }} value={toLocalInput(f.next)} onChange={(e) => setF((p) => ({ ...p, next: fromLocalInput(e.target.value) }))} /></Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={busy} onClick={save}>Log Activity</Button>
      </DialogActions>
    </Dialog>
  );
}

export function ScheduleFollowUpDialog({ open, leadId, leadName, defaultOwner, onClose, onSaved }: { open: boolean; leadId: string; leadName: string; defaultOwner?: string | null; onClose: () => void; onSaved: () => void }) {
  const notify = useNotify();
  const team = useTeam();
  const [f, setF] = useState({ dueAt: tomorrow11() as string | null, channel: 'phone', owner: defaultOwner ?? '', priority: 'Medium', notes: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Schedule follow-up · {leadName}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ mt: 0.8 }}>
          <TextField type="datetime-local" label="Due" InputLabelProps={{ shrink: true }} value={toLocalInput(f.dueAt)} onChange={(e) => setF((p) => ({ ...p, dueAt: fromLocalInput(e.target.value) }))} />
          <TextField select label="Channel" value={f.channel} onChange={set('channel')}>{CHANNELS.map((o) => <MenuItem key={o.id} value={o.id}>{o.label}</MenuItem>)}</TextField>
          <TextField select label="Owner" value={f.owner} onChange={set('owner')}>
            <MenuItem value="">Assigned person</MenuItem>
            {team.map((m) => <MenuItem key={m.id} value={m.name}>{m.name}</MenuItem>)}
          </TextField>
          <TextField select label="Priority" value={f.priority} onChange={set('priority')}>{['High', 'Medium', 'Low'].map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}</TextField>
          <TextField multiline minRows={2} label="What to discuss" value={f.notes} onChange={set('notes')} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={busy || !f.dueAt} onClick={async () => {
          setBusy(true);
          try {
            await journeyApi.createFollowUp(leadId, { dueAt: f.dueAt!, channel: f.channel as FollowUp['channel'], owner: f.owner || null, priority: f.priority as FollowUp['priority'], notes: f.notes });
            notify('Follow-up scheduled', 'success');
            onSaved();
          } catch (e) {
            notify((e as Error).message, 'error');
          } finally {
            setBusy(false);
          }
        }}>Schedule</Button>
      </DialogActions>
    </Dialog>
  );
}

export function MarkLostDialog({ open, leadId, leadName, onClose, onSaved }: { open: boolean; leadId: string; leadName: string; onClose: () => void; onSaved: () => void }) {
  const notify = useNotify();
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Mark {leadName} as lost?</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ mt: 0.8 }}>
          <TextField select label="Lost reason" value={reason} onChange={(e) => setReason(e.target.value)}>{LOST_REASONS.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}</TextField>
          <TextField multiline minRows={2} label="Customer feedback" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
          <Typography variant="body2" color="text.secondary">Open follow-ups close. An admin can reopen the lead later.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" color="error" disabled={!reason} onClick={async () => {
          try {
            await journeyApi.setOutcome(leadId, 'lost', reason, feedback);
            notify(`${leadName} marked as lost`, 'success');
            onSaved();
          } catch (e) {
            notify((e as Error).message, 'error');
          }
        }}>Mark Lost</Button>
      </DialogActions>
    </Dialog>
  );
}

