/**
 * Extra measured units inside a room on the site visit: overhead cabinets and loft
 * for a kitchen, loft for bedrooms and wardrobes, and any number of extra boxes.
 * Each unit shows as its own column with width, height and depth in the room's unit.
 */
import { Box, Button, IconButton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import type { RoomBox, RoomMeasurement } from '../types';

/** Room types that get the units section. */
export const BOX_ROOMS = ['kitchen', 'bedroom', 'wardrobe'];

const DEFAULTS: Record<string, { kind: RoomBox['kind']; label: string }[]> = {
  kitchen: [
    { kind: 'overhead', label: 'Overhead cabinets' },
    { kind: 'loft', label: 'Loft' },
  ],
  bedroom: [{ kind: 'loft', label: 'Loft' }],
  wardrobe: [{ kind: 'loft', label: 'Loft' }],
};

const HINT: Record<RoomBox['kind'], string> = {
  overhead: 'Wall cabinets above the counter',
  loft: 'Storage above the cabinets, up to the ceiling',
  extra: 'Any other box or unit in this room',
};

const ORDER: Record<RoomBox['kind'], number> = { overhead: 0, loft: 1, extra: 2 };

const isEmpty = (b: RoomBox) => b.width == null && b.height == null && b.depth == null && !b.notes;

/** The columns to show: saved units plus empty default ones for this room type. */
export function shownBoxes(room: RoomMeasurement): RoomBox[] {
  const defaults = DEFAULTS[room.roomType] ?? [];
  const saved = (room.boxes ?? []).filter((b) => b.kind === 'extra' || !isEmpty(b) || defaults.some((d) => d.kind === b.kind));
  const missing = defaults
    .filter((d) => !saved.some((b) => b.kind === d.kind))
    .map<RoomBox>((d) => ({ id: d.kind, kind: d.kind, label: d.label, width: null, height: null, depth: null, notes: '' }));
  return [...saved, ...missing].sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
}

/** A short size line for a unit, for pickers and summaries. */
export const boxSize = (b: RoomBox, unit: string) => `${b.width ?? '?'} × ${b.height ?? '?'}${b.depth ? ` × ${b.depth}` : ''} ${unit}`;

export function RoomBoxes({ room, locked, onChange }: { room: RoomMeasurement; locked: boolean; onChange: (boxes: RoomBox[]) => void }) {
  const boxes = shownBoxes(room);
  const extras = boxes.filter((b) => b.kind === 'extra').length;
  const set = (id: string, patch: Partial<RoomBox>) => onChange(boxes.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const numField = (b: RoomBox, k: 'width' | 'height' | 'depth', label: string) => (
    <TextField
      size="small"
      fullWidth
      type="number"
      label={`${label} (${room.unit})`}
      disabled={locked}
      inputProps={{ step: 0.1, min: 0 }}
      value={b[k] ?? ''}
      onChange={(e) => set(b.id, { [k]: e.target.value === '' ? null : Number(e.target.value) })}
    />
  );
  const addExtra = () =>
    onChange([...boxes, { id: `x${Date.now().toString(36)}`, kind: 'extra', label: `Extra box ${extras + 1}`, width: null, height: null, depth: null, notes: '' }]);

  return (
    <Box sx={{ border: '1px solid #ece4d6', borderRadius: '12px', p: 1.5, bgcolor: '#fdfbf7' }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 700 }}>{room.roomType === 'kitchen' ? 'Overhead cabinets, loft and extra boxes' : 'Loft and extra boxes'}</Typography>
          <Typography variant="caption" color="text.secondary">Measure each unit on its own. Sizes are in {room.unit}.</Typography>
        </Box>
        {!locked && (
          <Button size="small" variant="outlined" color="secondary" startIcon={<AddIcon />} onClick={addExtra}>
            Add extra box
          </Button>
        )}
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 1.5 }}>
        {boxes.map((b) => (
          <Box key={b.id} data-box={b.kind} sx={{ border: '1px solid', borderColor: b.kind === 'extra' ? '#e3c992' : '#e8e1d5', borderRadius: '10px', p: 1.2, bgcolor: '#fff' }}>
            <Stack direction="row" alignItems="flex-start" spacing={0.5} sx={{ mb: 1.6, minHeight: 44 }}>
              {b.kind === 'extra' ? (
                <TextField size="small" variant="standard" fullWidth disabled={locked} value={b.label} placeholder="Box name" onChange={(e) => set(b.id, { label: e.target.value })} InputProps={{ sx: { fontSize: 13.5, fontWeight: 700 } }} />
              ) : (
                <Box sx={{ flex: 1 }}>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 700, color: '#8a6328' }}>{b.label}</Typography>
                  <Typography sx={{ fontSize: 11, color: 'text.secondary', lineHeight: 1.3 }}>{HINT[b.kind]}</Typography>
                </Box>
              )}
              {!locked && b.kind === 'extra' && (
                <Tooltip title="Remove this box">
                  <IconButton size="small" onClick={() => onChange(boxes.filter((x) => x.id !== b.id))}><CloseIcon fontSize="small" /></IconButton>
                </Tooltip>
              )}
            </Stack>
            <Stack spacing={1.4}>
              {numField(b, 'width', b.kind === 'extra' ? 'Width' : 'Length')}
              {numField(b, 'height', 'Height')}
              {numField(b, 'depth', 'Depth')}
              <TextField size="small" fullWidth label="Notes" disabled={locked} placeholder={b.kind === 'overhead' ? 'Gap above counter, shutters' : b.kind === 'loft' ? 'Shutters, knob or handle' : ''} value={b.notes} onChange={(e) => set(b.id, { notes: e.target.value })} />
            </Stack>
          </Box>
        ))}
        {!locked && (
          <Box
            component="button"
            type="button"
            onClick={addExtra}
            sx={{ border: '1.5px dashed #d9c39a', borderRadius: '10px', bgcolor: 'transparent', color: '#8a6328', cursor: 'pointer', minHeight: 120, font: 'inherit', fontWeight: 600, fontSize: 13, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 0.5, '&:hover': { bgcolor: '#faf3e6' } }}
          >
            <AddIcon />
            Add extra box
          </Box>
        )}
      </Box>
    </Box>
  );
}
