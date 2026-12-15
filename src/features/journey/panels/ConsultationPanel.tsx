/** Screen 2, Consultation: the first discussion, as a two-column form with a summary panel. */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, Grid, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import SaveIcon from '@mui/icons-material/SaveOutlined';
import VisitIcon from '@mui/icons-material/EventAvailableOutlined';
import InfoIcon from '@mui/icons-material/HelpOutlineRounded';
import PeopleIcon from '@mui/icons-material/PeopleAltOutlined';
import { journeyApi } from '../api';
import type { Consultation, JLeadFull } from '../types';
import { Empty, Panel, ROOM_TYPES, SectionLabel, StatusChip, fmtDateTime, fromLocalInput, roomLabel, toLocalInput } from '../ui';
import { BUDGETS, PROPERTY_TYPES } from './LeadPanel';
import { useTeam } from '../hooks';
import { useNotify } from '../../../components/common/Notifier';

const STATUS_WORDS: Record<string, string> = { Pending: 'Pending', Scheduled: 'Scheduled', Completed: 'Completed', NeedsInfo: 'Needs More Information' };

export function ConsultationPanel({ lead, onChange, onGoTo }: { lead: JLeadFull; onChange: () => void; onGoTo: (s: 'site_visit') => void }) {
  const notify = useNotify();
  const team = useTeam();
  const current = lead.consultations[0];
  const [f, setF] = useState<Partial<Consultation>>(current ?? {});
  const [busy, setBusy] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  useEffect(() => setF(current ?? {}), [current]);

  if (!current)
    return (
      <Empty
        icon={<PeopleIcon />}
        title="No consultation yet"
        text="Start the consultation to record the customer's rooms, style, budget and decision makers."
        action={
          <Button variant="contained" color="secondary" onClick={async () => {
            try {
              await journeyApi.createConsultation(lead.id, {});
              onChange();
            } catch (e) {
              notify((e as Error).message, 'error');
            }
          }}>Start Consultation</Button>
        }
      />
    );

  const set = (k: keyof Consultation) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const numSet = (k: keyof Consultation) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value === '' ? null : Number(e.target.value) }));
  const toggleRoom = (r: string) => setF((p) => ({ ...p, rooms: p.rooms?.includes(r) ? p.rooms.filter((x) => x !== r) : [...(p.rooms ?? []), r] }));

  const save = async (quiet = false) => {
    setBusy(true);
    try {
      const { id: _i, leadId: _l, createdAt: _c, lead: _ld, ...body } = f as Consultation;
      await journeyApi.updateConsultation(current.id, body);
      if (!quiet) notify('Consultation saved', 'success');
      onChange();
      return true;
    } catch (e) {
      notify((e as Error).message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={1.5}>
        <Typography sx={{ fontSize: 18, fontWeight: 700, flex: 1 }}>Consultation — Requirements</Typography>
        <StatusChip label={STATUS_WORDS[current.status]} />
        {current.scheduledAt && <Typography variant="caption" color="text.secondary">{fmtDateTime(current.scheduledAt)}</Typography>}
      </Stack>
      {missing.length > 0 && <Alert severity="warning">Before scheduling the visit, please add: {missing.join(', ')}</Alert>}
      <Grid container spacing={2}>
        <Grid item xs={12} lg={8}>
          <Stack spacing={2}>
            <Panel title="Meeting">
              <Grid container spacing={1.5}>
                <Grid item xs={12} sm={6}>
                  <TextField fullWidth type="datetime-local" label="Date and time" InputLabelProps={{ shrink: true }} value={toLocalInput(f.scheduledAt)} onChange={(e) => setF((p) => ({ ...p, scheduledAt: fromLocalInput(e.target.value), status: p.status === 'Pending' && e.target.value ? 'Scheduled' : p.status }))} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <ToggleButtonGroup exclusive size="small" fullWidth value={f.mode ?? 'phone'} onChange={(_, v) => v && setF((p) => ({ ...p, mode: v }))}>
                    <ToggleButton value="phone">Phone</ToggleButton>
                    <ToggleButton value="video">Video</ToggleButton>
                    <ToggleButton value="in_person">In person</ToggleButton>
                  </ToggleButtonGroup>
                </Grid>
                <Grid item xs={12} sm={6}><TextField fullWidth label="Participants" value={f.participants ?? ''} onChange={set('participants')} /></Grid>
                <Grid item xs={12} sm={6}>
                  <TextField select fullWidth label="Consultant" value={f.consultant ?? ''} onChange={set('consultant')}>
                    <MenuItem value="">—</MenuItem>
                    {[...new Set([...team.map((t) => t.name), ...(f.consultant ? [f.consultant] : [])])].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
                  </TextField>
                </Grid>
              </Grid>
            </Panel>
            <Panel title="Property & Rooms">
              <Grid container spacing={1.5}>
                <Grid item xs={6} xl={3}>
                  <TextField select fullWidth label="Property type" value={f.propertyType ?? ''} onChange={set('propertyType')}>
                    <MenuItem value="">—</MenuItem>
                    {PROPERTY_TYPES.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={6} xl={3}><TextField fullWidth type="number" label="Bedrooms" value={f.bedrooms ?? ''} onChange={numSet('bedrooms')} /></Grid>
                <Grid item xs={6} xl={3}><TextField fullWidth type="number" label="Built-up area (sq ft)" value={f.builtUpArea ?? ''} onChange={numSet('builtUpArea')} /></Grid>
                <Grid item xs={6} xl={3}><TextField fullWidth label="Possession" value={f.possession ?? ''} onChange={set('possession')} /></Grid>
                <Grid item xs={12}>
                  <SectionLabel>Rooms needed</SectionLabel>
                  <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.5}>
                    {ROOM_TYPES.map((r) => (
                      <FormControlLabel key={r.id} control={<Checkbox size="small" checked={!!f.rooms?.includes(r.id)} onChange={() => toggleRoom(r.id)} />} label={<Typography variant="body2">{r.label}</Typography>} sx={{ mr: 1.5 }} />
                    ))}
                  </Stack>
                </Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth multiline minRows={2} label="Style" value={f.style ?? ''} onChange={set('style')} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth multiline minRows={2} label="Storage needs" value={f.storage ?? ''} onChange={set('storage')} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth multiline minRows={2} label="Materials" value={f.materials ?? ''} onChange={set('materials')} /></Grid>
                <Grid item xs={12}>
                  <TextField fullWidth label="Reference image links" placeholder="Paste links, one per line" multiline minRows={1} value={(f.referenceUrls ?? []).map((r) => r.url).join('\n')} onChange={(e) => setF((p) => ({ ...p, referenceUrls: e.target.value.split('\n').filter((x) => x.trim()).map((url) => ({ url: url.trim() })) }))} />
                </Grid>
              </Grid>
            </Panel>
            <Panel title="Budget & Decision">
              <Grid container spacing={1.5}>
                <Grid item xs={6} xl={3}>
                  <TextField select fullWidth label="Budget" value={f.budgetRange ?? ''} onChange={set('budgetRange')}>
                    <MenuItem value="">Not known</MenuItem>
                    {BUDGETS.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={6} xl={3}><TextField fullWidth label="Expected start" value={f.expectedStart ?? ''} onChange={set('expectedStart')} /></Grid>
                <Grid item xs={12} sm={6}><TextField fullWidth label="Decision makers" value={f.decisionMakers ?? ''} onChange={set('decisionMakers')} /></Grid>
                <Grid item xs={12} sm={6}><TextField fullWidth label="Competing options" value={f.competitors ?? ''} onChange={set('competitors')} /></Grid>
                <Grid item xs={12} sm={6}><TextField fullWidth label="Objections" value={f.objections ?? ''} onChange={set('objections')} /></Grid>
              </Grid>
            </Panel>
            <Panel title="Outcome">
              <Grid container spacing={1.5}>
                <Grid item xs={12} sm={4}><TextField fullWidth multiline minRows={2} label="Outcome" value={f.outcome ?? ''} onChange={set('outcome')} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth multiline minRows={2} label="Missing information" value={f.missingInfo ?? ''} onChange={set('missingInfo')} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth multiline minRows={2} label="Next step" value={f.nextStep ?? ''} onChange={set('nextStep')} /></Grid>
              </Grid>
            </Panel>
          </Stack>
        </Grid>
        <Grid item xs={12} lg={4}>
          <Panel title="Summary" sx={{ position: { lg: 'sticky' }, top: 16 }}>
            <Stack spacing={1.2}>
              <Row k="Customer" v={lead.name} />
              <Row k="Mode" v={({ phone: 'Phone', video: 'Video', in_person: 'In person' } as Record<string, string>)[f.mode ?? 'phone']} />
              <Row k="When" v={fmtDateTime(f.scheduledAt)} />
              <Row k="Property" v={[f.bedrooms ? `${f.bedrooms} bed` : lead.bhk, f.builtUpArea ? `${f.builtUpArea} sq ft` : null].filter(Boolean).join(' · ') || '—'} />
              <Divider />
              <Box>
                <SectionLabel sx={{ mb: 0.5 }}>Rooms</SectionLabel>
                <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.6}>
                  {(f.rooms ?? []).length ? (f.rooms ?? []).map((r) => <Chip key={r} size="small" label={roomLabel(r)} />) : <Typography variant="body2" color="text.secondary">None picked yet</Typography>}
                </Stack>
              </Box>
              <Row k="Budget" v={BUDGETS.find(([v]) => v === f.budgetRange)?.[1] ?? '—'} />
              <Row k="Decision makers" v={f.decisionMakers || '—'} />
              <Row k="Next step" v={f.nextStep || '—'} />
              {current.status === 'NeedsInfo' && <Alert severity="info" sx={{ py: 0 }}>Waiting for: {current.missingInfo}</Alert>}
            </Stack>
          </Panel>
        </Grid>
      </Grid>
      <Stack direction="row" spacing={1.2} justifyContent="flex-end" flexWrap="wrap" useFlexGap>
        <Button variant="outlined" startIcon={<InfoIcon />} onClick={() => setInfoOpen(true)}>Request More Details</Button>
        <Button variant="outlined" startIcon={<SaveIcon />} disabled={busy} onClick={() => save()}>Save Consultation</Button>
        <Button variant="contained" color="secondary" startIcon={<VisitIcon />} disabled={busy} onClick={async () => {
          if (!(f.rooms ?? []).length) return setMissing(['Rooms needed']);
          setMissing([]);
          if (await save(true)) setVisitOpen(true);
        }}>Schedule Site Visit</Button>
      </Stack>
      <ScheduleVisitDialog open={visitOpen} onClose={() => setVisitOpen(false)} lead={lead} consultation={current} onDone={() => { setVisitOpen(false); onChange(); onGoTo('site_visit'); }} />
      <RequestDetailsDialog open={infoOpen} onClose={() => setInfoOpen(false)} consultation={current} onDone={() => { setInfoOpen(false); onChange(); }} />
    </Stack>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <Stack direction="row" spacing={1}>
      <Typography variant="body2" color="text.secondary" sx={{ width: 110, flexShrink: 0 }}>{k}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 500 }}>{v}</Typography>
    </Stack>
  );
}

