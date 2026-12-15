/**
 * The Design Studio configurator, drawn to the wardrobe configurator picture:
 * the unit large in the middle, with floating cards for the inside, the sizes
 * and the doors, joined to the drawing by thin lines. Undo, redo, turn, reset
 * and zoom sit along the bottom. No prices: the button bottom left adds the
 * room to the design, and prices are made later in Quotations.
 */
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Box, Button, IconButton, MenuItem, Slider, Stack, Switch, TextField, Tooltip, Typography } from '@mui/material';
import BackIcon from '@mui/icons-material/ChevronLeftRounded';
import PrintIcon from '@mui/icons-material/LocalPrintshopOutlined';
import ShareIcon from '@mui/icons-material/ShareOutlined';
import UndoIcon from '@mui/icons-material/UndoRounded';
import RedoIcon from '@mui/icons-material/RedoRounded';
import ResetIcon from '@mui/icons-material/RestartAltRounded';
import MinusIcon from '@mui/icons-material/RemoveRounded';
import PlusIcon from '@mui/icons-material/AddRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import GridIcon from '@mui/icons-material/GridViewOutlined';
import SizeIcon from '@mui/icons-material/StraightenOutlined';
import DoorIcon from '@mui/icons-material/DoorSlidingOutlined';
import PaletteIcon from '@mui/icons-material/PaletteOutlined';
import ShelfIcon from '@mui/icons-material/ViewDayOutlined';
import RodIcon from '@mui/icons-material/HorizontalRuleRounded';
import DrawerIcon from '@mui/icons-material/InboxOutlined';
import ShoeIcon from '@mui/icons-material/DirectionsWalkOutlined';
import BasketIcon from '@mui/icons-material/ShoppingBasketOutlined';
import PantsIcon from '@mui/icons-material/CheckroomOutlined';
import CornerIcon from '@mui/icons-material/BorderStyleOutlined';
import LoftIcon from '@mui/icons-material/VerticalAlignTopRounded';
import LightIcon from '@mui/icons-material/LightbulbOutlined';
import CubeIcon from '@mui/icons-material/ViewInArOutlined';
import ImageIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import LockIcon from '@mui/icons-material/LockOutlined';
import { boxSize } from './RoomBoxes';
import { STD_LOFT_FT } from '../Elevation';
import type { RoomConfig, RoomMeasurement } from '../types';
import { Elevation, elevationBox } from '../Elevation';
import { gold, goldPale } from '../ui';
import { brand } from '../../../theme';

export interface ConfigDraft {
  id?: string;
  roomType: string;
  name: string;
  configuration: RoomConfig;
  dimensions: { width?: number | null; height?: number | null; depth?: number | null; unit?: string; measurementId?: string | null };
  notes: string;
}

export interface SpaceOptions {
  title: string;
  types: string[];
  accessories: string[];
}

const ACCENT = gold;
const DOOR_COUNTS = [1, 2, 3, 4, 5, 6];
const PROFILES = ['Aluminium (Silver)', 'Matte Black', 'Champagne', 'Rose Gold', 'Wood Grain'];
const PROFILE_SWATCH: Record<string, string> = { 'Aluminium (Silver)': 'linear-gradient(135deg,#e6e8ea,#9da2a7)', 'Matte Black': '#2b2b2b', Champagne: 'linear-gradient(135deg,#e7d3a8,#b9965a)', 'Rose Gold': 'linear-gradient(135deg,#ecc6b8,#b9806f)', 'Wood Grain': 'linear-gradient(135deg,#b48a5f,#7d5a3a)' };
const FILLINGS = ['Laminate', 'Mirror / Glass', 'Lacquered Glass', 'Acrylic', 'Veneer', 'PU Paint', 'Membrane'];
const FILL_SWATCH: Record<string, string> = { Laminate: 'linear-gradient(135deg,#e2d6c4,#c8b597)', 'Mirror / Glass': 'linear-gradient(135deg,#f3f7f8,#b9cbd1)', 'Lacquered Glass': 'linear-gradient(135deg,#f4f1ec,#d9d2c7)', Acrylic: 'linear-gradient(135deg,#fbf8f4,#e3dbd0)', Veneer: 'linear-gradient(135deg,#c39a6d,#94693f)', 'PU Paint': 'linear-gradient(135deg,#eeebe5,#d1cabf)', Membrane: 'linear-gradient(135deg,#ddd0bd,#bfae94)' };
const CORNERS = ['None', 'Left', 'Right'];
const LAYOUTS = [
  { id: 'full', label: 'Full height panels' },
  { id: 'two', label: 'Two-part panels' },
  { id: 'three', label: 'Three-part panels' },
];
const UNITS: Record<string, number> = { mm: 1, in: 25.4, ft: 304.8 };

interface Props {
  draft: ConfigDraft;
  opts: SpaceOptions;
  materials: string[];
  finishes: string[];
  layouts?: string[];
  measurements: RoomMeasurement[];
  locked: boolean;
  busy: boolean;
  canUndo: boolean;
  canRedo: boolean;
  code?: string;
  renders: { url: string; name?: string }[];
  onChange: (d: ConfigDraft) => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onSave: () => void;
  onBack: () => void;
  onOpen3D?: () => void;
  onAddRender?: () => void;
  notify: (msg: string, kind?: 'success' | 'error' | 'warning' | 'info') => void;
}

