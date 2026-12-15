/**
 * Screen 4, Office Discussion / Design Studio, drawn to the spec's cover design:
 * pick a space, see it large, configure it from the site measurements and add it
 * to the design. No prices, totals or discounts anywhere on this screen.
 */
import { STD_LOFT_FT, STD_WARDROBE_FT } from '../Elevation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import BackIcon from '@mui/icons-material/ChevronLeftRounded';
import ArrowIcon from '@mui/icons-material/ArrowForwardRounded';
import NotesIcon from '@mui/icons-material/StickyNote2Outlined';
import PlaceIcon from '@mui/icons-material/PlaceOutlined';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import LockIcon from '@mui/icons-material/LockOutlined';
import WardrobeIcon from '@mui/icons-material/DoorSlidingOutlined';
import KitchenIcon from '@mui/icons-material/KitchenOutlined';
import TvIcon from '@mui/icons-material/TvOutlined';
import TempleIcon from '@mui/icons-material/TempleHinduOutlined';
import BedIcon from '@mui/icons-material/BedOutlined';
import SofaIcon from '@mui/icons-material/WeekendOutlined';
import ListIcon from '@mui/icons-material/ListAltOutlined';
import { useNavigate } from 'react-router-dom';
import { journeyApi } from '../api';
import type { Design, DesignRoom, JLeadFull, RoomConfig, RoomMeasurement } from '../types';
import { Empty, Panel, StatusChip, fmtDateTime, fromLocalInput, goldPale, goldSoft, toLocalInput } from '../ui';
import { DesignConfigurator } from './DesignConfigurator';
import { useNotify } from '../../../components/common/Notifier';
import { brand } from '../../../theme';

/** Feet in the given unit (ft, in or mm). */
const inUnit = (ft: number, unit: string) => (unit === 'mm' ? Math.round(ft * 304.8) : unit === 'in' ? Math.round(ft * 12) : ft);

const SPACES = [
  { id: 'wardrobe', label: 'Wardrobes', icon: <WardrobeIcon /> },
  { id: 'kitchen', label: 'Kitchen', icon: <KitchenIcon /> },
  { id: 'tv_unit', label: 'TV Unit', icon: <TvIcon /> },
  { id: 'pooja_unit', label: 'Pooja Unit', icon: <TempleIcon /> },
  { id: 'bedroom', label: 'Bedrooms', icon: <BedIcon /> },
  { id: 'living_dining', label: 'Living / Dining', icon: <SofaIcon /> },
  { id: 'other', label: 'Other Requirements', icon: <ListIcon /> },
];

const OPTIONS: Record<string, { title: string; types: string[]; accessories: string[] }> = {
  wardrobe: { title: 'Wardrobe Design', types: ['Hinged', 'Sliding', 'Open', 'Walk-in'], accessories: ['Tandem Boxes', 'Profile Handles', 'Soft Close Hinges', 'Loft', 'Internal Lighting', 'Trouser Pull-out', 'Shoe Rack', 'Wire Baskets', 'Jewellery Drawer'] },
  kitchen: { title: 'Kitchen Design', types: ['L-shape', 'U-shape', 'Straight', 'Parallel', 'Island'], accessories: ['Loft', 'Tandem Drawers', 'Corner Carousel', 'Tall Unit', 'Bottle Pull-out', 'Cutlery Organiser', 'Profile Lighting', 'Chimney Provision', 'Dishwasher Provision'] },
  tv_unit: { title: 'TV Unit Design', types: ['Wall-mounted', 'Floor-standing', 'Full wall panel', 'With storage'], accessories: ['Back Panel', 'Profile Lighting', 'Glass Shelves', 'Drawers'] },
  pooja_unit: { title: 'Pooja Unit Design', types: ['Wall unit', 'Floor unit', 'Mandir room', 'Corner'], accessories: ['Jaali Doors', 'Bell Hooks', 'Drawer', 'Back-lit Panel'] },
  bedroom: { title: 'Bedroom Furniture', types: ['Bed with storage', 'Side tables', 'Study table', 'Dresser'], accessories: ['Hydraulic Storage', 'Headboard Panel', 'Profile Lighting', 'Drawers'] },
  living_dining: { title: 'Living / Dining', types: ['Crockery unit', 'Shoe rack', 'Partition', 'Bar unit'], accessories: ['Glass Shutters', 'Profile Lighting', 'Drawers', 'Display Shelves'] },
  other: { title: 'Other Requirement', types: ['Custom'], accessories: [] },
};
const MATERIALS = ['BWP 303 Grade', 'BWP 710 Grade', 'MR Plywood', 'HDHMR', 'MDF'];
const FINISHES = ['Laminate', 'Acrylic', 'Veneer', 'PU Paint', 'Membrane', 'Glass'];
const LAYOUTS: Record<string, string[]> = { wardrobe: ['Straight', 'L-shape', 'Corner'], kitchen: ['Wall + counter', 'Counter only'], tv_unit: ['Centred', 'Offset'], pooja_unit: ['Single bay', 'Double bay'] };

