/**
 * FLOOR PLAN CANVAS: the drawing with the rooms traced over it.
 *
 *  - Select tool: click a room, drag it, or drag its corners and edges
 *    (edges snap to the walls of the rooms next to it).
 *  - Room tool: drag a rectangle over a room on the drawing.
 *  - Scale tool: click both ends of a wall whose length you know.
 *  - While a design is being added, the room's four walls can be clicked to
 *    pick the walls it uses.
 *
 * Everything is drawn in the drawing's own pixels; labels and lines keep the
 * same size on screen at any zoom.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { FloorPlan, PlanItem, PlanOpening, PlanRoom, PlanSide } from '../../types';
import { roomInches, roomKindInfo, sideInches, areaSqft, hasScale } from '../../features/plan/plan';
import { clampToWall, conflictsFor, footprint, inward, nearestWall, snapAlong, wallLine } from '../../features/plan/items';
import { inchesText } from '../../utils/format';

export type PlanTool = 'select' | 'room' | 'scale';

export interface PlanCanvasHandle {
  fit: () => void;
  zoomBy: (f: number) => void;
  zoom: () => number;
}

interface Props {
  plan: FloorPlan;
  tool: PlanTool;
  selectedId: string | null;
  showImage: boolean;
  showSizes: boolean;
  imageOpacity: number;
  /** Walls being picked for a new design. */
  wallPick: { roomId: string; sides: PlanSide[] } | null;
  /** Colours of the designs already on the plan, by project id. */
  designBands: { roomId: string; sides: PlanSide[]; depthIn: number; label: string; color: string }[];
  onSelect: (id: string | null) => void;
  onChangeRoom: (room: PlanRoom, done: boolean) => void;
  onCreateRoom: (rect: { x: number; y: number; w: number; h: number }) => void;
  onScaleLine: (a: { x: number; y: number }, b: { x: number; y: number }) => void;
  onToggleSide: (side: PlanSide) => void;
  onZoom?: (z: number) => void;
  /** Wardrobes, storage, doors and windows fixed to the walls. */
  selectedObjId?: string | null;
  onSelectObj?: (id: string | null) => void;
  onChangeItem?: (item: PlanItem, done: boolean) => void;
  onChangeOpening?: (op: PlanOpening, done: boolean) => void;
}

type Pt = { x: number; y: number };
type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
type Drag =
  | { t: 'pan'; sx: number; sy: number; cx: number; cy: number }
  | { t: 'move'; start: Pt; orig: PlanRoom; moved: boolean }
  | { t: 'resize'; h: Handle; start: Pt; orig: PlanRoom }
  | { t: 'draw'; start: Pt; cur: Pt }
  | { t: 'obj'; kind: 'item' | 'opening'; id: string; grab: number; orig: PlanItem | PlanOpening; moved: boolean; start: Pt }
  | { t: 'objEnd'; kind: 'item' | 'opening'; end: 'a' | 'b'; orig: PlanItem | PlanOpening };

const INK = '#2b2a28';
const GOLD = '#b08d57';
const SIDES: PlanSide[] = ['top', 'right', 'bottom', 'left'];

