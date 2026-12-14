/**
 * The "Lights" step, shared by the kitchen / wall unit designer and the
 * wardrobe designer: pick ceiling and wall lights, set how many, their colour
 * and which wall (A back, B left, C right), and see their price.
 */
import { Box, Button, Stack, Switch, Tooltip, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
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
  onSuggest: () => void;
  onLightAllWalls: () => void;
}

export function LightsPanel({ lights, rates, strips, kinds, suggestLabel, onAdd, onUpdate, onRemove, onSuggest, onLightAllWalls }: Props) {
  const dispatch = useAppDispatch();
  const lightsOn = useAppSelector((s) => s.view.lightsOn);
  const evening = () => {
    if (!lightsOn) dispatch(viewActions.setLightsOn(true));
  };
  const specs = LIGHT_SPECS.filter((l) => !kinds || kinds.includes(l.id));
  const total = lightPriceLinesFor(lights, rates, strips).reduce((a, l) => a + l.amount, 0);
  const tile = (place: 'ceiling' | 'wall') =>
    specs
      .filter((l) => l.place === place)
      .map((l) => {
        const count = lights.filter((x) => x.kind === l.id).length;
        return <Tile key={l.id} dense icon={<LightGlyph kind={l.id} />} label={l.short} sub={count ? 'Added' : l.watt} selected={count > 0} title={l.hint} onClick={() => { onAdd(l.id); evening(); }} />;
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
        {lights.length === 0 && <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>No lights yet. Tap a light above to add it.</Typography>}
        <Stack spacing={1}>
          {lights.map((l) => {
            const spec = getLightSpec(l.kind);
            const amount = lightPriceLinesFor([l], rates, strips)[0]?.amount ?? 0;
            const auto = strips[l.kind as keyof StripLengths] ?? 0;
            return (
              <Box key={l.id} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.1, bgcolor: '#fff' }}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Box sx={{ width: 36, height: 36, borderRadius: 1.5, bgcolor: '#f7f4ef', display: 'grid', placeItems: 'center', color: '#6f6a62', flexShrink: 0 }}>
                    <LightGlyph kind={l.kind} size={26} />
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 700 }} noWrap>{spec.name}</Typography>
                    <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{formatINR(amount)}</Typography>
                  </Box>
                  {spec.strip ? (
                    <FeetField value={l.length ?? auto} min={6} max={1200} width={78} onCommit={(v) => onUpdate(l.id, { length: v })} ariaLabel={`${spec.name} length`} />
                  ) : (
                    <Stepper value={l.qty} min={1} max={spec.max} onChange={(v) => onUpdate(l.id, { qty: v })} ariaLabel={spec.short} />
                  )}
                  <Tooltip title="Remove">
                    <Button size="small" color="inherit" onClick={() => onRemove(l.id)} sx={{ minWidth: 0, px: 0.5, color: 'text.secondary' }} aria-label={`Remove ${spec.name}`}>
                      <DeleteIcon sx={{ fontSize: 19 }} />
                    </Button>
                  </Tooltip>
                </Stack>
                <Box sx={{ mt: 0.9 }}>
                  <Segmented value={l.tone} options={TONES.map((t) => ({ value: t.id, label: t.label }))} onChange={(v) => onUpdate(l.id, { tone: v })} />
                </Box>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.7 }}>
                  <Typography sx={{ fontSize: 11.5, color: 'text.secondary', width: 44, flexShrink: 0 }}>{spec.strip ? 'W / m' : 'Power'}</Typography>
                  <Box sx={{ flex: 1 }}>
                    <Segmented value={lightWatts(l)} options={spec.wattChoices.map((w) => ({ value: w, label: `${w} W` }))} onChange={(v) => onUpdate(l.id, { watts: v })} />
                  </Box>
                </Stack>
                {spec.onWall && (
                  <Box sx={{ mt: 0.7 }}>
                    <Segmented value={Math.min(l.wall ?? 0, 2)} options={[0, 1, 2].map((i) => ({ value: i, label: `Wall ${['A', 'B', 'C'][i]}` }))} onChange={(v) => onUpdate(l.id, { wall: v })} />
                  </Box>
                )}
                {spec.strip && (
                  <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: 0.6 }}>
                    {l.length ? (
                      <>Typed in. <Box component="span" onClick={() => onUpdate(l.id, { length: undefined })} sx={{ color: ACCENT, cursor: 'pointer', fontWeight: 600 }}>Use the design length ({inchesText(auto)})</Box></>
                    ) : (
                      'Length worked out from the design. Type a size to change it.'
                    )}
                  </Typography>
                )}
              </Box>
            );
          })}
        </Stack>
      </Block>
      <Block sx={{ borderBottom: 0 }}>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Every light is 15 W or less. Lights show in the full quote under Lighting. Rates are in Price Management.</Typography>
      </Block>
    </>
  );
}