function ScheduleVisitDialog({ open, onClose, lead, consultation, onDone }: { open: boolean; onClose: () => void; lead: JLeadFull; consultation: Consultation; onDone: () => void }) {
  const notify = useNotify();
  const team = useTeam();
  const [when, setWhen] = useState('');
  const [engineer, setEngineer] = useState('');
  const [address, setAddress] = useState(lead.location ?? '');
  const [avail, setAvail] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Schedule site visit</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ mt: 1 }}>
          <TextField type="datetime-local" label="Visit date and time" InputLabelProps={{ shrink: true }} value={when} onChange={(e) => setWhen(e.target.value)} />
          <TextField select label="Site engineer" value={engineer} onChange={(e) => setEngineer(e.target.value)}>
            <MenuItem value="">Choose later</MenuItem>
            {team.map((t) => <MenuItem key={t.id} value={t.name}>{t.name}</MenuItem>)}
          </TextField>
          <TextField label="Site address" multiline value={address} onChange={(e) => setAddress(e.target.value)} />
          <TextField label="Customer availability" value={avail} onChange={(e) => setAvail(e.target.value)} />
          <Typography variant="caption" color="text.secondary">Rooms from the consultation are added to the visit: {consultation.rooms.map(roomLabel).join(', ')}.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" color="secondary" disabled={busy} onClick={async () => {
          setBusy(true);
          try {
            await journeyApi.scheduleVisit(consultation.id, { scheduledAt: fromLocalInput(when), engineer: engineer || null, address, customerAvailability: avail });
            notify('Site visit scheduled', 'success');
            onDone();
          } catch (e) {
            notify((e as Error).message, 'error');
          } finally {
            setBusy(false);
          }
        }}>Schedule Visit</Button>
      </DialogActions>
    </Dialog>
  );
}

function RequestDetailsDialog({ open, onClose, consultation, onDone }: { open: boolean; onClose: () => void; consultation: Consultation; onDone: () => void }) {
  const notify = useNotify();
  const [text, setText] = useState(consultation.missingInfo);
  const [when, setWhen] = useState('');
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Request more details</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ mt: 1 }}>
          <TextField autoFocus multiline minRows={2} label="What is missing?" placeholder="Floor plan, possession date, decision maker…" value={text} onChange={(e) => setText(e.target.value)} />
          <TextField type="datetime-local" label="Follow up on" InputLabelProps={{ shrink: true }} helperText="Leave empty for tomorrow" value={when} onChange={(e) => setWhen(e.target.value)} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!text.trim()} onClick={async () => {
          try {
            await journeyApi.requestDetails(consultation.id, text.trim(), fromLocalInput(when) ?? undefined);
            notify('Marked as needing more information, with a follow-up', 'success');
            onDone();
          } catch (e) {
            notify((e as Error).message, 'error');
          }
        }}>Save Request</Button>
      </DialogActions>
    </Dialog>
  );
}
