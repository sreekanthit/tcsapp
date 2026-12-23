/**
 * DRAW A UNIT: sketch a wardrobe, TV unit, shoe rack or any cabinet from its front.
 *
 * Left: the unit's size, the tools and the fronts. Middle: the front, where the Pen draws
 * shelves (across) and dividers (down) from wall to wall of a space, and Select picks spaces
 * (to give them a door, drawers, a flap, an open shelf or a rod) or a board (to move or remove
 * it). Right: the unit in 3D, doors shut or open. Top: check, export (A3 drawing sheet PDF,
 * DXF for AutoCAD, cutting list) and add to a quotation.
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Canvas } from '@react-three/fiber';
import { Badge, Box, Button, ButtonBase, Chip, Dialog, DialogContent, DialogTitle, IconButton, InputBase, List, ListItemButton, ListItemIcon, ListItemText, Menu, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import BackIcon from '@mui/icons-material/ArrowBackRounded';
import UndoIcon from '@mui/icons-material/UndoRounded';
import RedoIcon from '@mui/icons-material/RedoRounded';
import SaveIcon from '@mui/icons-material/SaveOutlined';
import ExportIcon from '@mui/icons-material/IosShareRounded';
import CheckIcon from '@mui/icons-material/FactCheckOutlined';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import PdfIcon from '@mui/icons-material/PictureAsPdfOutlined';
import DxfIcon from '@mui/icons-material/ArchitectureRounded';
import CutIcon from '@mui/icons-material/ContentCutRounded';
import OpenIcon from '@mui/icons-material/FolderOpenOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import DoorIcon from '@mui/icons-material/SensorDoorOutlined';
import { Logo } from '../components/layout/Logo';
import { Block, FeetField, Label, PropRow, Segmented } from '../components/kitchen/KitchenUi';
import { CutListDialog } from '../components/production/CutListView';
import { CheckDialogList, type SimpleCheck } from '../components/drawunit/SimpleChecks';
import { DrawUnit3D } from '../components/drawunit/DrawUnit3D';
import { STUDIO_BG } from '../three/lighting/StudioFloor';
import { useNotify } from '../components/common/Notifier';
import { saveFile } from '../utils/download';
import { putQuoteHandoff } from '../features/agent/agentApi';
import { takeReturnTo } from '../utils/returnTo';
import {
  BOARD, FRONT_CHOICES, FRONT_LABELS, KIND_PRESETS, hasRod, toggleRod, deleteUnit, drawnBought, drawnCutList, drawnQuoteItem, findLeafAt, frontPanels, inside, loadUnits, moveLine, newUnit, removeLine, resize, saveUnit, setFront, snapLine, splitLeaf, walk,
  type DrawnKind, type DrawnUnit, type FrontKind, type Leaf,
} from '../features/drawunit/model';
import { drawingDxf, drawingSheetPdf } from '../features/drawunit/drawing';

const LAST = 'cubik.drawUnit.current';
const FRONT_COLORS = ['#9fb8a4', '#f2efe8', '#6b4f3a', '#8d8f93', '#2f3e55', '#d8c3a5', '#b85c38'];
const CARCASS_COLORS = ['#efe9df', '#f7f7f5', '#c8a97e', '#9a9a9a'];

function loadCurrent(id: string | null): DrawnUnit {
  if (id) {
    const u = loadUnits().find((x) => x.id === id);
    if (u) return u;
  }
  try {
    const raw = localStorage.getItem(LAST);
    if (raw) return JSON.parse(raw) as DrawnUnit;
  } catch {
    /* ignore */
  }
  return newUnit('wardrobe');
}

