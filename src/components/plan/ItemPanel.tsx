/**
 * SIDE PANEL FOR A WARDROBE, STORAGE UNIT, DOOR OR WINDOW ON THE FLOOR PLAN.
 *
 * Every size is typed or dragged on the plan, and the front view (elevation)
 * and the 3D view of the room follow at once. Problems where it stands
 * (past the wall, over a door, above the ceiling, too little room to walk)
 * are listed so the designer can fix them before the design moves on.
 */
import { Suspense, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Divider, IconButton, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import RotateIcon from '@mui/icons-material/RotateRightRounded';
import FlipIcon from '@mui/icons-material/FlipRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import CheckIcon from '@mui/icons-material/CheckCircleRounded';
import OpenIcon from '@mui/icons-material/ArrowOutwardRounded';
import WarnIcon from '@mui/icons-material/WarningAmberRounded';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { FloorPlan, PlanItem, PlanOpening, PlanRoom, PlanSide } from '../../types';
import {
  ceilingOf, clampToWall, conflictsFor, footprint, nextSide, onSide, SIDE_LABEL, SIDES, STORAGE_TYPES, typeLabel, wallLength, WARDROBE_TYPES,
} from '../../features/plan/items';
import { roomInches } from '../../features/plan/plan';
import { inchesText, parseFeetInches } from '../../utils/format';

function SizeInput({ label, inches, onCommit, min = 0, testId }: { label: string; inches: number; onCommit: (v: number) => void; min?: number; testId?: string }) {
  const [text, setText] = useState(inchesText(inches));
  useEffect(() => setText(inchesText(inches)), [inches]);
  const commit = () => {
    const v = text.trim() === '0' ? 0 : parseFeetInches(text);
    if (v !== null && v >= min && Math.abs(v - inches) > 0.01) onCommit(v);
    else setText(inchesText(inches));
  };
  return (
    <TextField
      size="small"
      label={label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      inputProps={{ 'data-testid': testId }}
      sx={{ flex: 1 }}
    />
  );
}

/* ------------------------------------------------------------------ */

export function ItemPanel(props: {
  plan: FloorPlan;
  item: PlanItem;
  busy?: boolean;
  onChange: (item: PlanItem) => void;
  onRemove: () => void;
  onSelect: (id: string) => void;
  onOpenDesigner?: () => void;
  onClose: () => void;
}) {
  const { plan, item } = props;
  const room = plan.rooms.find((r) => r.id === item.roomId);
  const [name, setName] = useState(item.name);
  useEffect(() => setName(item.name), [item.id, item.name]);
  const conflicts = useMemo(() => conflictsFor(plan, item), [plan, item]);
  if (!room) return null;
  const ceil = ceilingOf(plan);
  const wallLen = wallLength(plan, room, item.side);
  const set = (patch: Partial<PlanItem>) => props.onChange(clampToWall(plan, plan.rooms.find((r) => r.id === (patch.roomId ?? item.roomId)) ?? room, { ...item, ...patch }));
  const types = item.kind === 'wardrobe' ? WARDROBE_TYPES : STORAGE_TYPES;
  const errors = conflicts.filter((c) => c.level === 'error');

  return (
    <Box sx={{ p: 3 }} data-testid="item-panel">
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="overline" color="text.secondary" noWrap>{item.kind === 'wardrobe' ? 'Wardrobe on the plan' : 'Storage on the plan'}</Typography>
        <Button size="small" onClick={props.onClose} sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>Back to room</Button>
      </Stack>
      <TextField
        variant="standard"
        fullWidth
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name.trim() && name !== item.name && set({ name: name.trim() })}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        InputProps={{ disableUnderline: true, sx: { fontFamily: '"Cormorant Garamond", serif', fontSize: 26, fontWeight: 600 } }}
      />

      {item.status === 'suggested' && (
        <Alert
          severity="warning"
          icon={<WarnIcon />}
          sx={{ mt: 1, mb: 1 }}
          action={<Button color="inherit" size="small" startIcon={<CheckIcon />} onClick={() => set({ status: 'confirmed' })} data-testid="confirm-item">Confirm</Button>}
        >
          Found on the drawing{item.confidence !== undefined ? ` (${Math.round(item.confidence * 100)}% sure)` : ''}. Check its place and size, then confirm.
          {item.note ? <Typography variant="caption" sx={{ display: 'block' }}>{item.note}</Typography> : null}
        </Alert>
      )}

      {/* Where */}
      <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
        <TextField select size="small" label="Room" value={item.roomId} sx={{ flex: 1 }} onChange={(e) => {
          const r = plan.rooms.find((q) => q.id === e.target.value);
          if (r) props.onChange(onSide(plan, { ...item, roomId: r.id }, item.side));
        }}>
          {plan.rooms.map((r) => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Wall" value={item.side} sx={{ flex: 1 }} onChange={(e) => props.onChange(onSide(plan, item, e.target.value as PlanSide))}>
          {SIDES.map((s) => <MenuItem key={s} value={s}>{SIDE_LABEL[s]} · {inchesText(wallLength(plan, room, s))}</MenuItem>)}
        </TextField>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ mt: 1.25 }} alignItems="center">
        <SizeInput label={item.side === 'left' || item.side === 'right' ? 'From the top end' : 'From the left end'} inches={item.offset} onCommit={(v) => set({ offset: v })} testId="item-offset" />
        <Tooltip title="Turn to the next wall"><IconButton onClick={() => props.onChange(onSide(plan, item, nextSide(item.side)))} data-testid="item-rotate"><RotateIcon /></IconButton></Tooltip>
        <Tooltip title="Flip: mirror the shutters and loft"><IconButton onClick={() => set({ flip: !item.flip })} color={item.flip ? 'primary' : 'default'}><FlipIcon /></IconButton></Tooltip>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
        Wall {inchesText(wallLen)} · {inchesText(Math.max(0, wallLen - item.offset - item.width))} free after it. Drag it on the plan, or drag its round ends to change the width.
      </Typography>

      {/* Size */}
      <Typography variant="subtitle2" sx={{ mt: 2.5, mb: 1 }}>Size</Typography>
      <Stack direction="row" spacing={1}>
        <SizeInput label="Width" inches={item.width} min={12} onCommit={(v) => set({ width: v })} testId="item-width" />
        <SizeInput label="Depth" inches={item.depth} min={6} onCommit={(v) => set({ depth: v })} testId="item-depth" />
      </Stack>
      <Stack direction="row" spacing={1} sx={{ mt: 1.25 }}>
        <SizeInput label={item.kind === 'wardrobe' ? 'Height (without loft)' : 'Height'} inches={item.height} min={12} onCommit={(v) => set({ height: v })} testId="item-height" />
        <SizeInput label="Loft" inches={item.loft} onCommit={(v) => set({ loft: v })} testId="item-loft" />
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
        {inchesText(item.height + item.loft)} in all · ceiling {inchesText(ceil)}
      </Typography>

      <TextField select size="small" fullWidth label="Type" value={item.type} sx={{ mt: 1.5 }} onChange={(e) => set({ type: e.target.value as PlanItem['type'] })} inputProps={{ 'data-testid': 'item-type' }}>
        {types.map((t) => <MenuItem key={t.id} value={t.id}>{t.label}</MenuItem>)}
      </TextField>

      {/* Checks */}
      <Box sx={{ mt: 2 }} data-testid="item-checks">
        {conflicts.length === 0 ? (
          <Chip icon={<CheckIcon />} label="Fits: wall, ceiling, doors and walking space checked" size="small" sx={{ bgcolor: 'rgba(46,125,50,0.08)', color: 'success.dark', '& .MuiChip-icon': { color: 'success.main' } }} />
        ) : (
          <Stack spacing={0.75}>
            {conflicts.map((c, i) => (
              <Alert key={i} severity={c.level} sx={{ py: 0 }}>{c.text}</Alert>
            ))}
          </Stack>
        )}
      </Box>

      {/* Views */}
      <Divider sx={{ my: 2.5 }} />
      <Typography variant="subtitle2" sx={{ mb: 1 }}>Front view</Typography>
      <ItemElevation item={item} ceiling={ceil} />
      <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>3D view of {room.name}</Typography>
      <RoomPreview3D plan={plan} room={room} selectedId={item.id} onSelect={props.onSelect} />
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>Click a unit in 3D to select it on the plan. Drag to look around.</Typography>

      <Divider sx={{ my: 2.5 }} />
      <Stack spacing={1}>
        {props.onOpenDesigner && (
          <Button variant="contained" startIcon={<OpenIcon />} disabled={props.busy || errors.length > 0} onClick={props.onOpenDesigner} data-testid="item-open-designer">
            {item.projectId ? 'Open its wardrobe design' : 'Design this wardrobe in detail'}
          </Button>
        )}
        {errors.length > 0 && props.onOpenDesigner && <Typography variant="caption" color="error">Fix the problems above first.</Typography>}
        <Button color="error" startIcon={<DeleteIcon />} onClick={props.onRemove} data-testid="item-remove">Remove from the plan</Button>
      </Stack>
    </Box>
  );
}

/* ------------------------------------------------------------------ */

export function OpeningPanel(props: { plan: FloorPlan; op: PlanOpening; onChange: (op: PlanOpening) => void; onRemove: () => void; onClose: () => void }) {
  const { plan, op } = props;
  const room = plan.rooms.find((r) => r.id === op.roomId);
  if (!room) return null;
  const set = (patch: Partial<PlanOpening>) => props.onChange(clampToWall(plan, room, { ...op, ...patch }));
  return (
    <Box sx={{ p: 3 }} data-testid="opening-panel">
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="overline" color="text.secondary" noWrap>{op.kind === 'door' ? 'Door' : 'Window'} in {room.name}</Typography>
        <Button size="small" onClick={props.onClose} sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>Back to room</Button>
      </Stack>
      {op.status === 'suggested' && (
        <Alert severity="warning" sx={{ my: 1 }} action={<Button color="inherit" size="small" onClick={() => set({ status: 'confirmed' })}>Confirm</Button>}>
          Found on the drawing. Check where it is and how wide.
        </Alert>
      )}
      <ToggleButtonGroup size="small" exclusive value={op.kind} onChange={(_, v) => v && set({ kind: v })} sx={{ mt: 1 }}>
        <ToggleButton value="door">Door</ToggleButton>
        <ToggleButton value="window">Window</ToggleButton>
      </ToggleButtonGroup>
      <TextField select size="small" fullWidth label="Wall" value={op.side} sx={{ mt: 1.5 }} onChange={(e) => props.onChange(onSide(plan, op, e.target.value as PlanSide))}>
        {SIDES.map((s) => <MenuItem key={s} value={s}>{SIDE_LABEL[s]} · {inchesText(wallLength(plan, room, s))}</MenuItem>)}
      </TextField>
      <Stack direction="row" spacing={1} sx={{ mt: 1.25 }}>
        <SizeInput label="From the wall's start" inches={op.offset} onCommit={(v) => set({ offset: v })} />
        <SizeInput label="Width" inches={op.width} min={12} onCommit={(v) => set({ width: v })} />
      </Stack>
      {op.kind === 'door' && (
        <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
          <ToggleButtonGroup size="small" exclusive value={op.swing ?? 'in'} onChange={(_, v) => v && set({ swing: v })}>
            <ToggleButton value="in">Opens in</ToggleButton>
            <ToggleButton value="out">Opens out</ToggleButton>
          </ToggleButtonGroup>
          <ToggleButtonGroup size="small" exclusive value={op.hinge ?? 'start'} onChange={(_, v) => v && set({ hinge: v })}>
            <ToggleButton value="start">Hinge A</ToggleButton>
            <ToggleButton value="end">Hinge B</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
      )}
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
        Wardrobes are checked against every door and window: they can't cover them, and a door's swing is kept clear.
      </Typography>
      <Divider sx={{ my: 2.5 }} />
      <Button color="error" startIcon={<DeleteIcon />} onClick={props.onRemove}>Remove {op.kind}</Button>
    </Box>
  );
}

/* ------------------------------------------------------------------ */

/** Front view: body, loft and shutters, with the ceiling line and sizes. */
export function ItemElevation({ item, ceiling }: { item: PlanItem; ceiling: number }) {
  const W = item.width;
  const H = Math.max(ceiling, item.height + item.loft);
  const pad = { l: 8, r: 26, t: 10, b: 16 };
  const vbW = W + pad.l + pad.r;
  const vbH = H + pad.t + pad.b;
  const floor = pad.t + H;
  const bodyTop = floor - item.height;
  const loftTop = bodyTop - item.loft;
  const ceilY = floor - ceiling;
  const fs = Math.max(4, Math.min(7, vbW / 30));
  const doors = item.type === 'sliding' ? Math.max(2, Math.round(W / 36)) : item.type === 'open' || item.type === 'walk-in' ? 0 : Math.max(1, Math.round(W / 18));
  const loftDoors = item.loft > 0 ? Math.max(1, Math.round(W / 30)) : 0;
  const body = item.kind === 'storage' ? '#b9cbbf' : '#e3c9a3';
  const x0 = pad.l;
  const over = item.height + item.loft > ceiling;
  return (
    <Box sx={{ borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: '#fcfaf6', p: 1 }} data-testid="item-elevation">
      <svg viewBox={`0 0 ${vbW} ${vbH}`} width="100%" style={{ display: 'block', maxHeight: 240 }}>
        <line x1={0} x2={vbW} y1={floor} y2={floor} stroke="#2b2a28" strokeWidth={0.8} />
        <line x1={0} x2={vbW} y1={ceilY} y2={ceilY} stroke={over ? '#c0392b' : '#9a8f80'} strokeWidth={0.6} strokeDasharray="3 2" />
        <text x={vbW - 2} y={ceilY - 2} fontSize={fs * 0.8} textAnchor="end" fill="#7b746a">Ceiling {inchesText(ceiling)}</text>
        {/* body */}
        <rect x={x0} y={bodyTop} width={W} height={item.height} fill={body} stroke="#2b2a28" strokeWidth={0.6} />
        {item.type === 'open' || item.type === 'walk-in'
          ? [0.22, 0.44, 0.66].map((f) => <line key={f} x1={x0 + 1} x2={x0 + W - 1} y1={bodyTop + item.height * f} y2={bodyTop + item.height * f} stroke="#7b5c3a" strokeWidth={0.6} />)
          : Array.from({ length: doors }, (_, i) => {
              const dw = item.type === 'sliding' ? W / doors : W / doors;
              const x = x0 + i * dw;
              const knobLeft = item.flip ? i % 2 === 0 : i % 2 === 1;
              return (
                <g key={i}>
                  <rect x={x + 0.4} y={bodyTop + 0.4} width={dw - 0.8} height={item.height - 0.8} fill="none" stroke="#7b5c3a" strokeWidth={0.4} />
                  {item.type === 'sliding' ? (
                    <line x1={x + dw / 2} x2={x + dw / 2} y1={bodyTop + item.height * 0.4} y2={bodyTop + item.height * 0.6} stroke="#2b2a28" strokeWidth={0.8} />
                  ) : (
                    <line x1={knobLeft ? x + 2 : x + dw - 2} x2={knobLeft ? x + 2 : x + dw - 2} y1={bodyTop + item.height * 0.45} y2={bodyTop + item.height * 0.55} stroke="#2b2a28" strokeWidth={0.8} />
                  )}
                </g>
              );
            })}
        {/* loft */}
        {item.loft > 0 && (
          <g>
            <rect x={x0} y={loftTop} width={W} height={item.loft} fill={body} fillOpacity={0.85} stroke="#2b2a28" strokeWidth={0.6} />
            {Array.from({ length: loftDoors }, (_, i) => (
              <rect key={i} x={x0 + (i * W) / loftDoors + 0.4} y={loftTop + 0.4} width={W / loftDoors - 0.8} height={item.loft - 0.8} fill="none" stroke="#7b5c3a" strokeWidth={0.4} />
            ))}
          </g>
        )}
        {/* sizes */}
        <text x={x0 + W / 2} y={floor + fs + 2} fontSize={fs} textAnchor="middle" fill="#2b2a28" fontWeight={600}>W {inchesText(W)}</text>
        <text x={x0 + W + 3} y={bodyTop + item.height / 2} fontSize={fs * 0.9} fill="#2b2a28">{inchesText(item.height)}</text>
        {item.loft > 0 && <text x={x0 + W + 3} y={loftTop + item.loft / 2 + fs * 0.3} fontSize={fs * 0.9} fill="#2b2a28">{inchesText(item.loft)}</text>}
      </svg>
      <Typography variant="caption" color="text.secondary">{typeLabel(item.type)} · {inchesText(item.depth)} deep</Typography>
    </Box>
  );
}

/* ------------------------------------------------------------------ */

const S = 0.0254; // metres per inch

/** The room in 3D with every unit on its walls; the selected one in gold. */
export function RoomPreview3D({ plan, room, selectedId, onSelect }: { plan: FloorPlan; room: PlanRoom; selectedId: string | null; onSelect: (id: string) => void }) {
  const size = roomInches(plan, room);
  const ceil = ceilingOf(plan);
  // Work in inches with the room's top-left corner at 0,0.
  const local: FloorPlan = { ...plan, pxPerInch: 1 };
  const lr: PlanRoom = { ...room, x: 0, y: 0, w: size.w, h: size.h };
  const items = (plan.items ?? []).filter((i) => i.roomId === room.id);
  const openings = (plan.openings ?? []).filter((o) => o.roomId === room.id);
  const span = Math.max(size.w, size.h) * S;
  const cx = (size.w / 2) * S;
  const cz = (size.h / 2) * S;
  const wallT = 4;
  const walls: { side: PlanSide; pos: [number, number, number]; dims: [number, number, number] }[] = [
    { side: 'top', pos: [cx, (ceil / 2) * S, (-wallT / 2) * S], dims: [size.w * S, ceil * S, wallT * S] },
    { side: 'left', pos: [(-wallT / 2) * S, (ceil / 2) * S, cz], dims: [wallT * S, ceil * S, size.h * S] },
    { side: 'right', pos: [(size.w + wallT / 2) * S, (ceil / 2) * S, cz], dims: [wallT * S, ceil * S, size.h * S] },
    { side: 'bottom', pos: [cx, (ceil / 2) * S, (size.h + wallT / 2) * S], dims: [size.w * S, ceil * S, wallT * S] },
  ];
  const pick = (id: string) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(id);
  };
  return (
    <Box sx={{ height: 220, borderRadius: 2, overflow: 'hidden', border: '1px solid', borderColor: 'divider', bgcolor: '#efeae2' }} data-testid="item-3d">
      <Canvas camera={{ position: [cx + span * 0.55, span * 0.95 + 1, cz + span * 1.05], fov: 45 }} dpr={[1, 1.5]}>
        <Suspense fallback={null}>
          <ambientLight intensity={0.75} />
          <directionalLight position={[cx + 3, 5, cz + 4]} intensity={1.1} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0, cz]}>
            <planeGeometry args={[size.w * S, size.h * S]} />
            <meshStandardMaterial color="#d9cdb8" />
          </mesh>
          {walls.map((w) => (
            <mesh key={w.side} position={w.pos}>
              <boxGeometry args={w.dims} />
              <meshStandardMaterial color="#f4f0e8" transparent opacity={w.side === 'bottom' || w.side === 'right' ? 0.12 : 0.55} />
            </mesh>
          ))}
          {openings.map((o) => {
            const f = footprint(local, lr, { ...o, depth: wallT + 1 });
            const isDoor = o.kind === 'door';
            const h = isDoor ? 84 : 42;
            const y0 = isDoor ? 0 : 36;
            const dx = o.side === 'left' ? -wallT : o.side === 'right' ? 0 : 0;
            const dz = o.side === 'top' ? -wallT : 0;
            return (
              <mesh key={o.id} position={[(f.x + dx + f.w / 2) * S, (y0 + h / 2) * S, (f.y + dz + f.h / 2) * S]}>
                <boxGeometry args={[f.w * S, h * S, f.h * S]} />
                <meshStandardMaterial color={isDoor ? '#8a6a48' : '#a9cbe0'} transparent opacity={isDoor ? 0.95 : 0.7} />
              </mesh>
            );
          })}
          {items.map((it) => {
            const f = footprint(local, lr, it);
            const sel = it.id === selectedId;
            const bad = conflictsFor(plan, it).some((c) => c.level === 'error');
            const color = sel ? '#c79a55' : bad ? '#c0392b' : it.kind === 'storage' ? '#9fb7aa' : '#d8bf9b';
            return (
              <group key={it.id} onClick={pick(it.id)}>
                <mesh position={[(f.x + f.w / 2) * S, (it.height / 2) * S, (f.y + f.h / 2) * S]}>
                  <boxGeometry args={[f.w * S, it.height * S, f.h * S]} />
                  <meshStandardMaterial color={color} transparent={it.status === 'suggested'} opacity={it.status === 'suggested' ? 0.6 : 1} />
                </mesh>
                {it.loft > 0 && (
                  <mesh position={[(f.x + f.w / 2) * S, (it.height + it.loft / 2 + 0.5) * S, (f.y + f.h / 2) * S]}>
                    <boxGeometry args={[f.w * S, (it.loft - 1) * S, f.h * S]} />
                    <meshStandardMaterial color={sel ? '#b3864a' : '#c7ab84'} transparent={it.status === 'suggested'} opacity={it.status === 'suggested' ? 0.6 : 1} />
                  </mesh>
                )}
              </group>
            );
          })}
          <OrbitControls target={[cx, (ceil / 3) * S, cz]} enablePan={false} maxPolarAngle={Math.PI / 2.1} />
        </Suspense>
      </Canvas>
    </Box>
  );
}
