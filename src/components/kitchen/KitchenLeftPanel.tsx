/**
 * LEFT PANEL of the kitchen designer: a slim rail of four steps and the
 * panel for the step that is open.
 *   1 Layout       ready layouts, shape, wall lengths, heights and depths
 *   2 Units        pick a wall and a level, see its boxes to scale, add ready units
 *   3 Finishes     laminate colours, door style, handles, counter top
 *   4 Accessories  pull-outs, corner systems and special doors, added to the right box
 *   5 Lights       ceiling and wall lights, with an evening view in 3D
 */
import { CeilingControl } from '../common/CeilingControl';
import { HandleSizeChips } from '../common/HandleSizeChips';
import { useMemo, useState } from 'react';
import { Alert, Box, Button, ButtonBase, Chip, Collapse, Stack, Switch, Tooltip, Typography } from '@mui/material';
import LayoutIcon from '@mui/icons-material/SpaceDashboardOutlined';
import UnitsIcon from '@mui/icons-material/ViewWeekOutlined';
import FinishIcon from '@mui/icons-material/PaletteOutlined';
import AccIcon from '@mui/icons-material/AutoAwesomeMosaicOutlined';
import LightIcon from '@mui/icons-material/LightbulbOutlined';
import CopyIcon from '@mui/icons-material/ContentCopyRounded';
import FillIcon from '@mui/icons-material/WidthFullOutlined';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { kitchenActions } from '../../features/kitchen/kitchenSlice';
import { ACCESSORY_SPECS, accessoryBlocker, COUNTERTOPS, KIND_INFO, KITCHEN_LIMITS, MARK_DEFAULTS, presetsFor, SHAPE_LABELS, WALL_NAMES, wallCount } from '../../features/kitchen/models';
import { BACKSIDE_USES, backsideLabel, computeKitchenLayout, kitchenCeiling, placeRun, runInfo, isMirrored } from '../../features/kitchen/layout';
import { lengthLabel, lengthText, useDimUnit } from '../../features/kitchen/units';
import { useNotify } from '../common/Notifier';
import { boxName, KITCHEN_MODULES, modulesFor, type ModuleIcon } from '../../features/kitchen/modules';
import { CATEGORY_LABELS, HANDLE_FINISH_IDS } from '../../features/materials/catalogue';
import { inchesText, parseFeetInches } from '../../utils/format';
import { kitchenStripLengths } from '../../features/lights/lights';
import { LightsPanel } from '../lights/LightsPanel';
import { withKitchenDefaults } from '../../features/kitchen/pricing';
import { MaterialSwatch } from '../materials/MaterialSwatch';
import { DoorStyleGlyph, HandleGlyph, ModuleGlyph, ShapeGlyph } from './KitchenIcons';
import { ACCENT, Block, ElevationStrip, FeetField, INK, Label, PlanPicker, PropRow, Segmented, Tile, TileGrid } from './KitchenUi';
import type { RoomSide, WallMarkKind, HandleType, KitchenAccessoryId, KitchenConfig, KitchenShape, KitchenTier, MaterialCategory, ShutterStyle } from '../../types';

type Step = 'layout' | 'units' | 'finishes' | 'accessories' | 'lights';
const STEPS: { id: Step; label: string; icon: JSX.Element }[] = [
  { id: 'layout', label: 'Room', icon: <LayoutIcon /> },
  { id: 'units', label: 'Units', icon: <UnitsIcon /> },
  { id: 'finishes', label: 'Finishes', icon: <FinishIcon /> },
  { id: 'accessories', label: 'Extras', icon: <AccIcon /> },
  { id: 'lights', label: 'Lights', icon: <LightIcon /> },
];

export const RAIL_W = 68;