/** Checks a drawn unit for things a carpenter would question. */
function drawnChecks(u: DrawnUnit): SimpleCheck[] {
  const out: SimpleCheck[] = [];
  for (const l of walk(u).leaves) {
    const f = l.node.front ?? 'open';
    const w = Math.round(l.rect.w);
    const h = Math.round(l.rect.h);
    if ((f === 'door-left' || f === 'door-right') && w > 620) out.push({ level: 'warning', text: `A ${w} mm wide space has one door. Doors over 600 mm sag and hit the wall; use two doors.`, id: l.node.id });
    if (f === 'doors' && w < 400) out.push({ level: 'warning', text: `A ${w} mm wide space has two doors of about ${Math.round(w / 2)} mm. One door is easier to use.`, id: l.node.id });
    if (f === 'drawer' && w > 900) out.push({ level: 'problem', text: `A drawer ${w} mm wide is too wide for normal channels (900 mm at most). Add a divider.`, id: l.node.id });
    if (f === 'drawer' && h > 350) out.push({ level: 'tip', text: `A drawer space is ${h} mm high. Split it into two drawers, or it holds things in a heap.`, id: l.node.id });
    if (f === 'drawer' && h < 100) out.push({ level: 'problem', text: `A drawer space is only ${h} mm high; channels need at least 100 mm.`, id: l.node.id });
    if (hasRod(l.node) && h < 900) out.push({ level: 'warning', text: `A hanging space is ${h} mm high. Shirts need about 1000 mm and long clothes 1400 mm.`, id: l.node.id });
    if (hasRod(l.node) && u.depth < 540) out.push({ level: 'warning', text: `The unit is ${u.depth} mm deep. Hangers need at least 550 mm.`, id: l.node.id });
    if (f === 'flap' && h > 500) out.push({ level: 'tip', text: `A flap ${h} mm high is heavy to lift. Use doors, or keep flaps under 450 mm.`, id: l.node.id });
  }
  for (const l of walk(u).lines) if (l.node.split === 'h' && l.rect.w > 900) out.push({ level: 'warning', text: `A shelf spans ${Math.round(l.rect.w)} mm. 18 mm ply sags past about 900 mm; add a divider under it.`, id: l.node.id });
  if (u.width > 2400) out.push({ level: 'tip', text: `The unit is ${u.width} mm wide, more than one 8' sheet. The top and bottom are made in two pieces.` });
  if (!walk(u).lines.length) out.push({ level: 'tip', text: 'Use the Pen to draw shelves (across) and dividers (down) on the front.' });
  const order = { problem: 0, warning: 1, tip: 2 } as const;
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

export default function DrawUnitPage() {
  const navigate = useNavigate();
  const notify = useNotify();
  const [params] = useSearchParams();
  const [unit, setUnitRaw] = useState<DrawnUnit>(() => loadCurrent(params.get('id')));
  const [past, setPast] = useState<DrawnUnit[]>([]);
  const [future, setFuture] = useState<DrawnUnit[]>([]);
  const [tool, setTool] = useState<'pen' | 'select'>('pen');
  const [selCells, setSelCells] = useState<string[]>([]);
  const [selLine, setSelLine] = useState<string | null>(null);
  const [open3d, setOpen3d] = useState(false);
  const [exportMenu, setExportMenu] = useState<HTMLElement | null>(null);
  const [cutOpen, setCutOpen] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  const [openList, setOpenList] = useState(false);
  const [client, setClient] = useState('');
  const pictureRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    localStorage.setItem(LAST, JSON.stringify(unit));
  }, [unit]);

  const setUnit = useCallback((next: DrawnUnit | ((u: DrawnUnit) => DrawnUnit), keep = true) => {
    setUnitRaw((u) => {
      const n = typeof next === 'function' ? next(u) : next;
      if (n === u) return u;
      if (keep) {
        setPast((p) => [...p.slice(-60), u]);
        setFuture([]);
      }
      return n;
    });
  }, []);
  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [unit, ...f]);
    setUnitRaw(prev);
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, unit]);
    setUnitRaw(next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') redo();
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selLine) {
        setUnit((u) => removeLine(u, selLine));
        setSelLine(null);
      } else if (e.key.toLowerCase() === 'p') setTool('pen');
      else if (e.key.toLowerCase() === 'v') setTool('select');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const checks = useMemo(() => drawnChecks(unit), [unit]);
  const problems = checks.filter((c) => c.level === 'problem').length;
  const parts = useMemo(() => drawnCutList(unit), [unit]);
  const bought = useMemo(() => drawnBought(unit), [unit]);
  const fileBase = (unit.name || 'unit').replace(/[^\w]+/g, '_');

  const picture = () => {
    const c = pictureRef.current;
    if (!c) return null;
    try {
      return c.toDataURL('image/jpeg', 0.9);
    } catch {
      return null;
    }
  };
  const sheet = async () => {
    setExportMenu(null);
    try {
      const doc = drawingSheetPdf(unit, { project: unit.name, client, picture: picture() });
      await saveFile(`${fileBase}_drawing_A3.pdf`, doc.output('blob'));
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  const dxf = async () => {
    setExportMenu(null);
    await saveFile(`${fileBase}.dxf`, new Blob([drawingDxf(unit)], { type: 'application/dxf' }));
  };
  const save = () => {
    saveUnit(unit);
    notify(`${unit.name || 'Unit'} saved on this device`, 'success');
  };
  const toQuote = () => {
    putQuoteHandoff({ customerName: client, projectName: unit.name, projectType: unit.kind === 'wardrobe' ? 'wardrobe' : 'custom', items: [drawnQuoteItem(unit)] });
    navigate('/journey-quotations?new=1&from=agent');
  };

  return (
    <Stack sx={{ height: '100vh', overflow: 'hidden', bgcolor: 'background.default' }}>
      <Box component="header" sx={{ height: 62, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1.2, px: 2, borderBottom: 1, borderColor: 'divider', bgcolor: '#fff' }}>
        <Tooltip title="Back"><IconButton size="small" onClick={() => navigate(takeReturnTo())} aria-label="Back"><BackIcon /></IconButton></Tooltip>
        <Box sx={{ cursor: 'pointer' }} onClick={() => navigate('/')}><Logo compact /></Box>
        <Box sx={{ width: '1px', height: 28, bgcolor: 'divider', mx: 0.5 }} />
        <Stack sx={{ flex: 1, minWidth: 0 }}>
          <InputBase value={unit.name} onChange={(e) => setUnit((u) => ({ ...u, name: e.target.value }), false)} inputProps={{ 'aria-label': 'Unit name', maxLength: 80 }} sx={{ fontWeight: 600, fontSize: 15 }} />
          <Stack direction="row" spacing={0.8} alignItems="center">
            <Chip size="small" label="Draw a unit" sx={{ height: 20, fontSize: 11, bgcolor: '#e9efe6' }} />
            <InputBase value={client} onChange={(e) => setClient(e.target.value)} placeholder="Client name (for the drawing)" inputProps={{ 'aria-label': 'Client name' }} sx={{ fontSize: 12, width: 220 }} />
          </Stack>
        </Stack>
        <Tooltip title="Undo (Ctrl+Z)"><span><IconButton size="small" disabled={!past.length} onClick={undo} aria-label="Undo"><UndoIcon /></IconButton></span></Tooltip>
        <Tooltip title="Redo (Ctrl+Y)"><span><IconButton size="small" disabled={!future.length} onClick={redo} aria-label="Redo"><RedoIcon /></IconButton></span></Tooltip>
        <Badge color="error" badgeContent={problems} overlap="circular">
          <Button variant="outlined" color="inherit" startIcon={<CheckIcon />} onClick={() => setCheckOpen(true)} sx={{ borderColor: 'divider' }} data-testid="du-check">Check</Button>
        </Badge>
        <Button variant="outlined" color="inherit" startIcon={<ExportIcon />} onClick={(e) => setExportMenu(e.currentTarget)} sx={{ borderColor: 'divider' }} data-testid="du-export">Export</Button>
        <Menu anchorEl={exportMenu} open={!!exportMenu} onClose={() => setExportMenu(null)}>
          <MenuItem onClick={sheet} data-testid="du-sheet"><ListItemIcon><PdfIcon fontSize="small" /></ListItemIcon><ListItemText primary="Drawing sheet (A3 PDF)" secondary="Front shut and open, side section, schedule" /></MenuItem>
          <MenuItem onClick={dxf} data-testid="du-dxf"><ListItemIcon><DxfIcon fontSize="small" /></ListItemIcon><ListItemText primary="DXF for AutoCAD" secondary="The same drawings, in millimetres" /></MenuItem>
          <MenuItem onClick={() => { setExportMenu(null); setCutOpen(true); }} data-testid="du-cut"><ListItemIcon><CutIcon fontSize="small" /></ListItemIcon><ListItemText primary="Cutting list and sheets" secondary="Boards, 8' x 4' sheets, hardware" /></MenuItem>
        </Menu>
        <Button variant="outlined" color="inherit" startIcon={<OpenIcon />} onClick={() => setOpenList(true)} sx={{ borderColor: 'divider' }}>Open</Button>
        <Button variant="outlined" color="inherit" startIcon={<SaveIcon />} onClick={save} sx={{ borderColor: 'divider' }} data-testid="du-save">Save</Button>
        <Button variant="contained" startIcon={<QuoteIcon />} onClick={toQuote}>Add to quotation</Button>
      </Box>

      <Box sx={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <Box sx={{ width: 320, flexShrink: 0, borderRight: 1, borderColor: 'divider', bgcolor: '#fff', overflowY: 'auto' }} className="scroll-panel">
          <SizePanel unit={unit} setUnit={setUnit} onNew={(k) => { setUnit(newUnit(k)); setSelCells([]); setSelLine(null); }} />
          <Block>
            <Label>Tool</Label>
            <Segmented value={tool} options={[{ value: 'pen', label: 'Pen (P)' }, { value: 'select', label: 'Select (V)' }]} onChange={(v) => setTool(v)} />
            <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: 1 }}>
              {tool === 'pen'
                ? 'Draw a line across a space to add a shelf, or down to add a divider. It goes wall to wall of that space and snaps to the middle and to whole 10 mm.'
                : 'Click spaces to pick them (Shift for more), then give them a front below. Click a board to pick it: drag it to move it, Delete to remove it.'}
            </Typography>
          </Block>
          <Block>
            <Label>Fronts {selCells.length ? `(${selCells.length} picked)` : ''}</Label>
            {!selCells.length && <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 1 }}>Pick spaces with Select first. With nothing picked, the buttons fill every space.</Typography>}
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0.8 }}>
              {FRONT_CHOICES.map((f: FrontKind) => (
                <Button
                  key={f}
                  size="small"
                  variant="outlined"
                  color="inherit"
                  onClick={() => setUnit((u) => setFront(u, selCells.length ? selCells : walk(u).leaves.map((l) => l.node.id), f))}
                  sx={{ borderColor: 'divider', fontSize: 12, justifyContent: 'flex-start' }}
                  data-testid={`front-${f}`}
                >
                  {FRONT_LABELS[f]}
                </Button>
              ))}
            </Box>
            <Button fullWidth size="small" variant="outlined" color="inherit" sx={{ mt: 0.8, borderColor: 'divider', fontSize: 12 }} onClick={() => setUnit((u) => toggleRod(u, selCells.length ? selCells : walk(u).leaves.map((l) => l.node.id)))} data-testid="front-rod">
              Hanging rod inside (on or off)
            </Button>
            {selLine && (
              <Button fullWidth size="small" color="error" variant="outlined" startIcon={<DeleteIcon />} sx={{ mt: 1.2 }} onClick={() => { setUnit((u) => removeLine(u, selLine)); setSelLine(null); }}>
                Remove the picked board
              </Button>
            )}
          </Block>
          <Block>
            <Label>Colours</Label>
            <Typography sx={{ fontSize: 12, mb: 0.6 }}>Shutters</Typography>
            <Stack direction="row" spacing={0.6} sx={{ mb: 1.2 }}>
              {FRONT_COLORS.map((c) => <Swatch key={c} color={c} on={unit.frontColor === c} onClick={() => setUnit((u) => ({ ...u, frontColor: c }), false)} />)}
            </Stack>
            <Typography sx={{ fontSize: 12, mb: 0.6 }}>Carcass</Typography>
            <Stack direction="row" spacing={0.6}>
              {CARCASS_COLORS.map((c) => <Swatch key={c} color={c} on={unit.carcassColor === c} onClick={() => setUnit((u) => ({ ...u, carcassColor: c }), false)} />)}
            </Stack>
          </Block>
        </Box>

        <Box sx={{ flex: 1, minWidth: 0, position: 'relative', bgcolor: STUDIO_BG }}>
          <FrontEditor unit={unit} setUnit={setUnit} tool={tool} selCells={selCells} setSelCells={setSelCells} selLine={selLine} setSelLine={setSelLine} />
          <Stack direction="row" spacing={2} alignItems="center" sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 30, px: 2, fontSize: 12, color: '#b8c2cf', bgcolor: 'rgba(10,14,20,0.75)', borderTop: 1, borderColor: '#222c38' }}>
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#e6ebf1' }}>{`${unit.width} x ${unit.height} x ${unit.depth} mm · ${plural(walk(unit).leaves.length, 'space')} · ${plural(walk(unit).lines.length, 'board')} drawn`}</Typography>
            <Box sx={{ flex: 1 }} />
            <Typography sx={{ fontSize: 12 }}>{tool === 'pen' ? 'Pen: drag across a space for a shelf, down for a divider' : 'Select: click spaces, Shift for more; drag a board to move it'}</Typography>
          </Stack>
        </Box>

        <Box sx={{ width: 380, flexShrink: 0, borderLeft: 1, borderColor: '#222c38', position: 'relative', bgcolor: STUDIO_BG }}>
          <Suspense fallback={null}>
            <Canvas shadows dpr={[1, 2]} camera={{ position: camPos(unit), fov: 35 }} gl={{ preserveDrawingBuffer: true }} onCreated={(st) => (pictureRef.current = st.gl.domElement)}>
              <color attach="background" args={[STUDIO_BG]} />
              <DrawUnit3D unit={unit} open={open3d} />
            </Canvas>
          </Suspense>
          <Button size="small" variant="contained" startIcon={<DoorIcon />} onClick={() => setOpen3d((v) => !v)} sx={{ position: 'absolute', left: 12, bottom: 12 }} data-testid="du-open3d">
            {open3d ? 'Close doors' : 'Open doors'}
          </Button>
          <Typography sx={{ position: 'absolute', left: 12, top: 10, fontSize: 12, color: '#b8c2cf' }}>3D · drag to turn</Typography>
        </Box>
      </Box>

      {cutOpen && <CutListDialog open onClose={() => setCutOpen(false)} input={{ title: unit.name, client, parts, bought }} />}
      <Dialog open={checkOpen} onClose={() => setCheckOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Check</DialogTitle>
        <DialogContent dividers sx={{ p: 0 }}>
          <CheckDialogList items={checks} onPick={(id) => { if (id) { const isLine = walk(unit).lines.some((l) => l.node.id === id); setTool('select'); if (isLine) setSelLine(id); else setSelCells([id]); } setCheckOpen(false); }} />
        </DialogContent>
      </Dialog>
      <OpenDialog open={openList} onClose={() => setOpenList(false)} onOpen={(u) => { setUnit(u); setSelCells([]); setSelLine(null); setOpenList(false); }} />
    </Stack>
  );
}

