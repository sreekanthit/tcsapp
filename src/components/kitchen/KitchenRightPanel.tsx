/**
 * RIGHT PANEL of the kitchen designer.
 *   A unit is selected: its inspector (type, size, shelves, drawers and what
 *   goes inside them, accessories that fit, colour). No prices here.
 *   Nothing selected: a short summary of the kitchen with the estimated amount
 *   and a button for the full price breakdown.
 */
import { useMemo, useState } from 'react';
import { Alert, Box, Button, ButtonBase, Chip, Dialog, DialogContent, DialogTitle, IconButton, MenuItem, Select, Stack, Switch, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import CopyIcon from '@mui/icons-material/ContentCopyRounded';
import LeftIcon from '@mui/icons-material/ChevronLeftRounded';
import RightIcon from '@mui/icons-material/ChevronRightRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import CheckIcon from '@mui/icons-material/CheckRounded';
import ReceiptIcon from '@mui/icons-material/ReceiptLongOutlined';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { kitchenActions } from '../../features/kitchen/kitchenSlice';
import { ACCESSORY_SPECS, accessoryBlocker, accessorySize, basketWidthFor, DRAWER_KIND_LABELS, GAP_BY_TIER, GAP_LABELS, INSERTS, KIND_INFO, KITCHEN_LIMITS, TYPE_LABELS, TYPES_BY_TIER, WALL_NAMES } from '../../features/kitchen/models';
import { computeKitchenLayout, runInfo } from '../../features/kitchen/layout';
import { boxName, iconForBox, type ModuleIcon } from '../../features/kitchen/modules';
import { useKitchenPrice } from '../../hooks/useKitchen';
import { HANDLE_FINISH_IDS } from '../../features/materials/catalogue';
import { formatINR, inchesText } from '../../utils/format';
import { fromMm, lengthLabel, lengthText, useDimUnit } from '../../features/kitchen/units';
import { PriceSummary } from '../pricing/PriceSummary';
import { ModuleGlyph } from './KitchenIcons';
import { ACCENT, Block, FeetField, INK, Label, PropRow, Segmented, Stepper, Tile, TileGrid } from './KitchenUi';
import type { CabinetType, DrawerInsert, DrawerKind, GapUse, KitchenCabinet } from '../../types';
import { useShowDesignPrices } from '../../features/app/designPrices';

export function KitchenRightPanel() {
  const k = useAppSelector((s) => s.kitchen);
  const box = k.selectedId ? k.config.cabinets.find((c) => c.id === k.selectedId) : undefined;
  return <Box className="scroll-panel" sx={{ height: '100%' }}>{box ? <Inspector key={box.id} box={box} /> : <Summary />}</Box>;
}

/* ------------------------------------------------------------------ */
/* Inspector                                                           */
/* ------------------------------------------------------------------ */

const TYPE_ICON: Record<CabinetType, ModuleIcon> = { shutter: 'door', drawers: 'drawers', open: 'open', sink: 'sink', hob: 'hob', corner: 'corner', tall: 'tall', gap: 'space' };
const TYPE_SHORT: Record<CabinetType, string> = { shutter: 'Door', drawers: 'Drawers', open: 'Open', sink: 'Sink', hob: 'Hob', corner: 'Corner', tall: 'Tall', gap: 'Space' };
const TIER_SHORT = { base: 'Bottom', wall: 'Overhead', loft: 'Loft' } as const;

function Inspector({ box }: { box: KitchenCabinet }) {
  const dispatch = useAppDispatch();
  const cfg = useAppSelector((s) => s.kitchen.config);
  const materials = useAppSelector((s) => s.materials.items);
  const placed = useMemo(() => computeKitchenLayout(cfg).boxes.find((b) => b.cab.id === box.id), [cfg, box.id]);
  const unit = useDimUnit();
  const run = cfg.cabinets.filter((c) => c.wall === box.wall && c.tier === box.tier);
  const idx = run.findIndex((c) => c.id === box.id);
  const id = box.id;
  const isGap = box.type === 'gap';
  const panelOnly = !!box.doorOnly && box.type === 'shutter';
  const canDrawers = box.tier === 'base' && !isGap && !panelOnly && box.type !== 'tall' && box.type !== 'corner' && box.type !== 'sink';
  const hasInner = box.accessories.some((a) => ACCESSORY_SPECS.find((s) => s.id === a)?.group === 'inner');
  const canShelves = !isGap && !panelOnly && box.type !== 'drawers' && !hasInner && !box.drawers.length;
  const basket = basketWidthFor(box.width);
  const drawerTotal = box.drawers.reduce((a, d) => a + d.height, 0);
  const space = placed?.height ?? 0;
  const laminates = materials.filter((m) => m.category !== 'internal' && !HANDLE_FINISH_IDS.includes(m.id) && m.available);
  const accs = ACCESSORY_SPECS.filter((a) => a.tiers.includes(box.tier) || box.accessories.includes(a.id));

  return (
    <>
      {/* Header */}
      <Box sx={{ px: 2, pt: 1.6, pb: 1.4, borderBottom: 1, borderColor: 'divider', bgcolor: '#faf8f4' }}>
        <Stack direction="row" alignItems="center" spacing={1.2}>
          <Box sx={{ width: 46, height: 46, borderRadius: 2, bgcolor: '#fff', border: 1, borderColor: 'divider', display: 'grid', placeItems: 'center', color: ACCENT }}>
            <ModuleGlyph icon={iconForBox(box)} size={34} />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontSize: 16, fontWeight: 700, color: INK }} noWrap>{boxName(box)} · {lengthLabel(box.width, unit)}</Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{WALL_NAMES[box.wall]} · {TIER_SHORT[box.tier]} · unit {idx + 1} of {run.length}</Typography>
          </Box>
          <Tooltip title="Done">
            <IconButton size="small" onClick={() => dispatch(kitchenActions.selectBox(null))} aria-label="Close unit"><CloseIcon fontSize="small" /></IconButton>
          </Tooltip>
        </Stack>
        <Stack direction="row" spacing={0.5} sx={{ mt: 1.2 }}>
          <Tooltip title="Move left"><span><IconButton size="small" disabled={idx <= 0} onClick={() => dispatch(kitchenActions.moveBox({ id, dir: -1 }))} sx={iconBtn}><LeftIcon fontSize="small" /></IconButton></span></Tooltip>
          <Tooltip title="Move right"><span><IconButton size="small" disabled={idx >= run.length - 1} onClick={() => dispatch(kitchenActions.moveBox({ id, dir: 1 }))} sx={iconBtn}><RightIcon fontSize="small" /></IconButton></span></Tooltip>
          <Box sx={{ flex: 1 }} />
          <Button size="small" variant="outlined" color="inherit" startIcon={<CopyIcon />} onClick={() => dispatch(kitchenActions.duplicateBox(id))} sx={{ borderColor: 'divider', fontSize: 12 }}>Copy</Button>
          <Button size="small" variant="outlined" color="error" startIcon={<DeleteIcon />} onClick={() => dispatch(kitchenActions.removeBox(id))} sx={{ fontSize: 12 }}>Remove</Button>
        </Stack>
      </Box>

      {/* Type */}
      <Block>
        <Label>Unit type</Label>
        <TileGrid cols={4}>
          {TYPES_BY_TIER[box.tier].map((t) => (
            <Tile key={t} dense icon={<ModuleGlyph icon={TYPE_ICON[t]} size={26} />} label={TYPE_SHORT[t]} selected={box.type === t} onClick={() => dispatch(kitchenActions.setBoxType({ id, type: t }))} title={TYPE_LABELS[t]} />
          ))}
        </TileGrid>
        {isGap && (
          <Stack direction="row" spacing={0.5} sx={{ mt: 1.2 }} flexWrap="wrap" useFlexGap>
            {GAP_BY_TIER[box.tier].map((g: GapUse) => (
              <Chip key={g} size="small" label={GAP_LABELS[g]} color={(box.gapUse ?? 'space') === g ? 'primary' : 'default'} variant={(box.gapUse ?? 'space') === g ? 'filled' : 'outlined'} onClick={() => dispatch(kitchenActions.updateBox({ id, patch: { gapUse: g } }))} />
            ))}
          </Stack>
        )}
        {box.type === 'shutter' && (
          <OptionToggle
            on={panelOnly}
            title="Door only (no box)"
            sub="Just the shutter panel, to close a niche or finish a gap"
            onToggle={(v) => dispatch(kitchenActions.updateBox({ id, patch: { doorOnly: v } }))}
          />
        )}
        {isGap && box.gapUse === 'chimney' && (
          <OptionToggle
            on={!!box.doorOnly}
            title="Door over the chimney"
            sub="A shutter on the space above the hood"
            onToggle={(v) => dispatch(kitchenActions.updateBox({ id, patch: { doorOnly: v } }))}
          />
        )}
      </Block>

      {/* Size */}
      <Block>
        <Label>Size</Label>
        <PropRow label="Width">
          <FeetField ariaLabel="Unit width" value={box.width} min={KITCHEN_LIMITS.boxWidth.min} max={KITCHEN_LIMITS.boxWidth.max} onCommit={(v) => dispatch(kitchenActions.setBoxWidth({ id, width: v }))} />
        </PropRow>
        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mb: 0.5 }}>
          {(unit === 'mm' ? [300, 400, 450, 500, 600, 700, 800, 900].map(fromMm) : [9, 12, 15, 18, 24, 30, 36]).map((w) => (
            <Chip key={w} size="small" label={lengthText(w, unit)} onClick={() => dispatch(kitchenActions.setBoxWidth({ id, width: w }))} variant={Math.abs(box.width - w) < 0.01 ? 'filled' : 'outlined'} color={Math.abs(box.width - w) < 0.01 ? 'primary' : 'default'} sx={{ height: 22, fontSize: 11 }} />
          ))}
        </Stack>
        {box.tier !== 'base' && (
          <>
            <PropRow label="Height" hint={box.height ? 'Own height' : 'Same as the plan'}>
              <FeetField ariaLabel="Unit height" value={box.height ?? (box.tier === 'wall' ? cfg.wall.height : cfg.loft.height || 22)} min={6} max={48} onCommit={(v) => dispatch(kitchenActions.updateBox({ id, patch: { height: v } }))} />
            </PropRow>
            <PropRow label="Depth" hint={box.depth ? 'Own depth' : 'Same as the plan'}>
              <FeetField ariaLabel="Unit depth" value={box.depth ?? (box.tier === 'wall' ? cfg.wall.depth : cfg.loft.depth)} min={8} max={26} onCommit={(v) => dispatch(kitchenActions.updateBox({ id, patch: { depth: v } }))} />
            </PropRow>
            {(box.height !== undefined || box.depth !== undefined) && (
              <Button size="small" onClick={() => dispatch(kitchenActions.updateBox({ id, patch: { height: undefined, depth: undefined } }))} sx={{ fontSize: 12, px: 0 }}>
                Back to the plan's size
              </Button>
            )}
          </>
        )}
        {(() => {
          // Space on this run: left over, or how much too long it is (and what this box would need to be).
          const ri = runInfo(cfg, box.wall, box.tier);
          const left = ri.length - ri.used;
          if (left > 0.25) return <Typography sx={{ fontSize: 12, color: '#2f6b3a', mt: 0.5 }} data-testid="box-space-left">Space left on {WALL_NAMES[box.wall]}: {lengthLabel(left, unit)}. This box can grow up to {lengthLabel(Math.min(KITCHEN_LIMITS.boxWidth.max, box.width + left), unit)}.</Typography>;
          if (left < -0.25) {
            const fit = box.width + left;
            return (
              <Alert severity="warning" sx={{ mt: 0.8, py: 0, '& .MuiAlert-message': { fontSize: 12 } }} data-testid="box-too-wide"
                action={fit >= KITCHEN_LIMITS.boxWidth.min ? <Button size="small" color="inherit" onClick={() => dispatch(kitchenActions.setBoxWidth({ id, width: Math.round(fit * 1000) / 1000 }))}>Make it {lengthText(fit, unit)}</Button> : undefined}>
                {WALL_NAMES[box.wall]} is {lengthLabel(-left, unit)} too long. {fit >= KITCHEN_LIMITS.boxWidth.min ? `Reduce this box to ${lengthLabel(fit, unit)}, or make another box smaller.` : 'Make another box smaller or remove one.'}
              </Alert>
            );
          }
          return <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}>This wall is full.</Typography>;
        })()}
      </Block>

      {/* Doors: hinge side and doors in two rows */}
      {placed?.door && !box.accessories.some((a) => a === 'rolling-shutter' || a === 'lift-up' || a === 'bottle-pullout' || a === 'pantry' || a === 'waste-bin') && (
        <Block>
          <Label>Doors</Label>
          {placed.door.count === 1 && (
            <PropRow label="Hinges on">
              <Box data-testid="hinge-side">
                <Segmented value={box.hinge ?? (placed.cornerSide === 'left' ? 'right' : 'left')} options={[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]} onChange={(v) => dispatch(kitchenActions.updateBox({ id, patch: { hinge: v as 'left' | 'right' } }))} />
              </Box>
            </PropRow>
          )}
          {placed.door.count === 2 && <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 0.5 }}>Two doors: hinges on the outer sides.</Typography>}
          {placed.door.h >= 16 && (
            <PropRow label="Rows" hint={box.doorRows === 2 ? 'Upper and lower doors' : 'One row of doors'}>
              <Box data-testid="door-rows">
                <Segmented value={box.doorRows ?? 1} options={[{ value: 1, label: '1' }, { value: 2, label: '2' }]} onChange={(v) => dispatch(kitchenActions.updateBox({ id, patch: { doorRows: v === 2 ? 2 : undefined } }))} />
              </Box>
            </PropRow>
          )}
        </Block>
      )}

      {/* Inside */}
      {(canShelves || canDrawers) && (
        <Block>
          <Label
            action={
              canDrawers ? (
                <Button size="small" startIcon={<AddIcon />} disabled={box.drawers.length >= KITCHEN_LIMITS.drawers.max} onClick={() => dispatch(kitchenActions.addDrawer({ id, height: box.drawers.length ? 10 : 6 }))} sx={{ fontSize: 12, py: 0 }}>
                  Drawer
                </Button>
              ) : undefined
            }
          >
            Inside
          </Label>
          {canShelves && (
            <PropRow label="Shelves">
              <Stepper ariaLabel="shelves" value={box.shelves} max={box.type === 'tall' ? 8 : KITCHEN_LIMITS.shelves.max} onChange={(v) => dispatch(kitchenActions.updateBox({ id, patch: { shelves: v } }))} />
            </PropRow>
          )}
          {box.drawers.length > 0 && (
            <Stack spacing={0.8} sx={{ mt: canShelves ? 1 : 0 }}>
              {box.drawers.map((d, i) => {
                const short = d.height < INSERTS[d.insert].minHeight;
                return (
                  <Box key={d.id} sx={{ p: 1, pl: 1.2, borderRadius: 1.5, border: 1, borderColor: short ? 'warning.light' : 'divider', bgcolor: '#fff' }}>
                    <Stack direction="row" alignItems="center" spacing={0.8}>
                      <Typography sx={{ fontSize: 12, fontWeight: 700, width: 18, color: 'text.secondary' }}>{i + 1}</Typography>
                      <Select size="small" variant="standard" disableUnderline value={d.height} onChange={(e) => dispatch(kitchenActions.updateDrawer({ id, drawerId: d.id, patch: { height: Number(e.target.value) } }))} sx={selSx} aria-label={`Drawer ${i + 1} height`}>
                        {[4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map((h) => <MenuItem key={h} value={h}>{inchesText(h)}</MenuItem>)}
                      </Select>
                      <Select size="small" variant="standard" disableUnderline value={d.insert} onChange={(e) => dispatch(kitchenActions.updateDrawer({ id, drawerId: d.id, patch: { insert: e.target.value as DrawerInsert } }))} sx={{ ...selSx, flex: 1 }} aria-label={`Drawer ${i + 1} inside`}>
                        {(Object.keys(INSERTS) as DrawerInsert[]).map((ins) => <MenuItem key={ins} value={ins}>{INSERTS[ins].label}</MenuItem>)}
                      </Select>
                      <IconButton size="small" onClick={() => dispatch(kitchenActions.removeDrawer({ id, drawerId: d.id }))} aria-label={`Remove drawer ${i + 1}`}><CloseIcon sx={{ fontSize: 16 }} /></IconButton>
                    </Stack>
                    <Stack direction="row" spacing={0.5} sx={{ mt: 0.6, ml: 3.2 }}>
                      {(Object.keys(DRAWER_KIND_LABELS) as DrawerKind[]).map((kd) => (
                        <Chip key={kd} size="small" label={kd === 'tandem' ? 'Solid box' : 'SS basket'} disabled={kd === 'basket' && !basket} onClick={() => dispatch(kitchenActions.updateDrawer({ id, drawerId: d.id, patch: { kind: kd } }))} color={d.kind === kd ? 'primary' : 'default'} variant={d.kind === kd ? 'filled' : 'outlined'} sx={{ height: 20, fontSize: 10.5 }} />
                      ))}
                      {d.kind === 'basket' && basket && <Typography sx={{ fontSize: 10.5, color: 'text.secondary', alignSelf: 'center' }}>{basket}" basket</Typography>}
                    </Stack>
                    {short && <Typography sx={{ fontSize: 11, color: 'warning.main', mt: 0.4 }}>{INSERTS[d.insert].label} needs {inchesText(INSERTS[d.insert].minHeight)} or more.</Typography>}
                  </Box>
                );
              })}
              {drawerTotal > space && space > 0 && <Typography sx={{ fontSize: 11.5, color: 'error.main' }}>Drawers add up to {inchesText(drawerTotal)}, more than the unit.</Typography>}
            </Stack>
          )}
        </Block>
      )}

      {/* Accessories that fit */}
      {!isGap && !panelOnly && accs.length > 0 && (
        <Block>
          <Label>Accessories</Label>
          <Stack spacing={0.6}>
            {accs.map((a) => {
              const on = box.accessories.includes(a.id);
              const why = on ? null : accessoryBlocker(a.id, box);
              const size = accessorySize(a.id, box);
              return (
                <Tooltip key={a.id} title={why ?? ''} placement="left">
                  <span>
                    <ButtonBase
                      disabled={!!why}
                      onClick={() => dispatch(kitchenActions.toggleAccessory({ id, acc: a.id }))}
                      sx={{ width: '100%', justifyContent: 'flex-start', gap: 1, px: 1.2, py: 0.8, borderRadius: 1.5, border: 1.5, borderColor: on ? ACCENT : 'divider', bgcolor: on ? '#fbf3e4' : '#fff', opacity: why ? 0.45 : 1, textAlign: 'left' }}
                    >
                      <Box sx={{ width: 18, height: 18, borderRadius: 1, border: 1.5, borderColor: on ? ACCENT : '#bdb6aa', bgcolor: on ? ACCENT : '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                        {on && <CheckIcon sx={{ fontSize: 14, color: '#fff' }} />}
                      </Box>
                      <Typography sx={{ fontSize: 12.5, fontWeight: 600, flex: 1 }}>{a.name}</Typography>
                      {size && a.sizes.length > 0 && !why && <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{size}"</Typography>}
                    </ButtonBase>
                  </span>
                </Tooltip>
              );
            })}
          </Stack>
        </Block>
      )}

      {/* Colour */}
      {!isGap && (
        <Block sx={{ borderBottom: 0 }}>
          <Label>Colour of this unit</Label>
          <Select fullWidth size="small" value={box.materialId ?? ''} displayEmpty onChange={(e) => dispatch(kitchenActions.updateBox({ id, patch: { materialId: (e.target.value as string) || undefined } }))} sx={{ fontSize: 13 }}>
            <MenuItem value="">Same as the {TIER_SHORT[box.tier].toLowerCase()} units</MenuItem>
            {laminates.map((m) => <MenuItem key={m.id} value={m.id}>{m.name}</MenuItem>)}
          </Select>
        </Block>
      )}
    </>
  );
}

const iconBtn = { border: 1, borderColor: 'divider', borderRadius: 1.5, bgcolor: '#fff' };
const selSx = { fontSize: 12.5, fontWeight: 600, '& .MuiSelect-select': { py: 0.2 } };

/* ------------------------------------------------------------------ */
/* Summary (nothing selected)                                          */
/* ------------------------------------------------------------------ */

function Summary() {
  const cfg = useAppSelector((s) => s.kitchen.config);
  const price = useKitchenPrice();
  const showPrices = useShowDesignPrices();
  const [open, setOpen] = useState(false);
  const count = (t: string) => cfg.cabinets.filter((c) => c.tier === t && c.type !== 'gap').length;
  const drawers = cfg.cabinets.reduce((a, c) => a + c.drawers.length, 0);
  const hinges = price.lines.find((l) => l.label.startsWith('Hinges'))?.qty ?? 0;
  const accs = cfg.cabinets.flatMap((c) => c.accessories.map((a) => ({ a, c })));
  const inserts = cfg.cabinets.flatMap((c) => c.drawers.filter((d) => d.insert !== 'none').map((d) => d.insert));
  const run = cfg.walls.slice(0, cfg.shape === 'straight' ? 1 : cfg.shape === 'u-shape' ? 3 : 2).reduce((a, b) => a + b, 0);

  return (
    <>
      {!showPrices && (
        <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider', bgcolor: '#faf8f4' }}>
          <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>No prices in design. Prices are made in Quotations, from the design code.</Typography>
        </Box>
      )}
      {showPrices && <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider', bgcolor: '#faf8f4' }}>
        <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase', color: 'text.secondary' }}>Estimated amount</Typography>
        <Typography sx={{ fontSize: 28, fontWeight: 800, color: INK, lineHeight: 1.2, mt: 0.3 }}>{formatINR(price.total)}</Typography>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{price.discount > 0 ? `After ${formatINR(price.discount)} discount, ` : ''}{price.gst > 0 ? 'including GST and fitting' : 'including fitting'}</Typography>
        <Button fullWidth variant="outlined" color="inherit" startIcon={<ReceiptIcon />} onClick={() => setOpen(true)} sx={{ mt: 1.4, borderColor: 'divider', bgcolor: '#fff' }}>
          See the full breakdown
        </Button>
      </Box>}

      <Block>
        <Label>{`This ${(KIND_INFO[cfg.kind ?? 'kitchen'] ?? KIND_INFO.kitchen).short.toLowerCase()}`}</Label>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 0.8 }}>
          {[
            { k: 'Bottom', v: count('base') },
            { k: 'Overhead', v: count('wall') },
            { k: 'Loft', v: count('loft') },
            { k: 'Drawers', v: drawers },
            { k: 'Hinges', v: hinges },
            { k: 'Running ft', v: Math.round((run / 12) * 10) / 10 },
          ].map((x) => (
            <Box key={x.k} sx={{ p: 1, borderRadius: 1.5, border: 1, borderColor: 'divider', textAlign: 'center', bgcolor: '#fff' }}>
              <Typography sx={{ fontSize: 18, fontWeight: 800, color: INK }}>{x.v}</Typography>
              <Typography sx={{ fontSize: 10.5, color: 'text.secondary', fontWeight: 600 }}>{x.k}</Typography>
            </Box>
          ))}
        </Box>
        <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: 1 }}>Soft-close hinges are counted for you.{showPrices ? ' Their cost is inside the unit price.' : ''}</Typography>
      </Block>

      <Block>
        <Label>Accessories chosen</Label>
        {!accs.length && !inserts.length && <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>None yet. Add them in step 4, Extras.</Typography>}
        <Stack spacing={0.5}>
          {accs.map(({ a, c }) => (
            <Stack key={`${c.id}-${a}`} direction="row" justifyContent="space-between" sx={{ fontSize: 12.5 }}>
              <span>{ACCESSORY_SPECS.find((s) => s.id === a)?.name}</span>
              <Typography component="span" sx={{ fontSize: 11.5, color: 'text.secondary' }}>{WALL_NAMES[c.wall]} · {inchesText(c.width)}</Typography>
            </Stack>
          ))}
          {Object.entries(inserts.reduce<Record<string, number>>((m, i) => ({ ...m, [i]: (m[i] ?? 0) + 1 }), {})).map(([ins, n]) => (
            <Stack key={ins} direction="row" justifyContent="space-between" sx={{ fontSize: 12.5 }}>
              <span>{INSERTS[ins as DrawerInsert].label}</span>
              <Typography component="span" sx={{ fontSize: 11.5, color: 'text.secondary' }}>× {n}</Typography>
            </Stack>
          ))}
        </Stack>
        {showPrices && (accs.length > 0 || inserts.length > 0) && <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: 1 }}>Their prices are listed under Accessories in the full quote.</Typography>}
      </Block>

      <Block sx={{ borderBottom: 0 }}>
        <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>Tap any unit in the 3D view to change its type, size, drawers and accessories.</Typography>
      </Block>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ pr: 6 }}>
          Price breakdown
          <IconButton onClick={() => setOpen(false)} sx={{ position: 'absolute', right: 12, top: 12 }} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <PriceSummary kitchen />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** A clear on/off row: title, one line under it, and a switch. */
function OptionToggle({ on, title, sub, onToggle }: { on: boolean; title: string; sub: string; onToggle: (v: boolean) => void }) {
  return (
    <ButtonBase
      onClick={() => onToggle(!on)}
      aria-pressed={on}
      sx={{ mt: 1.2, width: '100%', justifyContent: 'flex-start', gap: 1.2, px: 1.2, py: 0.9, borderRadius: 1.5, border: 1.5, borderColor: on ? ACCENT : 'divider', bgcolor: on ? '#fbf3e4' : '#fff', textAlign: 'left' }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: 13, fontWeight: 600, color: INK }}>{title}</Typography>
        <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{sub}</Typography>
      </Box>
      <Switch size="small" checked={on} tabIndex={-1} sx={{ pointerEvents: 'none' }} />
    </ButtonBase>
  );
}