export function KitchenLeftPanel() {
  const [step, setStep] = useState<Step>('units');
  const kind = useAppSelector((s) => s.kitchen.config.kind) ?? 'kitchen';
  const title = { layout: `Room and ${KIND_INFO[kind].short.toLowerCase()} layout`, units: 'Units', finishes: 'Finishes', accessories: 'Accessories', lights: 'Wall and ceiling lights' }[step];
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
          <Typography sx={{ fontSize: 16, fontWeight: 700, color: INK }}>{title}</Typography>
        </Box>
        <Box className="scroll-panel" sx={{ flex: 1 }}>
          {step === 'layout' && <LayoutStep />}
          {step === 'units' && <UnitsStep />}
          {step === 'finishes' && <FinishesStep />}
          {step === 'accessories' && <AccessoriesStep />}
          {step === 'lights' && <LightsStep />}
        </Box>
      </Stack>
    </Stack>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Layout                                                           */
/* ------------------------------------------------------------------ */

const PRESET_SHAPE: Record<string, KitchenShape> = { 'l-10x4': 'l-shape', 'straight-10': 'straight', 'u-8x7x7': 'u-shape', 'parallel-8': 'parallel', blank: 'straight' };
const tierNames = (kind: KitchenConfig['kind'] | undefined) => (KIND_INFO[kind ?? 'kitchen'] ?? KIND_INFO.kitchen).tiers;

function LayoutStep() {
  const dispatch = useAppDispatch();
  const cfg = useAppSelector((s) => s.kitchen.config);
  const L = KITCHEN_LIMITS;
  const n = wallCount(cfg.shape);
  const [more, setMore] = useState(false);
  type SizeKey = Parameters<typeof kitchenActions.setSize>[0]['key'];
  const size = (key: SizeKey, label: string, value: number, min: number, max: number, hint?: string) => (
    <PropRow label={label} hint={hint}>
      <FeetField ariaLabel={label} value={value} min={min} max={max} onCommit={(v) => dispatch(kitchenActions.setSize({ key, value: v }))} />
    </PropRow>
  );

  return (
    <>
      <Block>
        <Label>Start from a ready layout</Label>
        <Stack spacing={0.8}>
          {presetsFor(cfg.kind ?? 'kitchen').map((p) => {
            const on = cfg.presetId === p.id;
            return (
              <ButtonBase
                key={p.id}
                onClick={() => dispatch(kitchenActions.loadPreset(p.id))}
                sx={{ justifyContent: 'flex-start', textAlign: 'left', gap: 1.2, p: 1, borderRadius: 2, border: 1.5, borderColor: on ? ACCENT : 'divider', bgcolor: on ? '#fbf3e4' : '#fff', color: INK }}
              >
                <Box sx={{ color: on ? ACCENT : '#8b857b', display: 'grid' }}><ShapeGlyph shape={PRESET_SHAPE[p.id] ?? 'straight'} size={30} /></Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{p.name}</Typography>
                  <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{p.description}</Typography>
                </Box>
              </ButtonBase>
            );
          })}
        </Stack>
      </Block>

      <RoomSizeBlock />

      <Block>
        <Label>Shape</Label>
        <TileGrid cols={4}>
          {(Object.keys(SHAPE_LABELS) as KitchenShape[]).map((s) => (
            <Tile key={s} dense icon={<ShapeGlyph shape={s} size={28} mirrored={isMirrored({ shape: s, corner: cfg.corner })} />} label={s === 'l-shape' ? 'L' : s === 'u-shape' ? 'U' : s === 'parallel' ? 'Parallel' : 'Straight'} selected={cfg.shape === s} onClick={() => dispatch(kitchenActions.setShape(s))} title={SHAPE_LABELS[s]} />
          ))}
        </TileGrid>
        {(cfg.shape === 'l-shape' || cfg.shape === 'u-shape') && (
          <Box sx={{ mt: 1.2 }}>
            <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 0.6 }}>{cfg.shape === 'l-shape' ? 'Corner side (seen facing wall A)' : 'Start from (seen facing wall A)'}</Typography>
            <Segmented value={cfg.corner ?? 'left'} options={[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]} onChange={(v) => dispatch(kitchenActions.setCorner(v))} />
          </Box>
        )}
      </Block>

      <MarksBlock />

      <Block>
        <Label>Wall lengths</Label>
        {Array.from({ length: n }).map((_, w) => (
          <PropRow key={w} label={WALL_NAMES[w]}>
            <FeetField ariaLabel={`${WALL_NAMES[w]} length`} value={cfg.walls[w]} min={L.wall.min} max={L.wall.max} onCommit={(v) => dispatch(kitchenActions.setWallLength({ wall: w, length: v }))} />
          </PropRow>
        ))}
        {cfg.shape === 'parallel' && size('aisle', 'Walking space', cfg.aisle, L.aisle.min, L.aisle.max)}
        <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: 0.5 }}>Type 10', 10'6" or 10.5</Typography>
      </Block>

      <Block>
        <CeilingControl falseCeiling={cfg.falseCeiling} lights={cfg.lights} onChange={(v) => dispatch(kitchenActions.setFalseCeiling(v))} />
      </Block>

      <Block>
        <ButtonBase onClick={() => setMore((v) => !v)} sx={{ width: '100%', justifyContent: 'space-between' }}>
          <Label>Heights and depths</Label>
          <ExpandIcon sx={{ fontSize: 18, color: 'text.secondary', transform: more ? 'rotate(180deg)' : 'none', transition: 'transform .2s', mb: 0.8 }} />
        </ButtonBase>
        {!more && (
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
            Bottom {inchesText(cfg.base.height)} · Overhead {inchesText(cfg.wall.height)} · Loft {cfg.loft.height ? inchesText(cfg.loft.height) : 'none'} · Ceiling {inchesText(kitchenCeiling(cfg))}
          </Typography>
        )}
        <Collapse in={more}>
          <Typography sx={{ fontSize: 12, fontWeight: 700, mt: 0.5 }}>Bottom units</Typography>
          {size('base.height', 'Height', cfg.base.height, L.baseHeight.min, L.baseHeight.max, 'With 4" legs, without counter')}
          {size('base.depth', 'Depth', cfg.base.depth, L.baseDepth.min, L.baseDepth.max)}
          <Typography sx={{ fontSize: 12, fontWeight: 700, mt: 1 }}>Overhead units</Typography>
          {size('wall.height', 'Height', cfg.wall.height, L.wallHeight.min, L.wallHeight.max)}
          {size('wall.depth', 'Depth', cfg.wall.depth, L.wallDepth.min, L.wallDepth.max)}
          {size('wall.bottom', 'From floor', cfg.wall.bottom, L.wallBottom.min, L.wallBottom.max, `1' 6" to 2' above the counter`)}
          <Typography sx={{ fontSize: 12, fontWeight: 700, mt: 1 }}>Loft</Typography>
          {size('loft.height', 'Loft height', cfg.loft.height, L.loftHeight.min, L.loftHeight.max, '0 means no loft')}
          {size('loft.depth', 'Loft depth', cfg.loft.depth, L.loftDepth.min, L.loftDepth.max)}
          <Button fullWidth size="small" variant="outlined" color="inherit" onClick={() => dispatch(kitchenActions.loftToCeiling())} sx={{ borderColor: 'divider', mt: 1 }}>
            Fit loft up to the ceiling
          </Button>
        </Collapse>
      </Block>
    </>
  );
}