/** Puts the 3D camera far enough back that the whole unit fits the narrow side pane. */
function camPos(u: DrawnUnit): [number, number, number] {
  const size = Math.max(u.width, u.height) / 1000;
  const d = size * 3.7 + 1.4;
  return [d * 0.42, u.height / 1000 * 0.62 + d * 0.12, d * 0.9];
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function Swatch({ color, on, onClick }: { color: string; on: boolean; onClick: () => void }) {
  return <ButtonBase onClick={onClick} aria-label={color} sx={{ width: 28, height: 28, borderRadius: '50%', bgcolor: color, border: 2, borderColor: on ? '#c6a77b' : '#ddd', boxShadow: on ? '0 0 0 2px #fff inset' : 'none' }} />;
}

function SizePanel({ unit, setUnit, onNew }: { unit: DrawnUnit; setUnit: (f: (u: DrawnUnit) => DrawnUnit) => void; onNew: (k: DrawnKind) => void }) {
  const mmField = (label: string, key: 'width' | 'height' | 'depth' | 'plinth', min: number, max: number, hint?: string) => (
    <PropRow label={label} hint={hint}>
      <FeetField ariaLabel={`Unit ${label.toLowerCase()}`} value={unit[key] / 25.4} min={min / 25.4} max={max / 25.4} onCommit={(v) => setUnit((u) => resize(u, { [key]: Math.round(v * 25.4) }))} />
    </PropRow>
  );
  return (
    <Block>
      <Label>Unit</Label>
      <TextField select size="small" fullWidth label="Start a new" value="" onChange={(e) => onNew(e.target.value as DrawnKind)} sx={{ mb: 1.2 }} SelectProps={{ displayEmpty: true, renderValue: () => 'Start a new unit…' }}>
        {(Object.keys(KIND_PRESETS) as DrawnKind[]).map((k) => (
          <MenuItem key={k} value={k}>{`${KIND_PRESETS[k].label} · ${KIND_PRESETS[k].width} x ${KIND_PRESETS[k].height} x ${KIND_PRESETS[k].depth}`}</MenuItem>
        ))}
      </TextField>
      {mmField('Width', 'width', 300, 4800)}
      {mmField('Height', 'height', 250, 3000)}
      {mmField('Depth', 'depth', 250, 900)}
      {mmField('Plinth', 'plinth', 0, 200, 'Kickboard at the bottom; 0 for none')}
      <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: 0.5 }}>Boards drawn inside move with the size.</Typography>
    </Block>
  );
}