export function DesignConfigurator(p: Props) {
  const { draft, locked } = p;
  const cfg = draft.configuration;
  const acc = cfg.accessories ?? [];
  const unit = draft.dimensions.unit ?? 'ft';
  const isWardrobe = draft.roomType === 'wardrobe';
  const canvasRef = useRef<HTMLDivElement>(null);
  const drawRef = useRef<HTMLDivElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const sizeRef = useRef<HTMLDivElement>(null);
  const doorRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [wide, setWide] = useState(true);
  const [turn, setTurn] = useState(180);
  const [zoom, setZoom] = useState(100);
  const [showRender, setShowRender] = useState(false);
  const [editName, setEditName] = useState(false);
  const [lines, setLines] = useState<{ a: [number, number]; b: [number, number] }[]>([]);
  const [spots, setSpots] = useState<[number, number][]>([]);
  const [linesOn, setLinesOn] = useState(true);

  const setCfg = (patch: Partial<RoomConfig>) => p.onChange({ ...draft, configuration: { ...cfg, ...patch } });
  const stdLoft = unit === 'mm' ? 610 : unit === 'in' ? 24 : STD_LOFT_FT;
  const toggleAcc = (a: string, on: boolean) =>
    setCfg({
      accessories: on ? [...acc.filter((x) => x !== a), a] : acc.filter((x) => x !== a),
      // A loft switched on starts at the standard 2 ft.
      ...(a === 'Loft' && on && !Number(cfg.loftHeight) ? { loftHeight: stdLoft } : {}),
    });
  const hasLoftNow = acc.includes('Loft') && (isWardrobe || draft.roomType === 'kitchen');
  const loftValue = Number(cfg.loftHeight) || stdLoft;
  const setDim = (k: 'width' | 'height' | 'depth', v: string) => p.onChange({ ...draft, dimensions: { ...draft.dimensions, [k]: v === '' ? null : Number(v), measurementId: null } });
  const setUnit = (u: string) => {
    const f = (UNITS[unit] ?? 1) / (UNITS[u] ?? 1);
    const conv = (v?: number | null) => (v == null ? v : Math.round(v * f * (u === 'mm' ? 1 : 10)) / (u === 'mm' ? 1 : 10));
    const loftHeight = cfg.loftHeight != null ? conv(Number(cfg.loftHeight)) : undefined;
    p.onChange({ ...draft, configuration: loftHeight != null ? { ...cfg, loftHeight } : cfg, dimensions: { ...draft.dimensions, unit: u, width: conv(draft.dimensions.width), height: conv(draft.dimensions.height), depth: conv(draft.dimensions.depth) } });
  };

  // Place the markers on the drawing and join them to the cards.
  const measure = useCallback(() => {
    const canvas = canvasRef.current;
    const drawEl = drawRef.current;
    if (!canvas || !drawEl) return;
    const cw = canvas.clientWidth;
    setWide(cw >= 980);
    const box = elevationBox(draft.roomType, { ...cfg, unitHint: unit }, draft.dimensions.width, draft.dimensions.height);
    const cr = canvas.getBoundingClientRect();
    const dr0 = drawEl.getBoundingClientRect();
    const dw = drawEl.clientWidth;
    const dh = drawEl.clientHeight;
    const s = Math.min(dw / 560, dh / 420);
    const ox = dr0.left - cr.left + (dw - 560 * s) / 2;
    const oy = dr0.top - cr.top + (dh - 420 * s) / 2;
    const pt = (x: number, y: number): [number, number] => [ox + x * s, oy + y * s];
    const bodyY = box.y0 + box.loft;
    const bodyH = box.h - box.loft;
    const inside = pt(box.x0 + (box.cutW ? box.cutW / 2 : box.w * 0.25), bodyY + bodyH * 0.42);
    const doors = pt(box.x0 + box.cutW + (box.w - box.cutW) * 0.62, bodyY + bodyH * 0.55);
    const corner = pt(box.x0 + box.w - 4, box.y0 + 4);
    // Sit on the plinth, clear of the width label below it.
    const base = pt(box.x0 + box.w * 0.82, box.floor - 4);
    setSpots([inside, doors, base]);
    const edge = (el: HTMLDivElement | null, side: 'left' | 'right', yf = 0.5): [number, number] | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return [(side === 'left' ? r.left : r.right) - cr.left, r.top - cr.top + r.height * yf];
    };
    const l = edge(leftRef.current, 'right', 0.35);
    const sz = edge(sizeRef.current, 'left', 0.5);
    const dr = edge(doorRef.current, 'left', 0.3);
    setLines([l && { a: inside, b: l }, sz && { a: corner, b: sz }, dr && { a: doors, b: dr }].filter(Boolean) as { a: [number, number]; b: [number, number] }[]);
  }, [draft.roomType, draft.dimensions.width, draft.dimensions.height, unit, cfg]);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(() => measure());
    [canvasRef, drawRef, leftRef, sizeRef, doorRef].forEach((r) => r.current && ro.observe(r.current));
    return () => ro.disconnect();
  }, [measure, wide]);

  const transformed = turn !== 180 || zoom !== 100;
  const render = showRender && p.renders.length ? p.renders[p.renders.length - 1] : null;

  const share = async () => {
    const d = draft.dimensions;
    const text = [
      draft.name,
      [cfg.type, isWardrobe && cfg.doors ? `${cfg.doors} doors` : '', cfg.finish, cfg.material].filter(Boolean).join(' · '),
      `Size: ${[d.width, d.height, d.depth].filter((x) => x != null).join(' × ')} ${unit}${hasLoftNow ? `, loft ${loftValue} ${unit}` : ''}`,
      isWardrobe ? `Inside: ${cfg.shelves ?? 5} shelves, ${cfg.rods ?? 2} hanging rods, ${cfg.drawers ?? 3} drawers` : '',
      acc.length ? `Extras: ${acc.join(', ')}` : '',
      p.code ? `Design code: ${p.code}` : '',
    ].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      p.notify('Design summary copied. Paste it into WhatsApp or email.', 'success');
    } catch {
      p.notify('Could not copy the summary on this computer', 'error');
    }
  };

  const print = () => {
    const svg = svgRef.current?.outerHTML ?? '';
    const w = window.open('', '_blank', 'width=900,height=700');
    if (!w) return p.notify('Please allow pop-ups to print', 'warning');
    const d = draft.dimensions;
    const rows: [string, string][] = [
      ['Type', String(cfg.type ?? '')],
      ['Size', `${[d.width, d.height, d.depth].filter((x) => x != null).join(' × ')} ${unit}${hasLoftNow ? `, loft ${loftValue} ${unit}` : ''}`],
      ['Ceiling', `9' 6" (fixed)`],
      ...(isWardrobe ? ([['Doors', `${cfg.doors ?? '—'} · ${LAYOUTS.find((x) => x.id === cfg.doorLayout)?.label ?? 'Full height panels'}`], ['Inside', `${cfg.shelves ?? 5} shelves, ${cfg.rods ?? 2} rods, ${cfg.drawers ?? 3} drawers`], ['Profile', String(cfg.profile ?? PROFILES[0])]] as [string, string][]) : []),
      ['Carcass', String(cfg.material ?? '')],
      ['Finish', String(cfg.finish ?? '')],
      ['Extras', acc.join(', ') || '—'],
    ];
    const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] as string);
    w.document.write(`<!doctype html><html><head><title>${esc(draft.name)}</title><style>body{font-family:Segoe UI,Inter,sans-serif;margin:28px;color:#1d1c1a}h1{font-size:20px;margin:0 0 4px}p{color:#7b746a;margin:0 0 14px}svg{width:100%;max-height:460px}table{border-collapse:collapse;width:100%;margin-top:14px;font-size:13px}td{border-bottom:1px solid #eee5d8;padding:6px 4px}td:first-child{color:#7b746a;width:140px}</style></head><body><h1>${esc(draft.name)}</h1><p>${p.code ? `Design code ${esc(p.code)} · ` : ''}The Cubik Spaces · design only, no prices</p>${svg}<table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table><script>setTimeout(()=>{window.print()},300)</script></body></html>`);
    w.document.close();
  };

  /* ---------------- cards ---------------- */
  const insideCard = (
    <Card innerRef={leftRef} title={isWardrobe ? 'Internal Configuration' : 'Configuration'} icon={<GridIcon />} width={wide ? 280 : undefined}>
      {isWardrobe ? (
        <>
          <NumRow icon={<ShelfIcon />} label="Shelves" value={Number(cfg.shelves ?? 5)} min={0} max={10} disabled={locked} onChange={(v) => setCfg({ shelves: v })} />
          <NumRow icon={<RodIcon />} label="Hanging Rods" value={Number(cfg.rods ?? 2)} min={0} max={3} disabled={locked} onChange={(v) => setCfg({ rods: v })} />
          <NumRow icon={<DrawerIcon />} label="Drawers" value={Number(cfg.drawers ?? 3)} min={0} max={6} disabled={locked} onChange={(v) => setCfg({ drawers: v })} />
          <ToggleRow icon={<ShoeIcon />} label="Shoe Rack" on={acc.includes('Shoe Rack')} disabled={locked} onChange={(v) => toggleAcc('Shoe Rack', v)} />
          <ToggleRow icon={<BasketIcon />} label="Wire Baskets" on={acc.includes('Wire Baskets')} disabled={locked} onChange={(v) => toggleAcc('Wire Baskets', v)} />
          <ToggleRow icon={<PantsIcon />} label="Pull-Out Pants Rack" on={acc.includes('Trouser Pull-out')} disabled={locked} onChange={(v) => toggleAcc('Trouser Pull-out', v)} />
          <ToggleRow icon={<LoftIcon />} label="Loft" on={acc.includes('Loft')} disabled={locked} onChange={(v) => toggleAcc('Loft', v)} />
          <ToggleRow icon={<LightIcon />} label="Internal Lighting" on={acc.includes('Internal Lighting')} disabled={locked} onChange={(v) => toggleAcc('Internal Lighting', v)} />
          <SelectRow icon={<CornerIcon />} label="Corner Module" value={String(cfg.corner ?? 'None')} options={CORNERS} disabled={locked} onChange={(v) => setCfg({ corner: v })} />
          <SelectRow icon={<PaletteIcon />} label="Carcass" value={String(cfg.material ?? p.materials[0])} options={p.materials} disabled={locked} onChange={(v) => setCfg({ material: v })} />
        </>
      ) : draft.roomType === 'other' ? (
        <TextField size="small" label="What is needed" multiline minRows={3} fullWidth disabled={locked} value={(cfg.scope as string) ?? ''} onChange={(e) => setCfg({ scope: e.target.value })} sx={{ mt: 0.5 }} />
      ) : (
        <>
          <SelectRow icon={<GridIcon />} label="Type" value={String(cfg.type ?? p.opts.types[0])} options={p.opts.types} disabled={locked} onChange={(v) => setCfg({ type: v })} />
          {p.layouts && <SelectRow icon={<CornerIcon />} label="Layout" value={String(cfg.layout ?? '')} options={['', ...p.layouts]} disabled={locked} onChange={(v) => setCfg({ layout: v })} />}
          {draft.roomType === 'kitchen' && (
            <>
              <ToggleRow icon={<DrawerIcon />} label="Base cabinets" on={cfg.base !== false} disabled={locked} onChange={(v) => setCfg({ base: v })} />
              <ToggleRow icon={<ShelfIcon />} label="Middle (wall) cabinets" on={cfg.middle !== false} disabled={locked} onChange={(v) => setCfg({ middle: v })} />
              <NumRow icon={<SizeIcon />} label={`Backside storage (${unit})`} value={Number(cfg.backside ?? 0)} min={0} max={unit === 'mm' ? 9000 : unit === 'in' ? 360 : 30} disabled={locked} onChange={(v) => setCfg({ backside: v })} />
              <NumRow icon={<GridIcon />} label="Pantry units" value={Number(cfg.pantry ?? 0)} min={0} max={6} disabled={locked} onChange={(v) => setCfg({ pantry: v })} />
            </>
          )}
          {p.opts.accessories.map((a) => <ToggleRow key={a} icon={<CheckDot />} label={a} on={acc.includes(a)} disabled={locked} onChange={(v) => toggleAcc(a, v)} />)}
        </>
      )}
    </Card>
  );

  const sizeCard = (
    <Card innerRef={sizeRef} title="Dimensions" icon={<SizeIcon />} width={wide ? 250 : undefined}>
      {(['width', 'height', 'depth'] as const).filter((k) => !(k === 'height' && draft.roomType === 'kitchen')).map((k) => (
        <Row key={k} label={k === 'height' && isWardrobe ? 'Height:' : `${k[0].toUpperCase()}${k.slice(1)}:`}>
          <TextField size="small" type="number" disabled={locked} value={draft.dimensions[k] ?? ''} onChange={(e) => setDim(k, e.target.value)} inputProps={{ min: 0, step: unit === 'mm' ? 10 : 0.1, style: { textAlign: 'center', padding: '6px 4px' } }} sx={{ width: 96 }} />
          <Typography sx={{ fontSize: 12.5, color: brand.muted, width: 26 }}>{unit}</Typography>
        </Row>
      ))}
      {hasLoftNow && (
        <Row label="Loft:">
          <TextField size="small" type="number" disabled={locked} value={loftValue} onChange={(e) => setCfg({ loftHeight: e.target.value === '' ? null : Number(e.target.value) })} inputProps={{ min: 0, step: unit === 'mm' ? 10 : 0.1, style: { textAlign: 'center', padding: '6px 4px' } }} sx={{ width: 96 }} />
          <Typography sx={{ fontSize: 12.5, color: brand.muted, width: 26 }}>{unit}</Typography>
        </Row>
      )}
      <Typography sx={{ fontSize: 11.5, color: brand.muted, mt: 0.6 }}>
        {isWardrobe ? 'Standard: wardrobe 7 ft, loft 2 ft. ' : draft.roomType === 'kitchen' ? 'Counter 2\' 11", overhead up to 6\' 11", loft 2 ft. ' : ''}Ceiling 9' 6" (fixed).
      </Typography>
      <Stack direction="row" spacing={0.6} sx={{ mt: 0.8 }} alignItems="center">
        <Typography sx={{ fontSize: 11.5, color: brand.muted, flex: 1 }}>Units</Typography>
        {Object.keys(UNITS).map((u) => (
          <Box key={u} role="button" tabIndex={0} onClick={() => !locked && setUnit(u)} onKeyDown={(e) => e.key === 'Enter' && !locked && setUnit(u)}
            sx={{ px: 1, py: 0.2, borderRadius: '6px', fontSize: 11.5, fontWeight: 600, cursor: locked ? 'default' : 'pointer', bgcolor: u === unit ? goldPale : 'transparent', border: `1px solid ${u === unit ? '#e3c992' : '#e8e1d5'}` }}>{u}</Box>
        ))}
      </Stack>
      {p.measurements.length > 0 && (
        <TextField select size="small" fullWidth label="From site visit" value={draft.dimensions.measurementId ?? ''} disabled={locked} sx={{ mt: 1.2 }} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}
          onChange={(e) => {
            const [mid, bid] = String(e.target.value).split('#');
            const m = p.measurements.find((x) => x.id === mid);
            const b = bid ? m?.boxes?.find((x) => x.id === bid) : undefined;
            const src = b ?? m;
            p.onChange({ ...draft, dimensions: m && src ? { width: src.width, height: src.height, depth: src.depth, unit: m.unit, measurementId: String(e.target.value) } : { ...draft.dimensions, measurementId: null } });
          }}>
          <MenuItem value="">Typed by hand</MenuItem>
          {p.measurements.flatMap((m) => [
            <MenuItem key={m.id} value={m.id}>{m.name}: {m.width ?? '?'} × {m.height ?? '?'}{m.depth ? ` × ${m.depth}` : ''} {m.unit}</MenuItem>,
            ...(m.boxes ?? []).filter((b) => b.width != null || b.height != null).map((b) => (
              <MenuItem key={`${m.id}#${b.id}`} value={`${m.id}#${b.id}`} sx={{ pl: 3.5 }}>{m.name}, {b.label}: {boxSize(b, m.unit)}</MenuItem>
            )),
          ])}
        </TextField>
      )}
    </Card>
  );

  const doorCard = (
    <Card innerRef={doorRef} title={isWardrobe ? 'Doors' : 'Materials & Finish'} icon={<DoorIcon />} width={wide ? 290 : undefined}>
      {isWardrobe && (
        <>
          <SelectRow label="Number of Doors" value={String(cfg.doors ?? '')} options={['', ...DOOR_COUNTS.map(String)]} optionLabel={(o) => (o ? `${o} Door${o === '1' ? '' : 's'}` : 'Auto')} disabled={locked} onChange={(v) => setCfg({ doors: v ? Number(v) : undefined })} />
          <SelectRow label="Door Type" value={String(cfg.type ?? 'Hinged')} options={p.opts.types} optionLabel={(o) => (o === 'Hinged' || o === 'Sliding' ? `${o} Doors` : o)} disabled={locked} onChange={(v) => setCfg({ type: v })} />
          <Row label="Door Layout:">
            <Stack direction="row" spacing={0.6}>
              {LAYOUTS.map((l) => {
                const on = (cfg.doorLayout ?? 'full') === l.id;
                return (
                  <Tooltip key={l.id} title={l.label}>
                    <Box role="button" tabIndex={0} onClick={() => !locked && setCfg({ doorLayout: l.id })} onKeyDown={(e) => e.key === 'Enter' && !locked && setCfg({ doorLayout: l.id })}
                      sx={{ width: 40, height: 30, borderRadius: '6px', display: 'grid', placeItems: 'center', cursor: locked ? 'default' : 'pointer', border: `1.5px solid ${on ? ACCENT : '#ddd5c8'}`, bgcolor: on ? goldPale : '#fff' }}>
                      <LayoutGlyph id={l.id} />
                    </Box>
                  </Tooltip>
                );
              })}
            </Stack>
          </Row>
          <SelectRow label="Profile Color" value={String(cfg.profile ?? PROFILES[0])} options={PROFILES} swatch={PROFILE_SWATCH} disabled={locked} onChange={(v) => setCfg({ profile: v })} />
        </>
      )}
      <SelectRow label={isWardrobe ? 'Filling Material' : 'Finish'} value={String(cfg.finish ?? p.finishes[0])} options={isWardrobe ? FILLINGS : p.finishes} swatch={FILL_SWATCH} disabled={locked} onChange={(v) => setCfg({ finish: v })} />
      {!isWardrobe && <SelectRow label="Material" value={String(cfg.material ?? p.materials[0])} options={p.materials} disabled={locked} onChange={(v) => setCfg({ material: v })} />}
      {!isWardrobe && draft.roomType !== 'other' && (
        <Row label="Handle:">
          <TextField size="small" disabled={locked} value={(cfg.handle as string) ?? ''} placeholder="Profile, knob, G-handle…" onChange={(e) => setCfg({ handle: e.target.value })} sx={{ width: 150 }} inputProps={{ style: { padding: '6px 8px', fontSize: 13 } }} />
        </Row>
      )}
    </Card>
  );

  /* ---------------- layout ---------------- */
  const drawing = (
    <Box ref={drawRef} sx={wide ? { position: 'relative', width: '100%', height: '100%', minHeight: 470 } : { position: 'relative', width: '100%', aspectRatio: '4 / 3' }}>
      <Box sx={{ width: '100%', height: '100%', transform: `perspective(1400px) rotateY(${turn - 180}deg) scale(${zoom / 100})`, transition: 'transform 0.25s ease', transformOrigin: '50% 60%' }}>
        {render ? (
          <Box component="img" src={render.url} alt={draft.name} sx={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block', borderRadius: '10px' }} />
        ) : (
          <Elevation studio svgRef={svgRef} roomType={draft.roomType} config={draft.configuration} width={draft.dimensions.width} height={draft.dimensions.height} depth={draft.dimensions.depth} unit={unit} />
        )}
      </Box>
    </Box>
  );

  return (
    <Box ref={canvasRef} sx={{ position: 'relative', borderRadius: '22px', p: wide ? '22px 28px' : 2, background: 'linear-gradient(160deg, #fffdfb 0%, #f8f2ec 55%, #f1e9e0 100%)', border: '1px solid #eee4d8', boxShadow: '0 12px 40px rgba(90,70,48,0.10)', minHeight: wide ? 660 : undefined, overflow: 'hidden', ...(wide ? { display: 'grid', gridTemplateColumns: '280px minmax(0, 1fr) 300px', gridTemplateRows: 'auto 1fr auto', columnGap: 3, rowGap: 2 } : {}) }}>
      {/* Top bar */}
      <Stack direction="row" alignItems="center" spacing={1} sx={{ position: 'relative', gridColumn: '1 / -1', zIndex: 3, mb: wide ? 0 : 1.5 }}>
        <Button color="inherit" startIcon={<BackIcon />} onClick={p.onBack} sx={{ fontWeight: 500, fontSize: 13.5 }}>Back to Site Visit</Button>
        <Box sx={{ flex: 1, textAlign: 'center', minWidth: 0 }}>
          {editName && !locked ? (
            <TextField size="small" autoFocus value={draft.name} onChange={(e) => p.onChange({ ...draft, name: e.target.value })} onBlur={() => setEditName(false)} onKeyDown={(e) => e.key === 'Enter' && setEditName(false)} sx={{ width: 320 }} />
          ) : (
            <Typography noWrap role="button" tabIndex={0} onClick={() => setEditName(true)} onKeyDown={(e) => e.key === 'Enter' && setEditName(true)} sx={{ fontSize: 20, color: '#4d4740', cursor: locked ? 'default' : 'text' }} title={locked ? undefined : 'Click to rename'}>
              Base model: <Box component="span" sx={{ fontWeight: 800, fontStyle: 'italic', color: brand.ink }}>{draft.name || 'Untitled'}</Box>
            </Typography>
          )}
        </Box>
        {!locked && <Button variant="outlined" disabled={p.busy || !draft.name.trim()} onClick={p.onSave} sx={{ borderRadius: 999, px: 3, borderColor: ACCENT, color: '#8a6328', fontWeight: 600, '&:hover': { borderColor: ACCENT, bgcolor: goldPale } }}>Save configuration</Button>}
        <Tooltip title="Print this design (no prices)"><IconButton onClick={print} sx={{ border: '1px solid #d9d1c5', bgcolor: '#fff' }}><PrintIcon fontSize="small" /></IconButton></Tooltip>
        <Tooltip title="Copy a short summary to share"><IconButton onClick={share} sx={{ border: '1px solid #d9d1c5', bgcolor: '#fff' }}><ShareIcon fontSize="small" /></IconButton></Tooltip>
      </Stack>

      {wide ? (
        <>
          <Box sx={{ position: 'relative', zIndex: 2, pt: 2 }}>{insideCard}</Box>
          <Box sx={{ minWidth: 0 }}>{drawing}</Box>
          <Stack spacing={3} alignItems="flex-end" sx={{ position: 'relative', zIndex: 2, pt: 2 }}>{sizeCard}{doorCard}</Stack>
          {/* Lines and markers */}
          {linesOn && !transformed && !render && (
            <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}>
              {lines.map((l, i) => <line key={i} x1={l.a[0]} y1={l.a[1]} x2={l.b[0]} y2={l.b[1]} stroke="#ffffff" strokeWidth="3" />)}
              {lines.map((l, i) => <line key={`d${i}`} x1={l.a[0]} y1={l.a[1]} x2={l.b[0]} y2={l.b[1]} stroke="#b9b2a8" strokeWidth="1.2" />)}
            </svg>
          )}
          {linesOn && !transformed && !render && spots.map(([x, y], i) => (
            <Box key={i} sx={{ position: 'absolute', left: x - 13, top: y - 13, width: 26, height: 26, borderRadius: '50%', bgcolor: 'rgba(255,255,255,0.92)', boxShadow: '0 2px 8px rgba(0,0,0,0.18)', display: 'grid', placeItems: 'center', zIndex: 2, pointerEvents: 'none' }}>
              <Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: '#c9c2b8' }} />
            </Box>
          ))}
        </>
      ) : (
        <Stack spacing={1.5}>
          {drawing}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, alignItems: 'start' }}>
            {insideCard}
            <Stack spacing={1.5}>{sizeCard}{doorCard}</Stack>
          </Box>
        </Stack>
      )}

      {/* Bottom bar */}
      <Stack direction="row" alignItems="flex-end" spacing={2} sx={{ position: 'relative', gridColumn: '1 / -1', mt: wide ? 0 : 2, zIndex: 3, flexWrap: wide ? 'nowrap' : 'wrap', rowGap: 1.5 }}>
        <Box sx={{ minWidth: 220 }}>
          {locked ? (
            <Stack direction="row" spacing={1} alignItems="center" sx={{ color: brand.muted }}>
              <LockIcon fontSize="small" />
              <Box>
                <Typography sx={{ fontSize: 12.5 }}>Design code</Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: brand.ink, fontFamily: 'ui-monospace, Menlo, monospace' }}>{p.code}</Typography>
              </Box>
            </Stack>
          ) : (
            <>
              <Typography sx={{ fontSize: 12.5, color: brand.muted }}>No prices in design. Prices are made in Quotations.</Typography>
              <Button variant="contained" disabled={p.busy || !draft.name.trim()} onClick={p.onSave}
                sx={{ mt: 0.8, borderRadius: '12px', px: 4.5, py: 1.3, fontSize: 16.5, fontWeight: 600, bgcolor: ACCENT, boxShadow: '0 8px 18px rgba(184,137,63,0.35)', '&:hover': { bgcolor: '#a2772f' } }}>
                {draft.id ? 'Update in Design' : 'Add to Design'}
              </Button>
            </>
          )}
        </Box>
        <Box sx={{ flex: 1 }} />
        <Stack direction="row" spacing={2.2} alignItems="flex-end">
          <ToolBtn icon={<UndoIcon />} label="Undo" disabled={!p.canUndo || locked} onClick={p.onUndo} />
          <ToolBtn icon={<RedoIcon />} label="Redo" disabled={!p.canRedo || locked} onClick={p.onRedo} />
          <Stack alignItems="center" sx={{ width: 170 }}>
            <Slider size="small" value={turn} min={150} max={210} step={1} onChange={(_, v) => setTurn(v as number)} sx={{ color: '#5d564d', '& .MuiSlider-thumb': { width: 18, height: 18, bgcolor: '#fff', border: '2px solid #5d564d' } }} aria-label="Turn the view" />
            <Typography sx={{ fontSize: 13.5, color: '#4d4740', mt: -0.6 }}>{turn}°</Typography>
          </Stack>
          <ToolBtn icon={<ResetIcon />} label="Reset" disabled={locked && !transformed} onClick={() => { setTurn(180); setZoom(100); if (!locked) p.onReset(); }} />
          {p.onOpen3D && <ToolBtn icon={<CubeIcon />} label="3D designer" accent onClick={p.onOpen3D} />}
          {p.onAddRender && <ToolBtn icon={<ImageIcon />} label="Add render" onClick={p.onAddRender} />}
          {p.renders.length > 0 && <ToolBtn icon={<GridIcon />} label={showRender ? 'Drawing' : 'Render'} onClick={() => setShowRender((s) => !s)} />}
        </Stack>
        <Box sx={{ flex: 1 }} />
        <Stack direction="row" alignItems="center" spacing={0.5} sx={{ bgcolor: '#fff', borderRadius: 999, border: '1px solid #e3dbcf', px: 0.6, py: 0.3 }}>
          <IconButton size="small" onClick={() => setZoom((z) => Math.max(50, z - 10))} aria-label="Zoom out"><MinusIcon fontSize="small" /></IconButton>
          <Typography sx={{ fontSize: 14, width: 46, textAlign: 'center' }}>{zoom}%</Typography>
          <IconButton size="small" onClick={() => setZoom((z) => Math.min(200, z + 10))} aria-label="Zoom in"><PlusIcon fontSize="small" /></IconButton>
        </Stack>
        {wide && (
          <Tooltip title={linesOn ? 'Hide the pointer lines' : 'Show the pointer lines'}>
            <IconButton size="small" onClick={() => setLinesOn((s) => !s)} sx={{ bgcolor: '#fff', border: '1px solid #e3dbcf' }}>{linesOn ? <CloseIcon fontSize="small" /> : <PlusIcon fontSize="small" />}</IconButton>
          </Tooltip>
        )}
      </Stack>
    </Box>
  );
}