function RoomSizeBlock() {
  const dispatch = useAppDispatch();
  const cfg = useAppSelector((s) => s.kitchen.config);
  const room = cfg.room;
  const len = room?.length ?? cfg.walls[0] ?? 120;
  const wid = room?.width ?? 120;
  return (
    <Block>
      <Label action={room ? <Button size="small" color="inherit" onClick={() => dispatch(kitchenActions.setRoom(null))} sx={{ fontSize: 11, minWidth: 0 }}>Clear</Button> : undefined}>Room size</Label>
      <PropRow label="Length" hint="Along wall A">
        <FeetField ariaLabel="Room length" value={len} min={48} max={480} onCommit={(v) => dispatch(kitchenActions.setRoom({ length: v, width: wid }))} />
      </PropRow>
      <PropRow label="Width" hint="From wall A to the front">
        <FeetField ariaLabel="Room width" value={wid} min={48} max={480} onCommit={(v) => dispatch(kitchenActions.setRoom({ length: len, width: v }))} />
      </PropRow>
      <Typography sx={{ fontSize: 11, color: room ? 'text.secondary' : '#8a6d3b', mt: 0.5 }}>
        {room ? `The room is drawn ${inchesText(room.length)} x ${inchesText(room.width)}. The walls were filled to it; change a wall length below if the units stop short.` : 'Not set yet: enter the room size, or use the sizes above, so the room is drawn to size.'}
      </Typography>
      {!room && (
        <Button fullWidth size="small" variant="outlined" color="inherit" onClick={() => dispatch(kitchenActions.setRoom({ length: len, width: wid }))} sx={{ borderColor: 'divider', mt: 1 }} data-testid="room-set">
          Use {inchesText(len)} x {inchesText(wid)}
        </Button>
      )}
    </Block>
  );
}

const MARK_KINDS: WallMarkKind[] = ['door', 'window', 'switch', 'gas', 'water'];

function MarksBlock() {
  const dispatch = useAppDispatch();
  const cfg = useAppSelector((s) => s.kitchen.config);
  const marks = cfg.marks ?? [];
  const sides: { value: RoomSide; label: string }[] = cfg.shape === 'parallel' ? [{ value: 'back', label: 'Back' }] : [{ value: 'back', label: 'Back' }, { value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }];
  return (
    <Block>
      <Label>On the walls</Label>
      <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mb: 1 }}>Mark the door, window, switchboards, gas and water points. Check then finds boxes that cover them.</Typography>
      <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.6} sx={{ mb: marks.length ? 1.2 : 0 }}>
        {MARK_KINDS.map((k) => (
          <Button key={k} size="small" variant="outlined" color="inherit" startIcon={<AddIcon sx={{ fontSize: 16 }} />} onClick={() => dispatch(kitchenActions.addMark({ kind: k, side: k === 'door' ? (cfg.shape === 'parallel' ? 'back' : isMirrored(cfg) ? 'left' : 'right') : 'back' }))} sx={{ borderColor: 'divider', fontSize: 12 }} data-testid={`add-mark-${k}`}>
            {MARK_DEFAULTS[k].label}
          </Button>
        ))}
      </Stack>
      <Stack spacing={1}>
        {marks.map((m) => (
          <Box key={m.id} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1, bgcolor: '#fff' }} data-testid="mark-row">
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.5 }}>
              <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{MARK_DEFAULTS[m.kind].label}</Typography>
              <Tooltip title="Remove"><Button size="small" color="inherit" onClick={() => dispatch(kitchenActions.removeMark(m.id))} sx={{ minWidth: 0, px: 0.6 }}><CloseIcon sx={{ fontSize: 16 }} /></Button></Tooltip>
            </Stack>
            <Segmented value={m.side} options={sides} onChange={(v) => dispatch(kitchenActions.updateMark({ id: m.id, patch: { side: v } }))} />
            <PropRow label="From the corner" hint={m.side === 'back' ? 'From the left corner' : 'From the back corner'}>
              <FeetField ariaLabel={`${MARK_DEFAULTS[m.kind].label} from the corner`} value={m.from} min={0} max={480} onCommit={(v) => dispatch(kitchenActions.updateMark({ id: m.id, patch: { from: v } }))} />
            </PropRow>
            <PropRow label="Width">
              <FeetField ariaLabel={`${MARK_DEFAULTS[m.kind].label} width`} value={m.width} min={2} max={144} onCommit={(v) => dispatch(kitchenActions.updateMark({ id: m.id, patch: { width: v } }))} />
            </PropRow>
            {m.kind !== 'door' && (
              <PropRow label="From the floor">
                <FeetField ariaLabel={`${MARK_DEFAULTS[m.kind].label} from the floor`} value={m.bottom} min={0} max={110} onCommit={(v) => dispatch(kitchenActions.updateMark({ id: m.id, patch: { bottom: v } }))} />
              </PropRow>
            )}
            {(m.kind === 'door' || m.kind === 'window') && (
              <PropRow label="Height">
                <FeetField ariaLabel={`${MARK_DEFAULTS[m.kind].label} height`} value={m.height} min={12} max={110} onCommit={(v) => dispatch(kitchenActions.updateMark({ id: m.id, patch: { height: v } }))} />
              </PropRow>
            )}
          </Box>
        ))}
      </Stack>
    </Block>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Units                                                            */
/* ------------------------------------------------------------------ */

const QUICK_WIDTHS = [9, 12, 15, 18, 24, 30, 36];