interface Draft {
  id?: string;
  roomType: string;
  name: string;
  configuration: RoomConfig;
  dimensions: { width?: number | null; height?: number | null; depth?: number | null; unit?: string; measurementId?: string | null };
  notes: string;
}

function draftFor(type: string, design: Design, measurements: RoomMeasurement[]): Draft {
  const m = measurements.find((x) => x.roomType === type) ?? measurements[0];
  const o = OPTIONS[type] ?? OPTIONS.other;
  const count = design.rooms.filter((r) => r.roomType === type).length;
  const where = m && m.roomType === type ? m.name : '';
  const unit = m?.unit ?? 'ft';
  return {
    roomType: type,
    name: `${o.title.replace(' Design', '')}${where ? ` – ${where}` : count ? ` ${count + 1}` : ''}`,
    configuration: {
      type: o.types[0],
      material: MATERIALS[0],
      finish: FINISHES[0],
      accessories: type === 'wardrobe' ? ['Loft', 'Profile Handles', 'Soft Close Hinges'] : type === 'kitchen' ? ['Loft'] : [],
      ...(type === 'wardrobe' ? { shelves: 5, rods: 2, drawers: 3, profile: 'Aluminium (Silver)' } : {}),
      // Standard loft: 2 ft, in the same unit as the sizes.
      ...(type === 'wardrobe' || type === 'kitchen' ? { loftHeight: inUnit(STD_LOFT_FT, unit) } : {}),
    },
    // A wardrobe starts at the standard 7 ft; width and depth come from the site.
    dimensions: m
      ? { width: m.width, height: type === 'wardrobe' ? inUnit(STD_WARDROBE_FT, unit) : m.height, depth: m.depth, unit: m.unit, measurementId: m.id ?? null }
      : { unit: 'ft', ...(type === 'wardrobe' ? { height: STD_WARDROBE_FT, depth: 2 } : {}) },
    notes: '',
  };
}