/* ------------------------------------------------------------------ */
/* Small parts                                                         */
/* ------------------------------------------------------------------ */

function Card({ title, icon, children, width, innerRef }: { title: string; icon: ReactNode; children: ReactNode; width?: number; innerRef: React.Ref<HTMLDivElement> }) {
  return (
    <Box ref={innerRef} sx={{ width, bgcolor: 'rgba(255,255,255,0.96)', borderRadius: '12px', border: '1px solid #ebe3d7', boxShadow: '0 8px 26px rgba(90,70,48,0.10)', pt: 2.6, pb: 1.4, px: 1.6, position: 'relative', mt: 1.6 }}>
      <Stack direction="row" spacing={0.9} alignItems="center" sx={{ position: 'absolute', top: -15, left: 12, bgcolor: '#fff', border: '1px solid #ebe3d7', borderRadius: '8px', px: 1.1, py: 0.5, boxShadow: '0 2px 6px rgba(0,0,0,0.05)', '& svg': { fontSize: 18, color: ACCENT } }}>
        {icon}
        <Typography sx={{ fontSize: 14.5, fontWeight: 700, color: brand.ink }}>{title}</Typography>
      </Stack>
      <Stack spacing={0.2}>{children}</Stack>
    </Box>
  );
}

function Row({ icon, label, children }: { icon?: ReactNode; label: string; children: ReactNode }) {
  return (
    <Stack direction="row" alignItems="center" spacing={1} sx={{ minHeight: 38, '& > svg': { fontSize: 18, color: '#8c857b' } }}>
      {icon}
      <Typography sx={{ flex: 1, fontSize: 13, color: '#5d564d' }}>{label}</Typography>
      {children}
    </Stack>
  );
}