function UnitsStep() {
  const dispatch = useAppDispatch();
  const k = useAppSelector((s) => s.kitchen);
  const cfg = k.config;
  const n = wallCount(cfg.shape);
  const wall = Math.min(k.activeWall, n - 1);
  const tier = k.activeTier;
  const info = runInfo(cfg, wall, tier);
  const runOffsets = placeRun(cfg, wall, tier).offsets;
  // Exact space left on this run (inches); negative when the boxes are too long.
  const spaceLeft = info.length - info.used;
  const unit = useDimUnit();
  const notify = useNotify();
  const layout = useMemo(() => computeKitchenLayout(cfg), [cfg]);
  const boxes = cfg.cabinets.filter((c) => c.wall === wall && c.tier === tier);
  const [width, setWidth] = useState<number | null>(null);
  const [custom, setCustom] = useState('');
  const modules = modulesFor(cfg.kind).filter((m) => m.tier === tier);

  const pickCustom = (t: string) => {
    setCustom(t);
    const v = parseFeetInches(t);
    setWidth(v && v >= KITCHEN_LIMITS.boxWidth.min && v <= KITCHEN_LIMITS.boxWidth.max ? Math.round(v * 2) / 2 : null);
  };

  return (
    <>
      <SectionsBlock />
      <Block>
        <Label>Wall</Label>
        <PlanPicker shape={cfg.shape} walls={cfg.walls} mirrored={isMirrored(cfg)} active={wall} onPick={(w) => dispatch(kitchenActions.setActive({ wall: w }))} />
        <Box sx={{ mt: 1.2 }}>
          <Segmented value={tier} options={(['base', 'wall', 'loft'] as KitchenTier[]).map((t) => ({ value: t, label: tierNames(cfg.kind)[t] }))} onChange={(t) => dispatch(kitchenActions.setActive({ tier: t }))} />
        </Box>
      </Block>

      <Block>
        <Label
          action={
            boxes.length > 0 ? (
              <Button size="small" color="inherit" onClick={() => dispatch(kitchenActions.clearRun({ wall, tier }))} sx={{ fontSize: 11, color: 'text.secondary', minWidth: 0, py: 0 }}>
                Clear
              </Button>
            ) : undefined
          }
        >
          {`${WALL_NAMES[wall]} · ${tierNames(cfg.kind)[tier]}`}
        </Label>
        <ElevationStrip reversed={wall === 0 && isMirrored(cfg)} boxes={boxes} offsets={runOffsets} usedLength={info.used} start={info.start} length={info.length} selectedId={k.selectedId} onSelect={(id) => dispatch(kitchenActions.selectBox(id))} onMove={(id, index) => dispatch(kitchenActions.moveBoxTo({ id, wall, index }))} />
        <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: 0.5 }}>Drag a box here to move it, or select it and drag it in 3D (also onto another wall).</Typography>
        <Stack direction="row" spacing={0.8} sx={{ mt: 1 }}>
          {info.remaining > 0 && (
            <Button size="small" variant="outlined" color="inherit" startIcon={<FillIcon />} onClick={() => dispatch(kitchenActions.fillRemaining({ wall, tier }))} sx={{ borderColor: 'divider', flex: 1, fontSize: 12 }}>
              Fill the gap
            </Button>
          )}
          {tier !== 'base' && (
            <Tooltip title={tier === 'wall' ? 'Same widths as the bottom units of this wall' : 'Same widths as the overhead units of this wall'}>
              <Button size="small" variant="outlined" color="inherit" startIcon={<CopyIcon />} onClick={() => dispatch(tier === 'wall' ? kitchenActions.copyBaseToOverhead(wall) : kitchenActions.copyOverheadToLoft(wall))} sx={{ borderColor: 'divider', flex: 1, fontSize: 12 }}>
                {tier === 'wall' ? 'Match bottom' : 'Match overhead'}
              </Button>
            </Tooltip>
          )}
        </Stack>
      </Block>

      <Block>
        <Label>Add a unit</Label>
        <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 1 }}>Pick a width, then tap a unit. It goes next to the last one.</Typography>
        <Box data-testid="space-left" sx={{ mb: 1.2, px: 1.2, py: 0.8, borderRadius: 1.5, bgcolor: spaceLeft > 0.25 ? '#eef5ec' : spaceLeft < -0.25 ? '#fdecea' : '#f3f1ec', color: spaceLeft > 0.25 ? '#2f6b3a' : spaceLeft < -0.25 ? 'error.main' : 'text.secondary', fontSize: 12.5, fontWeight: 600 }}>
          {spaceLeft > 0.25
            ? `Space left on ${WALL_NAMES[wall]} ${tierNames(cfg.kind)[tier].toLowerCase()}: ${lengthLabel(spaceLeft, unit)}`
            : spaceLeft < -0.25
              ? `${WALL_NAMES[wall]} ${tierNames(cfg.kind)[tier].toLowerCase()} is ${lengthLabel(-spaceLeft, unit)} too long. Make a box smaller.`
              : `${WALL_NAMES[wall]} ${tierNames(cfg.kind)[tier].toLowerCase()} is full. Make a box smaller to add another.`}
        </Box>
        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mb: 1.2 }}>
          <Chip size="small" label="Standard" onClick={() => { setWidth(null); setCustom(''); }} color={width === null ? 'primary' : 'default'} variant={width === null ? 'filled' : 'outlined'} />
          {spaceLeft >= KITCHEN_LIMITS.boxWidth.min && spaceLeft <= KITCHEN_LIMITS.boxWidth.max && (
            <Chip size="small" data-testid="fit-space" label={`Fit ${lengthText(spaceLeft, unit)}`} onClick={() => { setWidth(Math.round(spaceLeft * 1000) / 1000); setCustom(''); }} color={width !== null && Math.abs(width - spaceLeft) < 0.01 && !custom ? 'success' : 'default'} variant={width !== null && Math.abs(width - spaceLeft) < 0.01 && !custom ? 'filled' : 'outlined'} />
          )}
          {QUICK_WIDTHS.map((w) => (
            <Chip key={w} size="small" label={inchesText(w)} onClick={() => { setWidth(w); setCustom(''); }} color={width === w && !custom ? 'primary' : 'default'} variant={width === w && !custom ? 'filled' : 'outlined'} />
          ))}
          <Box
            component="input"
            value={custom}
            placeholder="Other"
            aria-label="Other width"
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => pickCustom(e.target.value)}
            sx={{ width: 64, height: 24, px: 1, borderRadius: 99, border: 1, borderColor: custom && !width ? 'error.main' : custom ? ACCENT : 'divider', fontSize: 12, outline: 'none', fontFamily: 'inherit' }}
          />
        </Stack>
        <TileGrid cols={3}>
          {modules.map((m) => {
            const w = width ?? m.width;
            const fits = w <= spaceLeft + 0.01;
            return (
              <Tile
                key={m.id}
                icon={<ModuleGlyph icon={m.icon} />}
                label={m.label}
                sub={fits ? lengthText(w, unit) : `${lengthText(w, unit)} · too wide`}
                warn={!fits}
                title={fits ? m.hint : `Only ${lengthLabel(Math.max(0, spaceLeft), unit)} left`}
                onClick={() => {
                  if (!fits) {
                    notify(
                      spaceLeft >= KITCHEN_LIMITS.boxWidth.min
                        ? `${m.label} (${lengthLabel(w, unit)}) does not fit: only ${lengthLabel(spaceLeft, unit)} is left on ${WALL_NAMES[wall]}. Pick a width of ${lengthLabel(spaceLeft, unit)} or less, or make another box smaller.`
                        : `${WALL_NAMES[wall]} has no space left for ${m.label} (${lengthLabel(w, unit)}). Make another box smaller first.`,
                      'warning',
                    );
                    return;
                  }
                  dispatch(kitchenActions.addModule({ wall, tier, width: w, type: m.type, gapUse: m.gapUse, accessory: m.accessory, doorOnly: m.doorOnly }));
                }}
              />
            );
          })}
        </TileGrid>
      </Block>

      {(cfg.kind ?? 'kitchen') === 'kitchen' && <BacksideBlock />}

      {layout.warnings.length > 0 && (
        <Block sx={{ borderBottom: 0 }}>
          <Stack spacing={0.8}>
            {layout.warnings.slice(0, 5).map((w) => (
              <Alert key={w} severity="warning" sx={{ py: 0, '& .MuiAlert-message': { fontSize: 12 } }}>{w}</Alert>
            ))}
          </Stack>
        </Block>
      )}
    </>
  );
}