function OpenDialog({ open, onClose, onOpen }: { open: boolean; onClose: () => void; onOpen: (u: DrawnUnit) => void }) {
  const [list, setList] = useState<DrawnUnit[]>([]);
  useEffect(() => {
    if (open) setList(loadUnits());
  }, [open]);
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Saved units on this device</DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        {!list.length && <Typography sx={{ p: 2, color: 'text.secondary' }}>Nothing saved yet.</Typography>}
        <List dense>
          {list.map((u) => (
            <ListItemButton key={u.id} onClick={() => onOpen(u)}>
              <ListItemText primary={u.name || KIND_PRESETS[u.kind].label} secondary={`${u.width} x ${u.height} x ${u.depth} mm · ${new Date(u.updatedAt).toLocaleDateString('en-IN')}`} />
              <IconButton edge="end" aria-label="Delete" onClick={(e) => { e.stopPropagation(); deleteUnit(u.id); setList(loadUnits()); }}><DeleteIcon fontSize="small" /></IconButton>
            </ListItemButton>
          ))}
        </List>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* The front editor                                                    */
/* ------------------------------------------------------------------ */

function FrontEditor({ unit, setUnit, tool, selCells, setSelCells, selLine, setSelLine }: {
  unit: DrawnUnit;
  setUnit: (f: DrawnUnit | ((u: DrawnUnit) => DrawnUnit), keep?: boolean) => void;
  tool: 'pen' | 'select';
  selCells: string[];
  setSelCells: (ids: string[]) => void;
  selLine: string | null;
  setSelLine: (id: string | null) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pad = Math.max(unit.width, unit.height) * 0.12;
  const vb = { x: -pad, y: -pad, w: unit.width + 2 * pad, h: unit.height + 2 * pad };
  const { leaves, lines } = walk(unit);
  const fronts = frontPanels(unit);
  const [drag, setDrag] = useState<null | { kind: 'pen'; leaf: Leaf; x0: number; y0: number; x1: number; y1: number } | { kind: 'move'; id: string; moved: boolean }>(null);
  const base = inside(unit);
  const sy = (y: number) => unit.height - y; // unit y (up) to svg y (down)

  const toUnit = (e: React.PointerEvent): [number, number] => {
    const r = svgRef.current!.getBoundingClientRect();
    const s = Math.min(r.width / vb.w, r.height / vb.h);
    const ox = r.left + (r.width - vb.w * s) / 2;
    const oy = r.top + (r.height - vb.h * s) / 2;
    const x = vb.x + (e.clientX - ox) / s;
    const ysvg = vb.y + (e.clientY - oy) / s;
    return [x, unit.height - ysvg];
  };
  const lineAt = (x: number, y: number) => lines.find((l) => x >= l.rect.x - 8 && x <= l.rect.x + l.rect.w + 8 && y >= l.rect.y - 8 && y <= l.rect.y + l.rect.h + 8);

  const preview = (() => {
    if (!drag || drag.kind !== 'pen') return null;
    const dx = drag.x1 - drag.x0;
    const dy = drag.y1 - drag.y0;
    if (Math.hypot(dx, dy) < 30) return null;
    const dir: 'h' | 'v' = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
    const pos = dir === 'h' ? (drag.y0 + drag.y1) / 2 : (drag.x0 + drag.x1) / 2;
    const at = snapLine(unit, drag.leaf, dir, pos);
    if (at === null) return null;
    return { dir, at };
  })();

  const onDown = (e: React.PointerEvent) => {
    const [x, y] = toUnit(e);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (tool === 'pen') {
      const leaf = findLeafAt(unit, x, y);
      if (leaf) setDrag({ kind: 'pen', leaf, x0: x, y0: y, x1: x, y1: y });
      return;
    }
    const line = lineAt(x, y);
    if (line) {
      setSelLine(line.node.id);
      setSelCells([]);
      setDrag({ kind: 'move', id: line.node.id, moved: false });
      return;
    }
    const leaf = findLeafAt(unit, x, y);
    setSelLine(null);
    if (!leaf) return setSelCells([]);
    const id = leaf.node.id;
    if (e.shiftKey) setSelCells(selCells.includes(id) ? selCells.filter((s) => s !== id) : [...selCells, id]);
    else setSelCells(selCells.length === 1 && selCells[0] === id ? [] : [id]);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const [x, y] = toUnit(e);
    if (drag.kind === 'pen') setDrag({ ...drag, x1: x, y1: y });
    else {
      const line = lines.find((l) => l.node.id === drag.id);
      if (!line) return;
      const at = line.node.split === 'h' ? y - base.y : x - base.x;
      setUnit((u) => moveLine(u, drag.id, Math.round(at / 5) * 5), !drag.moved);
      if (!drag.moved) setDrag({ ...drag, moved: true });
    }
  };
  const onUp = () => {
    if (drag?.kind === 'pen' && preview) {
      const leafId = drag.leaf.node.id;
      setUnit((u) => splitLeaf(u, leafId, preview.dir, preview.at));
    }
    setDrag(null);
  };

  const fs = Math.max(unit.width, unit.height) / 42;
  return (
    <svg
      ref={svgRef}
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
      style={{ position: 'absolute', inset: 0, width: '100%', height: 'calc(100% - 30px)', cursor: tool === 'pen' ? 'crosshair' : 'default', touchAction: 'none', userSelect: 'none' }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      data-testid="front-editor"
    >
      <defs>
        <pattern id="du-grid" width="100" height="100" patternUnits="userSpaceOnUse">
          <path d="M100 0H0V100" fill="none" stroke="#243040" strokeWidth={2} />
        </pattern>
      </defs>
      <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#du-grid)" />
      {/* Carcass */}
      <rect x={0} y={0} width={unit.width} height={unit.height} fill={unit.carcassColor} stroke="#0b0f14" strokeWidth={4} />
      {unit.plinth > 0 && <rect x={BOARD} y={sy(unit.plinth)} width={unit.width - 2 * BOARD} height={unit.plinth} fill="#6d6a66" />}
      <rect x={base.x} y={sy(base.y + base.h)} width={base.w} height={base.h} fill="#fbf8f3" stroke="#9a907f" strokeWidth={2} />
      {/* Spaces */}
      {leaves.map((l) => {
        const on = selCells.includes(l.node.id);
        return (
          <g key={l.node.id}>
            <rect x={l.rect.x} y={sy(l.rect.y + l.rect.h)} width={l.rect.w} height={l.rect.h} fill={on ? 'rgba(43,111,214,0.22)' : 'transparent'} stroke={on ? '#2b6fd6' : 'none'} strokeWidth={6} data-testid="du-cell" />
            {hasRod(l.node) && <line x1={l.rect.x + 10} x2={l.rect.x + l.rect.w - 10} y1={sy(l.rect.y + l.rect.h - 60)} y2={sy(l.rect.y + l.rect.h - 60)} stroke="#777" strokeWidth={14} strokeLinecap="round" />}
            {l.rect.w > fs * 3 && l.rect.h > fs * 1.5 && (
              <text x={l.rect.x + l.rect.w / 2} y={sy(l.rect.y + l.rect.h / 2)} fontSize={fs * 0.62} textAnchor="middle" dominantBaseline="middle" fill="#4a453d" style={{ pointerEvents: 'none' }}>
                {`${Math.round(l.rect.w)} x ${Math.round(l.rect.h)}`}
              </text>
            )}
          </g>
        );
      })}
      {/* Boards */}
      {lines.map((l) => (
        <rect key={l.node.id} x={l.rect.x} y={sy(l.rect.y + l.rect.h)} width={l.rect.w} height={l.rect.h} fill={selLine === l.node.id ? '#2b6fd6' : '#b9a98f'} stroke="#5b5243" strokeWidth={2} />
      ))}
      {/* Fronts, see-through so the inside still shows */}
      {fronts.map((f, i) => {
        const x = f.rect.x;
        const y = sy(f.rect.y + f.rect.h);
        const hx = f.hinge === 'left' ? x : x + f.rect.w;
        const ox = f.hinge === 'left' ? x + f.rect.w : x;
        return (
          <g key={i} style={{ pointerEvents: 'none' }}>
            <rect x={x} y={y} width={f.rect.w} height={f.rect.h} fill={unit.frontColor} fillOpacity={0.28} stroke={unit.frontColor} strokeWidth={5} />
            {f.kind === 'door' && <path d={`M${ox} ${y} L${hx} ${y + f.rect.h / 2} L${ox} ${y + f.rect.h}`} fill="none" stroke="#555" strokeWidth={3} strokeDasharray="22 14" />}
            {f.kind === 'flap' && <path d={`M${x} ${y + f.rect.h} L${x + f.rect.w / 2} ${y} L${x + f.rect.w} ${y + f.rect.h}`} fill="none" stroke="#555" strokeWidth={3} strokeDasharray="22 14" />}
            {f.kind === 'drawer' && <line x1={x + f.rect.w * 0.35} x2={x + f.rect.w * 0.65} y1={y + f.rect.h * 0.3} y2={y + f.rect.h * 0.3} stroke="#333" strokeWidth={10} strokeLinecap="round" />}
          </g>
        );
      })}
      {/* Pen preview */}
      {preview && drag?.kind === 'pen' && (() => {
        const r = drag.leaf.rect;
        if (preview.dir === 'h') {
          const y = base.y + preview.at;
          return (
            <g style={{ pointerEvents: 'none' }}>
              <rect x={r.x} y={sy(y + BOARD / 2)} width={r.w} height={BOARD} fill="#2b6fd6" />
              <text x={r.x + r.w / 2} y={sy(y) - fs * 0.6} fontSize={fs * 0.7} textAnchor="middle" fill="#2b6fd6" fontWeight={700}>{`Shelf ${Math.round(y - BOARD / 2 - r.y)} mm up`}</text>
            </g>
          );
        }
        const x = base.x + preview.at;
        return (
          <g style={{ pointerEvents: 'none' }}>
            <rect x={x - BOARD / 2} y={sy(r.y + r.h)} width={BOARD} height={r.h} fill="#2b6fd6" />
            <text x={x + fs * 0.4} y={sy(r.y + r.h / 2)} fontSize={fs * 0.7} fill="#2b6fd6" fontWeight={700}>{`Divider ${Math.round(x - BOARD / 2 - r.x)} mm in`}</text>
          </g>
        );
      })()}
      {/* Overall sizes */}
      <g style={{ pointerEvents: 'none' }} fill="#9fb4d8" stroke="#9fb4d8">
        <line x1={0} x2={unit.width} y1={unit.height + pad * 0.45} y2={unit.height + pad * 0.45} strokeWidth={3} />
        <text x={unit.width / 2} y={unit.height + pad * 0.45 + fs} fontSize={fs} textAnchor="middle" stroke="none">{`${unit.width} mm`}</text>
        <line x1={-pad * 0.45} x2={-pad * 0.45} y1={0} y2={unit.height} strokeWidth={3} />
        <text x={-pad * 0.45 - fs * 0.5} y={unit.height / 2} fontSize={fs} textAnchor="middle" stroke="none" transform={`rotate(-90 ${-pad * 0.45 - fs * 0.5} ${unit.height / 2})`}>{`${unit.height} mm`}</text>
      </g>
    </svg>
  );
}
