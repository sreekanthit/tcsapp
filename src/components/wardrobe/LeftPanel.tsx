/**
 * LEFT PANEL of the wardrobe designer: a slim rail of five steps (same look
 * as the kitchen designer) and the panel for the step that is open.
 *   1 Designs   preset wardrobe designs
 *   2 Boxes     the boxes drawn to scale; add, split, remove, drawers, shelves, hanging
 *   3 Finishes  full laminate library, applied to external or internal surfaces
 *   4 Extras    soft-close, trouser rack …
 *   5 Lights    ceiling, wall and inside-wardrobe lights, with an evening view in 3D
 */
import { useEffect, useMemo, useState } from 'react';
import { Box, Button, ButtonBase, Card, CardActionArea, Checkbox, Chip, FormControlLabel, IconButton, Stack, Switch, ToggleButton, ToggleButtonGroup, Tooltip, Typography, TextField, InputAdornment, Alert } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import RemoveIcon from '@mui/icons-material/RemoveRounded';
import SplitIcon from '@mui/icons-material/VerticalSplitOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import SearchIcon from '@mui/icons-material/SearchRounded';
import DesignsIcon from '@mui/icons-material/SpaceDashboardOutlined';
import BoxesIcon from '@mui/icons-material/ViewWeekOutlined';
import FinishIcon from '@mui/icons-material/PaletteOutlined';
import AccIcon from '@mui/icons-material/AutoAwesomeMosaicOutlined';
import LightIcon from '@mui/icons-material/LightbulbOutlined';
import LeftIcon from '@mui/icons-material/ChevronLeftRounded';
import RightIcon from '@mui/icons-material/ChevronRightRounded';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { designerActions } from '../../features/wardrobe/designerSlice';
import { WARDROBE_MODELS, LIMITS } from '../../features/wardrobe/models';
import { computeLayout } from '../../features/wardrobe/layout';
import { ROOM_WIDTH, roomWidthOf, wardrobePlacement, wardrobeStripLengths } from '../../features/wardrobe/room';
import { CeilingControl } from '../common/CeilingControl';
import { WARDROBE_LIGHT_KINDS } from '../../features/lights/lights';
import { withKitchenDefaults } from '../../features/kitchen/pricing';
import { LightsPanel } from '../lights/LightsPanel';
import { CATEGORY_LABELS, HANDLE_FINISH_IDS } from '../../features/materials/catalogue';
import { MaterialSwatch } from '../materials/MaterialSwatch';
import { DimensionInput } from '../common/DimensionInput';
import { formatINR, ftIn, parseFeetInches } from '../../utils/format';
import type { MaterialCategory, WardrobeSection } from '../../types';

type Step = 'designs' | 'boxes' | 'finishes' | 'extras' | 'lights';
const STEPS: { id: Step; label: string; title: string; icon: JSX.Element }[] = [
  { id: 'designs', label: 'Designs', title: 'Ready designs', icon: <DesignsIcon /> },
  { id: 'boxes', label: 'Boxes', title: 'Boxes and inside', icon: <BoxesIcon /> },
  { id: 'finishes', label: 'Finishes', title: 'Finishes', icon: <FinishIcon /> },
  { id: 'extras', label: 'Extras', title: 'Accessories', icon: <AccIcon /> },
  { id: 'lights', label: 'Lights', title: 'Wardrobe and room lights', icon: <LightIcon /> },
];
const RAIL_W = 68;