/** Base, overhead (middle) and loft: each can be taken away or added back on its own. */
function SectionsBlock() {
  const dispatch = useAppDispatch();
  const cfg = useAppSelector((s) => s.kitchen.config);
  const names = tierNames(cfg.kind);
  const on = (t: KitchenTier) => cfg.cabinets.some((c) => c.tier === t) && (t !== 'loft' || cfg.loft.height > 0);
  return (
    <Block>
      <Label>Sections</Label>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 0.6 }}>Keep any mix: only base, base and overhead, all three, or none of one.</Typography>
      {(['base', 'wall', 'loft'] as KitchenTier[]).map((t) => (
        <Stack key={t} direction="row" alignItems="center" justifyContent="space-between" sx={{ py: 0.2 }}>
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{t === 'wall' ? `Middle (${names.wall.toLowerCase()})` : names[t]}</Typography>
            <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
              {on(t) ? `${cfg.cabinets.filter((c) => c.tier === t).length} boxes` : 'Not in this design'}
            </Typography>
          </Box>
          <Switch size="small" checked={on(t)} onChange={(e) => dispatch(kitchenActions.setSection({ tier: t, on: e.target.checked }))} inputProps={{ 'aria-label': `${names[t]} section` }} data-testid={`section-${t}`} />
        </Stack>
      ))}
    </Block>
  );
}

