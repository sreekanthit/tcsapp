/**
 * Small building blocks for the kitchen designer panels, so every step looks
 * the same: section labels, selectable tiles, a feet-and-inches field, a
 * +/- stepper, the wall picker plan and the elevation strip of a run.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Box, ButtonBase, IconButton, InputBase, Stack, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import RemoveIcon from '@mui/icons-material/RemoveRounded';
import CheckIcon from '@mui/icons-material/CheckCircleRounded';
import { inchesText, parseFeetInches } from '../../utils/format';
import { toMm, useDimUnit } from '../../features/kitchen/units';
import { boxName, iconForBox, STRIP_TINT } from '../../features/kitchen/modules';
import { ModuleGlyph } from './KitchenIcons';
import type { KitchenCabinet, KitchenShape } from '../../types';

export const INK = '#2b2a28';
export const ACCENT = '#b0812f';

export function Label({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.8, minHeight: 24 }}>
      <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase', color: 'text.secondary' }}>{children}</Typography>
      {action}
    </Stack>
  );
}

export function Block({ children, sx }: { children: ReactNode; sx?: object }) {
  return <Box sx={{ px: 2, py: 1.8, borderBottom: 1, borderColor: 'divider', ...sx }}>{children}</Box>;
}

/** A selectable card with an icon on top and a short label under it. */
export function Tile({ icon, label, sub, selected, disabled, onClick, title, dense, check, warn }: { icon: ReactNode; label: string; sub?: string; selected?: boolean; disabled?: boolean; onClick?: () => void; title?: string; dense?: boolean; /** Show a tick when selected (tiles that switch on and off). */ check?: boolean; /** Shown faded with a red note (for example: too wide for the space left). */ warn?: boolean }) {
  const body = (
    <ButtonBase
      onClick={onClick}
      disabled={disabled}
      sx={{
        width: '100%',
        position: 'relative',
        flexDirection: 'column',
        gap: 0.3,
        py: dense ? 0.8 : 1.1,
        px: 0.5,
        borderRadius: 2,
        border: 1.5,
        borderColor: selected ? ACCENT : warn ? '#e8c4bd' : 'divider',
        bgcolor: selected ? '#fbf3e4' : warn ? '#fdf6f4' : '#fff',
        color: disabled ? 'text.disabled' : selected ? '#7a5a1f' : warn ? '#9b8f86' : INK,
        transition: 'all .15s',
        '&:hover': { borderColor: disabled ? 'divider' : ACCENT, boxShadow: disabled ? 'none' : '0 2px 8px rgba(0,0,0,.06)' },
      }}
    >
      {selected && check && <CheckIcon sx={{ position: 'absolute', top: 4, right: 4, fontSize: 15, color: ACCENT }} />}
      {icon}
      <Typography sx={{ fontSize: 12, fontWeight: 600, lineHeight: 1.2, textAlign: 'center' }}>{label}</Typography>
      {sub && <Typography sx={{ fontSize: 10.5, color: warn ? 'error.main' : 'text.secondary', fontWeight: warn ? 600 : 400, lineHeight: 1.2, textAlign: 'center' }}>{sub}</Typography>}
    </ButtonBase>
  );
  return title ? (
    <Tooltip title={title}>
      <span style={{ display: 'block' }}>{body}</span>
    </Tooltip>
  ) : (
    body
  );
}

export function TileGrid({ children, cols = 3 }: { children: ReactNode; cols?: number }) {
  return <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 0.8 }}>{children}</Box>;
}

/** Segmented control: a row of equal buttons, one selected. */
export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <Box sx={{ display: 'flex', p: 0.4, bgcolor: '#f1ede6', borderRadius: 2, gap: 0.4 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <ButtonBase
            key={String(o.value)}
            onClick={() => onChange(o.value)}
            sx={{ flex: 1, py: 0.7, borderRadius: 1.5, fontSize: 12.5, fontWeight: 600, color: on ? INK : 'text.secondary', bgcolor: on ? '#fff' : 'transparent', boxShadow: on ? '0 1px 3px rgba(0,0,0,.12)' : 'none' }}
          >
            {o.label}
          </ButtonBase>
        );
      })}
    </Box>
  );
}