export function LeftPanel() {
  const emptyRoom = useAppSelector((s) => s.designer.emptyRoom);
  const [step, setStep] = useState<Step>(emptyRoom ? 'designs' : 'boxes');
  // An empty room opens the ready designs: click one to place it.
  useEffect(() => {
    if (emptyRoom) setStep('designs');
  }, [emptyRoom]);
  const cur = STEPS.find((s) => s.id === step)!;
  return (
    <Stack direction="row" sx={{ height: '100%' }}>
      <Stack component="nav" sx={{ width: RAIL_W, flexShrink: 0, borderRight: 1, borderColor: 'divider', bgcolor: '#faf8f4', py: 1, gap: 0.5 }}>
        {STEPS.map((s, i) => {
          const on = s.id === step;
          return (
            <ButtonBase
              key={s.id}
              onClick={() => setStep(s.id)}
              aria-current={on ? 'page' : undefined}
              sx={{ mx: 0.7, py: 1, borderRadius: 2, flexDirection: 'column', gap: 0.3, color: on ? '#7a5a1f' : '#6f6a62', bgcolor: on ? '#f3e6cc' : 'transparent', '&:hover': { bgcolor: on ? '#f3e6cc' : '#efebe4' } }}
            >
              {s.icon}
              <Typography sx={{ fontSize: 10.5, fontWeight: 700 }}>{`${i + 1}. ${s.label}`}</Typography>
            </ButtonBase>
          );
        })}
      </Stack>
      <Stack sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ px: 2, pt: 1.8, pb: 1.2, borderBottom: 1, borderColor: 'divider' }}>
          <Typography sx={{ fontSize: 16, fontWeight: 700, color: '#2b2620' }}>{cur.title}</Typography>
        </Box>
        <Box className="scroll-panel" sx={{ flex: 1, p: step === 'lights' ? 0 : 2 }}>
          {step === 'designs' && <DesignsTab />}
          {step === 'boxes' && <ConfigureTab />}
          {step === 'finishes' && <MaterialsTab />}
          {step === 'extras' && <AccessoriesTab />}
          {step === 'lights' && <LightsTab />}
        </Box>
      </Stack>
    </Stack>
  );
}

function LightsTab() {
  const dispatch = useAppDispatch();
  const cfg = useAppSelector((s) => s.designer.config);
  const rules = useAppSelector((s) => s.pricing.rules);
  const rates = useMemo(() => withKitchenDefaults(rules.kitchen).lights, [rules.kitchen]);
  const strips = useMemo(() => wardrobeStripLengths(cfg), [cfg]);
  return (
    <LightsPanel
      lights={cfg.lights ?? []}
      rates={rates}
      strips={strips}
      kinds={WARDROBE_LIGHT_KINDS}
      suggestLabel="Add suggested lights for this wardrobe"
      onAdd={(kind) => dispatch(designerActions.addLight(kind))}
      onUpdate={(id, patch) => dispatch(designerActions.updateLight({ id, patch }))}
      onRemove={(id) => dispatch(designerActions.removeLight(id))}
      onSuggest={() => dispatch(designerActions.addSuggestedLights())}
      onLightAllWalls={() => dispatch(designerActions.lightAllWalls())}
    />
  );
}

/** The boxes drawn to scale, side by side; tap one to select it. */
function BoxStrip() {
  const dispatch = useAppDispatch();
  const { config, selectedSectionId } = useAppSelector((s) => s.designer);
  const total = config.sections.reduce((a, s) => a + s.width, 0) || 1;
  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.6 }}>
        <Typography variant="caption" sx={{ fontWeight: 700, color: '#6f6a62' }}>Front view, to scale</Typography>
        <Typography variant="caption" sx={{ fontWeight: 700, color: 'secondary.main' }}>{ftIn(config.width)} wide × {ftIn(config.height)} high</Typography>
      </Stack>
      <Stack direction="row" sx={{ height: 96, border: '2px solid #8a7a62', borderRadius: 1, overflow: 'hidden', bgcolor: '#f6f1e8' }}>
        {config.sections.map((sec, i) => {
          const on = sec.id === selectedSectionId;
          const drawerH = Math.min(sec.drawers, 4) * 9;
          return (
            <ButtonBase
              key={sec.id}
              aria-label={`Box ${i + 1}, ${ftIn(sec.width)} wide`}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/x-box', sec.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('text/x-box')) e.preventDefault();
              }}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('text/x-box');
                if (id && id !== sec.id) dispatch(designerActions.moveSectionTo({ id, index: i }));
              }}
              onClick={() => dispatch(designerActions.selectSection(on ? null : sec.id))}
              sx={{ flex: `${sec.width / total} 0 0`, minWidth: 0, position: 'relative', flexDirection: 'column', justifyContent: 'flex-start', borderLeft: i ? '2px solid #8a7a62' : 'none', bgcolor: on ? '#f3e6cc' : 'transparent', '&:hover': { bgcolor: on ? '#f3e6cc' : '#efe8dc' } }}
            >
              {sec.hanging && <Box sx={{ position: 'absolute', top: 14, left: '12%', right: '12%', height: 2, bgcolor: '#9b8f7d', borderRadius: 1 }} />}
              {Array.from({ length: Math.min(sec.shelves, 6) }).map((_, k) => (
                <Box key={k} sx={{ position: 'absolute', left: 3, right: 3, height: '1.5px', bgcolor: '#b9a684', bottom: drawerH + 8 + k * ((70 - drawerH) / Math.max(1, Math.min(sec.shelves, 6))) }} />
              ))}
              {Array.from({ length: Math.min(sec.drawers, 4) }).map((_, k) => (
                <Box key={`d${k}`} sx={{ position: 'absolute', left: 3, right: 3, height: 7, bottom: 2 + k * 9, border: '1.5px solid #b9a684', borderRadius: 0.5 }} />
              ))}
              <Typography sx={{ position: 'absolute', top: 22, width: '100%', textAlign: 'center', fontSize: 11, fontWeight: 700, color: on ? '#7a5a1f' : '#3d362e' }}>{i + 1}</Typography>
              <Typography sx={{ position: 'absolute', top: 38, width: '100%', textAlign: 'center', fontSize: 10, color: '#6f6a62' }}>{ftIn(sec.width)}</Typography>
            </ButtonBase>
          );
        })}
      </Stack>
      <Typography variant="caption" color="text.secondary">Tap a box to change it below. Drag a box sideways to move it.</Typography>
    </Box>
  );
}