/** Pantry, utility, broom, full-height and wardrobe-style units on the wall behind the cook. */
function BacksideBlock() {
  const dispatch = useAppDispatch();
  const cfg = useAppSelector((s) => s.kitchen.config);
  const bs = cfg.backside;
  const [open, setOpen] = useState(!!bs);
  const total = bs?.units.reduce((a, u) => a + u.width, 0) ?? 0;
  return (
    <Block>
      <Label action={<Switch size="small" checked={open || !!bs} onChange={(e) => setOpen(e.target.checked)} disabled={!!bs} inputProps={{ 'aria-label': 'Backside storage' }} data-testid="backside-toggle" />}>Backside storage</Label>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Tall units on the wall behind you while cooking. Optional.</Typography>
      <Collapse in={open || !!bs}>
        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
          {BACKSIDE_USES.map((u) => (
            <Chip key={u.id} size="small" variant="outlined" label={`+ ${u.label}`} onClick={() => dispatch(kitchenActions.addBacksideUnit({ use: u.id, width: u.width, height: u.height, depth: u.depth }))} data-testid={`backside-add-${u.id}`} />
          ))}
        </Stack>
        {bs && (
          <>
            <Stack spacing={0.8} sx={{ mt: 1.2 }}>
              {bs.units.map((u, i) => (
                <Box key={u.id} sx={{ p: 1, borderRadius: 2, border: 1, borderColor: 'divider' }} data-testid="backside-unit">
                  <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>{i + 1}. {backsideLabel(u.use)}</Typography>
                    <Stack direction="row" spacing={0.2}>
                      <Button size="small" color="inherit" disabled={i === 0} onClick={() => dispatch(kitchenActions.moveBacksideUnit({ id: u.id, dir: -1 }))} sx={{ minWidth: 0, px: 0.6, fontSize: 11 }}>Left</Button>
                      <Button size="small" color="inherit" disabled={i === bs.units.length - 1} onClick={() => dispatch(kitchenActions.moveBacksideUnit({ id: u.id, dir: 1 }))} sx={{ minWidth: 0, px: 0.6, fontSize: 11 }}>Right</Button>
                      <Tooltip title="Remove"><Button size="small" color="inherit" onClick={() => dispatch(kitchenActions.removeBacksideUnit(u.id))} sx={{ minWidth: 0, px: 0.6 }}><CloseIcon sx={{ fontSize: 16 }} /></Button></Tooltip>
                    </Stack>
                  </Stack>
                  <Stack direction="row" spacing={0.6} sx={{ mt: 0.6 }}>
                    <PropRow label="W"><FeetField value={u.width} min={12} max={96} width={64} ariaLabel="Backside unit width" onCommit={(v) => dispatch(kitchenActions.updateBacksideUnit({ id: u.id, patch: { width: v } }))} /></PropRow>
                    <PropRow label="H"><FeetField value={u.height} min={24} max={120} width={64} ariaLabel="Backside unit height" onCommit={(v) => dispatch(kitchenActions.updateBacksideUnit({ id: u.id, patch: { height: v } }))} /></PropRow>
                    <PropRow label="D"><FeetField value={u.depth} min={12} max={30} width={64} ariaLabel="Backside unit depth" onCommit={(v) => dispatch(kitchenActions.updateBacksideUnit({ id: u.id, patch: { depth: v } }))} /></PropRow>
                  </Stack>
                </Box>
              ))}
            </Stack>
            <Stack spacing={0.6} sx={{ mt: 1.2 }}>
              <PropRow label="Walking space"><FeetField value={bs.gap} min={18} max={120} ariaLabel="Walking space to the backside storage" onCommit={(v) => dispatch(kitchenActions.setBackside({ gap: v }))} /></PropRow>
              <PropRow label="Starts from left"><FeetField value={bs.start} min={0} max={600} ariaLabel="Backside storage start" onCommit={(v) => dispatch(kitchenActions.setBackside({ start: v }))} /></PropRow>
              <PropRow label="Doors face">
                <Segmented value={bs.facing} options={[{ value: 'kitchen', label: 'Kitchen' }, { value: 'away', label: 'Away' }]} onChange={(v) => dispatch(kitchenActions.setBackside({ facing: v as 'kitchen' | 'away' }))} />
              </PropRow>
            </Stack>
            <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: 0.8 }}>{bs.units.length} unit{bs.units.length > 1 ? 's' : ''}, {inchesText(total)} in all, on the wall facing wall A.</Typography>
          </>
        )}
      </Collapse>
    </Block>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Finishes                                                         */
/* ------------------------------------------------------------------ */

type Slot = 'all' | 'base' | 'wall' | 'loft' | 'internal';
const FAMILIES: (MaterialCategory | 'all')[] = ['pastel', 'glossy', 'digital', 'wooden', 'matte', 'acrylic', 'textured', 'premium', 'all'];
const FAMILY_SHORT: Partial<Record<MaterialCategory, string>> = { pastel: 'Pastel', glossy: 'Gloss', digital: 'Digital', wooden: 'Wood', matte: 'Matte', acrylic: 'Acrylic', textured: 'Texture', premium: 'Premium' };
const STYLES: { id: ShutterStyle; label: string }[] = [
  { id: 'flat', label: 'Flat' },
  { id: 'grooved', label: 'Grooved' },
  { id: 'framed', label: 'Framed' },
  { id: 'glass', label: 'Glass' },
];
const HANDLES: { id: HandleType; label: string }[] = [
  { id: 'gola', label: 'Gola' },
  { id: 'profile', label: 'Profile' },
  { id: 'concealed', label: 'Concealed' },
  { id: 'bar', label: 'Bar' },
  { id: 'knob', label: 'Knob' },
  { id: 'none', label: 'Push' },
];