export function OfficeDiscussionPanel({ lead, onChange, onGoTo }: { lead: JLeadFull; onChange: () => void; onGoTo: (s: 'site_visit' | 'design_code') => void }) {
  const notify = useNotify();
  const navigate = useNavigate();
  const [designId, setDesignId] = useState<string | undefined>(lead.designs[0]?.id);
  const design = lead.designs.find((d) => d.id === designId) ?? lead.designs[0];
  const visit = (design?.siteVisitId && lead.siteVisits.find((v) => v.id === design.siteVisitId)) || lead.siteVisits.find((v) => v.status === 'Submitted') || lead.siteVisits[0];
  const measurements = visit?.rooms ?? [];
  const [space, setSpace] = useState('wardrobe');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notes, setNotes] = useState(design?.discussionNotes ?? '');
  const [busy, setBusy] = useState(false);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const renderRef = useRef<HTMLInputElement>(null);
  const [past, setPast] = useState<Draft[]>([]);
  const [future, setFuture] = useState<Draft[]>([]);
  /** Open a room without undo history (a new room or a saved one). */
  const load = (d: Draft) => { setDraft(d); setPast([]); setFuture([]); };
  /** A change the user made: it can be undone. */
  const change = (d: Draft) => { if (draft) setPast((x) => [...x.slice(-49), draft]); setFuture([]); setDraft(d); };

  useEffect(() => {
    if (lead.designs.length && !lead.designs.some((d) => d.id === designId)) setDesignId(lead.designs[0].id);
  }, [lead.designs, designId]);
  useEffect(() => setNotes(design?.discussionNotes ?? ''), [design?.id, design?.discussionNotes]);
  // Open the first room of the chosen space, or a new one sized from the site.
  useEffect(() => {
    if (!design) return;
    const existing = design.rooms.find((r) => r.roomType === space);
    load(existing ? fromRoom(existing) : draftFor(space, design, measurements));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [space, design?.id]);

  const locked = !!design?.codes.length;
  const savedRoom = draft?.id ? design?.rooms.find((r) => r.id === draft.id) : undefined;
  const renders = savedRoom?.renderUrls ?? [];
  const opts = OPTIONS[draft?.roomType ?? 'other'] ?? OPTIONS.other;
  const counts = useMemo(() => Object.fromEntries(SPACES.map((s) => [s.id, design?.rooms.filter((r) => r.roomType === s.id).length ?? 0])), [design]);

  if (!design)
    return (
      <Empty
        icon={<SofaIcon />}
        title="No design yet"
        text={visit?.status === 'Submitted' ? 'Start the design with the customer. Sizes come from the submitted site measurements.' : 'Submit the site measurements first, so the design uses the real sizes. You can still start a draft now.'}
        action={<Button variant="contained" color="secondary" disabled={busy} onClick={async () => {
          setBusy(true);
          try {
            const d = await journeyApi.createDesign(lead.id, {});
            setDesignId(d.id);
            onChange();
          } catch (e) {
            notify((e as Error).message, 'error');
          } finally {
            setBusy(false);
          }
        }}>Start Design</Button>}
      />
    );

  const run = async <T,>(fn: () => Promise<T>, ok?: string) => {
    setBusy(true);
    try {
      const r = await fn();
      if (ok) notify(ok, 'success');
      onChange();
      return r;
    } catch (e) {
      notify((e as Error).message, 'error');
      return undefined;
    } finally {
      setBusy(false);
    }
  };


  const addToDesign = async () => {
    if (!draft) return;
    const d = await run(() => journeyApi.saveRoom(design.id, draft), draft.id ? `${draft.name} updated` : `${draft.name} added to the design`);
    if (d) {
      const saved = draft.id ? d.rooms.find((r) => r.id === draft.id) : d.rooms[d.rooms.length - 1];
      if (saved) load(fromRoom(saved));
    }
  };


  return (
    <Stack spacing={1.6}>
      <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap" useFlexGap>
        <Typography sx={{ fontSize: 18, fontWeight: 700, flex: 1, minWidth: 260 }}>Office Discussion — Design & Requirements</Typography>
        <Stack direction="row" spacing={0.6} alignItems="center" sx={{ color: brand.muted }}>
          <PlaceIcon sx={{ fontSize: 17 }} />
          <Typography sx={{ fontSize: 12.5 }}>{design.meetingRoom || 'At Office (Design Studio)'}</Typography>
          <Typography sx={{ fontSize: 12.5, color: '#cfc6b8' }}>|</Typography>
          <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: brand.ink }}>{design.meetingAt ? fmtDateTime(design.meetingAt) : 'Meeting time not set'}</Typography>
          <Tooltip title="Meeting details, attendees and approval"><IconButton size="small" onClick={() => setMeetingOpen(true)}><EditIcon sx={{ fontSize: 16 }} /></IconButton></Tooltip>
        </Stack>
      </Stack>

      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <TextField select size="small" value={design.id} onChange={(e) => setDesignId(e.target.value)} sx={{ minWidth: 230 }}>
          {lead.designs.map((d) => <MenuItem key={d.id} value={d.id}>Version {d.version}{d.name && d.name !== `Version ${d.version}` ? ` · ${d.name}` : ''}{d.codes[0] ? ` · ${d.codes[0].code}` : ' · Draft'}</MenuItem>)}
        </TextField>
        <StatusChip label={({ Pending: 'Pending', Scheduled: 'Scheduled', InProgress: 'In Progress', Reviewed: 'Design Reviewed', ApprovalPending: 'Customer Approval Pending' } as Record<string, string>)[design.discussionStatus]} />
        <Box sx={{ flex: 1 }} />
        <Button size="small" startIcon={<AddIcon />} disabled={busy} onClick={async () => {
          const d = await run(() => journeyApi.createDesign(lead.id, { copyFrom: design.id }), 'New version made from this one');
          if (d) setDesignId(d.id);
        }}>New Version</Button>
      </Stack>

      {locked && (
        <Alert severity="info" icon={<LockIcon />} action={<Button color="inherit" size="small" onClick={() => onGoTo('design_code')}>View code</Button>}>
          Version {design.version} has design code {design.codes[0].code}, so it can't change. Make a new version to change the design; the new version gets its own code.
        </Alert>
      )}
      {!visit || visit.status !== 'Submitted' ? <Alert severity="warning">Site measurements are not submitted yet. Sizes below are typed by hand until they are.</Alert> : null}

      {/* Spaces: pick one, the configurator below follows it */}
      <Panel pad={1.4}>
        <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
          <Typography sx={{ fontSize: 13.5, fontWeight: 700, mr: 0.5 }}>Space</Typography>
          {SPACES.map((s) => {
            const on = space === s.id;
            return (
              <Stack key={s.id} direction="row" alignItems="center" spacing={0.8} role="button" tabIndex={0} onClick={() => setSpace(s.id)} onKeyDown={(e) => e.key === 'Enter' && setSpace(s.id)}
                sx={{ px: 1.3, py: 0.6, borderRadius: 999, cursor: 'pointer', bgcolor: on ? goldSoft : '#fff', border: `1px solid ${on ? '#e9cf9d' : '#ece6db'}`, '&:hover': { bgcolor: on ? goldSoft : goldPale }, '& svg': { fontSize: 19, color: on ? '#8a6328' : '#6b645a' } }}>
                {s.icon}
                <Typography sx={{ fontSize: 13, fontWeight: on ? 700 : 500, whiteSpace: 'nowrap' }}>{s.label}</Typography>
                {counts[s.id] > 0 && <Chip size="small" label={counts[s.id]} sx={{ height: 18, fontSize: 10.5, bgcolor: on ? '#fff' : '#efe8dc' }} />}
              </Stack>
            );
          })}
        </Stack>
        {design.rooms.length > 0 && (
          <Stack direction="row" alignItems="center" spacing={0.8} flexWrap="wrap" useFlexGap sx={{ mt: 1.2 }}>
            <Typography sx={{ fontSize: 12, color: brand.muted, mr: 0.5 }}>In this design ({design.rooms.length}):</Typography>
            {design.rooms.map((r) => (
              <Chip key={r.id} size="small" label={r.name} onClick={() => { setSpace(r.roomType); load(fromRoom(r)); }} onDelete={locked ? undefined : () => run(() => journeyApi.removeRoom(design.id, r.id), `${r.name} removed`)}
                deleteIcon={<DeleteIcon />} sx={{ bgcolor: draft?.id === r.id ? goldSoft : '#f6f2ec', fontSize: 12, '& .MuiChip-deleteIcon': { fontSize: 15 } }} />
            ))}
          </Stack>
        )}
      </Panel>

      {draft && (
        <DesignConfigurator
          draft={draft}
          opts={opts}
          materials={MATERIALS}
          finishes={FINISHES}
          layouts={LAYOUTS[draft.roomType]}
          measurements={measurements}
          locked={locked}
          busy={busy}
          canUndo={past.length > 0}
          canRedo={future.length > 0}
          code={design.codes[0]?.code}
          renders={renders}
          onChange={change}
          onUndo={() => { if (!past.length || !draft) return; setFuture((f) => [draft, ...f]); setDraft(past[past.length - 1]); setPast((x) => x.slice(0, -1)); }}
          onRedo={() => { if (!future.length || !draft) return; setPast((x) => [...x, draft]); setDraft(future[0]); setFuture((f) => f.slice(1)); }}
          onReset={() => change(savedRoom ? fromRoom(savedRoom) : draftFor(draft.roomType, design, measurements))}
          onSave={addToDesign}
          onBack={() => onGoTo('site_visit')}
          onOpen3D={draft.roomType === 'wardrobe' || draft.roomType === 'kitchen' ? () => navigate(draft.roomType === 'kitchen' ? '/kitchen' : '/designer') : undefined}
          onAddRender={savedRoom && !locked ? () => renderRef.current?.click() : undefined}
          notify={notify}
        />
      )}
      <input ref={renderRef} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file && savedRoom) await run(() => journeyApi.uploadRender(design.id, savedRoom.id, file), 'Render added. Press Render at the bottom to see it.');
      }} />

      <Panel title="Discussion Notes" icon={<NotesIcon />} pad={1.6}>
        <Stack direction="row" spacing={1.5} alignItems="flex-start">
          <TextField fullWidth multiline minRows={2} placeholder="What was discussed, what the customer prefers, changes asked for…" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button variant="contained" color="secondary" disabled={busy || notes === design.discussionNotes} onClick={() => run(() => journeyApi.updateDesign(design.id, { discussionNotes: notes }), 'Note saved')}>Save Note</Button>
        </Stack>
      </Panel>

      <Stack direction="row" spacing={1.2} alignItems="center">
        <Button color="inherit" startIcon={<BackIcon />} onClick={() => onGoTo('site_visit')}>Back</Button>
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" disabled={busy || locked} onClick={async () => {
          if (draft && !draft.id && design.rooms.length === 0) await addToDesign();
          await run(() => journeyApi.updateDesign(design.id, { discussionNotes: notes, discussionStatus: design.discussionStatus === 'Pending' ? 'InProgress' : design.discussionStatus }), 'Design draft saved. You can continue later.');
        }}>Save & Continue Later</Button>
        <Button variant="contained" color="secondary" endIcon={<ArrowIcon />} disabled={busy} onClick={async () => {
          if (notes !== design.discussionNotes) await run(() => journeyApi.updateDesign(design.id, { discussionNotes: notes }));
          if (!design.rooms.length) return notify('Please add at least one room to the design first', 'warning');
          if (!locked) await run(() => journeyApi.moveStage(lead.id, 'design_code').catch(() => undefined));
          onGoTo('design_code');
        }}>Proceed to Generate Code</Button>
      </Stack>

      <MeetingDialog open={meetingOpen} design={design} onClose={() => setMeetingOpen(false)} onSaved={() => { setMeetingOpen(false); onChange(); }} />
    </Stack>
  );
}