/* ---------------------------------------------------------------- */

function DesignsTab() {
  const dispatch = useAppDispatch();
  const modelId = useAppSelector((s) => s.designer.config.modelId);
  const emptyRoom = useAppSelector((s) => s.designer.emptyRoom);
  return (
    <Stack spacing={1.2}>
      {emptyRoom && (
        <Alert severity="info" sx={{ fontSize: 12.5 }}>
          The room is empty. Click a wardrobe to place it on the back wall, then drag it in 3D to move it.
        </Alert>
      )}
      <Typography variant="overline" color="text.secondary">Wardrobe designs</Typography>
      {WARDROBE_MODELS.map((m) => (
        <Card key={m.id} sx={{ borderColor: m.id === modelId && !emptyRoom ? 'secondary.main' : 'divider', borderWidth: m.id === modelId && !emptyRoom ? 2 : 1 }}>
          <CardActionArea onClick={() => dispatch(designerActions.loadModel(m.id))} sx={{ p: 1.5 }}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <MiniElevation sections={m.config.sections.map((s) => ({ ...s, id: '' }))} sliding={m.config.shutterType === 'sliding'} loft={m.config.loftHeight > 0} />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{m.name}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.3 }}>{m.description}</Typography>
                <Typography variant="caption" sx={{ color: 'secondary.main', fontWeight: 600 }}>
                  {ftIn(m.config.width)} × {ftIn(m.config.height)} × {ftIn(m.config.depth)}
                </Typography>
              </Box>
            </Stack>
          </CardActionArea>
        </Card>
      ))}
      {!emptyRoom && (
        <>
          <Typography variant="caption" color="text.secondary">Choosing a design replaces the current layout. Use Undo (Ctrl+Z) to go back.</Typography>
          <Button size="small" color="inherit" variant="outlined" onClick={() => dispatch(designerActions.emptyTheRoom())} sx={{ borderColor: 'divider' }}>
            Take the wardrobe out (empty room)
          </Button>
        </>
      )}
    </Stack>
  );
}