function FinishesStep() {
  const dispatch = useAppDispatch();
  const cfg = useAppSelector((s) => s.kitchen.config);
  const materials = useAppSelector((s) => s.materials.items);
  const [slot, setSlot] = useState<Slot>('all');
  const [family, setFamily] = useState<MaterialCategory | 'all'>('pastel');
  const usable = materials.filter((m) => !HANDLE_FINISH_IDS.includes(m.id) && m.available);
  const families = FAMILIES.filter((f) => f === 'all' || usable.some((m) => m.category === f));
  const shown = slot === 'internal' ? usable.filter((m) => m.category === 'internal') : usable.filter((m) => m.category !== 'internal' && (family === 'all' || m.category === family));
  const current = slot === 'internal' ? cfg.internalMaterialId : slot === 'wall' ? cfg.wallMaterialId : slot === 'loft' ? cfg.loftMaterialId : cfg.baseMaterialId;
  const name = (id: string) => materials.find((m) => m.id === id)?.name ?? '';
  const finishes = materials.filter((m) => HANDLE_FINISH_IDS.includes(m.id));

  return (
    <>
      <Block>
        <Label>Laminate colour</Label>
        <Segmented
          value={slot}
          options={[
            { value: 'all', label: 'All' },
            { value: 'base', label: 'Bottom' },
            { value: 'wall', label: 'Top' },
            { value: 'loft', label: 'Loft' },
            { value: 'internal', label: 'Inside' },
          ]}
          onChange={setSlot}
        />
        {slot !== 'internal' && (
          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 1.2 }}>
            {families.map((f) => (
              <Chip key={f} size="small" label={f === 'all' ? 'All' : FAMILY_SHORT[f] ?? CATEGORY_LABELS[f]} variant={family === f ? 'filled' : 'outlined'} color={family === f ? 'primary' : 'default'} onClick={() => setFamily(f)} />
            ))}
          </Stack>
        )}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 0.8, mt: 1.2 }}>
          {shown.map((m) => (
            <MaterialSwatch key={m.id} material={m} size={44} showLabel={false} selected={m.id === current} onClick={() => dispatch(kitchenActions.setMaterial({ slot, id: m.id }))} />
          ))}
        </Box>
        <Box sx={{ mt: 1.2, p: 1, borderRadius: 1.5, bgcolor: '#f7f4ef', fontSize: 12 }}>
          <b>Bottom:</b> {name(cfg.baseMaterialId)} · <b>Top:</b> {name(cfg.wallMaterialId)} · <b>Loft:</b> {name(cfg.loftMaterialId)}
        </Box>
      </Block>

      <Block>
        <Label>Door style</Label>
        <TileGrid cols={4}>
          {STYLES.map((s) => (
            <Tile key={s.id} dense icon={<DoorStyleGlyph style={s.id} />} label={s.label} selected={cfg.shutterStyle === s.id} onClick={() => dispatch(kitchenActions.setShutterStyle(s.id))} />
          ))}
        </TileGrid>
      </Block>

      <Block>
        <Label>Handles</Label>
        <TileGrid cols={3}>
          {HANDLES.map((h) => (
            <Tile key={h.id} dense icon={<HandleGlyph handle={h.id} size={26} />} label={h.label} selected={cfg.handleType === h.id} onClick={() => dispatch(kitchenActions.setHandleType(h.id))} />
          ))}
        </TileGrid>
        {cfg.handleType !== 'gola' && <HandleSizeChips type={cfg.handleType} value={cfg.handleLength} onChange={(mm) => dispatch(kitchenActions.setHandleLength(mm))} doorMm={720} />}
        {cfg.handleType === 'gola' && (
          <Box sx={{ mt: 1.4, p: 1.2, borderRadius: 2, bgcolor: '#f7f4ef' }}>
            <Typography sx={{ fontSize: 12, mb: 0.8 }}>Gola runs along the top of the bottom doors and drawers. Loft doors:</Typography>
            <Segmented
              value={cfg.loftHandle ?? 'knob'}
              options={[
                { value: 'knob', label: 'Knob' },
                { value: 'none', label: 'Plain (push open)' },
              ]}
              onChange={(v) => dispatch(kitchenActions.setLoftHandle(v))}
            />
          </Box>
        )}
        {cfg.handleType !== 'none' && (
          <>
            <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 1.4 }}>Handle finish</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 0.8, mt: 0.6 }}>
              {finishes.map((m) => (
                <MaterialSwatch key={m.id} material={m} size={40} showLabel={false} selected={m.id === cfg.handleFinishId} onClick={() => dispatch(kitchenActions.setMaterial({ slot: 'handle', id: m.id }))} />
              ))}
            </Box>
          </>
        )}
      </Block>

      {(KIND_INFO[cfg.kind ?? 'kitchen'] ?? KIND_INFO.kitchen).counter && (
      <Block sx={{ borderBottom: 0 }}>
        <Label>Counter top</Label>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 0.8 }}>
          {COUNTERTOPS.map((c) => (
            <Tooltip key={c.id} title={c.name}>
              <Box
                component="button"
                onClick={() => dispatch(kitchenActions.setCountertop({ id: c.id }))}
                aria-label={c.name}
                sx={{ all: 'unset', cursor: 'pointer', aspectRatio: '1', borderRadius: 1.5, border: 2.5, borderColor: c.id === cfg.countertopId ? ACCENT : 'transparent', boxShadow: '0 0 0 1px rgba(0,0,0,.1) inset', background: `radial-gradient(circle at 30% 30%, ${c.accent} 0 6%, transparent 7%), radial-gradient(circle at 70% 60%, ${c.accent} 0 4%, transparent 5%), ${c.color}` }}
              />
            </Tooltip>
          ))}
        </Box>
        <Typography sx={{ fontSize: 12, mt: 0.8, fontWeight: 600 }}>{COUNTERTOPS.find((c) => c.id === cfg.countertopId)?.name}</Typography>
        <PropRow label="Add counter top to the quote" hint="Turn off when the customer buys it separately">
          <Switch size="small" checked={cfg.includeCountertop} onChange={(e) => dispatch(kitchenActions.setCountertop({ include: e.target.checked }))} />
        </PropRow>
      </Block>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Accessories                                                      */
/* ------------------------------------------------------------------ */