function fromRoom(r: DesignRoom): Draft {
  return { id: r.id, roomType: r.roomType, name: r.name, configuration: r.configuration ?? {}, dimensions: r.dimensions ?? {}, notes: r.notes };
}

function MeetingDialog({ open, design, onClose, onSaved }: { open: boolean; design: Design; onClose: () => void; onSaved: () => void }) {
  const notify = useNotify();
  const [f, setF] = useState(design);
  useEffect(() => setF(design), [design, open]);
  const set = (k: keyof Design) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Office discussion details</DialogTitle>
      <DialogContent>
        <Grid container spacing={1.5} sx={{ mt: 0.2 }}>
          <Grid item xs={6}><TextField fullWidth type="datetime-local" label="Meeting date and time" InputLabelProps={{ shrink: true }} value={toLocalInput(f.meetingAt)} onChange={(e) => setF((p) => ({ ...p, meetingAt: fromLocalInput(e.target.value) }))} /></Grid>
          <Grid item xs={6}><TextField fullWidth label="Meeting room" placeholder="At Office (Design Studio)" value={f.meetingRoom} onChange={set('meetingRoom')} /></Grid>
          <Grid item xs={6}><TextField fullWidth label="Attendees" value={f.attendees} onChange={set('attendees')} /></Grid>
          <Grid item xs={6}><TextField fullWidth label="Designer" value={f.designer ?? ''} onChange={set('designer')} /></Grid>
          <Grid item xs={12}><TextField fullWidth label="Version name" value={f.name} onChange={set('name')} /></Grid>
          <Grid item xs={6}>
            <TextField select fullWidth label="Discussion status" value={f.discussionStatus} onChange={set('discussionStatus')}>
              <MenuItem value="Pending">Pending</MenuItem>
              <MenuItem value="Scheduled">Scheduled</MenuItem>
              <MenuItem value="InProgress">In Progress</MenuItem>
              <MenuItem value="Reviewed">Design Reviewed</MenuItem>
              <MenuItem value="ApprovalPending">Customer Approval Pending</MenuItem>
            </TextField>
          </Grid>
          <Grid item xs={6}>
            <TextField select fullWidth label="Customer approval" value={f.approvalStatus} onChange={set('approvalStatus')}>
              <MenuItem value="Pending">Pending</MenuItem>
              <MenuItem value="Approved">Approved</MenuItem>
              <MenuItem value="ChangesRequested">Changes requested</MenuItem>
            </TextField>
          </Grid>
          <Grid item xs={12}><TextField fullWidth label="Customer preference" value={f.customerPreference} onChange={set('customerPreference')} /></Grid>
          <Grid item xs={12}><TextField fullWidth multiline minRows={2} label="Requested changes" value={f.requestedChanges} onChange={set('requestedChanges')} /></Grid>
          <Grid item xs={12}><TextField fullWidth multiline minRows={2} label="Customer feedback" value={f.customerFeedback} onChange={set('customerFeedback')} /></Grid>
          <Grid item xs={12}><TextField fullWidth label="Next action" value={f.nextAction} onChange={set('nextAction')} /></Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={async () => {
          try {
            const locked = design.codes.length > 0;
            await journeyApi.updateDesign(design.id, {
              meetingAt: f.meetingAt, meetingRoom: f.meetingRoom, attendees: f.attendees, discussionStatus: f.discussionStatus, approvalStatus: f.approvalStatus, customerFeedback: f.customerFeedback, nextAction: f.nextAction,
              ...(locked ? {} : { name: f.name, designer: f.designer, customerPreference: f.customerPreference, requestedChanges: f.requestedChanges }),
            });
            notify('Discussion details saved', 'success');
            onSaved();
          } catch (e) {
            notify((e as Error).message, 'error');
          }
        }}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}