function NumRow({ icon, label, value, min, max, disabled, onChange }: { icon: ReactNode; label: string; value: number; min: number; max: number; disabled: boolean; onChange: (v: number) => void }) {
  return (
    <Row icon={icon} label={`${label}:`}>
      <TextField size="small" type="number" disabled={disabled} value={value} onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || 0)))} inputProps={{ min, max, style: { padding: '6px 8px', width: 56 } }} />
    </Row>
  );
}

function ToggleRow({ icon, label, on, disabled, onChange }: { icon: ReactNode; label: string; on: boolean; disabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row icon={icon} label={`${label}:`}>
      <Switch size="small" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)}
        sx={{ '& .MuiSwitch-switchBase.Mui-checked': { color: '#fff' }, '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': { bgcolor: ACCENT, opacity: 1 } }} />
    </Row>
  );
}

function SelectRow({ icon, label, value, options, optionLabel, swatch, disabled, onChange }: { icon?: ReactNode; label: string; value: string; options: string[]; optionLabel?: (o: string) => string; swatch?: Record<string, string>; disabled: boolean; onChange: (v: string) => void }) {
  return (
    <Row icon={icon} label={`${label}:`}>
      <TextField select size="small" disabled={disabled} value={options.includes(value) ? value : ''} onChange={(e) => onChange(e.target.value)} sx={{ width: 160 }}
        SelectProps={{ displayEmpty: true, renderValue: (v) => (
          <Stack direction="row" spacing={0.8} alignItems="center">
            {swatch?.[v as string] && <Box sx={{ width: 18, height: 18, borderRadius: '4px', background: swatch[v as string], border: '1px solid #d6cec2', flexShrink: 0 }} />}
            <Typography noWrap sx={{ fontSize: 13 }}>{optionLabel ? optionLabel(v as string) : (v as string) || '—'}</Typography>
          </Stack>
        ) }}
        inputProps={{ sx: { py: '6px' } }}>
        {options.map((o) => (
          <MenuItem key={o || 'none'} value={o} dense>
            {swatch?.[o] && <Box sx={{ width: 16, height: 16, borderRadius: '4px', background: swatch[o], border: '1px solid #d6cec2', mr: 1 }} />}
            {optionLabel ? optionLabel(o) : o || '—'}
          </MenuItem>
        ))}
      </TextField>
    </Row>
  );
}

