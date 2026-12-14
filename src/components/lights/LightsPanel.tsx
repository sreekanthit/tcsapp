/**
 * The "Lights" step, shared by the kitchen / wall unit designer and the
 * wardrobe designer: pick ceiling and wall lights, set how many, their colour
 * and which wall (A back, B left, C right), and see their price.
 */
import { useEffect, useRef, useState } from 'react';
import { Box, Button, ButtonBase, Collapse, Stack, Switch, Tooltip, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { viewActions } from '../../features/app/viewSlice';
import { getLightSpec, LIGHT_SPECS, lightPriceLinesFor, lightWatts, TONES, type StripLengths } from '../../features/lights/lights';
import { formatINR, inchesText } from '../../utils/format';
import type { LightKind, LightRate, RoomLight } from '../../types';
import { LightGlyph } from './LightGlyph';
import { ACCENT, Block, FeetField, Label, PropRow, Segmented, Stepper, Tile, TileGrid } from '../kitchen/KitchenUi';

type Patch = Partial<Pick<RoomLight, 'qty' | 'tone' | 'length' | 'wall' | 'watts'>>;

interface Props {
  lights: RoomLight[];
  rates: LightRate[];
  strips: StripLengths;
  /** Light kinds offered (default: all). */
  kinds?: LightKind[];
  suggestLabel: string;
  onAdd: (kind: LightKind) => void;
  onUpdate: (id: string, patch: Patch) => void;
  onRemove: (id: string) => void;
  /** Take every light of a kind out (second tap on its tile). */
  onRemoveKind: (kind: LightKind) => void;
  onSuggest: () => void;
  onLightAllWalls: () => void;
}

export function LightsPanel({ lights, rates, strips, kinds, suggestLabel, onAdd, onUpdate, onRemove, onRemoveKind, onSuggest, onLightAllWalls }: Props) {
  const dispatch = useAppDispatch();
  const lightsOn = useAppSelector((s) => s.view.lightsOn);
  const evening = () => {
    if (!lightsOn) dispatch(viewActions.setLightsOn(true));
  };
  // One light open for changes at a time; a newly added light opens by itself.
  const [open, setOpen] = useState<string | null>(null);
  const seen = useRef(new Set(lights.map((l) => l.id)));
  useEffect(() => {
    const fresh = lights.find((l) => !seen.current.has(l.id));
    seen.current = new Set(lights.map((l) => l.id));
    if (fresh) setOpen(fresh.id);
  }, [lights]);
  const specs = LIGHT_SPECS.filter((l) => !kinds || kinds.includes(l.id));
  const total = lightPriceLinesFor(lights, rates, strips).reduce((a, l) => a + l.amount, 0);
  const tile = (place: 'ceiling' | 'wall') =>
    specs
      .filter((l) => l.place === place)
      .map((l) => {
        const mine = lights.filter((x) => x.kind === l.id);
        const qty = l.strip ? 0 : mine.reduce((a, x) => a + x.qty, 0);
        const sub = mine.length ? (qty ? `${qty} added` : 'Added') : l.watt;
        return (
          <Tile
            key={l.id}
            dense
            check
            icon={<LightGlyph kind={l.id} />}
            label={l.short}
            sub={sub}
            selected={mine.length > 0}
            title={mine.length ? 'Tap again to take it out' : l.hint}
            onClick={() => {
              if (mine.length) onRemoveKind(l.id);
              else {
                onAdd(l.id);
                evening();
              }
            }}
          />
        );
      });

  return (
    <>
      <Block>
        <PropRow label="Evening view" hint="Switch the lights on in 3D">
          <Switch checked={lightsOn} onChange={(e) => dispatch(viewActions.setLightsOn(e.target.checked))} inputProps={{ 'aria-label': 'Evening view' }} />
        </PropRow>
        {lights.length === 0 && (
          <Button fullWidth variant="outlined" size="small" onClick={() => { onSuggest(); dispatch(viewActions.setLightsOn(true)); }} sx={{ mt: 1 }}>
            {suggestLabel}
          </Button>
        )}
      </Block>
      <Block>
        <Label>Ceiling</Label>
        <TileGrid>{tile('ceiling')}</TileGrid>
        <Box sx={{ mt: 1.6 }}>
          <Label>Wall</Label>
          <TileGrid cols={2}>{tile('wall')}</TileGrid>
        </Box>
        <Button fullWidth variant="outlined" size="small" color="inherit" onClick={() => { onLightAllWalls(); evening(); }} sx={{ mt: 1.4, borderColor: 'divider', fontSize: 12.5 }}>
          Light all 3 walls (wall washers on A, B and C)
        </Button>
        <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: 0.8 }}>Wall A is the back wall, B the left wall and C the right wall, seen from the open side.</Typography>
      </Block>
      <Block>
        <Label action={lights.length > 0 ? <Typography sx={{ fontSize: 12.5, fontWeight: 700 }}>{formatINR(total)}</Typography> : undefined}>In this room</Label>
        {lights.length === 0 && <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>No lights yet. Tap a light above to add it, tap it again to take it out.</Typography>}
        <Stack spacing={0.8}>
          {lights.map((l) => {
            const spec = getLightSpec(l.kind);
            const amount = lightPriceLinesFor([l], rates, strips)[0]?.amount ?? 0;
            const auto = strips[l.kind as keyof StripLengths] ?? 0;
            const isOpen = open === l.id;
            const toneLabel = TONES.find((t) => t.id === l.tone)?.label ?? '';
            const summary = [
              spec.strip ? inchesText(l.length ?? auto) : `${l.qty} nos`,
              spec.strip ? `${lightWatts(l)} W/m` : `${lightWatts(l)} W`,
              toneLabel,
              spec.onWall ? `Wall ${['A', 'B', 'C'][Math.min(l.wall ?? 0, 2)]}` : '',
            ].filter(Boolean).join(' · ');
            return (
              <Box key={l.id} sx={{ border: 1.5, borderColor: isOpen ? ACCENT : 'divider', borderRadius: 2, bgcolor: '#fff', transition: 'border-color .15s' }}>
                <Stack direction="row" spacing={0.5} alignItems="center" sx={{ pr: 0.6 }}>
                  <ButtonBase
                    onClick={() => setOpen(isOpen ? null : l.id)}
                    aria-expanded={isOpen}
                    aria-label={`${isOpen ? 'Close' : 'Change'} ${spec.name}`}
                    sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', textAlign: 'left', gap: 1, p: 0.9, borderRadius: 2 }}
                  >
                    <Box sx={{ width: 32, height: 32, borderRadius: 1.5, bgcolor: '#f7f4ef', display: 'grid', placeItems: 'center', color: '#6f6a62', flexShrink: 0 }}>
                      <LightGlyph kind={l.kind} size={24} />
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontSize: 13, fontWeight: 700 }} noWrap>{spec.name}</Typography>
                      <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }} noWrap>{summary}</Typography>
                    </Box>
                    <Typography sx={{ fontSize: 12, fontWeight: 700, flexShrink: 0 }}>{formatINR(amount)}</Typography>
                    <ExpandIcon sx={{ fontSize: 20, color: 'text.secondary', transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
                  </ButtonBase>
                  <Tooltip title="Remove">
                    <Button size="small" color="inherit" onClick={() => onRemove(l.id)} sx={{ minWidth: 0, px: 0.5, color: 'text.secondary' }} aria-label={`Remove ${spec.name}`}>
                      <DeleteIcon sx={{ fontSize: 19 }} />
                    </Button>
                  </Tooltip>
                </Stack>
                <Collapse in={isOpen} unmountOnExit>
                  <Box sx={{ px: 1.1, pb: 1.1, pt: 0.2 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography sx={{ fontSize: 11.5, color: 'text.secondary', width: 52, flexShrink: 0 }}>{spec.strip ? 'Length' : 'How many'}</Typography>
                      {spec.strip ? (
                        <FeetField value={l.length ?? auto} min={6} max={1200} width={90} onCommit={(v) => onUpdate(l.id, { length: v })} ariaLabel={`${spec.name} length`} />
                      ) : (
                        <Stepper value={l.qty} min={1} max={spec.max} onChange={(v) => onUpdate(l.id, { qty: v })} ariaLabel={spec.short} />
                      )}
                    </Stack>
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.8 }}>
                      <Typography sx={{ fontSize: 11.5, color: 'text.secondary', width: 52, flexShrink: 0 }}>Colour</Typography>
                      <Box sx={{ flex: 1 }}>
                        <Segmented value={l.tone} options={TONES.map((t) => ({ value: t.id, label: t.label }))} onChange={(v) => onUpdate(l.id, { tone: v })} />
                      </Box>
                    </Stack>
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.8 }}>
                      <Typography sx={{ fontSize: 11.5, color: 'text.secondary', width: 52, flexShrink: 0 }}>{spec.strip ? 'W / m' : 'Power'}</Typography>
                      <Box sx={{ flex: 1 }}>
                        <Segmented value={lightWatts(l)} options={spec.wattChoices.map((w) => ({ value: w, label: `${w} W` }))} onChange={(v) => onUpdate(l.id, { watts: v })} />
                      </Box>
                    </Stack>
                    {spec.onWall && (
                      <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.8 }}>
                        <Typography sx={{ fontSize: 11.5, color: 'text.secondary', width: 52, flexShrink: 0 }}>Wall</Typography>
                        <Box sx={{ flex: 1 }}>
                          <Segmented value={Math.min(l.wall ?? 0, 2)} options={[0, 1, 2].map((i) => ({ value: i, label: ['A back', 'B left', 'C right'][i] }))} onChange={(v) => onUpdate(l.id, { wall: v })} />
                        </Box>
                      </Stack>
                    )}
                    {spec.strip && (
                      <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: 0.8 }}>
                        {l.length ? (
                          <>Typed in. <Box component="span" onClick={() => onUpdate(l.id, { length: undefined })} sx={{ color: ACCENT, cursor: 'pointer', fontWeight: 600 }}>Use the design length ({inchesText(auto)})</Box></>
                        ) : (
                          'Length worked out from the design. Type a size to change it.'
                        )}
                      </Typography>
                    )}
                    {spec.onWall && (
                      <Button size="small" startIcon={<AddIcon />} onClick={() => { onAdd(l.kind); evening(); }} sx={{ mt: 0.8, fontSize: 12, color: ACCENT, px: 0.5 }}>
                        Same light on another wall
                      </Button>
                    )}
                  </Box>
                </Collapse>
              </Box>
            );
          })}
        </Stack>
        {lights.length > 0 && (
          <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: 1 }}>Tap a light to change how many, colour, power or wall. Tap its tile above again to take it out.</Typography>
        )}
      </Block>
      <Block sx={{ borderBottom: 0 }}>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Every light is 15 W or less. Lights show in the full quote under Lighting. Rates are in Price Management.</Typography>
      </Block>
    </>
  );
}