/** One line: label on the left, control on the right. */
export function PropRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1} sx={{ minHeight: 38 }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 13 }}>{label}</Typography>
        {hint && <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{hint}</Typography>}
      </Box>
      <Box sx={{ flexShrink: 0 }}>{children}</Box>
    </Stack>
  );
}

/** Feet and inches box: type 2', 2'6", 2.5 or 30 (inches). Saves on Enter or when you leave it. */
export function FeetField({ value, min, max, onCommit, width = 92, ariaLabel }: { value: number; min: number; max: number; onCommit: (v: number) => void; width?: number; ariaLabel: string }) {
  const unit = useDimUnit();
  const show = (v: number) => (unit === 'mm' ? `${toMm(v)} mm` : inchesText(v));
  const [text, setText] = useState(show(value));
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setText(show(value));
    setBad(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, unit]);
  const commit = () => {
    const raw = text.trim();
    // In millimetre mode a bare number means millimetres; "2' 3"" still works.
    const asMm = /mm$/i.test(raw) || (unit === 'mm' && /^\d+(\.\d+)?$/.test(raw));
    const v = asMm ? Number(raw.replace(/\s*mm$/i, '')) / 25.4 : parseFeetInches(raw);
    if (v === null || !Number.isFinite(v) || v < min - 0.01 || v > max + 0.01) {
      setBad(true);
      return;
    }
    // Millimetres are kept exactly (700 mm stays 700 mm); feet and inches go to the nearest ½".
    const r = asMm ? Math.round(v * 1000) / 1000 : Math.round(v * 2) / 2;
    setBad(false);
    if (Math.abs(r - value) > 0.001) onCommit(r);
    else setText(show(value));
  };
  return (
    <Tooltip title={bad ? `Use ${show(min)} to ${show(max)}` : ''} open={bad} placement="left" arrow>
      <InputBase
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        inputProps={{ 'aria-label': ariaLabel, style: { textAlign: 'right' } }}
        sx={{ width, px: 1, py: 0.2, fontSize: 13.5, fontWeight: 600, borderRadius: 1.5, border: 1, borderColor: bad ? 'error.main' : 'divider', bgcolor: '#fff', '&.Mui-focused': { borderColor: ACCENT } }}
      />
    </Tooltip>
  );
}

export function Stepper({ value, min = 0, max, onChange, ariaLabel }: { value: number; min?: number; max: number; onChange: (v: number) => void; ariaLabel: string }) {
  return (
    <Stack direction="row" alignItems="center" sx={{ border: 1, borderColor: 'divider', borderRadius: 1.5, bgcolor: '#fff' }}>
      <IconButton size="small" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer ${ariaLabel}`}><RemoveIcon sx={{ fontSize: 16 }} /></IconButton>
      <Typography sx={{ width: 22, textAlign: 'center', fontWeight: 700, fontSize: 13.5 }}>{value}</Typography>
      <IconButton size="small" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More ${ariaLabel}`}><AddIcon sx={{ fontSize: 16 }} /></IconButton>
    </Stack>
  );
}

/* ------------------------------------------------------------------ */
/* Plan: pick a wall by clicking it                                   */
/* ------------------------------------------------------------------ */

