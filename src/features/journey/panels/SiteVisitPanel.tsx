/** Screen 3, Site Visit: room tabs with measurement tables, service points, a photo gallery and sign-off. */
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, Grid, IconButton, MenuItem, Stack, Tab, Tabs, TextField, Tooltip, Typography } from '@mui/material';
import PlayIcon from '@mui/icons-material/PlayArrowRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import UploadIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import SendIcon from '@mui/icons-material/TaskAltRounded';
import SaveIcon from '@mui/icons-material/SaveOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import HelmetIcon from '@mui/icons-material/EngineeringOutlined';
import PlaceIcon from '@mui/icons-material/PlaceOutlined';
import { journeyApi } from '../api';
import type { JLeadFull, RoomMeasurement, SiteVisit } from '../types';
import { Empty, Panel, ROOM_TYPES, StatusChip, fmtDateTime, fromLocalInput, toLocalInput } from '../ui';
import { useTeam } from '../hooks';
import { useNotify } from '../../../components/common/Notifier';
import { BOX_ROOMS, RoomBoxes } from './RoomBoxes';

const VISIT_STATUS: Record<string, string> = { NotScheduled: 'Not Scheduled', Scheduled: 'Scheduled', InProgress: 'In Progress', Submitted: 'Measurements Submitted' };
const SERVICES = [
  ['electrical', 'Electrical points'],
  ['plumbing', 'Plumbing points'],
  ['ac', 'AC points'],
  ['other', 'Other services'],
];

const blankRoom = (n: number): RoomMeasurement => ({ roomType: 'bedroom', name: `Room ${n}`, width: null, height: null, depth: null, ceiling: null, unit: 'ft', wallLengths: '', offsets: '', doors: '', windows: '', obstructions: '', notes: '', boxes: [] });