/** Tiny front elevation drawing of a preset (SVG). */
export function MiniElevation({ sections, sliding, loft }: { sections: WardrobeSection[]; sliding: boolean; loft: boolean }) {
  const total = sections.reduce((a, s) => a + s.width, 0);
  let x = 2;
  return (
    <svg width="52" height="64" viewBox="0 0 52 64" style={{ flexShrink: 0 }}>
      <rect x="1" y="1" width="50" height="62" rx="2" fill="#f3ede3" stroke="#b9a684" />
      {loft && <line x1="1" y1="14" x2="51" y2="14" stroke="#b9a684" />}
      {sections.map((s, i) => {
        const w = (s.width / total) * 48;
        const el = (
          <g key={i}>
            {i > 0 && <line x1={x} y1={loft ? 14 : 1} x2={x} y2={63} stroke="#b9a684" />}
            <circle cx={x + w - 3} cy={36} r={0.9} fill="#8a6d3b" />
          </g>
        );
        x += w;
        return el;
      })}
      {sliding && <line x1="26" y1={loft ? 14 : 1} x2="26" y2="63" stroke="#8a6d3b" strokeDasharray="2 2" />}
    </svg>
  );
}

/* ---------------------------------------------------------------- */

/** The room: back wall width, where the wardrobe stands on it, and the ceiling. */
function RoomCard() {
  const dispatch = useAppDispatch();
  const config = useAppSelector((s) => s.designer.config);
  const place = wardrobePlacement(config);
  const w = config.width / 25.4;
  const room = roomWidthOf(config);
  const setLeft = (inches: number) => dispatch(designerActions.moveWardrobe({ x: inches + w / 2 - room / 2, snapshot: true }));
  const at = Math.abs(place.left) < 0.5 ? 'left' : Math.abs(place.right) < 0.5 ? 'right' : Math.abs(place.x) < 0.5 ? 'middle' : null;
  return (
    <Card sx={{ p: 1.5 }}>
      <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Room and position</Typography>
      <Stack spacing={1.2}>
        <DimensionInput label="Back wall width" value={Math.round(room * 25.4)} min={Math.max(Math.round(ROOM_WIDTH.min * 25.4), config.width)} max={Math.round(ROOM_WIDTH.max * 25.4)} onCommit={(v) => dispatch(designerActions.setRoom({ width: v / 25.4 }))} />
        <DimensionInput label="From the left wall" value={Math.round(place.left * 25.4)} min={0} max={Math.max(0, Math.round((room - w) * 25.4))} onCommit={(v) => setLeft(v / 25.4)} helper={`${ftIn(Math.round(place.right * 25.4))} to the right wall`} />
        <ToggleButtonGroup size="small" exclusive fullWidth value={at} onChange={(_, v: string | null) => v && setLeft(v === 'left' ? 0 : v === 'right' ? room - w : (room - w) / 2)}>
          <ToggleButton value="left">Left corner</ToggleButton>
          <ToggleButton value="middle">Middle</ToggleButton>
          <ToggleButton value="right">Right corner</ToggleButton>
        </ToggleButtonGroup>
        <Typography variant="caption" color="text.secondary">Or drag the wardrobe in the 3D view to slide it along the wall.</Typography>
        <CeilingControl falseCeiling={config.room?.falseCeiling} lights={config.lights} onChange={(v) => dispatch(designerActions.setRoom({ falseCeiling: v }))} />
      </Stack>
    </Card>
  );
}

