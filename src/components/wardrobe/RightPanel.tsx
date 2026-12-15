/**
 * RIGHT PANEL of the designer:
 *   Dimensions · Material selection · Shutter configuration · Hardware · Live price
 */
import { HANDLE_INFO, HANDLE_ORDER, handleText } from '../../features/handles';
import { HandleSizeChips } from '../common/HandleSizeChips';
import { HandleGlyph } from '../kitchen/KitchenIcons';
import type { ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, ButtonBase, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { designerActions } from '../../features/wardrobe/designerSlice';
import { LIMITS } from '../../features/wardrobe/models';
import { HANDLE_FINISH_IDS } from '../../features/materials/catalogue';
import { DimensionInput } from '../common/DimensionInput';
import { MaterialSwatch } from '../materials/MaterialSwatch';
import { PriceSummary } from '../pricing/PriceSummary';
import { formatINR, ftIn } from '../../utils/format';
import type { HandleType, ShutterStyle } from '../../types';

const SHUTTER_STYLES: { id: ShutterStyle; label: string }[] = [
  { id: 'flat', label: 'Flat' },
  { id: 'grooved', label: 'Grooved' },
  { id: 'framed', label: 'Framed' },
  { id: 'glass', label: 'Glass' },
];

const HANDLES: { id: HandleType; label: string }[] = HANDLE_ORDER.map((id) => ({ id, label: HANDLE_INFO[id].label }));

export function RightPanel() {
  const dispatch = useAppDispatch();
  const config = useAppSelector((s) => s.designer.config);
  const emptyRoom = useAppSelector((s) => s.designer.emptyRoom);
  const materials = useAppSelector((s) => s.materials.items);
  const rules = useAppSelector((s) => s.pricing.rules);

  const laminates = materials.filter((m) => !HANDLE_FINISH_IDS.includes(m.id));
  const ext = materials.find((m) => m.id === config.externalMaterialId);
  const int = materials.find((m) => m.id === config.internalMaterialId);
  // Quick picks: the selected one plus a few popular ones from each family.
  const quickExternal = laminates.filter((m) => m.category !== 'internal' && m.available).slice(0, 15);
  const quickInternal = laminates.filter((m) => m.category === 'internal');
  const handleFinishes = materials.filter((m) => HANDLE_FINISH_IDS.includes(m.id));

  if (emptyRoom) {
    return (
      <Box sx={{ p: 2.5 }}>
        <Typography sx={{ fontSize: 15, fontWeight: 700, mb: 0.5 }}>The room is empty</Typography>
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
          Click a wardrobe to place it on the back wall. Its sizes, finishes and price show here, and you can drag it in 3D to move it.
        </Typography>
      </Box>
    );
  }

  return (
    <Box className="scroll-panel" sx={{ height: '100%' }}>
      <Section title="Dimensions" defaultExpanded>
        <Stack spacing={1.2}>
          <DimensionInput label="Width" value={config.width} min={LIMITS.width.min} max={LIMITS.width.max} onCommit={(v) => dispatch(designerActions.setDimension({ key: 'width', value: v }))} />
          <DimensionInput label="Wardrobe height (without loft)" value={config.height - config.loftHeight} min={1200} max={LIMITS.height.max - config.loftHeight} onCommit={(v) => dispatch(designerActions.setDimension({ key: 'bodyHeight', value: v }))} helper="Standard 7 ft" />
          <DimensionInput label="Depth" value={config.depth} min={LIMITS.depth.min} max={LIMITS.depth.max} onCommit={(v) => dispatch(designerActions.setDimension({ key: 'depth', value: v }))} />
          <DimensionInput label="Loft height" value={config.loftHeight} min={LIMITS.loftHeight.min} max={LIMITS.loftHeight.max} onCommit={(v) => dispatch(designerActions.setDimension({ key: 'loftHeight', value: v }))} helper={`Standard 2 ft. Total ${ftIn(config.height)}, ceiling 9' 6"`} />
        </Stack>
      </Section>

      <Section title="Materials" defaultExpanded subtitle={ext ? `${ext.name} / ${int?.name ?? ''}` : undefined}>
        <Typography variant="caption" color="text.secondary">External laminate</Typography>
        <SwatchGrid>
          {quickExternal.map((m) => (
            <MaterialSwatch key={m.id} material={m} size={44} showLabel={false} selected={m.id === config.externalMaterialId} onClick={() => dispatch(designerActions.setMaterial({ slot: 'external', id: m.id }))} />
          ))}
        </SwatchGrid>
        {ext && <SelectedLine name={ext.name} detail={`${ext.brand} · ${ext.code} · ${ext.finish}`} />}
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1.5, display: 'block' }}>Internal laminate</Typography>
        <SwatchGrid>
          {quickInternal.map((m) => (
            <MaterialSwatch key={m.id} material={m} size={44} showLabel={false} selected={m.id === config.internalMaterialId} onClick={() => dispatch(designerActions.setMaterial({ slot: 'internal', id: m.id }))} />
          ))}
        </SwatchGrid>
        {int && <SelectedLine name={int.name} detail={`${int.brand} · ${int.code}`} />}
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>More finishes in the Materials tab on the left.</Typography>
      </Section>

      <Section title="Shutters" defaultExpanded subtitle={`${cap(config.shutterType)} · ${cap(config.shutterStyle)}`}>
        <Typography variant="caption" color="text.secondary">Shutter type</Typography>
        <ToggleButtonGroup fullWidth exclusive size="small" value={config.shutterType} onChange={(_, v) => v && dispatch(designerActions.setShutterType(v))} sx={{ mb: 1.5, mt: 0.5 }}>
          <ToggleButton value="hinged">Hinged</ToggleButton>
          <ToggleButton value="sliding">Sliding</ToggleButton>
        </ToggleButtonGroup>
        <Typography variant="caption" color="text.secondary">Shutter style</Typography>
        <ToggleButtonGroup fullWidth exclusive size="small" value={config.shutterStyle} onChange={(_, v) => v && dispatch(designerActions.setShutterStyle(v))} sx={{ mt: 0.5 }}>
          {SHUTTER_STYLES.map((s) => (
            <ToggleButton key={s.id} value={s.id}>{s.label}</ToggleButton>
          ))}
        </ToggleButtonGroup>
        {rules.shutterStyleSurcharge[config.shutterStyle] > 0 && (
          <Typography variant="caption" color="text.secondary">+{formatINR(rules.shutterStyleSurcharge[config.shutterStyle])}/sq.ft of shutter</Typography>
        )}
      </Section>

      <Section title="Hardware" subtitle={handleText(config.handleType, config.handleLength)}>
        <Typography variant="caption" color="text.secondary">Handle type</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 0.6, mt: 0.5 }}>
          {HANDLES.map((h) => {
            const on = config.handleType === h.id;
            return (
              <ButtonBase
                key={h.id}
                onClick={() => dispatch(designerActions.setHandleType(h.id))}
                aria-pressed={on}
                sx={{ flexDirection: 'column', gap: 0.3, py: 0.8, borderRadius: 1.5, border: 1.5, borderColor: on ? 'primary.main' : 'divider', bgcolor: on ? '#fbf3e4' : '#fff', color: on ? 'primary.dark' : 'text.primary' }}
              >
                <HandleGlyph handle={h.id} size={26} />
                <Typography sx={{ fontSize: 12, fontWeight: on ? 700 : 500 }}>{h.label}</Typography>
              </ButtonBase>
            );
          })}
        </Box>
        <Box sx={{ mb: 1.5 }}>
          <HandleSizeChips type={config.handleType} value={config.handleLength} onChange={(mm) => dispatch(designerActions.setHandleLength(mm))} doorMm={config.height} />
        </Box>
        <Typography variant="caption" color="text.secondary">Handle & fittings finish</Typography>
        <SwatchGrid>
          {handleFinishes.map((m) => (
            <MaterialSwatch key={m.id} material={m} size={44} selected={m.id === config.handleFinishId} onClick={() => dispatch(designerActions.setMaterial({ slot: 'handle', id: m.id }))} />
          ))}
        </SwatchGrid>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          {config.shutterType === 'hinged' ? `Hinges: ${formatINR(rules.hingeSetPrice)} per shutter` : `Sliding track: ${formatINR(rules.slidingSystemPerFt)} per running ft`}
        </Typography>
      </Section>

      <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider', bgcolor: '#fffdf9' }}>
        <PriceSummary compact />
      </Box>
    </Box>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Section({ title, subtitle, children, defaultExpanded }: { title: string; subtitle?: string; children: ReactNode; defaultExpanded?: boolean }) {
  return (
    <Accordion defaultExpanded={defaultExpanded} disableGutters elevation={0} square sx={{ borderBottom: 1, borderColor: 'divider', '&:before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandIcon />} sx={{ px: 2, minHeight: 48 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle2">{title}</Typography>
          {subtitle && <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>{subtitle}</Typography>}
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 2, pt: 0, pb: 2 }}>{children}</AccordionDetails>
    </Accordion>
  );
}

export function SwatchGrid({ children }: { children: ReactNode }) {
  return <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(46px, 1fr))', gap: 0.8, mt: 0.8 }}>{children}</Box>;
}

export function SelectedLine({ name, detail }: { name: string; detail: string }) {
  return (
    <Box sx={{ mt: 1 }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>{name}</Typography>
      <Typography variant="caption" color="text.secondary">{detail}</Typography>
    </Box>
  );
}