const ACC_ICON: Record<KitchenAccessoryId, ModuleIcon> = {
  'dish-rack': 'dishrack',
  'bottle-pullout': 'bottle',
  'waste-bin': 'bin',
  pantry: 'pantry',
  'magic-corner': 'corner',
  'corner-carousel': 'corner',
  'blind-corner': 'corner',
  'rolling-shutter': 'rolling',
  'profile-door': 'glass',
  'lift-up': 'liftup',
};
/** For accessories that need their own box, the module that brings a box with it. */
const ACC_MODULE: Partial<Record<KitchenAccessoryId, string>> = {
  'bottle-pullout': 'b-bottle',
  'waste-bin': 'b-bin',
  pantry: 'b-pantry',
  'profile-door': 'w-glass',
  'lift-up': 'w-lift',
  'rolling-shutter': 'w-rolling',
};

function AccessoriesStep() {
  const dispatch = useAppDispatch();
  const k = useAppSelector((s) => s.kitchen);
  const cfg = k.config;
  const sel = k.selectedId ? cfg.cabinets.find((c) => c.id === k.selectedId) : undefined;
  const n = wallCount(cfg.shape);
  const wall = Math.min(k.activeWall, n - 1);

  return (
    <>
      <Block>
        <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
          {sel ? (
            <>Adding to the selected unit: <b style={{ color: INK }}>{boxName(sel)} {inchesText(sel.width)}</b>, {WALL_NAMES[sel.wall]}. Or add a new unit with it.</>
          ) : (
            <>Each accessory comes with a unit sized for it. Select a unit in 3D first to fit it there instead.</>
          )}
        </Typography>
        <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: 0.6 }}>Prices show in the full quote, under Accessories.</Typography>
      </Block>
      {ACCESSORY_SPECS.map((a) => {
        const where = cfg.cabinets.filter((c) => c.accessories.includes(a.id));
        const onSel = sel?.accessories.includes(a.id);
        const blocker = sel && !onSel ? accessoryBlocker(a.id, sel) : null;
        const fitsSel = !!sel && !onSel && !blocker;
        const mod = ACC_MODULE[a.id] ? KITCHEN_MODULES.find((m) => m.id === ACC_MODULE[a.id]) : undefined;
        return (
          <Block key={a.id}>
            <Stack direction="row" spacing={1.2} alignItems="flex-start">
              <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: '#f7f4ef', display: 'grid', placeItems: 'center', color: '#6f6a62', flexShrink: 0 }}>
                <ModuleGlyph icon={ACC_ICON[a.id]} size={32} />
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>{a.name}</Typography>
                <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{a.hint}</Typography>
                {where.length > 0 && (
                  <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.7 }}>
                    {where.map((c) => (
                      <Chip
                        key={c.id}
                        size="small"
                        label={`${WALL_NAMES[c.wall].replace('Wall ', '')} · ${inchesText(c.width)}`}
                        onClick={() => dispatch(kitchenActions.selectBox(c.id))}
                        onDelete={() => dispatch(kitchenActions.toggleAccessory({ id: c.id, acc: a.id }))}
                        deleteIcon={<CloseIcon />}
                        sx={{ bgcolor: '#eef3ea', fontWeight: 600 }}
                      />
                    ))}
                  </Stack>
                )}
                <Stack direction="row" spacing={0.8} sx={{ mt: 0.8 }}>
                  {fitsSel && (
                    <Button size="small" variant="contained" onClick={() => dispatch(kitchenActions.toggleAccessory({ id: sel!.id, acc: a.id }))} sx={{ fontSize: 12, py: 0.2 }}>
                      Add to selected
                    </Button>
                  )}
                  {mod && (
                    <Button size="small" variant={fitsSel ? 'text' : 'outlined'} color="inherit" onClick={() => dispatch(kitchenActions.addModule({ wall, tier: mod.tier, width: mod.width, type: mod.type, accessory: mod.accessory }))} sx={{ fontSize: 12, py: 0.2, borderColor: 'divider' }}>
                      {`New ${inchesText(mod.width)} unit on ${WALL_NAMES[wall]}`}
                    </Button>
                  )}
                  {!fitsSel && !mod && <Typography sx={{ fontSize: 11.5, color: 'text.secondary', alignSelf: 'center' }}>{sel ? blocker ?? 'Already on this unit' : 'Select a corner unit to add it'}</Typography>}
                </Stack>
              </Box>
            </Stack>
          </Block>
        );
      })}
      <Block sx={{ borderBottom: 0 }}>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Drawer trays (cutlery, plate, thali) are set per drawer: select a drawer unit and choose what goes inside.</Typography>
      </Block>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 5. Lights                                                           */
/* ------------------------------------------------------------------ */

function LightsStep() {
  const dispatch = useAppDispatch();
  const cfg = useAppSelector((s) => s.kitchen.config);
  const rules = useAppSelector((s) => s.pricing.rules);
  const rates = useMemo(() => withKitchenDefaults(rules.kitchen).lights, [rules.kitchen]);
  const strips = useMemo(() => kitchenStripLengths(cfg, computeKitchenLayout(cfg)), [cfg]);
  return (
    <LightsPanel
      lights={cfg.lights ?? []}
      rates={rates}
      strips={strips}
      suggestLabel={`Add suggested lights for this ${KIND_INFO[cfg.kind ?? 'kitchen'].short.toLowerCase()}`}
      onAdd={(kind) => dispatch(kitchenActions.addLight(kind))}
      onUpdate={(id, patch) => dispatch(kitchenActions.updateLight({ id, patch }))}
      onRemove={(id) => dispatch(kitchenActions.removeLight(id))}
      onRemoveKind={(kind) => dispatch(kitchenActions.removeLightKind(kind))}
      onSuggest={() => dispatch(kitchenActions.addSuggestedLights())}
      onLightAllWalls={() => dispatch(kitchenActions.lightAllWalls())}
    />
  );
}