function ConfigureTab() {
  const dispatch = useAppDispatch();
  const { config, selectedSectionId } = useAppSelector((s) => s.designer);
  const warnings = computeLayout(config).warnings;
  const [boxText, setBoxText] = useState(`2'`);
  const boxIn = parseFeetInches(boxText);
  const boxMm = boxIn === null ? null : Math.round(boxIn * 25.4);
  const boxOk = boxMm !== null && boxMm >= LIMITS.sectionWidth.min && boxMm <= LIMITS.sectionWidth.max;
  const canAdd = config.sections.length < LIMITS.sections.max && boxOk && config.width + (boxMm ?? 0) + 18 <= LIMITS.width.max;

  return (
    <Stack spacing={1.5}>
      <BoxStrip />
      <RoomCard />
      <Typography variant="overline" color="text.secondary">Boxes ({config.sections.length})</Typography>
      <Card sx={{ p: 1.5, bgcolor: 'action.hover' }}>
        <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Add a box on the right</Typography>
        <Stack direction="row" spacing={1} alignItems="flex-start">
          <TextField
            size="small"
            label="Box width"
            value={boxText}
            onChange={(e) => setBoxText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && canAdd && boxMm && dispatch(designerActions.addSection(boxMm))}
            error={!boxOk}
            helperText={boxOk ? 'Like 2\' or 1\' 6"' : `${ftIn(LIMITS.sectionWidth.min)} to ${ftIn(LIMITS.sectionWidth.max)}`}
            sx={{ flex: 1, minWidth: 0 }}
          />
          <Button variant="contained" color="secondary" startIcon={<AddIcon />} disabled={!canAdd} onClick={() => boxMm && dispatch(designerActions.addSection(boxMm))} sx={{ height: 40, whiteSpace: 'nowrap', flexShrink: 0 }}>Add box</Button>
        </Stack>
        <Typography variant="caption" color="text.secondary">The wardrobe gets wider by the box width. Each box gets its own shelves and drawers below.</Typography>
      </Card>

      {warnings.map((w) => (
        <Alert key={w} severity="warning" sx={{ py: 0, fontSize: 12.5 }}>{w}</Alert>
      ))}

      {config.sections.map((sec, i) => {
        const selected = sec.id === selectedSectionId;
        return (
          <Card key={sec.id} sx={{ borderColor: selected ? 'secondary.main' : 'divider', borderWidth: selected ? 2 : 1 }}>
            <CardActionArea onClick={() => dispatch(designerActions.selectSection(selected ? null : sec.id))} sx={{ px: 1.5, py: 1 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography sx={{ fontWeight: 600, fontSize: 14 }}>Box {i + 1}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {ftIn(sec.width)} · {[sec.hanging && 'hanging', sec.shelves && `${sec.shelves} shelves`, sec.drawers && `${sec.drawers} drawers`].filter(Boolean).join(' · ') || 'empty'}
                </Typography>
              </Stack>
            </CardActionArea>
            <Box sx={{ px: 1.5, pb: 1 }}>
              <Counter label="Internal shelves" value={sec.shelves} min={LIMITS.shelves.min} max={LIMITS.shelves.max} onChange={(v) => dispatch(designerActions.updateSection({ id: sec.id, patch: { shelves: v } }))} />
              <Counter label="Drawers" value={sec.drawers} min={LIMITS.drawers.min} max={LIMITS.drawers.max} onChange={(v) => dispatch(designerActions.updateSection({ id: sec.id, patch: { drawers: v } }))} />
            </Box>
            {selected && (
              <Box sx={{ px: 1.5, pb: 1.5 }}>
                <DimensionInput label="Box width" value={sec.width} min={LIMITS.sectionWidth.min} max={LIMITS.sectionWidth.max} onCommit={(v) => dispatch(designerActions.setSectionWidth({ id: sec.id, width: v }))} helper="Changing a box width changes the overall width" />
                <FormControlLabel sx={{ mt: 0.5 }} control={<Switch color="secondary" checked={sec.hanging} onChange={(e) => dispatch(designerActions.updateSection({ id: sec.id, patch: { hanging: e.target.checked } }))} />} label={<Typography variant="body2">Hanging space (rod)</Typography>} />
                <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                  <Tooltip title="Add a partition: split this box into two (overall width stays the same)">
                    <span>
                      <Button size="small" variant="outlined" startIcon={<SplitIcon />} disabled={config.sections.length >= LIMITS.sections.max || (sec.width - 18) / 2 < LIMITS.sectionWidth.min} onClick={() => dispatch(designerActions.splitSection(sec.id))}>
                        Add partition
                      </Button>
                    </span>
                  </Tooltip>
                  <Tooltip title="Move this box left">
                    <span>
                      <IconButton size="small" disabled={i === 0} onClick={() => dispatch(designerActions.moveSectionTo({ id: sec.id, index: i - 1 }))} aria-label="Move box left">
                        <LeftIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="Move this box right">
                    <span>
                      <IconButton size="small" disabled={i === config.sections.length - 1} onClick={() => dispatch(designerActions.moveSectionTo({ id: sec.id, index: i + 1 }))} aria-label="Move box right">
                        <RightIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="Remove this box">
                    <span>
                      <IconButton size="small" color="error" disabled={config.sections.length <= 1} onClick={() => dispatch(designerActions.removeSection({ id: sec.id, keepWidth: false }))} aria-label="Remove box">
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                </Stack>
              </Box>
            )}
            {!selected && (
              <Typography variant="caption" color="text.secondary" sx={{ px: 1.5, pb: 1, display: 'block' }}>Tap the box name for width, hanging rod and partition.</Typography>
            )}
          </Card>
        );
      })}
      <Typography variant="caption" color="text.secondary">Tip: click a box in 3D to select it, then drag it sideways to move it. Drag the front view above to move boxes too.</Typography>
    </Stack>
  );
}

function Counter({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 0.5 }}>
      <Typography variant="body2">{label}</Typography>
      <Stack direction="row" alignItems="center" spacing={0.5}>
        <IconButton size="small" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`Fewer ${label}`}>
          <RemoveIcon fontSize="small" />
        </IconButton>
        <Typography sx={{ width: 22, textAlign: 'center', fontWeight: 600 }}>{value}</Typography>
        <IconButton size="small" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`More ${label}`}>
          <AddIcon fontSize="small" />
        </IconButton>
      </Stack>
    </Stack>
  );
}

