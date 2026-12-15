/**
 * Screen 4, Office Discussion / Design Studio, drawn to the spec's cover design:
 * pick a space, see it large, configure it from the site measurements and add it
 * to the design. No prices, totals or discounts anywhere on this screen.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, IconButton, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import ChevronIcon from '@mui/icons-material/ChevronRightRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import BackIcon from '@mui/icons-material/ChevronLeftRounded';
import ArrowIcon from '@mui/icons-material/ArrowForwardRounded';
import NotesIcon from '@mui/icons-material/StickyNote2Outlined';
import PlaceIcon from '@mui/icons-material/PlaceOutlined';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import LockIcon from '@mui/icons-material/LockOutlined';
import CubeIcon from '@mui/icons-material/ViewInArOutlined';
import ImageIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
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
import { Empty, Panel, SectionLabel, StatusChip, fmtDateTime, fromLocalInput, gold, goldPale, goldSoft, toLocalInput } from '../ui';
import { Elevation } from '../Elevation';
import { useNotify } from '../../../components/common/Notifier';
import { brand } from '../../../theme';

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
  wardrobe: { title: 'Wardrobe Design', types: ['Hinged', 'Sliding', 'Open', 'Walk-in'], accessories: ['Tandem Boxes', 'Profile Handles', 'Soft Close Hinges', 'Mirror', 'Loft', 'Internal Lighting', 'Trouser Pull-out', 'Jewellery Drawer'] },
  kitchen: { title: 'Kitchen Design', types: ['L-shape', 'U-shape', 'Straight', 'Parallel', 'Island'], accessories: ['Tandem Drawers', 'Corner Carousel', 'Tall Unit', 'Bottle Pull-out', 'Cutlery Organiser', 'Profile Lighting', 'Chimney Provision', 'Dishwasher Provision'] },
  tv_unit: { title: 'TV Unit Design', types: ['Wall-mounted', 'Floor-standing', 'Full wall panel', 'With storage'], accessories: ['Back Panel', 'Profile Lighting', 'Glass Shelves', 'Drawers'] },
  pooja_unit: { title: 'Pooja Unit Design', types: ['Wall unit', 'Floor unit', 'Mandir room', 'Corner'], accessories: ['Jaali Doors', 'Bell Hooks', 'Drawer', 'Back-lit Panel'] },
  bedroom: { title: 'Bedroom Furniture', types: ['Bed with storage', 'Side tables', 'Study table', 'Dresser'], accessories: ['Hydraulic Storage', 'Headboard Panel', 'Profile Lighting', 'Drawers'] },
  living_dining: { title: 'Living / Dining', types: ['Crockery unit', 'Shoe rack', 'Partition', 'Bar unit'], accessories: ['Glass Shutters', 'Profile Lighting', 'Drawers', 'Display Shelves'] },
  other: { title: 'Other Requirement', types: ['Custom'], accessories: [] },
};
const MATERIALS = ['BWP 303 Grade', 'BWP 710 Grade', 'MR Plywood', 'HDHMR', 'MDF'];
const FINISHES = ['Laminate', 'Acrylic', 'Veneer', 'PU Paint', 'Membrane', 'Glass'];
const LAYOUTS: Record<string, string[]> = { wardrobe: ['Straight', 'L-shape', 'Corner'], kitchen: ['Wall + counter', 'Counter only'], tv_unit: ['Centred', 'Offset'], pooja_unit: ['Single bay', 'Double bay'] };

/** Small line drawings for the configuration tiles, like the thumbnails in the design. */
function TypeTile({ label }: { label: string }) {
  const k = label.toLowerCase();
  return (
    <svg viewBox="0 0 40 34" width="40" height="34">
      <rect x="3" y="2" width="34" height="30" rx="2" fill="#efe7da" stroke="#9c8669" />
      {k.includes('sliding') ? (
        <>
          <rect x="5" y="4" width="16" height="26" fill="#ddd0bc" stroke="#9c8669" />
          <rect x="19" y="4" width="16" height="26" fill="#e8dece" stroke="#9c8669" />
        </>
      ) : k.includes('open') || k.includes('walk') ? (
        <>
          <line x1="20" y1="2" x2="20" y2="32" stroke="#9c8669" />
          {[10, 17, 24].map((y) => <line key={y} x1="21" y1={y} x2="37" y2={y} stroke="#9c8669" />)}
          <line x1="6" y1="8" x2="18" y2="8" stroke="#6f6252" strokeWidth="1.5" />
          {k.includes('walk') && <line x1="6" y1="20" x2="18" y2="20" stroke="#6f6252" strokeWidth="1.5" />}
        </>
      ) : k.includes('shape') || k.includes('island') || k.includes('parallel') || k.includes('straight') ? (
        <path d={k.includes('u-') ? 'M8 6 V28 H32 V6' : k.includes('l-') ? 'M8 6 V28 H32' : k.includes('parallel') ? 'M8 8 H32 M8 26 H32' : k.includes('island') ? 'M8 6 H32 M14 20 H26' : 'M6 12 H34'} stroke="#6f6252" strokeWidth="4" fill="none" />
      ) : (
        <>
          <line x1="14" y1="2" x2="14" y2="32" stroke="#9c8669" />
          <line x1="26" y1="2" x2="26" y2="32" stroke="#9c8669" />
          <rect x="11.5" y="13" width="1.5" height="8" fill="#3b342c" />
          <rect x="27.5" y="13" width="1.5" height="8" fill="#3b342c" />
        </>
      )}
    </svg>
  );
}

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
  return {
    roomType: type,
    name: `${o.title.replace(' Design', '')}${where ? ` – ${where}` : count ? ` ${count + 1}` : ''}`,
    configuration: { type: o.types[0], material: MATERIALS[0], finish: FINISHES[0], accessories: type === 'wardrobe' ? ['Profile Handles', 'Soft Close Hinges'] : [] },
    dimensions: m ? { width: m.width, height: m.height, depth: m.depth, unit: m.unit, measurementId: m.id ?? null } : { unit: 'ft' },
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
  const [view, setView] = useState<'drawing' | 'render'>('drawing');

  useEffect(() => {
    if (lead.designs.length && !lead.designs.some((d) => d.id === designId)) setDesignId(lead.designs[0].id);
  }, [lead.designs, designId]);
  useEffect(() => setNotes(design?.discussionNotes ?? ''), [design?.id, design?.discussionNotes]);
  // Open the first room of the chosen space, or a new one sized from the site.
  useEffect(() => {
    if (!design) return;
    const existing = design.rooms.find((r) => r.roomType === space);
    setDraft(existing ? fromRoom(existing) : draftFor(space, design, measurements));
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

  const setCfg = (patch: Partial<RoomConfig>) => setDraft((d) => (d ? { ...d, configuration: { ...d.configuration, ...patch } } : d));
  const setDim = (k: 'width' | 'height' | 'depth', v: string) => setDraft((d) => (d ? { ...d, dimensions: { ...d.dimensions, [k]: v === '' ? null : Number(v) } } : d));
  const toggleAcc = (a: string) => setCfg({ accessories: (draft?.configuration.accessories ?? []).includes(a) ? (draft?.configuration.accessories ?? []).filter((x) => x !== a) : [...(draft?.configuration.accessories ?? []), a] });

  const addToDesign = async () => {
    if (!draft) return;
    const d = await run(() => journeyApi.saveRoom(design.id, draft), draft.id ? `${draft.name} updated` : `${draft.name} added to the design`);
    if (d) {
      const saved = draft.id ? d.rooms.find((r) => r.id === draft.id) : d.rooms[d.rooms.length - 1];
      if (saved) setDraft(fromRoom(saved));
    }
  };

  const unit = draft?.dimensions.unit ?? 'ft';
  const measurementLabel = (m: RoomMeasurement) => `${m.name}: ${m.width ?? '?'} × ${m.height ?? '?'}${m.depth ? ` × ${m.depth}` : ''} ${m.unit}`;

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

      <Grid container spacing={1.6}>
        {/* Spaces */}
        <Grid item xs={12} xl={3}>
          <Panel title={<Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>Select Space & Plan (No Quotation)</Typography>} pad={1.6} sx={{ height: '100%' }}>
            <Stack direction={{ xs: 'row', xl: 'column' }} sx={{ flexWrap: { xs: 'wrap', xl: 'nowrap' }, gap: { xs: 0.8, xl: 0 } }}>
              {SPACES.map((s) => {
                const on = space === s.id;
                return (
                  <Stack key={s.id} direction="row" alignItems="center" spacing={1.2} role="button" tabIndex={0} onClick={() => setSpace(s.id)} onKeyDown={(e) => e.key === 'Enter' && setSpace(s.id)}
                    sx={{ px: 1.2, py: { xs: 0.6, xl: 1 }, borderRadius: { xs: 999, xl: '8px' }, cursor: 'pointer', bgcolor: on ? goldSoft : 'transparent', border: { xs: `1px solid ${on ? '#e9cf9d' : '#ece6db'}`, xl: 'none' }, borderBottom: { xl: on ? 'none' : '1px solid #f1ece4' }, '&:hover': { bgcolor: on ? goldSoft : goldPale }, '& svg': { fontSize: 21, color: on ? '#8a6328' : '#6b645a' } }}>
                    {s.icon}
                    <Typography sx={{ flex: 1, fontSize: 13, fontWeight: on ? 700 : 500, whiteSpace: 'nowrap' }}>{s.label}</Typography>
                    {counts[s.id] > 0 && <Chip size="small" label={counts[s.id]} sx={{ height: 18, fontSize: 10.5, bgcolor: on ? '#fff' : '#efe8dc' }} />}
                    {on && <ChevronIcon sx={{ fontSize: 18, display: { xs: 'none', xl: 'block' } }} />}
                  </Stack>
                );
              })}
            </Stack>
            {design.rooms.length > 0 && (
              <Box sx={{ mt: 1.5 }}>
                <SectionLabel>In this design ({design.rooms.length})</SectionLabel>
                <Stack direction={{ xs: 'row', xl: 'column' }} sx={{ flexWrap: 'wrap', gap: 0.4 }}>
                  {design.rooms.map((r) => (
                    <Stack key={r.id} direction="row" alignItems="center" spacing={0.5} sx={{ pl: 1, maxWidth: { xs: 260, xl: 'none' }, borderRadius: '6px', border: { xs: '1px solid #efe9df', xl: 'none' }, bgcolor: draft?.id === r.id ? goldPale : 'transparent' }}>
                      <Typography noWrap sx={{ flex: 1, fontSize: 12, cursor: 'pointer' }} onClick={() => { setSpace(r.roomType); setDraft(fromRoom(r)); }}>{r.name}</Typography>
                      {!locked && <IconButton size="small" aria-label={`Remove ${r.name}`} onClick={() => run(() => journeyApi.removeRoom(design.id, r.id), `${r.name} removed`)}><DeleteIcon sx={{ fontSize: 15 }} /></IconButton>}
                    </Stack>
                  ))}
                </Stack>
              </Box>
            )}
          </Panel>
        </Grid>

        {/* Preview */}
        <Grid item xs={12} md={7} xl={5}>
          <Panel pad={1.2} sx={{ height: '100%' }}>
            <Box sx={{ position: 'relative', borderRadius: '10px', overflow: 'hidden', bgcolor: '#f4efe7', aspectRatio: '4 / 3.4' }}>
              {view === 'render' && renders.length ? (
                <Box component="img" src={renders[renders.length - 1].url} alt={draft?.name} sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              ) : draft ? (
                <Elevation roomType={draft.roomType} config={draft.configuration} width={draft.dimensions.width} height={draft.dimensions.height} depth={draft.dimensions.depth} unit={unit} />
              ) : null}
              <Stack direction="row" spacing={0.8} sx={{ position: 'absolute', left: 10, bottom: 10 }}>
                {renders.length > 0 && (
                  <ToggleButtonGroup exclusive size="small" value={view} onChange={(_, v) => v && setView(v)} sx={{ bgcolor: 'rgba(255,255,255,0.9)' }}>
                    <ToggleButton value="drawing">Drawing</ToggleButton>
                    <ToggleButton value="render">Render</ToggleButton>
                  </ToggleButtonGroup>
                )}
              </Stack>
              <Stack direction="row" spacing={0.8} sx={{ position: 'absolute', right: 10, bottom: 10 }}>
                {savedRoom && !locked && (
                  <Tooltip title="Add a render image for this room">
                    <IconButton size="small" sx={{ bgcolor: 'rgba(255,255,255,0.9)', '&:hover': { bgcolor: '#fff' } }} onClick={() => renderRef.current?.click()}><ImageIcon fontSize="small" /></IconButton>
                  </Tooltip>
                )}
                {(draft?.roomType === 'wardrobe' || draft?.roomType === 'kitchen') && (
                  <Tooltip title="Open the 3D designer">
                    <IconButton size="small" sx={{ bgcolor: 'rgba(255,255,255,0.9)', '&:hover': { bgcolor: '#fff' } }} onClick={() => navigate(draft.roomType === 'kitchen' ? '/kitchen' : '/designer')}><CubeIcon fontSize="small" /></IconButton>
                  </Tooltip>
                )}
              </Stack>
              <input ref={renderRef} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file && savedRoom) {
                  await run(() => journeyApi.uploadRender(design.id, savedRoom.id, file), 'Render added');
                  setView('render');
                }
              }} />
            </Box>
          </Panel>
        </Grid>

        {/* Configuration */}
        <Grid item xs={12} md={5} xl={4}>
          <Panel pad={1.6} sx={{ height: '100%' }}>
            {draft && (
              <Stack spacing={1.3}>
                <TextField variant="standard" value={draft.name} disabled={locked} onChange={(e) => setDraft({ ...draft, name: e.target.value })} InputProps={{ disableUnderline: locked, sx: { fontSize: 15.5, fontWeight: 700 } }} />
                {draft.roomType !== 'other' ? (
                  <Box>
                    <SectionLabel>Configuration</SectionLabel>
                    <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(4, opts.types.length)}, 1fr)`, gap: 0.8 }}>
                      {opts.types.map((t) => {
                        const on = draft.configuration.type === t;
                        return (
                          <Stack key={t} alignItems="center" spacing={0.3} role="button" tabIndex={0} onClick={() => !locked && setCfg({ type: t })} onKeyDown={(e) => e.key === 'Enter' && !locked && setCfg({ type: t })}
                            sx={{ py: 0.8, px: 0.3, borderRadius: '8px', border: '1.5px solid', borderColor: on ? gold : '#e8e1d5', bgcolor: on ? goldPale : '#fafaf8', cursor: locked ? 'default' : 'pointer', textAlign: 'center' }}>
                            <TypeTile label={t} />
                            <Typography sx={{ fontSize: 10.5, fontWeight: on ? 700 : 500, lineHeight: 1.1 }}>{t}</Typography>
                          </Stack>
                        );
                      })}
                    </Box>
                  </Box>
                ) : (
                  <TextField size="small" label="What is needed" multiline minRows={2} disabled={locked} value={draft.configuration.scope as string ?? ''} onChange={(e) => setCfg({ scope: e.target.value })} />
                )}
                <Box>
                  <SectionLabel>Size <Box component="span" sx={{ fontWeight: 400, color: brand.muted, fontSize: 11 }}>(as per site measurement)</Box></SectionLabel>
                  {measurements.length > 0 && (
                    <TextField select size="small" fullWidth value={draft.dimensions.measurementId ?? ''} disabled={locked} sx={{ mb: 1 }} SelectProps={{ displayEmpty: true }} onChange={(e) => {
                      const m = measurements.find((x) => x.id === e.target.value);
                      setDraft({ ...draft, dimensions: m ? { width: m.width, height: m.height, depth: m.depth, unit: m.unit, measurementId: m.id ?? null } : { ...draft.dimensions, measurementId: null } });
                    }}>
                      <MenuItem value="">Typed by hand</MenuItem>
                      {measurements.map((m) => <MenuItem key={m.id} value={m.id}>{measurementLabel(m)}</MenuItem>)}
                    </TextField>
                  )}
                  <Stack direction="row" spacing={0.8}>
                    {(['width', 'height', 'depth'] as const).map((k) => (
                      <TextField key={k} size="small" type="number" label={`${k[0].toUpperCase()}${k.slice(1)}`} disabled={locked} inputProps={{ step: 0.1, min: 0 }} InputProps={{ endAdornment: <Box component="span" sx={{ fontSize: 11, color: brand.muted, ml: 0.3 }}>{unit}</Box> }} value={draft.dimensions[k] ?? ''} onChange={(e) => setDim(k, e.target.value)} />
                    ))}
                  </Stack>
                </Box>
                <Stack direction="row" spacing={0.8}>
                  <TextField select size="small" fullWidth label="Material" disabled={locked} value={draft.configuration.material ?? ''} onChange={(e) => setCfg({ material: e.target.value })}>
                    {MATERIALS.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                  </TextField>
                  <TextField select size="small" fullWidth label="Finish" disabled={locked} value={draft.configuration.finish ?? ''} onChange={(e) => setCfg({ finish: e.target.value })}>
                    {FINISHES.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                  </TextField>
                </Stack>
                {LAYOUTS[draft.roomType] && (
                  <Stack direction="row" spacing={0.8}>
                    <TextField select size="small" fullWidth label="Layout" disabled={locked} value={draft.configuration.layout ?? ''} onChange={(e) => setCfg({ layout: e.target.value })}>
                      <MenuItem value="">—</MenuItem>
                      {LAYOUTS[draft.roomType].map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                    </TextField>
                    <TextField size="small" fullWidth label={draft.roomType === 'wardrobe' ? 'Shutters' : 'Partitions'} disabled={locked} value={(draft.roomType === 'wardrobe' ? draft.configuration.shutters : draft.configuration.partitions) ?? ''} onChange={(e) => setCfg(draft.roomType === 'wardrobe' ? { shutters: e.target.value } : { partitions: e.target.value })} />
                  </Stack>
                )}
                {opts.accessories.length > 0 && (
                  <Box>
                    <SectionLabel sx={{ mb: 0.2 }}>Accessories</SectionLabel>
                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                      {opts.accessories.map((a) => (
                        <FormControlLabel key={a} disabled={locked} sx={{ mr: 0, '& .MuiFormControlLabel-label': { fontSize: 12 } }} control={<Checkbox size="small" sx={{ py: 0.3 }} checked={(draft.configuration.accessories ?? []).includes(a)} onChange={() => toggleAcc(a)} />} label={a} />
                      ))}
                    </Box>
                  </Box>
                )}
                {!locked && (
                  <Button variant="contained" startIcon={<AddIcon />} disabled={busy || !draft.name.trim()} onClick={addToDesign} sx={{ alignSelf: 'flex-start' }}>
                    {draft.id ? 'Update in Design' : 'Add to Design'}
                  </Button>
                )}
              </Stack>
            )}
          </Panel>
        </Grid>
      </Grid>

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