export function SiteVisitPanel({ lead, onChange, onGoTo }: { lead: JLeadFull; onChange: () => void; onGoTo: (s: 'office_discussion') => void }) {
  const notify = useNotify();
  const team = useTeam();
  const visit = lead.siteVisits[0];
  const [v, setV] = useState<SiteVisit | undefined>(visit);
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState('photo');
  useEffect(() => {
    setV(visit);
    setDirty(false);
  }, [visit]);

  if (!v)
    return (
      <Empty
        icon={<HelmetIcon />}
        title="No site visit yet"
        text="Schedule it from the consultation, or create one here to record measurements."
        action={<Button variant="contained" color="secondary" onClick={async () => {
          try {
            await journeyApi.createSiteVisit(lead.id, {});
            onChange();
          } catch (e) {
            notify((e as Error).message, 'error');
          }
        }}>Create Site Visit</Button>}
      />
    );

  const locked = v.status === 'Submitted';
  const edit = (patch: Partial<SiteVisit>) => {
    setV((p) => (p ? { ...p, ...patch } : p));
    setDirty(true);
  };
  const room = v.rooms[tab];
  const editRoom = (patch: Partial<RoomMeasurement>) => edit({ rooms: v.rooms.map((r, i) => (i === tab ? { ...r, ...patch } : r)) });
  const num = (k: keyof RoomMeasurement) => ({
    value: (room?.[k] as number | null) ?? '',
    onChange: (e: { target: { value: string } }) => editRoom({ [k]: e.target.value === '' ? null : Number(e.target.value) }),
  });
  const txt = (k: keyof RoomMeasurement) => ({ value: (room?.[k] as string) ?? '', onChange: (e: { target: { value: string } }) => editRoom({ [k]: e.target.value }) });

  const save = async (quiet = false) => {
    setBusy(true);
    try {
      const { id: _i, leadId: _l, createdAt: _c, lead: _ld, startedAt: _s, submittedAt: _sb, photos: _p, status, ...rest } = v;
      await journeyApi.updateSiteVisit(v.id, { ...rest, ...(status !== 'Submitted' ? { status } : {}) });
      setDirty(false);
      if (!quiet) notify('Measurements saved', 'success');
      onChange();
      return true;
    } catch (e) {
      notify((e as Error).message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      notify(ok, 'success');
      onChange();
      return true;
    } catch (e) {
      const body = (e as { body?: { missing?: string[] } }).body;
      if (body?.missing) setMissing(body.missing);
      notify((e as Error).message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const photos = v.photos ?? [];

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap" useFlexGap>
        <Typography sx={{ fontSize: 18, fontWeight: 700, flex: 1 }}>Site Visit — Measurements</Typography>
        <StatusChip label={VISIT_STATUS[v.status]} />
        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: 'text.secondary' }}>
          <PlaceIcon sx={{ fontSize: 16 }} />
          <Typography variant="caption">{v.address || 'Address not added'} | {fmtDateTime(v.scheduledAt)}</Typography>
        </Stack>
      </Stack>
      {missing.length > 0 && <Alert severity="warning">Before submitting, please add: {missing.join(', ')}</Alert>}
      {locked && <Alert severity="success">Measurements were submitted on {fmtDateTime(v.submittedAt)}. The design team can use them in Design Studio.</Alert>}

      <Panel title="Visit">
        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={4}><TextField fullWidth type="datetime-local" label="Date and time" InputLabelProps={{ shrink: true }} disabled={locked} value={toLocalInput(v.scheduledAt)} onChange={(e) => edit({ scheduledAt: fromLocalInput(e.target.value), status: v.status === 'NotScheduled' && e.target.value ? 'Scheduled' : v.status })} /></Grid>
          <Grid item xs={12} sm={4}>
            <TextField select fullWidth label="Site engineer" disabled={locked} value={v.engineer ?? ''} onChange={(e) => edit({ engineer: e.target.value || null })}>
              <MenuItem value="">—</MenuItem>
              {[...new Set([...team.map((t) => t.name), ...(v.engineer ? [v.engineer] : [])])].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={4}><TextField fullWidth label="Customer availability" disabled={locked} value={v.customerAvailability} onChange={(e) => edit({ customerAvailability: e.target.value })} /></Grid>
          <Grid item xs={12}><TextField fullWidth label="Site address" disabled={locked} value={v.address} onChange={(e) => edit({ address: e.target.value })} /></Grid>
        </Grid>
      </Panel>

      <Panel
        title="Room-by-room measurements"
        actions={!locked && <Button size="small" startIcon={<AddIcon />} onClick={() => { edit({ rooms: [...v.rooms, blankRoom(v.rooms.length + 1)] }); setTab(v.rooms.length); }}>Add Room</Button>}
      >
        {v.rooms.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>No rooms yet. Press Add Room.</Typography>
        ) : (
          <>
            <Tabs value={Math.min(tab, v.rooms.length - 1)} onChange={(_, t) => setTab(t)} variant="scrollable" sx={{ mb: 2, borderBottom: 1, borderColor: 'divider', '& .Mui-selected': { color: '#8a6328 !important' }, '& .MuiTabs-indicator': { bgcolor: '#b8893f' } }}>
              {v.rooms.map((r, i) => <Tab key={r.id ?? i} label={`${r.name}${r.width && r.height ? ' ✓' : ''}`} />)}
            </Tabs>
            {room && (
              <Grid container spacing={1.5}>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Room name" disabled={locked} {...txt('name')} /></Grid>
                <Grid item xs={6} sm={4}>
                  <TextField select fullWidth label="Used for" disabled={locked} value={room.roomType} onChange={(e) => editRoom({ roomType: e.target.value })}>
                    {ROOM_TYPES.map((r) => <MenuItem key={r.id} value={r.id}>{r.label}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={6} sm={4}>
                  <TextField select fullWidth label="Unit" disabled={locked} value={room.unit} onChange={(e) => editRoom({ unit: e.target.value as RoomMeasurement['unit'] })}>
                    <MenuItem value="ft">Feet</MenuItem>
                    <MenuItem value="in">Inches</MenuItem>
                    <MenuItem value="mm">Millimetres</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={6} sm={3}><TextField fullWidth type="number" label={`Width (${room.unit})`} required disabled={locked} inputProps={{ step: 0.1, min: 0 }} {...num('width')} /></Grid>
                <Grid item xs={6} sm={3}><TextField fullWidth type="number" label={`Height (${room.unit})`} required disabled={locked} inputProps={{ step: 0.1, min: 0 }} {...num('height')} /></Grid>
                <Grid item xs={6} sm={3}><TextField fullWidth type="number" label={`Depth (${room.unit})`} disabled={locked} inputProps={{ step: 0.1, min: 0 }} {...num('depth')} /></Grid>
                <Grid item xs={6} sm={3}><TextField fullWidth type="number" label={`Ceiling (${room.unit})`} disabled={locked} inputProps={{ step: 0.1, min: 0 }} {...num('ceiling')} /></Grid>
                {BOX_ROOMS.includes(room.roomType) && (
                  <Grid item xs={12}><RoomBoxes room={room} locked={locked} onChange={(boxes) => editRoom({ boxes })} /></Grid>
                )}
                <Grid item xs={12} sm={6}><TextField fullWidth label="Wall lengths" placeholder="N 12.5, E 10, S 12.5, W 10" disabled={locked} {...txt('wallLengths')} /></Grid>
                <Grid item xs={12} sm={6}><TextField fullWidth label="Beam / column offsets" disabled={locked} {...txt('offsets')} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Doors" disabled={locked} {...txt('doors')} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Windows" disabled={locked} {...txt('windows')} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Obstructions" disabled={locked} {...txt('obstructions')} /></Grid>
                <Grid item xs={12}>
                  <Stack direction="row" spacing={1}>
                    <TextField fullWidth label="Notes" disabled={locked} {...txt('notes')} />
                    {!locked && (
                      <Tooltip title="Remove this room">
                        <IconButton onClick={() => { edit({ rooms: v.rooms.filter((_, i) => i !== tab) }); setTab(Math.max(0, tab - 1)); }}><DeleteIcon /></IconButton>
                      </Tooltip>
                    )}
                  </Stack>
                </Grid>
              </Grid>
            )}
          </>
        )}
      </Panel>

      <Grid container spacing={2}>
        <Grid item xs={12} md={6}>
          <Panel title="Services">
            <Stack spacing={1.5}>
              {SERVICES.map(([k, l]) => (
                <TextField key={k} fullWidth label={l} disabled={locked} value={v.services?.[k] ?? ''} onChange={(e) => edit({ services: { ...(v.services ?? {}), [k]: e.target.value } })} />
              ))}
            </Stack>
          </Panel>
        </Grid>
        <Grid item xs={12} md={6}>
          <Panel title="Verification & sign-off">
            <Stack spacing={1.5}>
              <TextField select fullWidth label="Verification" value={v.verification} onChange={(e) => edit({ verification: e.target.value as SiteVisit['verification'] })}>
                <MenuItem value="Pending">Pending</MenuItem>
                <MenuItem value="Verified">Verified</MenuItem>
                <MenuItem value="NeedsRevisit">Needs revisit</MenuItem>
              </TextField>
              <TextField fullWidth label="Engineer sign-off (name)" value={v.engineerSignoff ?? ''} onChange={(e) => edit({ engineerSignoff: e.target.value || null })} />
              <TextField fullWidth label="Customer sign-off (name)" value={v.customerSignoff ?? ''} onChange={(e) => edit({ customerSignoff: e.target.value || null })} />
              <FormControlLabel control={<Checkbox checked={v.revisitNeeded} onChange={(e) => edit({ revisitNeeded: e.target.checked })} />} label="A revisit is needed" />
            </Stack>
          </Panel>
        </Grid>
      </Grid>

      <Panel
        title={`Photos, sketches and floor plan (${photos.length})`}
        actions={
          <Stack direction="row" spacing={1}>
            <TextField select size="small" value={kind} onChange={(e) => setKind(e.target.value)} sx={{ width: 130 }}>
              <MenuItem value="photo">Photo</MenuItem>
              <MenuItem value="sketch">Sketch</MenuItem>
              <MenuItem value="floor_plan">Floor plan</MenuItem>
            </TextField>
            <Button size="small" variant="outlined" startIcon={<UploadIcon />} onClick={() => fileRef.current?.click()}>Upload Photos</Button>
            <input ref={fileRef} type="file" hidden multiple accept="image/png,image/jpeg,image/webp,application/pdf" onChange={async (e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              for (const file of files) await act(() => journeyApi.uploadVisitFile(v.id, file, kind, room?.name ?? ''), `${file.name} added`);
            }} />
          </Stack>
        }
      >
        {photos.length === 0 ? (
          <Typography variant="body2" color="text.secondary">No photos yet.</Typography>
        ) : (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 1.2 }}>
            {photos.map((p, i) => (
              <Box key={i} component="a" href={p.url} target="_blank" rel="noreferrer" sx={{ borderRadius: '10px', overflow: 'hidden', border: '1px solid #ebe5da', textDecoration: 'none', color: 'inherit' }}>
                {p.url.endsWith('.pdf') ? (
                  <Box sx={{ height: 96, display: 'grid', placeItems: 'center', bgcolor: '#f6f2ea', fontWeight: 700, color: '#8a6328' }}>PDF</Box>
                ) : (
                  <Box component="img" src={p.url} alt={p.name} sx={{ width: '100%', height: 96, objectFit: 'cover', display: 'block' }} />
                )}
                <Box sx={{ px: 1, py: 0.5 }}>
                  <Typography noWrap sx={{ fontSize: 11.5, fontWeight: 600 }}>{p.room || p.name}</Typography>
                  <Typography sx={{ fontSize: 10.5, color: 'text.secondary' }}>{p.kind.replace('_', ' ')}</Typography>
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </Panel>

      <Stack direction="row" spacing={1.2} justifyContent="flex-end" flexWrap="wrap" useFlexGap>
        {(v.status === 'Scheduled' || v.status === 'NotScheduled') && <Button variant="outlined" startIcon={<PlayIcon />} disabled={busy} onClick={() => act(() => journeyApi.startVisit(v.id), 'Site visit started')}>Start Visit</Button>}
        <Button variant="outlined" startIcon={<SaveIcon />} disabled={busy || !dirty} onClick={() => save()}>Save</Button>
        {!locked && (
          <Button variant="contained" color="secondary" startIcon={<SendIcon />} disabled={busy} onClick={async () => {
            setMissing([]);
            if (dirty && !(await save(true))) return;
            if (await act(() => journeyApi.submitVisit(v.id), 'Measurements submitted')) onGoTo('office_discussion');
          }}>Submit Measurements</Button>
        )}
      </Stack>
    </Stack>
  );
}