/* ---------------------------------------------------------------- */

function MaterialsTab() {
  const dispatch = useAppDispatch();
  const materials = useAppSelector((s) => s.materials.items);
  const config = useAppSelector((s) => s.designer.config);
  const [target, setTarget] = useState<'external' | 'internal'>('external');
  const [query, setQuery] = useState('');

  const laminates = materials.filter((m) => !HANDLE_FINISH_IDS.includes(m.id));
  const q = query.trim().toLowerCase();
  const filtered = laminates.filter((m) => !q || `${m.name} ${m.brand} ${m.code} ${m.finish}`.toLowerCase().includes(q));
  const categories = (Object.keys(CATEGORY_LABELS) as MaterialCategory[]).filter((c) => (target === 'internal' ? true : c !== 'internal'));
  const selectedId = target === 'external' ? config.externalMaterialId : config.internalMaterialId;

  return (
    <Stack spacing={1.5}>
      <ToggleButtonGroup fullWidth exclusive size="small" value={target} onChange={(_, v) => v && setTarget(v)}>
        <ToggleButton value="external">External (shutters)</ToggleButton>
        <ToggleButton value="internal">Internal</ToggleButton>
      </ToggleButtonGroup>
      <TextField placeholder="Search name, brand or code" value={query} onChange={(e) => setQuery(e.target.value)} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
      {categories.map((cat) => {
        // Internal laminates first when editing the inside.
        const items = filtered.filter((m) => m.category === cat);
        if (!items.length) return null;
        return (
          <Box key={cat}>
            <Typography variant="overline" color="text.secondary">{CATEGORY_LABELS[cat]}</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(62px, 1fr))', gap: 1.2, mt: 0.5 }}>
              {items.map((m) => (
                <MaterialSwatch key={m.id} material={m} selected={m.id === selectedId} onClick={() => dispatch(designerActions.setMaterial({ slot: target, id: m.id }))} />
              ))}
            </Box>
          </Box>
        );
      })}
      {!filtered.length && <Typography color="text.secondary" variant="body2">No materials match “{query}”.</Typography>}
    </Stack>
  );
}

/* ---------------------------------------------------------------- */

function AccessoriesTab() {
  const dispatch = useAppDispatch();
  const accessories = useAppSelector((s) => s.pricing.rules.accessories);
  const selected = useAppSelector((s) => s.designer.config.accessories);
  return (
    <Stack spacing={0.5}>
      <Typography variant="overline" color="text.secondary">Accessories</Typography>
      {accessories.map((a) => (
        <Card key={a.id} sx={{ px: 1, borderColor: selected.includes(a.id) ? 'secondary.main' : 'divider' }}>
          <FormControlLabel
            sx={{ width: '100%', m: 0 }}
            control={<Checkbox color="secondary" checked={selected.includes(a.id)} onChange={() => dispatch(designerActions.toggleAccessory(a.id))} />}
            label={
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>{a.name}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {formatINR(a.price)} {a.per === 'unit' ? '' : `per ${a.per}`}
                </Typography>
              </Box>
            }
          />
        </Card>
      ))}
      {!accessories.length && <Chip label="No accessories configured in Price Management" />}
    </Stack>
  );
}