export function PlanPicker({ shape, walls, active, onPick, mirrored = false }: { shape: KitchenShape; walls: number[]; active: number; onPick: (w: number) => void; /** L / U starting from the right corner. */ mirrored?: boolean }) {
  // Wall segments in a 200 x 120 box, drawn the same way the 3D lays them out.
  const A = Math.max(1, walls[0] ?? 1);
  const scale = 170 / Math.max(A, shape === 'u-shape' || shape === 'l-shape' ? Math.max(walls[1] ?? 0, walls[2] ?? 0) * 1.4 : A);
  const lenA = A * scale;
  const lenB = (walls[1] ?? 0) * scale;
  const lenC = (walls[2] ?? 0) * scale;
  const x0 = (200 - lenA) / 2;
  const y0 = 22;
  const segs: { w: number; d: string; tx: number; ty: number; side?: 'left' | 'right' }[] = [{ w: 0, d: `M${x0} ${y0} h${lenA}`, tx: x0 + lenA / 2, ty: y0 - 8 }];
  const leftSeg = (w: number, len: number) => ({ w, d: `M${x0} ${y0} v${Math.min(len, 90)}`, tx: x0 - 6, ty: y0 + Math.min(len, 90) / 2, side: 'left' as const });
  const rightSeg = (w: number, len: number) => ({ w, d: `M${x0 + lenA} ${y0} v${Math.min(len, 90)}`, tx: x0 + lenA + 6, ty: y0 + Math.min(len, 90) / 2, side: 'right' as const });
  if (shape === 'l-shape' || shape === 'u-shape') segs.push(mirrored ? rightSeg(1, lenB) : leftSeg(1, lenB));
  if (shape === 'u-shape') segs.push(mirrored ? leftSeg(2, lenC) : rightSeg(2, lenC));
  if (shape === 'parallel') segs.push({ w: 1, d: `M${x0} ${y0 + 70} h${Math.min(lenB, 170)}`, tx: x0 + Math.min(lenB, 170) / 2, ty: y0 + 88 });
  const letters = ['A', 'B', 'C'];
  return (
    <Box sx={{ borderRadius: 2, bgcolor: '#f7f4ef', border: 1, borderColor: 'divider' }}>
      <svg viewBox="-22 0 244 124" width="100%" style={{ display: 'block' }}>
        {segs.map((s) => {
          const on = s.w === active;
          return (
            <g key={s.w} style={{ cursor: 'pointer' }} onClick={() => onPick(s.w)}>
              <path d={s.d} stroke="transparent" strokeWidth={22} />
              <path d={s.d} stroke={on ? ACCENT : '#b9b2a6'} strokeWidth={on ? 9 : 7} strokeLinecap="round" />
              <text x={s.tx} y={s.ty} textAnchor={s.side === 'left' ? 'end' : s.side === 'right' ? 'start' : 'middle'} dominantBaseline="middle" fontSize={11} fontWeight={700} fill={on ? '#7a5a1f' : '#6f6a62'}>
                {letters[s.w]} · {inchesText(walls[s.w] ?? 0)}
              </text>
            </g>
          );
        })}
      </svg>
    </Box>
  );
}

/* ------------------------------------------------------------------ */
/* Elevation strip: the boxes of one run, to scale                    */
/* ------------------------------------------------------------------ */