function ToolBtn({ icon, label, onClick, disabled, accent }: { icon: ReactNode; label: string; onClick: () => void; disabled?: boolean; accent?: boolean }) {
  return (
    <Stack alignItems="center" role="button" tabIndex={disabled ? -1 : 0} onClick={() => !disabled && onClick()} onKeyDown={(e) => e.key === 'Enter' && !disabled && onClick()}
      sx={{ cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.4 : 1, color: accent ? ACCENT : '#4d4740', '& svg': { fontSize: 22 }, '&:hover': { color: disabled ? undefined : ACCENT } }}>
      {icon}
      <Typography sx={{ fontSize: 13.5, mt: 0.2, color: 'inherit', whiteSpace: 'nowrap' }}>{label}</Typography>
    </Stack>
  );
}

function LayoutGlyph({ id }: { id: string }) {
  return (
    <svg width="26" height="18" viewBox="0 0 26 18">
      <rect x="1" y="1" width="24" height="16" fill="none" stroke="#6f6252" strokeWidth="1.3" />
      <line x1="9" y1="1" x2="9" y2="17" stroke="#6f6252" strokeWidth="1.3" />
      <line x1="17" y1="1" x2="17" y2="17" stroke="#6f6252" strokeWidth="1.3" />
      {id === 'two' && <line x1="1" y1="9" x2="25" y2="9" stroke="#6f6252" strokeWidth="1.3" />}
      {id === 'three' && <><line x1="1" y1="6.3" x2="25" y2="6.3" stroke="#6f6252" strokeWidth="1.3" /><line x1="1" y1="11.7" x2="25" y2="11.7" stroke="#6f6252" strokeWidth="1.3" /></>}
    </svg>
  );
}

function CheckDot() {
  return <Box component="span" sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#c9b48e', display: 'inline-block', mx: '5px' }} />;
}