export const PlanCanvas = forwardRef<PlanCanvasHandle, Props>(function PlanCanvas(props, ref) {
  const { plan, tool, selectedId, showImage, showSizes, imageOpacity, wallPick, designBands } = props;
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState({ cx: plan.imageW / 2, cy: plan.imageH / 2, z: 0.5 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [scaleA, setScaleA] = useState<Pt | null>(null);
  const [hover, setHover] = useState<Pt | null>(null);
  const [space, setSpace] = useState(false);
  const fitted = useRef(false);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 800, h: el.clientHeight || 600 }));
    ro.observe(el);
    setSize({ w: el.clientWidth || 800, h: el.clientHeight || 600 });
    return () => ro.disconnect();
  }, []);

  // Until the user zooms or pans, the view keeps fitting the house as the window settles.
  const userMoved = useRef(false);
  const fit = useCallback(() => {
    const pad = 40;
    let x0 = 0, y0 = 0, x1 = plan.imageW, y1 = plan.imageH;
    if (plan.rooms.length) {
      x0 = Math.min(...plan.rooms.map((r) => r.x));
      y0 = Math.min(...plan.rooms.map((r) => r.y));
      x1 = Math.max(...plan.rooms.map((r) => r.x + r.w));
      y1 = Math.max(...plan.rooms.map((r) => r.y + r.h));
      const m = Math.max(x1 - x0, y1 - y0) * 0.06;
      x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m);
      x1 = Math.min(plan.imageW, x1 + m); y1 = Math.min(plan.imageH, y1 + m);
    }
    const z = Math.min((size.w - pad * 2) / (x1 - x0), (size.h - pad * 2 - 90) / (y1 - y0));
    setView({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, z: Math.max(0.05, Math.min(z, 4)) });
  }, [size, plan.imageW, plan.imageH, plan.rooms]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fit when the size is known (and while it settles), and again when a new drawing comes in.
  const imgKey = `${plan.imageW}x${plan.imageH}`;
  const lastKey = useRef(imgKey);
  useEffect(() => {
    if (size.w <= 100) return;
    if (!fitted.current || !userMoved.current) {
      fitted.current = true;
      fit();
    } else if (lastKey.current !== imgKey) {
      lastKey.current = imgKey;
      userMoved.current = false;
      fit();
    }
  }, [size, imgKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => props.onZoom?.(view.z), [view.z]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tool !== 'scale') setScaleA(null);
  }, [tool]);

  const zoomAt = useCallback(
    (f: number, at?: Pt) => {
      userMoved.current = true;
      setView((v) => {
        const z = Math.min(8, Math.max(0.05, v.z * f));
        if (!at) return { ...v, z };
        // keep the point under the cursor still
        return { cx: at.x - (at.x - v.cx) * (v.z / z), cy: at.y - (at.y - v.cy) * (v.z / z), z };
      });
    },
    [],
  );

  useImperativeHandle(ref, () => ({ fit, zoomBy: (f) => zoomAt(f), zoom: () => view.z }), [fit, zoomAt, view.z]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && (e.target as HTMLElement)?.tagName !== 'INPUT') setSpace(true);
    };
    const up = (e: KeyboardEvent) => e.code === 'Space' && setSpace(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const k = 1 / view.z; // drawing pixels per screen pixel
  const vb = { x: view.cx - size.w / 2 / view.z, y: view.cy - size.h / 2 / view.z, w: size.w / view.z, h: size.h / view.z };

  const toPlan = (e: { clientX: number; clientY: number }): Pt => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: vb.x + (e.clientX - r.left) * k, y: vb.y + (e.clientY - r.top) * k };
  };

  // Wheel zoom (needs a non-passive listener).
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      userMoved.current = true;
      const r = el.getBoundingClientRect();
      setView((v) => {
        const kk = 1 / v.z;
        const at = { x: v.cx - (r.width / 2) * kk + (e.clientX - r.left) * kk, y: v.cy - (r.height / 2) * kk + (e.clientY - r.top) * kk };
        const z = Math.min(8, Math.max(0.05, v.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
        return { cx: at.x - (at.x - v.cx) * (v.z / z), cy: at.y - (at.y - v.cy) * (v.z / z), z };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  /* ---------- snapping ---------- */
  const others = useMemo(() => plan.rooms.filter((r) => r.id !== selectedId), [plan.rooms, selectedId]);
  const snapX = (x: number) => snap(x, others.flatMap((r) => [r.x, r.x + r.w]), 7 * k);
  const snapY = (y: number) => snap(y, others.flatMap((r) => [r.y, r.y + r.h]), 7 * k);

  /* ---------- pointer ---------- */
  const onDown = (e: React.PointerEvent) => {
    if (e.button === 1 || space || (e.button === 0 && e.altKey)) {
      setDrag({ t: 'pan', sx: e.clientX, sy: e.clientY, cx: view.cx, cy: view.cy });
      (e.target as Element).setPointerCapture?.(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    const p = toPlan(e);
    if (tool === 'scale') {
      if (!scaleA) setScaleA(p);
      else {
        props.onScaleLine(scaleA, p);
        setScaleA(null);
      }
      return;
    }
    if (tool === 'room') {
      setDrag({ t: 'draw', start: p, cur: p });
      wrap.current?.setPointerCapture?.(e.pointerId);
      return;
    }
    // select tool: empty space pans
    setDrag({ t: 'pan', sx: e.clientX, sy: e.clientY, cx: view.cx, cy: view.cy });
    props.onSelect(null);
    props.onSelectObj?.(null);
  };

  const onRoomDown = (e: React.PointerEvent, room: PlanRoom) => {
    if (tool !== 'select' || e.button !== 0 || space) return;
    e.stopPropagation();
    props.onSelect(room.id);
    props.onSelectObj?.(null);
    if (wallPick) return;
    setDrag({ t: 'move', start: toPlan(e), orig: room, moved: false });
    wrap.current?.setPointerCapture?.(e.pointerId);
  };

  const onHandleDown = (e: React.PointerEvent, room: PlanRoom, h: Handle) => {
    e.stopPropagation();
    setDrag({ t: 'resize', h, start: toPlan(e), orig: room });
    wrap.current?.setPointerCapture?.(e.pointerId);
  };

  /* ---------- wall objects ---------- */
  const alongOf = (room: PlanRoom, side: PlanSide, p: Pt) => ((side === 'top' || side === 'bottom' ? p.x - room.x : p.y - room.y) / (plan.pxPerInch || 1));
  const objRoom = (o: { roomId: string }) => plan.rooms.find((r) => r.id === o.roomId);

  const onObjDown = (e: React.PointerEvent, kind: 'item' | 'opening', o: PlanItem | PlanOpening) => {
    if (tool !== 'select' || e.button !== 0 || space || wallPick) return;
    e.stopPropagation();
    props.onSelectObj?.(o.id);
    const room = objRoom(o);
    if (!room) return;
    const p = toPlan(e);
    setDrag({ t: 'obj', kind, id: o.id, grab: alongOf(room, o.side, p) - o.offset, orig: o, moved: false, start: p });
    wrap.current?.setPointerCapture?.(e.pointerId);
  };

  const onObjEndDown = (e: React.PointerEvent, kind: 'item' | 'opening', o: PlanItem | PlanOpening, end: 'a' | 'b') => {
    e.stopPropagation();
    setDrag({ t: 'objEnd', kind, end, orig: o });
    wrap.current?.setPointerCapture?.(e.pointerId);
  };

  const emitObj = (kind: 'item' | 'opening', o: PlanItem | PlanOpening, done: boolean) => {
    if (kind === 'item') props.onChangeItem?.(o as PlanItem, done);
    else props.onChangeOpening?.(o as PlanOpening, done);
  };

  const moveObj = (d: Extract<Drag, { t: 'obj' }>, p: Pt) => {
    if (!d.moved && Math.abs(p.x - d.start.x) + Math.abs(p.y - d.start.y) < 3 * k) return;
    if (!d.moved) setDrag({ ...d, moved: true });
    const o = d.orig;
    const nw = nearestWall(plan, p, o.roomId);
    if (!nw) return;
    const sameWall = nw.room.id === o.roomId && nw.side === o.side;
    let offset = nw.along - (sameWall ? d.grab : o.width / 2);
    const tolIn = (9 * k) / (plan.pxPerInch || 1);
    const moved = { ...o, roomId: nw.room.id, side: nw.side, offset } as PlanItem;
    offset = snapAlong(plan, moved, offset, tolIn);
    emitObj(d.kind, clampToWall(plan, nw.room, { ...moved, offset }), false);
  };

  const resizeObj = (d: Extract<Drag, { t: 'objEnd' }>, p: Pt) => {
    const o = d.orig;
    const room = objRoom(o);
    if (!room) return;
    const a = alongOf(room, o.side, p);
    const tolIn = (9 * k) / (plan.pxPerInch || 1);
    const cur = { ...o } as PlanItem;
    if (d.end === 'b') {
      const end = snapAlong(plan, { ...cur, width: 0 }, a, tolIn);
      cur.width = Math.max(12, end - o.offset);
    } else {
      const start = Math.min(snapAlong(plan, { ...cur, width: 0 }, a, tolIn), o.offset + o.width - 12);
      cur.offset = Math.max(0, start);
      cur.width = o.offset + o.width - cur.offset;
    }
    emitObj(d.kind, clampToWall(plan, room, cur), false);
  };

  const onMove = (e: React.PointerEvent) => {
    const p = toPlan(e);
    setHover(p);
    if (!drag) return;
    if (drag.t === 'obj') return moveObj(drag, p);
    if (drag.t === 'objEnd') return resizeObj(drag, p);
    if (drag.t === 'pan') {
      userMoved.current = true;
      setView((v) => ({ ...v, cx: drag.cx - (e.clientX - drag.sx) / v.z, cy: drag.cy - (e.clientY - drag.sy) / v.z }));
    } else if (drag.t === 'draw') {
      setDrag({ ...drag, cur: { x: snapX(p.x), y: snapY(p.y) } });
    } else if (drag.t === 'move') {
      const o = drag.orig;
      let x = o.x + (p.x - drag.start.x);
      let y = o.y + (p.y - drag.start.y);
      const sx1 = snapX(x);
      const sx2 = snapX(x + o.w) - o.w;
      x = sx1 !== x ? sx1 : sx2;
      const sy1 = snapY(y);
      const sy2 = snapY(y + o.h) - o.h;
      y = sy1 !== y ? sy1 : sy2;
      if (Math.abs(p.x - drag.start.x) + Math.abs(p.y - drag.start.y) > 2 * k) {
        if (!drag.moved) setDrag({ ...drag, moved: true });
        props.onChangeRoom({ ...o, x, y }, false);
      }
    } else if (drag.t === 'resize') {
      const o = drag.orig;
      let { x, y } = o;
      let x2 = o.x + o.w;
      let y2 = o.y + o.h;
      if (drag.h.includes('w')) x = snapX(p.x);
      if (drag.h.includes('e')) x2 = snapX(p.x);
      if (drag.h.includes('n')) y = snapY(p.y);
      if (drag.h.includes('s')) y2 = snapY(p.y);
      const min = 10 * k;
      if (x2 - x < min) drag.h.includes('w') ? (x = x2 - min) : (x2 = x + min);
      if (y2 - y < min) drag.h.includes('n') ? (y = y2 - min) : (y2 = y + min);
      props.onChangeRoom({ ...o, x, y, w: x2 - x, h: y2 - y }, false);
    }
  };

  const onUp = () => {
    if (!drag) return;
    if (drag.t === 'obj' || drag.t === 'objEnd') {
      const list: (PlanItem | PlanOpening)[] = drag.kind === 'item' ? plan.items ?? [] : plan.openings ?? [];
      const cur = list.find((q) => q.id === drag.orig.id);
      if (cur && (drag.t === 'objEnd' || drag.moved)) emitObj(drag.kind, cur, true);
      setDrag(null);
      return;
    }
    if (drag.t === 'draw') {
      const x = Math.min(drag.start.x, drag.cur.x);
      const y = Math.min(drag.start.y, drag.cur.y);
      const w = Math.abs(drag.cur.x - drag.start.x);
      const h = Math.abs(drag.cur.y - drag.start.y);
      if (w > 12 * k && h > 12 * k) props.onCreateRoom({ x, y, w, h });
    } else if (drag.t === 'move' && drag.moved) {
      const r = plan.rooms.find((q) => q.id === drag.orig.id);
      if (r) props.onChangeRoom(r, true);
    } else if (drag.t === 'resize') {
      const r = plan.rooms.find((q) => q.id === drag.orig.id);
      if (r) props.onChangeRoom(r, true);
    }
    setDrag(null);
  };

  const cursor = drag?.t === 'pan' ? 'grabbing' : space ? 'grab' : tool === 'select' ? 'default' : 'crosshair';
  const selected = plan.rooms.find((r) => r.id === selectedId) ?? null;
  const scaled = hasScale(plan);

  /* ---------- drawing helpers (sizes in screen px × k) ---------- */
  const fs = (px: number) => px * k;

  const pill = (x: number, y: number, text: string, opts: { rotate?: boolean; strong?: boolean; key?: string } = {}) => {
    const w = text.length * 6.6 + 12;
    const h = 18;
    return (
      <g key={opts.key} transform={`translate(${x} ${y})${opts.rotate ? ' rotate(-90)' : ''}`} pointerEvents="none">
        <rect x={fs(-w / 2)} y={fs(-h / 2)} width={fs(w)} height={fs(h)} rx={fs(9)} fill={opts.strong ? INK : '#fffdf9'} stroke={opts.strong ? INK : '#d8ccb8'} strokeWidth={fs(1)} />
        <text x={0} y={fs(4)} textAnchor="middle" fontSize={fs(11)} fontWeight={600} fill={opts.strong ? '#fff' : INK} fontFamily="Inter, sans-serif">
          {text}
        </text>
      </g>
    );
  };

  const dimLine = (x1: number, y1: number, x2: number, y2: number, text: string, key: string) => {
    const vertical = x1 === x2;
    const t = fs(5);
    return (
      <g key={key} pointerEvents="none">
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={INK} strokeOpacity={0.55} strokeWidth={fs(1)} />
        {vertical ? (
          <>
            <line x1={x1 - t} y1={y1} x2={x1 + t} y2={y1} stroke={INK} strokeOpacity={0.55} strokeWidth={fs(1)} />
            <line x1={x2 - t} y1={y2} x2={x2 + t} y2={y2} stroke={INK} strokeOpacity={0.55} strokeWidth={fs(1)} />
          </>
        ) : (
          <>
            <line x1={x1} y1={y1 - t} x2={x1} y2={y1 + t} stroke={INK} strokeOpacity={0.55} strokeWidth={fs(1)} />
            <line x1={x2} y1={y2 - t} x2={x2} y2={y2 + t} stroke={INK} strokeOpacity={0.55} strokeWidth={fs(1)} />
          </>
        )}
        {pill((x1 + x2) / 2, (y1 + y2) / 2, text, { rotate: vertical })}
      </g>
    );
  };

  const roomLabel = (r: PlanRoom) => {
    const sw = r.w / k; // on-screen size
    const sh = r.h / k;
    if (sw < 46 || sh < 30) return null;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const s = roomInches(plan, r);
    const big = sw > 120 && sh > 70;
    const sizeText = scaled ? `${inchesText(s.w)} × ${inchesText(s.h)}` : '';
    return (
      <g pointerEvents="none" fontFamily="Inter, sans-serif">
        <text x={cx} y={cy - (scaled && big ? fs(6) : 0)} textAnchor="middle" fontSize={fs(big ? 13 : 11)} fontWeight={700} letterSpacing={fs(0.4)} fill={INK}>
          {r.name.toUpperCase()}
        </text>
        {scaled && big && (
          <>
            <text x={cx} y={cy + fs(12)} textAnchor="middle" fontSize={fs(12)} fill={INK} fillOpacity={0.85}>
              {sizeText}
            </text>
            <text x={cx} y={cy + fs(27)} textAnchor="middle" fontSize={fs(10.5)} fill="#7b746a">
              {areaSqft(plan, r)} sft
            </text>
          </>
        )}
      </g>
    );
  };

  const roomDims = (r: PlanRoom) => {
    if (!scaled || !showSizes) return null;
    const sw = r.w / k;
    const sh = r.h / k;
    const s = roomInches(plan, r);
    const inset = fs(14);
    const out: JSX.Element[] = [];
    if (sw > 110 && sh > 80) out.push(dimLine(r.x + fs(8), r.y + inset, r.x + r.w - fs(8), r.y + inset, inchesText(s.w), 'w'));
    if (sh > 110 && sw > 120) out.push(dimLine(r.x + inset, r.y + fs(8), r.x + inset, r.y + r.h - fs(8), inchesText(s.h), 'h'));
    return <g>{out}</g>;
  };

  const sideLine = (r: PlanRoom, s: PlanSide) => {
    switch (s) {
      case 'top':
        return { x1: r.x, y1: r.y, x2: r.x + r.w, y2: r.y };
      case 'bottom':
        return { x1: r.x, y1: r.y + r.h, x2: r.x + r.w, y2: r.y + r.h };
      case 'left':
        return { x1: r.x, y1: r.y, x2: r.x, y2: r.y + r.h };
      default:
        return { x1: r.x + r.w, y1: r.y, x2: r.x + r.w, y2: r.y + r.h };
    }
  };

  /** A band along the inside of a wall, as deep as the cabinets. */
  const band = (r: PlanRoom, s: PlanSide, depthPx: number) => {
    const d = Math.min(depthPx, (s === 'top' || s === 'bottom' ? r.h : r.w) * 0.45);
    switch (s) {
      case 'top':
        return { x: r.x, y: r.y, w: r.w, h: d };
      case 'bottom':
        return { x: r.x, y: r.y + r.h - d, w: r.w, h: d };
      case 'left':
        return { x: r.x, y: r.y, w: d, h: r.h };
      default:
        return { x: r.x + r.w - d, y: r.y, w: d, h: r.h };
    }
  };

  /** Round handles at both ends of a selected object, to change its width. */
  const endHandles = (kind: 'item' | 'opening', o: PlanItem | PlanOpening, A: Pt, B: Pt) => {
    const horiz = o.side === 'top' || o.side === 'bottom';
    return (
      <g>
        {([['a', A], ['b', B]] as const).map(([end, P]) => (
          <circle key={end} data-end={end} cx={P.x} cy={P.y} r={fs(7)} fill="#fff" stroke={GOLD} strokeWidth={fs(2)} style={{ cursor: horiz ? 'ew-resize' : 'ns-resize' }} onPointerDown={(e) => onObjEndDown(e, kind, o, end)} />
        ))}
      </g>
    );
  };

  const draft = drag?.t === 'draw' ? drag : null;
  const draftRect = draft && {
    x: Math.min(draft.start.x, draft.cur.x),
    y: Math.min(draft.start.y, draft.cur.y),
    w: Math.abs(draft.cur.x - draft.start.x),
    h: Math.abs(draft.cur.y - draft.start.y),
  };

  return (
    <div
      ref={wrap}
      style={{ position: 'absolute', inset: 0, cursor, touchAction: 'none', overflow: 'hidden' }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerLeave={() => setHover(null)}
      data-testid="plan-canvas"
    >
      <svg width={size.w} height={size.h} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} style={{ display: 'block', userSelect: 'none' }}>
        <defs>
          <pattern id="pl-grid" width={24} height={24} patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#e9e2d6" strokeWidth={1} />
          </pattern>
          <pattern id="pl-hatch" width={fs(7)} height={fs(7)} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={fs(7)} stroke="#fff" strokeOpacity={0.55} strokeWidth={fs(2)} />
          </pattern>
          <filter id="pl-shadow" x="-5%" y="-5%" width="110%" height="110%">
            <feDropShadow dx={0} dy={fs(6)} stdDeviation={fs(14)} floodColor="#3b2f1e" floodOpacity={0.12} />
          </filter>
        </defs>

        {/* Sheet */}
        <rect x={0} y={0} width={plan.imageW} height={plan.imageH} fill="#ffffff" filter="url(#pl-shadow)" />
        {(!plan.image || !showImage) && <rect x={0} y={0} width={plan.imageW} height={plan.imageH} fill="url(#pl-grid)" />}
        {plan.image && showImage && <image href={plan.image} x={0} y={0} width={plan.imageW} height={plan.imageH} opacity={imageOpacity} preserveAspectRatio="none" />}

        {/* Rooms */}
        {plan.rooms.map((r) => {
          const tint = roomKindInfo(r.kind).tint;
          const isSel = r.id === selectedId;
          return (
            <g key={r.id} data-room={r.name}>
              <rect
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                fill={tint}
                fillOpacity={showImage && plan.image ? 0.62 : 0.92}
                stroke={isSel ? GOLD : INK}
                strokeWidth={fs(isSel ? 3 : 2)}
                style={{ cursor: tool === 'select' ? (wallPick ? 'default' : 'move') : undefined }}
                onPointerDown={(e) => onRoomDown(e, r)}
              />
            </g>
          );
        })}

        {/* Cabinets already designed */}
        {scaled &&
          designBands.map((b, i) => {
            const r = plan.rooms.find((q) => q.id === b.roomId);
            if (!r) return null;
            return (
              <g key={`b${i}`} pointerEvents="none">
                {b.sides.map((s) => {
                  const bb = band(r, s, b.depthIn * plan.pxPerInch);
                  return (
                    <g key={s}>
                      <rect x={bb.x} y={bb.y} width={bb.w} height={bb.h} fill={b.color} fillOpacity={0.85} stroke={INK} strokeOpacity={0.6} strokeWidth={fs(1)} />
                      <rect x={bb.x} y={bb.y} width={bb.w} height={bb.h} fill="url(#pl-hatch)" />
                    </g>
                  );
                })}
              </g>
            );
          })}


        {/* Doors and windows */}
        {scaled &&
          (plan.openings ?? []).map((op) => {
            const r = objRoom(op);
            if (!r) return null;
            const isSel = op.id === props.selectedObjId;
            const l = wallLine(r, op.side);
            const horiz = op.side === 'top' || op.side === 'bottom';
            const u: [number, number] = horiz ? [1, 0] : [0, 1];
            const n = inward(op.side);
            const ppi = plan.pxPerInch;
            const A = { x: l.x1 + u[0] * op.offset * ppi, y: l.y1 + u[1] * op.offset * ppi };
            const B = { x: A.x + u[0] * op.width * ppi, y: A.y + u[1] * op.width * ppi };
            const t = fs(9);
            const gap = horiz
              ? { x: A.x, y: A.y - t / 2, w: B.x - A.x, h: t }
              : { x: A.x - t / 2, y: A.y, w: t, h: B.y - A.y };
            const col = isSel ? GOLD : op.status === 'suggested' ? '#d08a1e' : INK;
            let swing: JSX.Element | null = null;
            if (op.kind === 'door') {
              const nn = (op.swing ?? 'in') === 'out' ? [-n[0], -n[1]] : n;
              const H = op.hinge === 'end' ? B : A;
              const O = op.hinge === 'end' ? A : B;
              const w = op.width * ppi;
              const P1 = { x: H.x + nn[0] * w, y: H.y + nn[1] * w };
              const dx = (O.x - H.x) / w, dy = (O.y - H.y) / w;
              const sweep = nn[0] * dy - nn[1] * dx > 0 ? 1 : 0;
              swing = (
                <>
                  <line x1={H.x} y1={H.y} x2={P1.x} y2={P1.y} stroke={col} strokeWidth={fs(2)} />
                  <path d={`M ${P1.x} ${P1.y} A ${w} ${w} 0 0 ${sweep} ${O.x} ${O.y}`} fill="none" stroke={col} strokeWidth={fs(1.2)} strokeDasharray={`${fs(4)} ${fs(3)}`} />
                </>
              );
            }
            return (
              <g key={op.id} data-opening={op.kind} style={{ cursor: tool === 'select' ? 'grab' : undefined }} onPointerDown={(e) => onObjDown(e, 'opening', op)}>
                <rect x={gap.x} y={gap.y} width={gap.w} height={gap.h} fill="#fff" stroke={col} strokeWidth={fs(1.2)} />
                {op.kind === 'window' &&
                  [-0.25, 0, 0.25].map((f) => (horiz ? <line key={f} x1={A.x} x2={B.x} y1={A.y + f * t} y2={A.y + f * t} stroke={col} strokeWidth={fs(1)} /> : <line key={f} y1={A.y} y2={B.y} x1={A.x + f * t} x2={A.x + f * t} stroke={col} strokeWidth={fs(1)} />))}
                {swing}
                {isSel && tool === 'select' && endHandles('opening', op, A, B)}
              </g>
            );
          })}

        {/* Wardrobes and storage on the walls */}
        {scaled &&
          (plan.items ?? []).map((it) => {
            const r = objRoom(it);
            if (!r) return null;
            const f = footprint(plan, r, it);
            const isSel = it.id === props.selectedObjId;
            const bad = conflictsFor(plan, it).some((c) => c.level === 'error');
            const suggested = it.status === 'suggested';
            const fill = it.kind === 'storage' ? '#9fb7aa' : '#d4b48c';
            const stroke = isSel ? GOLD : bad ? '#c0392b' : suggested ? '#d08a1e' : INK;
            const horiz = it.side === 'top' || it.side === 'bottom';
            const n = inward(it.side);
            // front edge (the side facing into the room)
            const front = horiz
              ? { x1: f.x, x2: f.x + f.w, y1: it.side === 'top' ? f.y + f.h : f.y, y2: it.side === 'top' ? f.y + f.h : f.y }
              : { y1: f.y, y2: f.y + f.h, x1: it.side === 'left' ? f.x + f.w : f.x, x2: it.side === 'left' ? f.x + f.w : f.x };
            const back = horiz
              ? { x1: f.x, x2: f.x + f.w, y1: it.side === 'top' ? f.y : f.y + f.h, y2: it.side === 'top' ? f.y : f.y + f.h }
              : { y1: f.y, y2: f.y + f.h, x1: it.side === 'left' ? f.x : f.x + f.w, x2: it.side === 'left' ? f.x : f.x + f.w };
            const len = it.width;
            const marks: JSX.Element[] = [];
            if (it.kind === 'storage') {
              marks.push(<line key="x1" x1={f.x} y1={f.y} x2={f.x + f.w} y2={f.y + f.h} stroke={INK} strokeOpacity={0.5} strokeWidth={fs(1)} />);
              marks.push(<line key="x2" x1={f.x + f.w} y1={f.y} x2={f.x} y2={f.y + f.h} stroke={INK} strokeOpacity={0.5} strokeWidth={fs(1)} />);
            } else if (it.type === 'hinged') {
              const doors = Math.max(1, Math.round(len / 18));
              for (let i = 1; i < doors; i++) {
                const t = i / doors;
                const x = front.x1 + (front.x2 - front.x1) * t;
                const y = front.y1 + (front.y2 - front.y1) * t;
                const bx = back.x1 + (back.x2 - back.x1) * t;
                const by = back.y1 + (back.y2 - back.y1) * t;
                marks.push(<line key={`d${i}`} x1={x} y1={y} x2={bx} y2={by} stroke={INK} strokeOpacity={i % 2 ? 0.25 : 0.55} strokeWidth={fs(1)} />);
              }
              marks.push(<line key="fr" {...front} stroke={INK} strokeWidth={fs(2.2)} />);
            } else if (it.type === 'sliding') {
              const o1 = fs(4), o2 = fs(8);
              const mk = (o: number, a: number, b: number, key: string) => (
                <line key={key} x1={front.x1 + (front.x2 - front.x1) * a - n[0] * o} y1={front.y1 + (front.y2 - front.y1) * a - n[1] * o} x2={front.x1 + (front.x2 - front.x1) * b - n[0] * o} y2={front.y1 + (front.y2 - front.y1) * b - n[1] * o} stroke={INK} strokeWidth={fs(2)} />
              );
              marks.push(mk(o1, 0, 0.55, 's1'), mk(o2, 0.45, 1, 's2'));
            } else if (it.type === 'walk-in') {
              marks.push(<rect key="h" x={f.x} y={f.y} width={f.w} height={f.h} fill="url(#pl-hatch)" />);
            }
            const sw = f.w / k, sh = f.h / k;
            const showName = Math.max(sw, sh) > 70 && Math.min(sw, sh) > 14;
            const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
            const fr = { x: (front.x1 + front.x2) / 2, y: (front.y1 + front.y2) / 2 };
            const A = { x: back.x1, y: back.y1 };
            const B = { x: back.x2, y: back.y2 };
            return (
              <g key={it.id} data-item={it.name} style={{ cursor: tool === 'select' ? 'grab' : undefined }} onPointerDown={(e) => onObjDown(e, 'item', it)}>
                <rect x={f.x} y={f.y} width={f.w} height={f.h} fill={fill} fillOpacity={it.type === 'open' ? 0.45 : 0.9} stroke={stroke} strokeWidth={fs(isSel ? 2.6 : 1.6)} strokeDasharray={suggested || it.type === 'open' ? `${fs(6)} ${fs(4)}` : undefined} />
                {marks}
                {showName && (
                  <text x={cx} y={cy + fs(4)} textAnchor="middle" fontSize={fs(10)} fontWeight={700} fill={INK} fontFamily="Inter, sans-serif" transform={horiz ? undefined : `rotate(-90 ${cx} ${cy})`} pointerEvents="none">
                    {it.kind === 'storage' ? 'STORAGE' : it.type === 'walk-in' ? 'WALK-IN' : 'WARDROBE'}
                  </text>
                )}
                {suggested && (
                  <g transform={`translate(${f.x + f.w} ${f.y})`} pointerEvents="none">
                    <circle r={fs(9)} fill="#d08a1e" stroke="#fff" strokeWidth={fs(1.5)} />
                    <text y={fs(4)} textAnchor="middle" fontSize={fs(12)} fontWeight={800} fill="#fff" fontFamily="Inter, sans-serif">?</text>
                  </g>
                )}
                {(isSel || showSizes) && sw + sh > 40 && pill(fr.x + n[0] * fs(14), fr.y + n[1] * fs(14), `${inchesText(it.width)} × ${inchesText(it.depth)}`, { rotate: !horiz, strong: isSel })}
                {isSel && tool === 'select' && endHandles('item', it, A, B)}
              </g>
            );
          })}
        {plan.rooms.map((r) => (
          <g key={`l${r.id}`}>
            {roomDims(r)}
            {roomLabel(r)}
          </g>
        ))}

        {/* Walls to pick for a design */}
        {wallPick &&
          (() => {
            const r = plan.rooms.find((q) => q.id === wallPick.roomId);
            if (!r) return null;
            return (
              <g>
                {SIDES.map((s) => {
                  const l = sideLine(r, s);
                  const on = wallPick.sides.includes(s);
                  const mid = { x: (l.x1 + l.x2) / 2, y: (l.y1 + l.y2) / 2 };
                  const off = fs(22);
                  const lp = s === 'top' ? { x: mid.x, y: mid.y - off } : s === 'bottom' ? { x: mid.x, y: mid.y + off } : s === 'left' ? { x: mid.x - off, y: mid.y } : { x: mid.x + off, y: mid.y };
                  return (
                    <g key={s} style={{ cursor: 'pointer' }} onPointerDown={(e) => { e.stopPropagation(); props.onToggleSide(s); }} data-side={s}>
                      <line {...l} stroke="transparent" strokeWidth={fs(22)} />
                      <line {...l} stroke={on ? GOLD : '#9a8f80'} strokeWidth={fs(on ? 8 : 4)} strokeLinecap="round" strokeDasharray={on ? undefined : `${fs(8)} ${fs(6)}`} />
                      {scaled && pill(lp.x, lp.y, inchesText(sideInches(plan, r, s)), { rotate: s === 'left' || s === 'right', strong: on })}
                    </g>
                  );
                })}
              </g>
            );
          })()}

        {/* Resize handles */}
        {selected && tool === 'select' && !wallPick && !props.selectedObjId && (
          <g>
            {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as Handle[]).map((h) => {
              const x = h.includes('w') ? selected.x : h.includes('e') ? selected.x + selected.w : selected.x + selected.w / 2;
              const y = h.includes('n') ? selected.y : h.includes('s') ? selected.y + selected.h : selected.y + selected.h / 2;
              const c = h.length === 2 ? `${h}-resize` : h === 'n' || h === 's' ? 'ns-resize' : 'ew-resize';
              return (
                <rect
                  key={h}
                  x={x - fs(5)}
                  y={y - fs(5)}
                  width={fs(10)}
                  height={fs(10)}
                  rx={fs(2)}
                  fill="#fff"
                  stroke={GOLD}
                  strokeWidth={fs(1.5)}
                  style={{ cursor: c }}
                  onPointerDown={(e) => onHandleDown(e, selected, h)}
                />
              );
            })}
          </g>
        )}

        {/* Room being drawn */}
        {draftRect && (
          <g pointerEvents="none">
            <rect x={draftRect.x} y={draftRect.y} width={draftRect.w} height={draftRect.h} fill={GOLD} fillOpacity={0.14} stroke={GOLD} strokeWidth={fs(2)} strokeDasharray={`${fs(6)} ${fs(4)}`} />
            {scaled && pill(draftRect.x + draftRect.w / 2, draftRect.y + draftRect.h / 2, `${inchesText(draftRect.w / plan.pxPerInch)} × ${inchesText(draftRect.h / plan.pxPerInch)}`, { strong: true })}
          </g>
        )}

        {/* Scale line */}
        {plan.calibration && tool === 'scale' && !scaleA && (
          <g pointerEvents="none" opacity={0.5}>
            <line x1={plan.calibration.ax} y1={plan.calibration.ay} x2={plan.calibration.bx} y2={plan.calibration.by} stroke={GOLD} strokeWidth={fs(3)} />
          </g>
        )}
        {scaleA && (
          <g pointerEvents="none">
            {hover && <line x1={scaleA.x} y1={scaleA.y} x2={hover.x} y2={hover.y} stroke={GOLD} strokeWidth={fs(2.5)} strokeDasharray={`${fs(6)} ${fs(4)}`} />}
            <circle cx={scaleA.x} cy={scaleA.y} r={fs(5)} fill={GOLD} stroke="#fff" strokeWidth={fs(1.5)} />
          </g>
        )}
      </svg>
    </div>
  );
});

function snap(v: number, targets: number[], tol: number): number {
  let best = v;
  let bestD = tol;
  for (const t of targets) {
    const d = Math.abs(t - v);
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}