export function ElevationStrip({ boxes, start, length, selectedId, onSelect, onMove, height = 64, offsets, usedLength, reversed = false }: { boxes: KitchenCabinet[]; /** Draw right to left (wall A of a kitchen that starts from the right corner). */ reversed?: boolean; start: number; length: number; selectedId: string | null; onSelect: (id: string) => void; /** Drop a dragged box at this place (index) in the run. */ onMove?: (id: string, index: number) => void; height?: number; /** Where each box sits in the run (overhead boxes move past tall units). */ offsets?: number[]; /** Run length taken by boxes and tall units. */ usedLength?: number }) {
  const used = usedLength ?? boxes.reduce((a, c) => a + c.width, 0);
  const total = Math.max(start + length, start + used, 1);
  const tallBlock = (w: number, key: string) => (
    <Tooltip key={key} title={`${lt(w)} taken by the tall unit below`}>
      <Box sx={{ width: pct(w), flexShrink: 0, display: 'grid', placeItems: 'center', background: 'repeating-linear-gradient(135deg,#e6e1d8 0 4px,#f3f0ea 4px 8px)', borderRight: 1, borderColor: 'divider', color: '#8b857b', fontSize: 9.5, fontWeight: 700 }}>
        {(w / total) * 280 > 26 ? 'Tall' : ''}
      </Box>
    </Tooltip>
  );
  let cursor = 0;
  const unit = useDimUnit();
  const lt = (v: number) => (unit === 'mm' ? `${toMm(v)}` : inchesText(v));
  const free = Math.round((length - used) * 1000) / 1000;
  const full = Math.abs(free) < 0.05;
  const pct = (v: number) => `${(v / total) * 100}%`;
  return (
    <Box>
      <Box sx={{ display: 'flex', flexDirection: reversed ? 'row-reverse' : 'row', height, borderRadius: 1.5, overflow: 'hidden', border: 1, borderColor: 'divider', bgcolor: '#fff' }}>
        {start > 0 && (
          <Tooltip title={`${lt(start)} taken by the corner box of the other wall`}>
            <Box sx={{ width: pct(start), flexShrink: 0, background: 'repeating-linear-gradient(135deg,#ece7de 0 4px,#f6f3ee 4px 8px)', borderRight: 1, borderColor: 'divider' }} />
          </Tooltip>
        )}
        {boxes.map((c, i) => {
          const at = offsets?.[i] ?? cursor;
          const before = at - cursor > 0.01 ? tallBlock(at - cursor, `tall-${c.id}`) : null;
          cursor = at + c.width;
          const on = c.id === selectedId;
          const icon = iconForBox(c);
          const narrow = (c.width / total) * 280 < 30;
          return [
            before,
            <Tooltip key={c.id} title={`${boxName(c)} · ${lt(c.width)}`}>
              <ButtonBase
                aria-label={`${boxName(c)} ${lt(c.width)}`}
                draggable={!!onMove}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/x-box', c.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (onMove && e.dataTransfer.types.includes('text/x-box')) e.preventDefault();
                }}
                onDrop={(e) => {
                  const id = e.dataTransfer.getData('text/x-box');
                  if (id && id !== c.id) onMove?.(id, i);
                }}
                onClick={() => onSelect(c.id)}
                sx={{
                  width: pct(c.width),
                  flexShrink: 0,
                  flexDirection: 'column',
                  borderRight: 1,
                  borderColor: '#d9d3c8',
                  bgcolor: on ? '#f5e5c4' : STRIP_TINT[icon],
                  outline: on ? `2px solid ${ACCENT}` : 'none',
                  outlineOffset: -2,
                  color: on ? '#7a5a1f' : '#5d584f',
                  overflow: 'hidden',
                  ...(c.type === 'gap' ? { background: on ? '#f5e5c4' : 'repeating-linear-gradient(135deg,#fff 0 5px,#f4f1ec 5px 10px)' } : {}),
                }}
              >
                {!narrow && <ModuleGlyph icon={icon} size={22} />}
                <Typography sx={{ fontSize: narrow ? 9 : 10.5, fontWeight: 700, lineHeight: 1.1, mt: narrow ? 0 : 0.2, writingMode: narrow ? 'vertical-rl' : 'horizontal-tb' }}>{lt(c.width)}</Typography>
              </ButtonBase>
            </Tooltip>,
          ];
        })}
        {used - cursor > 0.01 && tallBlock(used - cursor, 'tall-end')}
        {free > 0.05 && (
          <Box sx={{ flex: 1, display: 'grid', placeItems: 'center', color: 'text.disabled', fontSize: 10.5, fontWeight: 600, border: '1px dashed #cfc8bb', borderRadius: 1, m: 0.4 }}>
            {(free / total) * 280 > 34 ? `${lt(free)} free` : ''}
          </Box>
        )}
      </Box>
      <Stack direction="row" justifyContent="space-between" sx={{ mt: 0.5 }}>
        <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{boxes.length ? `${boxes.length} ${boxes.length === 1 ? 'unit' : 'units'}` : 'No units yet'}</Typography>
        <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: free < -0.05 ? 'error.main' : full ? 'success.main' : 'text.secondary' }}>
          {free < -0.05 ? `${lt(-free)}${unit === 'mm' ? ' mm' : ''} too long` : full ? 'Wall full' : `${lt(free)}${unit === 'mm' ? ' mm' : ''} free of ${lt(length)}${unit === 'mm' ? ' mm' : ''}`}
        </Typography>
      </Stack>
    </Box>
  );
}
