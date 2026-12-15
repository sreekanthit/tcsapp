/**
 * FLOOR PLAN: upload the customer's plan (photo, scan or PDF), set the scale
 * from one known wall, mark the rooms, and start every design from the walls
 * of its room: kitchen, utility, wardrobes, TV unit, crockery, puja unit.
 * Each design is a normal project, so it shows up in the full house quote.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, MenuItem, Slider,
  Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import BackIcon from '@mui/icons-material/ArrowBackRounded';
import SelectIcon from '@mui/icons-material/NearMeOutlined';
import RoomIcon from '@mui/icons-material/CropSquareRounded';
import ScaleIcon from '@mui/icons-material/StraightenRounded';
import ZoomInIcon from '@mui/icons-material/AddRounded';
import ZoomOutIcon from '@mui/icons-material/RemoveRounded';
import FitIcon from '@mui/icons-material/FitScreenOutlined';
import UploadIcon from '@mui/icons-material/UploadFileOutlined';
import EyeIcon from '@mui/icons-material/VisibilityOutlined';
import EyeOffIcon from '@mui/icons-material/VisibilityOffOutlined';
import RulerIcon from '@mui/icons-material/SquareFootRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import OpenIcon from '@mui/icons-material/ArrowOutwardRounded';
import HomeIcon from '@mui/icons-material/HomeWorkOutlined';
import CheckIcon from '@mui/icons-material/CheckCircleRounded';
import CircleIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import GridIcon from '@mui/icons-material/GridOnOutlined';
import UndoIcon from '@mui/icons-material/UndoRounded';
import RedoIcon from '@mui/icons-material/RedoRounded';
import SearchIcon from '@mui/icons-material/TravelExploreRounded';
import WardrobeIcon from '@mui/icons-material/DoorSlidingOutlined';
import DoorIcon from '@mui/icons-material/SensorDoorOutlined';
import WindowIcon from '@mui/icons-material/WindowOutlined';
import StorageIcon from '@mui/icons-material/KitchenOutlined';
import WarnIcon from '@mui/icons-material/WarningAmberRounded';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { savePlan } from '../features/plan/plansSlice';
import { saveProject } from '../features/projects/projectsSlice';
import {
  areaSqft, DESIGN_COLOR, DESIGN_DEPTH_IN, designLabel, designOptions, emptyPlan, guessKind, hasScale, planAreaSqft, ROOM_KINDS, roomInches, roomKindInfo, shapeForSides,
  sideInches, unitForRoom, wardrobeForItem, wardrobeForWall, type DesignKind,
} from '../features/plan/plan';
import {
  allConflicts, ceilingOf, conflictsFor, newOpening, newStorage, newWardrobe, pruneObjects, SIDE_LABEL, STORAGE_TYPES, typeLabel, wallLength,
} from '../features/plan/items';
import { detectPlan, extractedFrom } from '../features/plan/detect';
import { ItemPanel, OpeningPanel } from '../components/plan/ItemPanel';
import { KIND_INFO } from '../features/kitchen/models';
import { configFromModel, WARDROBE_MODELS } from '../features/wardrobe/models';
import { roomFromProject } from '../features/pricing/house';
import { KitchenThumb, WardrobeThumb } from '../components/kitchen/KitchenThumb';
import { PlanCanvas, type PlanCanvasHandle, type PlanTool } from '../components/plan/PlanCanvas';
import { useNotify } from '../components/common/Notifier';
import { Logo } from '../components/layout/Logo';
import { api, planImageFromFile, type PlanLabel } from '../services/api';
import { setReturnTo } from '../utils/returnTo';
import { formatINR, inchesText, parseFeetInches } from '../utils/format';
import { useShowDesignPrices } from '../features/app/designPrices';
import { uid } from '../utils/id';
import type { FloorPlan, Material, PlanItem, PlanOpening, PlanRoom, PlanSide, PlanStorageType, Project } from '../types';

const SIDE_NAME: Record<PlanSide, string> = { top: 'Top', right: 'Right', bottom: 'Bottom', left: 'Left' };
const SHAPE_NAME = { straight: 'Straight', 'l-shape': 'L shape', 'u-shape': 'U shape', parallel: 'Parallel' } as const;

export default function FloorPlanPage() {
  const { customerId } = useParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const notify = useNotify();
  const customer = useAppSelector((s) => s.customers.items.find((c) => c.id === customerId));
  const customersReady = useAppSelector((s) => s.customers.status === 'ready' || s.customers.status === 'error');
  const stored = useAppSelector((s) => s.plans.items.find((p) => p.customerId === customerId));
  const plansReady = useAppSelector((s) => s.plans.status !== 'loading' && s.plans.status !== 'idle');
  const projects = useAppSelector((s) => s.projects.items);
  const rules = useAppSelector((s) => s.pricing.rules);
  const materials = useAppSelector((s) => s.materials.items);

  const [plan, setPlan] = useState<FloorPlan | null>(null);
  const showPrices = useShowDesignPrices();
  const [tool, setTool] = useState<PlanTool>('select');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showImage, setShowImage] = useState(true);
  const [showSizes, setShowSizes] = useState(true);
  const [opacity, setOpacity] = useState(0.55);
  const [zoom, setZoom] = useState(1);
  const [saving, setSaving] = useState<'saved' | 'saving' | 'dirty' | 'error'>('saved');
  const [uploading, setUploading] = useState(false);
  const [scaleLine, setScaleLine] = useState<{ a: { x: number; y: number }; b: { x: number; y: number } } | null>(null);
  const [adding, setAdding] = useState<{ kind: DesignKind; sides: PlanSide[]; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedObjId, setSelectedObjId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [findReport, setFindReport] = useState<string[] | null>(null);
  const [, setHistoryTick] = useState(0);
  const canvas = useRef<PlanCanvasHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Load the stored plan (or start a new one) once.
  useEffect(() => {
    if (plan || !customer || !plansReady) return;
    setPlan(stored ? structuredClone(stored) : emptyPlan(customer.id, `${customer.name} floor plan`));
  }, [plan, customer, stored, plansReady]);

  /* ---------- saving ---------- */
  const latest = useRef<FloorPlan | null>(null);
  latest.current = plan;
  const timer = useRef<number>();
  const version = useRef(0);
  const doSave = useCallback(async () => {
    const p = latest.current;
    if (!p) return;
    const v = version.current;
    setSaving('saving');
    const res = await dispatch(savePlan(p));
    if (savePlan.rejected.match(res)) {
      setSaving('error');
      notify(res.error.message ?? 'The floor plan could not be saved', 'error');
      return;
    }
    // The server swaps the uploaded picture for a stored file.
    setPlan((cur) => (cur && cur.image === p.image ? { ...cur, image: res.payload.image, id: res.payload.id } : cur));
    if (version.current === v) setSaving('saved');
    else {
      // Something changed while saving: save again shortly.
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => doSaveRef.current(), 600);
    }
  }, [dispatch, notify]);
  const doSaveRef = useRef(doSave);
  doSaveRef.current = doSave;
  const queueSave = useCallback(() => {
    version.current += 1;
    setSaving('dirty');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => doSaveRef.current(), 900);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /* ---------- undo / redo ---------- */
  const past = useRef<FloorPlan[]>([]);
  const future = useRef<FloorPlan[]>([]);
  // While something is being dragged, the plan from before the drag.
  const dragBase = useRef<FloorPlan | null>(null);

  const update = useCallback(
    (fn: (p: FloorPlan) => FloorPlan, save = true) => {
      const before = latest.current;
      if (before) {
        if (!save) {
          if (!dragBase.current) dragBase.current = before;
        } else {
          past.current.push(dragBase.current ?? before);
          if (past.current.length > 80) past.current.shift();
          future.current = [];
          dragBase.current = null;
          setHistoryTick((t) => t + 1);
        }
      }
      if (!before) return;
      // Worked out at once, so a search that runs straight after sees the change.
      const next = fn(before);
      latest.current = next;
      setPlan(next);
      if (save) queueSave();
    },
    [queueSave],
  );

  const undo = useCallback(() => {
    const prev = past.current.pop();
    const cur = latest.current;
    if (!prev || !cur) return;
    future.current.push(cur);
    // Keep the stored picture the server gave back.
    const next = { ...prev, image: prev.image && prev.image.startsWith('data:') && cur.image && !cur.image.startsWith('data:') && prev.imageW === cur.imageW ? cur.image : prev.image };
    latest.current = next;
    setPlan(next);
    setHistoryTick((t) => t + 1);
    queueSave();
  }, [queueSave]);

  const redo = useCallback(() => {
    const nextPlan = future.current.pop();
    const cur = latest.current;
    if (!nextPlan || !cur) return;
    past.current.push(cur);
    latest.current = nextPlan;
    setPlan(nextPlan);
    setHistoryTick((t) => t + 1);
    queueSave();
  }, [queueSave]);

  const selected = plan?.rooms.find((r) => r.id === selectedId) ?? null;
  useEffect(() => setAdding(null), [selectedId]);

  /* ---------- keyboard ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        redo();
        return;
      }
      if (mod) return;
      if (e.key === 'Escape') {
        setTool('select');
        setAdding(null);
        setScaleLine(null);
      } else if (e.key === 'v' || e.key === 'V') setTool('select');
      else if (e.key === 'r' || e.key === 'R') setTool('room');
      else if (e.key === 's' || e.key === 'S') setTool('scale');
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedObjId) setConfirmRemove(selectedObjId);
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        update((p) => pruneObjects({ ...p, rooms: p.rooms.filter((r) => r.id !== selectedId) }));
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId, selectedObjId, update, undo, redo]);

  /* ---------- drawing upload ---------- */
  const onFile = async (file: File | undefined) => {
    if (!file || !plan) return;
    setUploading(true);
    try {
      const img = await planImageFromFile(file);
      update((p) => {
        // Keep traced rooms in place on the new drawing (same scale in inches).
        const f = p.image || p.rooms.length ? img.width / p.imageW : 1;
        return {
          ...p,
          image: img.dataUrl,
          imageW: img.width,
          imageH: img.height,
          pxPerInch: p.pxPerInch * f,
          calibration: undefined,
          rooms: p.rooms.map((r) => ({ ...r, x: r.x * f, y: r.y * f, w: r.w * f, h: r.h * f })),
        };
      });
      setShowImage(true);
      if (img.labels.length) {
        // A PDF with its words: look for rooms, sizes, wardrobes, doors and windows.
        const found = await runDetection(img.labels, 'pdf');
        if (!found) notify('Drawing added. Now set the scale from one wall you know.', 'success');
      } else {
        if (!hasScale(plan)) setTool('scale');
        notify('Drawing added. Set the scale from one wall, or use Find wardrobes to read a scan.', 'success');
      }
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  /** Runs the search and puts what it found on the plan as suggestions. */
  const runDetection = async (labels: PlanLabel[], method: 'pdf' | 'ai'): Promise<boolean> => {
    const cur = latest.current;
    if (!cur) return false;
    setDetecting(true);
    try {
      const res = await detectPlan(cur, labels, method);
      const useScale = !hasScale(cur) && res.scale && res.scale.confidence >= 0.5;
      update((p) => ({
        ...p,
        pxPerInch: useScale ? res.scale!.pxPerInch : p.pxPerInch,
        rooms: [...p.rooms, ...res.rooms],
        items: [...(p.items ?? []), ...res.items],
        openings: [...(p.openings ?? []), ...res.openings],
        extracted: extractedFrom(res, method),
      }));
      const report = [...res.notes];
      if (useScale) report.unshift(`Scale read from ${res.scale!.from} (${Math.round(res.scale!.confidence * 100)}% sure). Check one wall with Set scale if the sizes look wrong.`);
      else if (res.scale && hasScale(cur)) report.unshift('Your scale was kept. The sizes printed on the plan agree to within ' + Math.round(Math.abs(res.scale.pxPerInch / cur.pxPerInch - 1) * 100) + '%.');
      setFindReport(report);
      if (!hasScale(cur) && !useScale) setTool('scale');
      setSelectedId(null);
      setSelectedObjId(res.items[0]?.id ?? null);
      return res.items.length + res.rooms.length + res.openings.length > 0 || !!useScale;
    } catch (e) {
      notify((e as Error).message, 'error');
      return false;
    } finally {
      setDetecting(false);
    }
  };

  /** Find wardrobes: the PDF's own words, or the AI model reads a scan. */
  const findWardrobes = async () => {
    const cur = latest.current;
    if (!cur?.image) return notify('Upload the plan first.', 'warning');
    const stored = cur.extracted?.method === 'pdf' ? cur.extracted.labels : null;
    if (stored?.length) {
      await runDetection(stored, 'pdf');
      return;
    }
    setDetecting(true);
    try {
      const img = cur.image.startsWith('data:') ? cur.image : await toDataUrl(cur.image);
      const res = await api.analyzePlan(img, cur.imageW, cur.imageH);
      setDetecting(false);
      await runDetection(res.labels, 'ai');
    } catch (e) {
      setDetecting(false);
      setFindReport([(e as Error).message, 'You can still add wardrobes by hand: click a room, then Add wardrobe.']);
    }
  };

  /* ---------- wardrobes, storage, doors and windows ---------- */
  const selectedItem = plan?.items?.find((i) => i.id === selectedObjId) ?? null;
  const selectedOpening = plan?.openings?.find((o) => o.id === selectedObjId) ?? null;

  const patchItem = (it: PlanItem, save = true) => update((p) => ({ ...p, items: (p.items ?? []).map((q) => (q.id === it.id ? it : q)) }), save);
  const patchOpening = (op: PlanOpening, save = true) => update((p) => ({ ...p, openings: (p.openings ?? []).map((q) => (q.id === op.id ? op : q)) }), save);

  /** The longest wall of a room that has nothing on it yet. */
  const freeWall = (room: PlanRoom): PlanSide => {
    if (!plan) return 'top';
    const sides = (['top', 'right', 'bottom', 'left'] as PlanSide[]).map((s) => {
      const used = [...(plan.items ?? []), ...(plan.openings ?? [])].filter((o) => o.roomId === room.id && o.side === s).reduce((a, o) => a + o.width, 0);
      return { s, free: wallLength(plan, room, s) - used };
    });
    return sides.sort((a, b) => b.free - a.free)[0].s;
  };

  const addItem = (room: PlanRoom, kind: 'wardrobe' | 'storage', type?: PlanStorageType) => {
    if (!plan || !hasScale(plan)) return notify('Set the scale first.', 'warning');
    const side = freeWall(room);
    const it = kind === 'wardrobe' ? newWardrobe(plan, room, side) : newStorage(plan, room, side, type);
    update((p) => ({ ...p, items: [...(p.items ?? []), it] }));
    setSelectedObjId(it.id);
  };

  const addOpening = (room: PlanRoom, kind: 'door' | 'window') => {
    if (!plan || !hasScale(plan)) return notify('Set the scale first.', 'warning');
    const op = newOpening(plan, room, freeWall(room), kind);
    update((p) => ({ ...p, openings: [...(p.openings ?? []), op] }));
    setSelectedObjId(op.id);
  };

  const removeObj = (id: string) => {
    update((p) => ({ ...p, items: (p.items ?? []).filter((i) => i.id !== id), openings: (p.openings ?? []).filter((o) => o.id !== id) }));
    setSelectedObjId(null);
    setConfirmRemove(null);
  };

  const confirmAll = () => update((p) => ({ ...p, items: (p.items ?? []).map((i) => ({ ...i, status: 'confirmed' as const })), openings: (p.openings ?? []).map((o) => ({ ...o, status: 'confirmed' as const })) }));

  /** Opens the detailed wardrobe designer for a wardrobe on the plan. */
  const openItemDesigner = async (it: PlanItem) => {
    if (!plan || !customer) return;
    const existing = it.projectId ? projects.find((p) => p.id === it.projectId) : undefined;
    if (existing) return openDesign(existing);
    const room = plan.rooms.find((r) => r.id === it.roomId);
    if (!room) return;
    const cfg = wardrobeForItem(plan, room, it, it.name);
    if ('error' in cfg) return notify(cfg.error, 'warning');
    const now = new Date().toISOString();
    const project: Project = { id: uid('prj'), name: it.name, customerId: customer.id, roomType: 'Wardrobe', status: 'In Discussion', config: cfg, discountPercent: 0, notes: `From the floor plan: ${room.name}, ${SIDE_LABEL[it.side].toLowerCase()}`, createdAt: now, updatedAt: now };
    setBusy(true);
    try {
      const res = await dispatch(saveProject({ project, isNew: true }));
      if (saveProject.rejected.match(res)) throw new Error(res.error.message ?? 'Could not save the design');
      const next: FloorPlan = {
        ...plan,
        items: (plan.items ?? []).map((q) => (q.id === it.id ? { ...q, projectId: res.payload.id, status: 'confirmed' as const } : q)),
        rooms: plan.rooms.map((r) => (r.id === room.id ? { ...r, designs: [...r.designs, { projectId: res.payload.id, kind: 'wardrobe' as DesignKind, walls: [it.side] }] } : r)),
      };
      setPlan(next);
      latest.current = next;
      window.clearTimeout(timer.current);
      await doSave();
      setReturnTo(`/plan/${customer.id}`);
      navigate(`/designer/${res.payload.id}`);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const startBlank = () => {
    // A blank sheet at 1 px = ½": 66' × 45' of room to draw in.
    update((p) => ({ ...p, image: undefined, imageW: 1600, imageH: 1100, pxPerInch: 2 }));
    setTool('room');
  };

  /* ---------- rooms ---------- */
  const createRoom = (rect: { x: number; y: number; w: number; h: number }) => {
    const n = (plan?.rooms.length ?? 0) + 1;
    const room: PlanRoom = { id: uid('room'), name: `Room ${n}`, kind: 'other', ...rect, designs: [] };
    update((p) => ({ ...p, rooms: [...p.rooms, room] }));
    setSelectedId(room.id);
    setTool('select');
  };

  const patchRoom = (id: string, patch: Partial<PlanRoom>, save = true) => update((p) => ({ ...p, rooms: p.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) }), save);

  const applyScale = (inches: number) => {
    if (!scaleLine || !plan) return;
    const { a, b } = scaleLine;
    const px = Math.hypot(b.x - a.x, b.y - a.y);
    if (inches <= 0 || px < 4) return;
    update((p) => ({ ...p, pxPerInch: px / inches, calibration: { ax: a.x, ay: a.y, bx: b.x, by: b.y, inches } }));
    setScaleLine(null);
    setTool(plan.rooms.length ? 'select' : 'room');
    notify(`Scale set: that line is ${inchesText(inches)}.`, 'success');
  };

  /* ---------- designs ---------- */
  const projectOf = (id: string) => projects.find((p) => p.id === id);

  const designBands = useMemo(
    () =>
      (plan?.rooms ?? []).flatMap((r) =>
        r.designs.filter((d) => projectOf(d.projectId) && !(plan?.items ?? []).some((i) => i.projectId === d.projectId)).map((d) => ({ roomId: r.id, sides: d.walls, depthIn: DESIGN_DEPTH_IN[d.kind], label: designLabel(d.kind), color: DESIGN_COLOR[d.kind] })),
      ),
    [plan, projects], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const defaultSides = (room: PlanRoom, kind: DesignKind): PlanSide[] => {
    if (!plan) return [];
    const by = (['top', 'right', 'bottom', 'left'] as PlanSide[]).map((s) => ({ s, l: sideInches(plan, room, s) }));
    const longest = [...by].sort((a, b) => b.l - a.l)[0].s;
    if (kind === 'kitchen') {
      const nextTo: PlanSide = longest === 'top' || longest === 'bottom' ? 'right' : 'bottom';
      return [longest, nextTo];
    }
    if (kind === 'wardrobe') {
      const shorter = [...by].sort((a, b) => a.l - b.l)[0];
      return [shorter.l >= 60 ? shorter.s : longest];
    }
    return [longest];
  };

  const designName = (room: PlanRoom, kind: DesignKind) => {
    const own = (kind === 'kitchen' && room.kind === 'kitchen') || (kind === 'utility' && room.kind === 'utility') || (kind === 'puja-unit' && room.kind === 'puja');
    if (own) return room.name;
    const label = designLabel(kind);
    // "TV unit" keeps its capitals; "Wardrobe" becomes "wardrobe".
    return `${room.name} ${/^[A-Z]{2}/.test(label) ? label : label.toLowerCase()}`;
  };

  const startAdding = (kind: DesignKind) => {
    if (!selected) return;
    setTool('select');
    setAdding({ kind, sides: defaultSides(selected, kind), name: designName(selected, kind) });
  };

  const toggleSide = (side: PlanSide) => {
    if (!adding) return;
    const max = adding.kind === 'kitchen' ? 3 : adding.kind === 'utility' ? 2 : 1;
    let sides = adding.sides.includes(side) ? adding.sides.filter((s) => s !== side) : [...adding.sides, side];
    if (sides.length > max) sides = max === 1 ? [side] : sides.slice(sides.length - max);
    setAdding({ ...adding, sides });
  };

  const preview = useMemo(() => {
    if (!adding || !selected || !plan || !hasScale(plan)) return null;
    if (adding.kind === 'wardrobe') {
      if (adding.sides.length !== 1) return { error: 'Pick one wall for the wardrobe.' };
      return { text: `${inchesText(sideInches(plan, selected, adding.sides[0]))} wide, 7' high with loft` };
    }
    const s = shapeForSides(plan, selected, adding.sides);
    if ('error' in s) return s;
    return { text: `${SHAPE_NAME[s.shape]} · ${s.walls.map((w) => inchesText(w)).join(' + ')}` };
  }, [adding, selected, plan]);

  const createDesign = async (open: boolean) => {
    if (!adding || !selected || !plan || !customer) return;
    const now = new Date().toISOString();
    let project: Project;
    const name = adding.name.trim() || designName(selected, adding.kind);
    if (adding.kind === 'wardrobe') {
      const w = wardrobeForWall(plan, selected, adding.sides[0], name);
      if ('error' in w) return notify(w.error, 'warning');
      project = { id: uid('prj'), name, customerId: customer.id, roomType: 'Wardrobe', status: 'In Discussion', config: w, discountPercent: 0, notes: `From the floor plan: ${selected.name}`, createdAt: now, updatedAt: now };
    } else {
      const cfg = unitForRoom(adding.kind, plan, selected, adding.sides, name);
      if ('error' in cfg) return notify(cfg.error, 'warning');
      project = {
        id: uid('prj'), name, customerId: customer.id, roomType: KIND_INFO[adding.kind].roomType, status: 'In Discussion',
        config: configFromModel(WARDROBE_MODELS[0]), kitchen: cfg, discountPercent: 0, notes: `From the floor plan: ${selected.name}`, createdAt: now, updatedAt: now,
      };
    }
    setBusy(true);
    try {
      const res = await dispatch(saveProject({ project, isNew: true }));
      if (saveProject.rejected.match(res)) throw new Error(res.error.message ?? 'Could not save the design');
      const roomId = selected.id;
      const next: FloorPlan = {
        ...plan,
        rooms: plan.rooms.map((r) => (r.id === roomId ? { ...r, designs: [...r.designs, { projectId: res.payload.id, kind: adding.kind, walls: adding.sides }] } : r)),
      };
      setPlan(next);
      latest.current = next;
      window.clearTimeout(timer.current);
      await doSave();
      setAdding(null);
      if (open) {
        setReturnTo(`/plan/${customer.id}`);
        navigate(adding.kind === 'wardrobe' ? `/designer/${res.payload.id}` : `/kitchen/${res.payload.id}`);
      } else notify(`${name} added to the house.`, 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const openDesign = (p: Project) => {
    setReturnTo(`/plan/${customerId}`);
    navigate(p.kitchen ? `/kitchen/${p.id}` : `/designer/${p.id}`);
  };

  /* ---------- render ---------- */
  if (!customer && !customersReady) return <Box sx={{ display: 'grid', placeItems: 'center', height: '100vh' }}><CircularProgress /></Box>;
  if (!customer) {
    return (
      <Box sx={{ p: 4 }}>
        <Alert severity="info" action={<Button onClick={() => navigate('/plans')}>Floor plans</Button>}>
          Choose a customer to open their floor plan.
        </Alert>
      </Box>
    );
  }
  if (!plan) return <Box sx={{ display: 'grid', placeItems: 'center', height: '100vh' }}><CircularProgress /></Box>;

  const scaled = hasScale(plan);
  const empty = !plan.image && !plan.rooms.length && !scaled;
  const designCount = plan.rooms.reduce((a, r) => a + r.designs.filter((d) => projectOf(d.projectId)).length, 0);
  const steps = [
    { label: 'Drawing', done: !!plan.image || scaled },
    { label: 'Scale', done: scaled },
    { label: 'Rooms', done: plan.rooms.length > 0 },
    { label: 'Designs', done: designCount > 0 },
  ];

  return (
    <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column', bgcolor: '#f4f1ec' }}>
      {/* Top bar */}
      <Box sx={{ height: 64, px: 2, display: 'flex', alignItems: 'center', gap: 2, bgcolor: 'rgba(255,255,255,0.86)', backdropFilter: 'blur(12px)', borderBottom: '1px solid', borderColor: 'divider', zIndex: 2 }}>
        <IconButton onClick={() => navigate(`/house/${customer.id}`)} size="small" aria-label="Back"><BackIcon /></IconButton>
        <Box sx={{ display: { xs: 'none', md: 'block' } }}><Logo /></Box>
        <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', md: 'block' } }} />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1.2, display: 'block' }}>Floor plan</Typography>
          <Typography sx={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{customer.name}</Typography>
        </Box>
        <Stack direction="row" spacing={0.5} sx={{ mx: 'auto', display: { xs: 'none', lg: 'flex' } }}>
          {steps.map((s, i) => (
            <Chip
              key={s.label}
              size="small"
              icon={s.done ? <CheckIcon /> : <CircleIcon />}
              label={`${i + 1}. ${s.label}`}
              sx={{ bgcolor: s.done ? 'rgba(176,141,87,0.14)' : 'transparent', border: '1px solid', borderColor: s.done ? 'rgba(176,141,87,0.4)' : 'divider', '& .MuiChip-icon': { color: s.done ? 'primary.main' : 'text.disabled', fontSize: 16 } }}
            />
          ))}
        </Stack>
        <Typography variant="caption" color={saving === 'error' ? 'error' : 'text.secondary'} sx={{ ml: { xs: 'auto', lg: 0 } }}>
          {saving === 'saved' ? 'All changes saved' : saving === 'saving' ? 'Saving…' : saving === 'error' ? 'Not saved' : 'Unsaved changes'}
        </Typography>
        <Button variant="contained" startIcon={<HomeIcon />} onClick={() => navigate(`/house/${customer.id}`)}>Full house quote</Button>
      </Box>

      <Box sx={{ flex: 1, display: 'flex', minHeight: 0 }}>
        {/* Canvas */}
        <Box sx={{ flex: 1, position: 'relative', minWidth: 0 }}>
          <PlanCanvas
            ref={canvas}
            plan={plan}
            tool={tool}
            selectedId={selectedId}
            showImage={showImage}
            showSizes={showSizes}
            imageOpacity={opacity}
            wallPick={adding && selected ? { roomId: selected.id, sides: adding.sides } : null}
            designBands={designBands}
            onSelect={(id) => !adding && setSelectedId(id)}
            onChangeRoom={(r, done) => patchRoom(r.id, r, done)}
            onCreateRoom={createRoom}
            onScaleLine={(a, b) => setScaleLine({ a, b })}
            onToggleSide={toggleSide}
            onZoom={setZoom}
            selectedObjId={selectedObjId}
            onSelectObj={(id) => {
              if (adding) return;
              setSelectedObjId(id);
              const o = id ? [...(plan.items ?? []), ...(plan.openings ?? [])].find((q) => q.id === id) : null;
              if (o) setSelectedId(o.roomId);
            }}
            onChangeItem={(it, done) => patchItem(it, done)}
            onChangeOpening={(op, done) => patchOpening(op, done)}
          />

          {/* Floating tools */}
          <Stack direction="row" spacing={1} sx={{ position: 'absolute', top: 16, left: 16, right: 16, pointerEvents: 'none', flexWrap: 'wrap', gap: 1 }}>
            <Box sx={floating}>
              <ToggleButtonGroup size="small" exclusive value={tool} onChange={(_, v) => v && setTool(v)} sx={{ '& .MuiToggleButton-root': { border: 0, borderRadius: '10px !important', px: 1.4, gap: 0.8, textTransform: 'none', fontWeight: 600 } }}>
                <ToggleButton value="select"><SelectIcon fontSize="small" />Select</ToggleButton>
                <ToggleButton value="room"><RoomIcon fontSize="small" />Draw room</ToggleButton>
                <ToggleButton value="scale"><ScaleIcon fontSize="small" />Set scale</ToggleButton>
              </ToggleButtonGroup>
            </Box>
            <Box sx={floating}>
              <Tooltip title="Undo (Ctrl+Z)"><span><IconButton size="small" disabled={!past.current.length} onClick={undo} data-testid="plan-undo"><UndoIcon fontSize="small" /></IconButton></span></Tooltip>
              <Tooltip title="Redo (Ctrl+Shift+Z)"><span><IconButton size="small" disabled={!future.current.length} onClick={redo} data-testid="plan-redo"><RedoIcon fontSize="small" /></IconButton></span></Tooltip>
            </Box>
            <Box sx={floating}>
              <Tooltip title="Zoom out"><IconButton size="small" onClick={() => canvas.current?.zoomBy(1 / 1.25)}><ZoomOutIcon fontSize="small" /></IconButton></Tooltip>
              <Typography variant="caption" sx={{ width: 44, textAlign: 'center', fontWeight: 600 }}>{Math.round(zoom * 100)}%</Typography>
              <Tooltip title="Zoom in"><IconButton size="small" onClick={() => canvas.current?.zoomBy(1.25)}><ZoomInIcon fontSize="small" /></IconButton></Tooltip>
              <Tooltip title="Fit to screen"><IconButton size="small" onClick={() => canvas.current?.fit()}><FitIcon fontSize="small" /></IconButton></Tooltip>
            </Box>
            <Box sx={floating}>
              {plan.image && (
                <Tooltip title={showImage ? 'Hide the drawing' : 'Show the drawing'}>
                  <IconButton size="small" onClick={() => setShowImage((v) => !v)}>{showImage ? <EyeIcon fontSize="small" /> : <EyeOffIcon fontSize="small" />}</IconButton>
                </Tooltip>
              )}
              <Tooltip title={showSizes ? 'Hide measurements' : 'Show measurements'}>
                <IconButton size="small" onClick={() => setShowSizes((v) => !v)} color={showSizes ? 'primary' : 'default'}><RulerIcon fontSize="small" /></IconButton>
              </Tooltip>
              <Tooltip title="Upload a new drawing">
                <IconButton size="small" onClick={() => fileInput.current?.click()}><UploadIcon fontSize="small" /></IconButton>
              </Tooltip>
            </Box>
            {plan.image && (
              <Box sx={floating}>
                <Button size="small" startIcon={detecting ? <CircularProgress size={14} /> : <SearchIcon fontSize="small" />} disabled={detecting} onClick={findWardrobes} sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '10px' }} data-testid="find-wardrobes">
                  {detecting ? 'Looking…' : 'Find wardrobes'}
                </Button>
              </Box>
            )}
          </Stack>

          {/* Hints */}
          {!empty && (
            <Box sx={{ ...floating, position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', px: 2, py: 1, maxWidth: '80%' }}>
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                {adding
                  ? 'Click the walls of the room that the design uses.'
                  : tool === 'scale'
                    ? 'Click both ends of a wall whose length you know.'
                    : tool === 'room'
                      ? 'Drag over a room on the drawing. Edges snap to the rooms next to it.'
                      : !scaled
                        ? 'Set the scale first, so every room shows its real size.'
                        : selectedObjId
                          ? 'Drag it along the wall or onto another wall. Drag the round ends to change the width. Delete removes it.'
                          : 'Click a room to name it and design it. Drag corners to fit the walls. Space + drag to move around.'}
              </Typography>
            </Box>
          )}

          {empty && (
            <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', bgcolor: 'rgba(244,241,236,0.82)', backdropFilter: 'blur(4px)' }}>
              <Box
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  onFile(e.dataTransfer.files?.[0]);
                }}
                sx={{ width: 520, maxWidth: '90%', p: 5, textAlign: 'center', bgcolor: '#fff', borderRadius: 4, border: '1.5px dashed', borderColor: 'rgba(176,141,87,0.55)', boxShadow: '0 30px 60px -30px rgba(59,47,30,0.35)' }}
              >
                <Box sx={{ width: 64, height: 64, mx: 'auto', mb: 2, borderRadius: '20px', display: 'grid', placeItems: 'center', bgcolor: 'rgba(176,141,87,0.12)', color: 'primary.main' }}>
                  <UploadIcon fontSize="large" />
                </Box>
                <Typography variant="h5" sx={{ mb: 1 }}>Start from the customer's floor plan</Typography>
                <Typography color="text.secondary" sx={{ mb: 3 }}>
                  Drop a photo, scan or PDF of the plan here. You'll set the scale from one wall, mark the rooms, and design each room from its walls.
                </Typography>
                <Stack direction="row" spacing={1.5} justifyContent="center">
                  <Button variant="contained" size="large" startIcon={uploading ? <CircularProgress size={18} color="inherit" /> : <UploadIcon />} disabled={uploading} onClick={() => fileInput.current?.click()}>
                    Upload plan
                  </Button>
                  <Button variant="outlined" size="large" startIcon={<GridIcon />} onClick={startBlank}>Blank sheet</Button>
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>PDF, JPG, PNG or WEBP up to 25 MB</Typography>
              </Box>
            </Box>
          )}
          <input ref={fileInput} type="file" hidden accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => onFile(e.target.files?.[0])} data-testid="plan-file" />
        </Box>

        {/* Side panel */}
        <Box sx={{ width: 380, flexShrink: 0, bgcolor: '#fff', borderLeft: '1px solid', borderColor: 'divider', overflowY: 'auto', display: { xs: 'none', md: 'block' } }}>
          {selectedItem ? (
            <ItemPanel
              key={selectedItem.id}
              plan={plan}
              item={selectedItem}
              busy={busy}
              onChange={(it) => patchItem(it)}
              onRemove={() => setConfirmRemove(selectedItem.id)}
              onSelect={(id) => setSelectedObjId(id)}
              onOpenDesigner={selectedItem.kind === 'wardrobe' ? () => openItemDesigner(selectedItem) : undefined}
              onClose={() => setSelectedObjId(null)}
            />
          ) : selectedOpening ? (
            <OpeningPanel plan={plan} op={selectedOpening} onChange={(op) => patchOpening(op)} onRemove={() => setConfirmRemove(selectedOpening.id)} onClose={() => setSelectedObjId(null)} />
          ) : selected ? (
            <RoomPanel
              key={selected.id}
              plan={plan}
              room={selected}
              adding={adding}
              preview={preview}
              busy={busy}
              projects={projects}
              materials={materials}
              price={showPrices ? (p) => roomFromProject(p, rules, materials).breakdown.total : undefined}
              onPatch={(patch) => patchRoom(selected.id, patch)}
              onSetScaleFromWidth={(inches) => {
                update((p) => ({ ...p, pxPerInch: selected.w / inches, calibration: undefined }));
                notify(`Scale set from ${selected.name}.`, 'success');
              }}
              onDelete={() => {
                update((p) => pruneObjects({ ...p, rooms: p.rooms.filter((r) => r.id !== selected.id) }));
                setSelectedId(null);
              }}
              onAddItem={(kind, type) => addItem(selected, kind, type)}
              onAddOpening={(kind) => addOpening(selected, kind)}
              onSelectObj={setSelectedObjId}
              onStartAdding={startAdding}
              onAdding={setAdding}
              onCreate={createDesign}
              onOpen={openDesign}
              onUnlink={(projectId) => patchRoom(selected.id, { designs: selected.designs.filter((d) => d.projectId !== projectId) })}
              onClose={() => setSelectedId(null)}
            />
          ) : (
            <PlanOverview
              plan={plan}
              opacity={opacity}
              onOpacity={setOpacity}
              designCount={designCount}
              projects={projects}
              onSelect={setSelectedId}
              onScale={() => setTool('scale')}
              onDraw={() => setTool('room')}
              onUpload={() => fileInput.current?.click()}
              onRename={(name) => update((p) => ({ ...p, name }))}
              onCeiling={(inches) => update((p) => ({ ...p, ceiling: inches }))}
              onFind={findWardrobes}
              detecting={detecting}
              report={findReport}
              onConfirmAll={confirmAll}
              onSelectObj={(id, roomId) => {
                setSelectedId(roomId);
                setSelectedObjId(id);
              }}
            />
          )}
        </Box>
      </Box>

      {/* Remove a wardrobe, storage unit, door or window */}
      <Dialog open={!!confirmRemove} onClose={() => setConfirmRemove(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Remove {(() => {
          const it = plan.items?.find((i) => i.id === confirmRemove);
          const op = plan.openings?.find((o) => o.id === confirmRemove);
          return it ? it.name : op ? `this ${op.kind}` : 'it';
        })()}?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">It comes off the plan. You can bring it back with Undo.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmRemove(null)}>Keep it</Button>
          <Button color="error" variant="contained" onClick={() => confirmRemove && removeObj(confirmRemove)} data-testid="confirm-remove">Remove</Button>
        </DialogActions>
      </Dialog>

      {/* Scale dialog */}
      <ScaleDialog line={scaleLine} onCancel={() => setScaleLine(null)} onApply={applyScale} />
    </Box>
  );
}

const floating = {
  pointerEvents: 'auto',
  display: 'flex',
  alignItems: 'center',
  gap: 0.25,
  p: 0.5,
  bgcolor: 'rgba(255,255,255,0.9)',
  backdropFilter: 'blur(14px)',
  borderRadius: '14px',
  border: '1px solid rgba(231,223,210,0.9)',
  boxShadow: '0 10px 30px -12px rgba(59,47,30,0.28)',
} as const;

/* ------------------------------------------------------------------ */

function ScaleDialog({ line, onCancel, onApply }: { line: { a: { x: number; y: number }; b: { x: number; y: number } } | null; onCancel: () => void; onApply: (inches: number) => void }) {
  const [text, setText] = useState('');
  useEffect(() => setText(''), [line]);
  const inches = parseFeetInches(text);
  return (
    <Dialog open={!!line} onClose={onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>How long is this wall?</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" sx={{ mb: 2 }}>Type the length written on the plan, like 11'0" or 8' 1". Every room size is worked out from it.</Typography>
        <TextField
          autoFocus
          fullWidth
          label="Length"
          placeholder={'11\' 0"'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && inches && onApply(inches)}
          helperText={inches ? `Reads as ${inchesText(inches)}` : 'Feet and inches'}
          inputProps={{ 'data-testid': 'scale-length' }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="contained" disabled={!inches} onClick={() => inches && onApply(inches)}>Set scale</Button>
      </DialogActions>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */

function PlanOverview(props: {
  plan: FloorPlan;
  opacity: number;
  onOpacity: (v: number) => void;
  designCount: number;
  projects: Project[];
  onSelect: (id: string) => void;
  onScale: () => void;
  onDraw: () => void;
  onUpload: () => void;
  onRename: (name: string) => void;
  onCeiling: (inches: number) => void;
  onFind: () => void;
  detecting: boolean;
  report: string[] | null;
  onConfirmAll: () => void;
  onSelectObj: (id: string, roomId: string) => void;
}) {
  const { plan } = props;
  const items = plan.items ?? [];
  const suggested = items.filter((i) => i.status === 'suggested').length + (plan.openings ?? []).filter((o) => o.status === 'suggested').length;
  const problems = allConflicts(plan);
  const scaled = hasScale(plan);
  const [name, setName] = useState(plan.name);
  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="overline" color="text.secondary">Plan</Typography>
      <TextField
        variant="standard"
        fullWidth
        multiline
        maxRows={3}
        value={name}
        onChange={(e) => setName(e.target.value.replace(/\n/g, ''))}
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), (e.target as HTMLElement).blur())}
        onBlur={() => name.trim() && name !== plan.name && props.onRename(name.trim())}
        InputProps={{ disableUnderline: true, sx: { fontFamily: '"Cormorant Garamond", serif', fontSize: 24, fontWeight: 600, lineHeight: 1.2 } }}
      />
      <Stack direction="row" spacing={1.5} sx={{ my: 2.5 }}>
        <Stat label="Rooms" value={String(plan.rooms.length)} />
        <Stat label="Carpet area" value={scaled ? `${planAreaSqft(plan).toLocaleString('en-IN')} sft` : '—'} />
        <Stat label="Designs" value={String(props.designCount)} />
      </Stack>

      {!scaled && (
        <Alert severity="warning" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={props.onScale}>Set scale</Button>}>
          Set the scale to see real sizes.
        </Alert>
      )}

      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
        <Box sx={{ flex: 1 }}>
          <SizeField label="Ceiling height" inches={ceilingOf(plan)} onCommit={props.onCeiling} />
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>Wardrobes and lofts are checked against it. A measured site height always wins.</Typography>
      </Stack>

      {plan.image && (
        <Box sx={{ mb: 2.5, p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: '#fcfaf6' }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between">
            <Typography variant="subtitle2">Wardrobes on the plan</Typography>
            <Button size="small" variant="contained" startIcon={props.detecting ? <CircularProgress size={14} color="inherit" /> : <SearchIcon />} disabled={props.detecting} onClick={props.onFind}>
              Find wardrobes
            </Button>
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            Reads the room names, sizes and wardrobe, door and window marks on the drawing and places them for you to check.
          </Typography>
          {props.report && (
            <Stack spacing={0.5} sx={{ mt: 1.25 }} data-testid="find-report">
              {props.report.map((t, i) => <Typography key={i} variant="body2">• {t}</Typography>)}
            </Stack>
          )}
          {items.length > 0 && (
            <Stack spacing={0.5} sx={{ mt: 1.5 }}>
              {items.map((it) => {
                const room = plan.rooms.find((r) => r.id === it.roomId);
                const bad = conflictsFor(plan, it).some((c) => c.level === 'error');
                return (
                  <Box key={it.id} onClick={() => props.onSelectObj(it.id, it.roomId)} sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 0.75, borderRadius: 2, cursor: 'pointer', '&:hover': { bgcolor: '#f4efe6' } }}>
                    {it.status === 'suggested' ? <WarnIcon sx={{ fontSize: 18, color: '#d08a1e' }} /> : bad ? <WarnIcon sx={{ fontSize: 18, color: 'error.main' }} /> : <CheckIcon sx={{ fontSize: 18, color: 'success.main' }} />}
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{it.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{room?.name} · {inchesText(it.width)} × {inchesText(it.depth)} · {typeLabel(it.type)}</Typography>
                    </Box>
                  </Box>
                );
              })}
            </Stack>
          )}
          {suggested > 0 && (
            <Button size="small" startIcon={<CheckIcon />} sx={{ mt: 1 }} onClick={props.onConfirmAll} data-testid="confirm-all">Confirm all {suggested} found</Button>
          )}
          {problems.length > 0 && (
            <Alert severity="error" sx={{ mt: 1, py: 0 }}>{problems.length} unit{problems.length > 1 ? 's' : ''} need a fix: {problems.map((p) => p.item.name).join(', ')}</Alert>
          )}
        </Box>
      )}

      {plan.image && (
        <Box sx={{ mb: 2.5 }}>
          <Typography variant="caption" color="text.secondary">Drawing strength</Typography>
          <Slider size="small" min={0.15} max={1} step={0.05} value={props.opacity} onChange={(_, v) => props.onOpacity(v as number)} />
        </Box>
      )}

      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
        <Typography variant="subtitle2">Rooms</Typography>
        <Button size="small" startIcon={<RoomIcon />} onClick={props.onDraw}>Draw a room</Button>
      </Stack>
      {!plan.rooms.length && <Typography variant="body2" color="text.secondary">No rooms yet. Use Draw room and drag over each room on the drawing.</Typography>}
      <Stack spacing={0.75}>
        {plan.rooms.map((r) => {
          const s = roomInches(plan, r);
          const designs = r.designs.filter((d) => props.projects.some((p) => p.id === d.projectId));
          return (
            <Box
              key={r.id}
              onClick={() => props.onSelect(r.id)}
              sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.25, borderRadius: 2.5, cursor: 'pointer', border: '1px solid', borderColor: 'divider', transition: '0.15s', '&:hover': { borderColor: 'primary.light', bgcolor: '#fcfaf6' } }}
            >
              <Box sx={{ width: 14, height: 14, borderRadius: '4px', bgcolor: roomKindInfo(r.kind).tint, border: '1px solid rgba(43,42,40,0.25)', flexShrink: 0 }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{r.name}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {scaled ? `${inchesText(s.w)} × ${inchesText(s.h)} · ${areaSqft(plan, r)} sft` : roomKindInfo(r.kind).label}
                </Typography>
              </Box>
              {designs.length > 0 && <Chip size="small" label={`${designs.length} design${designs.length > 1 ? 's' : ''}`} sx={{ bgcolor: 'rgba(176,141,87,0.14)' }} />}
            </Box>
          );
        })}
      </Stack>
      <Divider sx={{ my: 2.5 }} />
      <Button fullWidth variant="outlined" startIcon={<UploadIcon />} onClick={props.onUpload}>{plan.image ? 'Replace the drawing' : 'Upload a drawing'}</Button>
    </Box>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ flex: 1, p: 1.5, borderRadius: 3, bgcolor: '#faf7f2', border: '1px solid', borderColor: 'divider' }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{label}</Typography>
      <Typography sx={{ fontWeight: 700, fontSize: 17 }}>{value}</Typography>
    </Box>
  );
}

/* ------------------------------------------------------------------ */

function SizeField({ label, inches, onCommit }: { label: string; inches: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState(inches ? inchesText(inches) : '');
  useEffect(() => setText(inches ? inchesText(inches) : ''), [inches]);
  const commit = () => {
    const v = parseFeetInches(text);
    if (v && v > 0 && Math.abs(v - inches) > 0.01) onCommit(v);
    else setText(inches ? inchesText(inches) : '');
  };
  return (
    <TextField
      size="small"
      label={label}
      value={text}
      placeholder={'11\' 0"'}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      inputProps={{ 'data-testid': `size-${label.split(' ')[0]}` }}
      sx={{ flex: 1 }}
    />
  );
}

function RoomPanel(props: {
  plan: FloorPlan;
  room: PlanRoom;
  adding: { kind: DesignKind; sides: PlanSide[]; name: string } | null;
  preview: { text: string } | { error: string } | null;
  busy: boolean;
  projects: Project[];
  materials: Material[];
  price?: (p: Project) => number;
  onPatch: (patch: Partial<PlanRoom>) => void;
  onSetScaleFromWidth: (inches: number) => void;
  onDelete: () => void;
  onStartAdding: (kind: DesignKind) => void;
  onAdding: (a: { kind: DesignKind; sides: PlanSide[]; name: string } | null) => void;
  onCreate: (open: boolean) => void;
  onOpen: (p: Project) => void;
  onUnlink: (projectId: string) => void;
  onClose: () => void;
  onAddItem: (kind: 'wardrobe' | 'storage', type?: PlanStorageType) => void;
  onAddOpening: (kind: 'door' | 'window') => void;
  onSelectObj: (id: string) => void;
}) {
  const { plan, room, adding } = props;
  const onWalls = [...(plan.items ?? []), ...(plan.openings ?? [])].filter((o) => o.roomId === room.id);
  const [storageType, setStorageType] = useState<PlanStorageType>('pantry');
  const scaled = hasScale(plan);
  const s = roomInches(plan, room);
  const [name, setName] = useState(room.name);
  const options = designOptions(room.kind);
  const designs = room.designs.map((d) => ({ d, p: props.projects.find((p) => p.id === d.projectId) })).filter((x) => x.p) as { d: PlanRoom['designs'][number]; p: Project }[];

  const commitName = () => {
    const n = name.trim();
    if (!n || n === room.name) return;
    // A new name often tells us the kind of room.
    const kind = room.kind === 'other' ? guessKind(n) : room.kind;
    props.onPatch({ name: n, kind });
  };

  return (
    <Box sx={{ p: 3 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="overline" color="text.secondary">Room</Typography>
        <Button size="small" onClick={props.onClose}>All rooms</Button>
      </Stack>
      <TextField
        variant="standard"
        fullWidth
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={commitName}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        InputProps={{ disableUnderline: true, sx: { fontFamily: '"Cormorant Garamond", serif', fontSize: 28, fontWeight: 600 } }}
        inputProps={{ 'data-testid': 'room-name' }}
      />
      <TextField select size="small" fullWidth label="Type of room" value={room.kind} onChange={(e) => props.onPatch({ kind: e.target.value as PlanRoom['kind'] })} sx={{ mt: 1.5 }}>
        {ROOM_KINDS.map((k) => (
          <MenuItem key={k.id} value={k.id}>
            <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: k.tint, border: '1px solid rgba(43,42,40,0.25)', mr: 1.25 }} />
            {k.label}
          </MenuItem>
        ))}
      </TextField>

      <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>Size</Typography>
      {scaled ? (
        <>
          <Stack direction="row" spacing={1.25}>
            <SizeField label="Width" inches={s.w} onCommit={(v) => props.onPatch({ w: v * plan.pxPerInch })} />
            <SizeField label="Length" inches={s.h} onCommit={(v) => props.onPatch({ h: v * plan.pxPerInch })} />
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>{areaSqft(plan, room)} sft · type a size to fit the room exactly</Typography>
        </>
      ) : (
        <>
          <SizeField label="Real width of this room" inches={0} onCommit={props.onSetScaleFromWidth} />
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>No scale yet. Type this room's width from the plan and the scale is set from it.</Typography>
        </>
      )}

      <Divider sx={{ my: 3 }} />

      <Typography variant="subtitle2" sx={{ mb: 1 }}>On the walls</Typography>
      {onWalls.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Nothing placed yet. Add a wardrobe, storage, door or window, then drag it into place.</Typography>}
      <Stack spacing={0.5} sx={{ mb: 1.25 }}>
        {onWalls.map((o) => {
          const isItem = 'kind' in o && (o.kind === 'wardrobe' || o.kind === 'storage');
          const bad = isItem && conflictsFor(plan, o as PlanItem).some((c) => c.level === 'error');
          return (
            <Box key={o.id} onClick={() => props.onSelectObj(o.id)} sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 0.75, px: 1, borderRadius: 2, cursor: 'pointer', border: '1px solid', borderColor: 'divider', '&:hover': { borderColor: 'primary.light' } }} data-testid="wall-object">
              {o.kind === 'door' ? <DoorIcon fontSize="small" /> : o.kind === 'window' ? <WindowIcon fontSize="small" /> : o.kind === 'storage' ? <StorageIcon fontSize="small" /> : <WardrobeIcon fontSize="small" />}
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{isItem ? (o as PlanItem).name : o.kind === 'door' ? 'Door' : 'Window'}</Typography>
                <Typography variant="caption" color="text.secondary">{SIDE_LABEL[o.side]} · {inchesText(o.width)} wide</Typography>
              </Box>
              {o.status === 'suggested' && <Chip size="small" label="Check" sx={{ bgcolor: 'rgba(208,138,30,0.14)', color: '#9a5f0a' }} />}
              {bad && <WarnIcon sx={{ fontSize: 18, color: 'error.main' }} />}
            </Box>
          );
        })}
      </Stack>
      <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 1 }}>
        <Button size="small" variant="outlined" startIcon={<WardrobeIcon />} disabled={!scaled} onClick={() => props.onAddItem('wardrobe')} sx={{ borderRadius: 99 }} data-testid="add-wardrobe">Add wardrobe</Button>
        <Button size="small" variant="outlined" startIcon={<DoorIcon />} disabled={!scaled} onClick={() => props.onAddOpening('door')} sx={{ borderRadius: 99 }}>Door</Button>
        <Button size="small" variant="outlined" startIcon={<WindowIcon />} disabled={!scaled} onClick={() => props.onAddOpening('window')} sx={{ borderRadius: 99 }}>Window</Button>
      </Stack>
      <Stack direction="row" spacing={1} alignItems="center">
        <TextField select size="small" value={storageType} onChange={(e) => setStorageType(e.target.value as PlanStorageType)} sx={{ flex: 1 }}>
          {STORAGE_TYPES.map((t) => <MenuItem key={t.id} value={t.id}>{t.label}</MenuItem>)}
        </TextField>
        <Button size="small" variant="outlined" startIcon={<StorageIcon />} disabled={!scaled} onClick={() => props.onAddItem('storage', storageType)} sx={{ borderRadius: 99 }}>Add storage</Button>
      </Stack>

      <Divider sx={{ my: 3 }} />

      <Typography variant="subtitle2" sx={{ mb: 1.25 }}>Designs in this room</Typography>
      {!designs.length && !adding && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{options.length ? 'Nothing designed yet.' : 'No carpentry for this type of room.'}</Typography>
      )}
      <Stack spacing={1} sx={{ mb: 2 }}>
        {designs.map(({ d, p }) => (
          <Box key={p.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.25, pr: 0.5, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: '#fcfaf6' }}>
            {p.thumbnail ? (
              <Box component="img" src={p.thumbnail} alt="" sx={{ width: 54, height: 40, objectFit: 'cover', borderRadius: 1.5, bgcolor: '#eee' }} />
            ) : (
              <Box sx={{ width: 54, height: 40, borderRadius: 1.5, overflow: 'hidden', flexShrink: 0, boxShadow: `inset 0 -3px 0 ${DESIGN_COLOR[d.kind]}` }}>
                {p.kitchen ? <KitchenThumb cfg={p.kitchen} materials={props.materials} /> : p.config?.sections?.length ? <WardrobeThumb cfg={p.config} materials={props.materials} /> : null}
              </Box>
            )}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{p.name}</Typography>
              <Typography variant="caption" color="text.secondary">{designLabel(d.kind)}{props.price ? ` · ${formatINR(props.price(p))}` : ''}</Typography>
            </Box>
            <Tooltip title="Open the design"><IconButton size="small" onClick={() => props.onOpen(p)}><OpenIcon fontSize="small" /></IconButton></Tooltip>
            <Tooltip title="Take off the plan (the design stays in projects)"><IconButton size="small" onClick={() => props.onUnlink(p.id)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
          </Box>
        ))}
      </Stack>

      {options.length > 0 && !adding && (
        <>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>Add a design</Typography>
          <Stack direction="row" flexWrap="wrap" gap={1}>
            {options.map((o) => (
              <Button key={o.kind} variant="outlined" size="small" disabled={!scaled} onClick={() => props.onStartAdding(o.kind)} sx={{ borderRadius: 99 }}>
                {o.label}
              </Button>
            ))}
          </Stack>
          {!scaled && <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 1 }}>Set the scale first.</Typography>}
        </>
      )}

      {adding && (
        <Box sx={{ p: 2, borderRadius: 3, border: '1.5px solid', borderColor: 'primary.main', bgcolor: 'rgba(176,141,87,0.06)' }}>
          <Typography sx={{ fontWeight: 700 }}>{designLabel(adding.kind)}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{options.find((o) => o.kind === adding.kind)?.hint}</Typography>
          <Typography variant="caption" color="text.secondary">Walls (click them on the plan)</Typography>
          <Stack direction="row" gap={0.75} flexWrap="wrap" sx={{ mt: 0.5, mb: 1.5 }}>
            {(['top', 'right', 'bottom', 'left'] as PlanSide[]).map((side) => {
              const on = adding.sides.includes(side);
              return (
                <Chip
                  key={side}
                  size="small"
                  label={`${SIDE_NAME[side]} ${inchesText(sideInches(plan, room, side))}`}
                  color={on ? 'primary' : 'default'}
                  variant={on ? 'filled' : 'outlined'}
                  onClick={() => {
                    const max = adding.kind === 'kitchen' ? 3 : adding.kind === 'utility' ? 2 : 1;
                    let sides = on ? adding.sides.filter((x) => x !== side) : [...adding.sides, side];
                    if (sides.length > max) sides = max === 1 ? [side] : sides.slice(sides.length - max);
                    props.onAdding({ ...adding, sides });
                  }}
                />
              );
            })}
          </Stack>
          {props.preview && ('error' in props.preview ? (
            <Alert severity="warning" sx={{ mb: 1.5, py: 0 }}>{props.preview.error}</Alert>
          ) : (
            <Typography variant="body2" sx={{ fontWeight: 600, mb: 1.5 }} data-testid="design-preview">{props.preview.text}</Typography>
          ))}
          <TextField size="small" fullWidth label="Design name" value={adding.name} onChange={(e) => props.onAdding({ ...adding, name: e.target.value })} sx={{ mb: 1.5 }} />
          <Stack direction="row" spacing={1}>
            <Button variant="contained" disabled={props.busy || !props.preview || 'error' in props.preview} onClick={() => props.onCreate(true)} sx={{ flex: 1 }}>
              Design it now
            </Button>
            <Button variant="outlined" disabled={props.busy || !props.preview || 'error' in props.preview} onClick={() => props.onCreate(false)}>
              Add
            </Button>
            <Button onClick={() => props.onAdding(null)}>Cancel</Button>
          </Stack>
        </Box>
      )}

      <Divider sx={{ my: 3 }} />
      <Button color="error" startIcon={<DeleteIcon />} onClick={props.onDelete}>Remove room from plan</Button>
    </Box>
  );
}


/** A stored drawing (served from our server) as a data: URL, to send for reading. */
async function toDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('The drawing could not be loaded.');
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('The drawing could not be loaded.'));
    r.readAsDataURL(blob);
  });
}
