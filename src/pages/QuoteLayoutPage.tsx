/**
 * LAYOUT FROM A QUOTATION AND A FLOOR PLAN.
 * Upload (or pick) a floor plan and a quotation. The app reads the rooms from the plan and the
 * items from the quotation, puts each item in its room, draws every room with sizes, and lists
 * the items that do not fit. Nothing is guessed: missing room sizes or doors are asked for.
 * Built in, no AI key needed (a scanned plan picture is read by the AI model only if one is set up).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert, Autocomplete, Box, Button, Card, Chip, CircularProgress, Grid, IconButton, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import UploadIcon from '@mui/icons-material/UploadFileOutlined';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import BackIcon from '@mui/icons-material/AutoAwesomeOutlined';
import DownloadIcon from '@mui/icons-material/DownloadRounded';
import WarnIcon from '@mui/icons-material/WarningAmberRounded';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { AgentPlan, downloadPlanPng, type PlanView } from '../components/agent/AgentPlan';
import { useAppSelector } from '../hooks/store';
import { api, getMode, planImageFromFile } from '../services/api';
import { journeyApi } from '../features/journey/api';
import type { CodeQuotation } from '../features/journey/types';
import type { FloorPlan } from '../types';
import { detectPlan, parseRoomSize } from '../features/plan/detect';
import { readPlanText, renderPdfLarge } from '../features/plan/ocr';
import { guessKind } from '../features/plan/plan';
import { buildQuoteLayout, linesFromQuote, linesFromQuotePdf, matchRooms, roomsFromPlan, withPrintedSizes, northFromLabels, type LayoutQuoteLine, type LayoutRoomInput } from '../features/agent/quoteLayout';
import { WALL_LABELS, spotLabels, type Spot, type Wall } from '../features/agent/designAgent';
import { inchesText as ft, parseFeetInches } from '../utils/format';

const KEEP = 'cubik.quoteLayout';
const WALLS: Wall[] = ['top', 'right', 'bottom', 'left'];
const th = { fontWeight: 700, whiteSpace: 'nowrap' as const, bgcolor: 'rgba(176,141,87,0.08)' };

interface Kept {
  rooms: LayoutRoomInput[];
  lines: LayoutQuoteLine[];
  mapping: Record<string, string>;
  planName: string;
  quoteName: string;
  north?: Wall | '';
}
function loadKept(): Kept {
  try {
    const k = JSON.parse(localStorage.getItem(KEEP) ?? 'null') as Kept | null;
    if (k && Array.isArray(k.rooms) && Array.isArray(k.lines)) return { rooms: k.rooms, lines: k.lines, mapping: k.mapping ?? {}, planName: k.planName ?? '', quoteName: k.quoteName ?? '', north: k.north ?? '' };
  } catch {
    /* ignore */
  }
  return { rooms: [], lines: [], mapping: {}, planName: '', quoteName: '', north: '' };
}

/** A size in feet typed as 12, 12.5 or 12' 6"; empty = unknown. Commits on leaving the box. */
function Ft({ value, onChange, label, width = 92 }: { value: number | null; onChange: (ftValue: number | null) => void; label?: string; width?: number }) {
  const show = (v: number | null) => (v ? ft(v * 12) : '');
  const [text, setText] = useState(show(value));
  useEffect(() => setText(show(value)), [value]);
  const commit = () => {
    if (!text.trim()) return onChange(null);
    const inch = parseFeetInches(text);
    if (inch && inch > 0) onChange(Math.round((inch / 12) * 1000) / 1000);
    else setText(show(value));
  };
  return <TextField size="small" label={label} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} sx={{ width }} placeholder="ft" />;
}

function Step({ n, title, children, action }: { n: number; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card sx={{ p: { xs: 2, md: 3 }, mb: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1.25} sx={{ mb: 2 }} flexWrap="wrap" useFlexGap>
        <Box sx={{ width: 30, height: 30, borderRadius: '50%', bgcolor: 'primary.main', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 14 }}>{n}</Box>
        <Typography variant="h5" sx={{ fontSize: 24, mr: 'auto' }}>{title}</Typography>
        {action}
      </Stack>
      {children}
    </Card>
  );
}

/** The uploaded plan with the rooms found on it and the quotation rooms placed in them. */
function Overview({ image, w, h, rooms, names }: { image: string; w: number; h: number; rooms: LayoutRoomInput[]; names: Record<string, string> }) {
  return (
    <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden', bgcolor: '#fff' }}>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <image href={image} x={0} y={0} width={w} height={h} />
        {rooms.map((r) =>
          r.rect ? (
            <g key={r.id}>
              <rect x={r.rect.x} y={r.rect.y} width={r.rect.w} height={r.rect.h} fill={names[r.id] ? 'rgba(46,125,50,0.16)' : 'rgba(176,141,87,0.10)'} stroke={names[r.id] ? '#2e7d32' : '#b08d57'} strokeWidth={Math.max(2, w / 500)} />
              {names[r.id] && (
                <text x={r.rect.x + r.rect.w / 2} y={r.rect.y + r.rect.h / 2} fontSize={Math.max(14, w / 70)} textAnchor="middle" fill="#1b5e20" fontWeight={700} stroke="#fff" strokeWidth={Math.max(3, w / 400)} paintOrder="stroke">
                  {names[r.id]}
                </text>
              )}
            </g>
          ) : null,
        )}
      </svg>
    </Box>
  );
}

function RoomCard({ view, fileName, children }: { view: PlanView; fileName: string; children?: ReactNode }) {
  const ref = useRef<SVGSVGElement>(null);
  const notify = useNotify();
  return (
    <Card sx={{ p: 1.5, height: '100%' }}>
      <Stack direction="row" alignItems="center" justifyContent="flex-end" sx={{ mb: 0.5 }}>
        <IconButton size="small" aria-label={`Download ${view.title}`} onClick={() => ref.current && downloadPlanPng(ref.current, fileName).catch((e) => notify((e as Error).message, 'error'))}>
          <DownloadIcon fontSize="small" />
        </IconButton>
      </Stack>
      <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
        <AgentPlan ref={ref} r={view} />
      </Box>
      {children}
    </Card>
  );
}

export default function QuoteLayoutPage() {
  const notify = useNotify();
  const navigate = useNavigate();
  const savedPlans = useAppSelector((s) => s.plans.items);
  const customers = useAppSelector((s) => s.customers.items);
  const kept = useMemo(loadKept, []);
  const [rooms, setRooms] = useState<LayoutRoomInput[]>(kept.rooms);
  const [lines, setLines] = useState<LayoutQuoteLine[]>(kept.lines);
  const [mapping, setMapping] = useState<Record<string, string>>(kept.mapping);
  const [planName, setPlanName] = useState(kept.planName);
  const [quoteName, setQuoteName] = useState(kept.quoteName);
  const [north, setNorth] = useState<Wall | ''>(kept.north ?? '');
  const [progress, setProgress] = useState('');
  const [planImg, setPlanImg] = useState<{ src: string; w: number; h: number } | null>(null);
  const [planNotes, setPlanNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState<'' | 'plan' | 'quote'>('');
  const [quotes, setQuotes] = useState<CodeQuotation[]>([]);
  const server = getMode() === 'server';

  useEffect(() => {
    try {
      localStorage.setItem(KEEP, JSON.stringify({ rooms, lines, mapping, planName, quoteName, north }));
    } catch {
      /* ignore */
    }
  }, [rooms, lines, mapping, planName, quoteName, north]);
  useEffect(() => {
    if (server) journeyApi.quotations().then(setQuotes, () => undefined);
  }, [server]);
  // Opened from a quotation ("2D layout" button): use that quotation.
  const [params] = useSearchParams();
  const fromQuote = params.get('quote');
  useEffect(() => {
    if (fromQuote && server) journeyApi.quotation(fromQuote).then((q) => applyQuote(q), (e) => notify((e as Error).message, 'error'));
  }, [fromQuote, server]); // eslint-disable-line react-hooks/exhaustive-deps

  const quoteRooms = useMemo(() => [...new Set(lines.map((l) => l.room))], [lines]);
  // Rooms not matched by hand are matched by name.
  const auto = useMemo(() => matchRooms(quoteRooms, rooms), [quoteRooms, rooms]);
  const map = useMemo(() => Object.fromEntries(quoteRooms.map((q) => [q, mapping[q] !== undefined && (mapping[q] === '' || rooms.some((r) => r.id === mapping[q])) ? mapping[q] : auto[q]])), [quoteRooms, mapping, auto, rooms]);
  const result = useMemo(() => buildQuoteLayout(lines, rooms, map, north || undefined), [lines, rooms, map, north]);
  const namesOnPlan = useMemo(() => {
    const o: Record<string, string> = {};
    for (const [q, id] of Object.entries(map)) if (id) o[id] = o[id] ? `${o[id]}, ${q}` : q;
    return o;
  }, [map]);

  /* ---------- Plan ---------- */
  const applyPlan = (plan: FloorPlan, label: string, labels: { text: string; x: number; y: number; w: number; h: number }[] = plan.extracted?.labels ?? []) => {
    const rs = withPrintedSizes(roomsFromPlan(plan), labels, parseRoomSize);
    setRooms(rs);
    setPlanName(label);
    setPlanImg(plan.image ? { src: plan.image, w: plan.imageW, h: plan.imageH } : null);
    setMapping({});
    return rs;
  };
  const uploadPlan = async (file: File) => {
    setBusy('plan');
    setPlanNotes([]);
    try {
      const img = await planImageFromFile(file);
      let labels = img.labels;
      const notes: string[] = [];
      if (!labels.length) {
        // No text inside (a scan, a photo or a PDF of lines): read the words with the built-in reader.
        setProgress('Reading the words on the plan…');
        try {
          const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
          const hiRes = isPdf ? await renderPdfLarge(file) : undefined;
          labels = await readPlanText(img.dataUrl, img.width, img.height, (p) => setProgress(`Reading the words on the plan… ${Math.round(p * 100)}%`), hiRes);
          notes.push('The plan has no text inside, so the app read its words from the drawing. Check the room names and sizes below.');
        } catch {
          notes.push('The words on this plan could not be read. Type the rooms and their sizes below.');
        }
        if (!labels.some((l) => parseRoomSize(l.text)) && server) {
          try {
            labels = [...labels, ...(await api.analyzePlan(img.dataUrl, img.width, img.height)).labels];
          } catch {
            /* no AI model set up: the built-in reader is all there is */
          }
        }
      }
      setProgress('Finding the rooms…');
      const plan: FloorPlan = { id: 'upload', customerId: '', name: file.name, image: img.dataUrl, imageW: img.width, imageH: img.height, pxPerInch: 0, rooms: [], items: [], openings: [], createdAt: '', updatedAt: '' };
      if (labels.length) {
        const res = await detectPlan(plan, labels, 'pdf');
        plan.rooms = res.rooms;
        plan.openings = res.openings;
        plan.pxPerInch = res.scale?.pxPerInch ?? 0;
      }
      const n = northFromLabels(labels);
      if (n) {
        setNorth(n);
        notes.push(`The compass on the plan shows north at the ${n === 'top' ? 'top' : n === 'bottom' ? 'bottom' : n}. Items like "Base unit – East" go on that wall.`);
      }
      const rs = applyPlan(plan, file.name, labels);
      notes.unshift(rs.length ? `Found ${rs.length} room${rs.length > 1 ? 's' : ''} on the plan. Check the names, sizes and doors below.` : 'No rooms were found on the plan.');
      setPlanNotes(notes);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy('');
      setProgress('');
    }
  };
  const setRoom = (id: string, patch: Partial<LayoutRoomInput>) => setRooms((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const addRoom = () => setRooms((rs) => [...rs, { id: `room-${Date.now().toString(36)}`, name: `Room ${rs.length + 1}`, kind: 'other', L: 0, W: 0, door: null, windows: [] }]);
  const doorSpot = (r: LayoutRoomInput): Spot | 'open' | '' => {
    if (!r.door) return '';
    if (r.door.open) return 'open';
    const len = r.door.wall === 'top' || r.door.wall === 'bottom' ? r.L : r.W;
    const mid = r.door.from + r.door.width / 2;
    return mid < len / 3 ? 'start' : mid > (2 * len) / 3 ? 'end' : 'center';
  };
  const setDoor = (r: LayoutRoomInput, wall: Wall, spot: Spot | 'open', width = r.door && !r.door.open ? r.door.width : 36) => {
    const len = wall === 'top' || wall === 'bottom' ? r.L : r.W;
    if (spot === 'open') return setRoom(r.id, { door: { wall, from: 0, width: len, open: true } });
    const from = spot === 'start' ? 6 : spot === 'end' ? Math.max(0, len - width - 6) : Math.round((len - width) / 2);
    setRoom(r.id, { door: { wall, from: Math.max(0, from), width } });
  };

  /* ---------- Quotation ---------- */
  const applyQuote = (q: CodeQuotation) => {
    setLines(linesFromQuote(q.items));
    setQuoteName(`${q.number} · ${q.customerName}`);
    setMapping({});
  };
  const uploadQuote = async (file: File) => {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      notify('Upload the quotation as a PDF. A photo of a quotation cannot be read; pick it from your quotations or type the items.', 'error');
      return;
    }
    setBusy('quote');
    try {
      const { lines: ls } = await linesFromQuotePdf(file);
      setLines(ls);
      setQuoteName(file.name);
      setMapping({});
      notify(ls.length ? `Read ${ls.length} item${ls.length > 1 ? 's' : ''} from the quotation. Check them below.` : 'No items could be read from this PDF. Type them below.', ls.length ? 'success' : 'warning');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy('');
    }
  };
  const setLine = (id: string, patch: Partial<LayoutQuoteLine>) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const planOptions = savedPlans.map((p) => ({ p, label: `${customers.find((c) => c.id === p.customerId)?.name ?? 'Customer'} · ${p.name}` }));
  const drawn = result.rooms.filter((r) => r.layout);
  const asks = result.rooms.filter((r) => r.question);

  return (
    <Box>
      <PageHeader
        title="Layout from a quotation"
        subtitle="Upload a floor plan and a quotation. The app puts each item in its room with sizes, and lists what does not fit."
        actions={
          <Button startIcon={<BackIcon />} onClick={() => navigate('/design-agent')}>
            One room
          </Button>
        }
      />

      <Grid container spacing={3}>
        <Grid item xs={12} lg={6}>
          <Step
            n={1}
            title="Floor plan"
            action={
              <Button component="label" variant="contained" startIcon={busy === 'plan' ? <CircularProgress size={16} color="inherit" /> : <UploadIcon />} disabled={!!busy}>
                Upload plan
                <input hidden type="file" accept="application/pdf,image/png,image/jpeg,image/webp" data-testid="plan-file" onChange={(e) => e.target.files?.[0] && uploadPlan(e.target.files[0])} />
              </Button>
            }
          >
            {planOptions.length > 0 && (
              <Autocomplete
                size="small"
                options={planOptions}
                getOptionLabel={(o) => o.label}
                onChange={(_, o) => {
                  if (!o) return;
                  const rs = applyPlan(o.p, o.label);
                  setPlanNotes([rs.length ? `${rs.length} room${rs.length > 1 ? 's' : ''} from the saved plan.` : 'This saved plan has no rooms marked yet.', ...(o.p.pxPerInch ? [] : ['This plan has no scale yet, so type the room sizes below.'])]);
                }}
                renderInput={(p) => <TextField {...p} label="Or pick a saved floor plan" />}
                sx={{ mb: 1.5 }}
              />
            )}
            {planName && (
              <Typography variant="body2" sx={{ mb: 1 }}>
                Using <b>{planName}</b>
              </Typography>
            )}
            {planNotes.length > 0 && (
              <Alert severity="info" sx={{ mb: 1.5 }}>
                {planNotes.map((n) => (
                  <div key={n}>{n}</div>
                ))}
              </Alert>
            )}
            {progress && (
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                <CircularProgress size={18} />
                <Typography variant="body2">{progress}</Typography>
              </Stack>
            )}
            {planImg && rooms.some((r) => r.rect) && <Overview image={planImg.src} w={planImg.w} h={planImg.h} rooms={rooms} names={namesOnPlan} />}
            <Box sx={{ overflowX: 'auto', mt: 1.5 }}>
              <Table size="small" sx={{ minWidth: 600 }} data-testid="layout-rooms">
                <TableHead>
                  <TableRow>
                    <TableCell sx={th}>Room</TableCell>
                    <TableCell sx={th}>Length x width</TableCell>
                    <TableCell sx={th}>Door</TableCell>
                    <TableCell sx={th} />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rooms.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <TextField size="small" value={r.name} onChange={(e) => setRoom(r.id, { name: e.target.value, kind: guessKind(e.target.value) })} sx={{ minWidth: 130 }} />
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          <Ft value={r.L ? r.L / 12 : null} onChange={(v) => setRoom(r.id, { L: v ? Math.round(v * 12) : 0 })} />
                          <span>x</span>
                          <Ft value={r.W ? r.W / 12 : null} onChange={(v) => setRoom(r.id, { W: v ? Math.round(v * 12) : 0 })} />
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5}>
                          <TextField select size="small" label="Wall" value={r.door?.wall ?? ''} onChange={(e) => setDoor(r, e.target.value as Wall, doorSpot(r) || 'center')} sx={{ width: 100 }}>
                            {WALLS.map((w) => (
                              <MenuItem key={w} value={w}>
                                {WALL_LABELS[w].replace(' wall', '')}
                              </MenuItem>
                            ))}
                          </TextField>
                          <TextField select size="small" label="Where" value={doorSpot(r)} disabled={!r.door} onChange={(e) => r.door && setDoor(r, r.door.wall, e.target.value as Spot | 'open')} sx={{ width: 130 }}>
                            {r.door &&
                              [
                                ...(Object.entries(spotLabels(r.door.wall)) as [Spot, string][]).map(([v, l]) => (
                                  <MenuItem key={v} value={v}>
                                    {l}
                                  </MenuItem>
                                )),
                                <MenuItem key="open" value="open">
                                  Open side (no door)
                                </MenuItem>,
                              ]}
                          </TextField>
                        </Stack>
                      </TableCell>
                      <TableCell padding="checkbox">
                        <IconButton size="small" aria-label={`Remove ${r.name}`} onClick={() => setRooms((rs) => rs.filter((x) => x.id !== r.id))}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
            <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: 1.5 }} flexWrap="wrap" useFlexGap>
              <Button size="small" startIcon={<AddIcon />} onClick={addRoom}>
                Add a room
              </Button>
              <TextField select size="small" label="North on the plan" value={north} onChange={(e) => setNorth(e.target.value as Wall | '')} sx={{ minWidth: 170 }} helperText="For items like Base unit – East wall">
                <MenuItem value="">
                  <em>Not known</em>
                </MenuItem>
                {WALLS.map((w) => (
                  <MenuItem key={w} value={w}>
                    {`${WALL_LABELS[w][0].toUpperCase()}${WALL_LABELS[w].slice(1, -5)} of the plan`}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          </Step>
        </Grid>

        <Grid item xs={12} lg={6}>
          <Step
            n={2}
            title="Quotation"
            action={
              <Button component="label" variant="contained" startIcon={busy === 'quote' ? <CircularProgress size={16} color="inherit" /> : <UploadIcon />} disabled={!!busy}>
                Upload PDF
                <input hidden type="file" accept="application/pdf" data-testid="quote-file" onChange={(e) => e.target.files?.[0] && uploadQuote(e.target.files[0])} />
              </Button>
            }
          >
            {server ? (
              <Autocomplete
                size="small"
                options={quotes}
                getOptionLabel={(q) => `${q.number} · ${q.customerName}${q.projectName ? ` · ${q.projectName}` : ''}`}
                onChange={(_, q) => q && journeyApi.quotation(q.id).then(applyQuote, (e) => notify((e as Error).message, 'error'))}
                renderInput={(p) => <TextField {...p} label="Or pick one of your quotations" />}
                sx={{ mb: 1.5 }}
              />
            ) : (
              <Alert severity="info" sx={{ mb: 1.5 }}>
                Picking a saved quotation needs the server. In this demo, upload a quotation PDF or type the items.
              </Alert>
            )}
            {quoteName && (
              <Typography variant="body2" sx={{ mb: 1 }}>
                Using <b>{quoteName}</b>
              </Typography>
            )}
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small" sx={{ minWidth: 640 }} data-testid="layout-lines">
                <TableHead>
                  <TableRow>
                    <TableCell sx={th}>Room</TableCell>
                    <TableCell sx={th}>Item</TableCell>
                    <TableCell sx={th}>L x W x H (ft)</TableCell>
                    <TableCell sx={th}>Qty</TableCell>
                    <TableCell sx={th} />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {lines.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>
                        <TextField size="small" value={l.room} onChange={(e) => setLine(l.id, { room: e.target.value })} sx={{ width: 130 }} />
                      </TableCell>
                      <TableCell>
                        <TextField size="small" value={l.name} onChange={(e) => setLine(l.id, { name: e.target.value })} sx={{ minWidth: 150 }} />
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5}>
                          <Ft width={72} value={l.length} onChange={(v) => setLine(l.id, { length: v })} />
                          <Ft width={72} value={l.width} onChange={(v) => setLine(l.id, { width: v })} />
                          <Ft width={72} value={l.height} onChange={(v) => setLine(l.id, { height: v })} />
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {l.quantity} {l.unit}
                      </TableCell>
                      <TableCell padding="checkbox">
                        <IconButton size="small" aria-label={`Remove ${l.name}`} onClick={() => setLines((ls) => ls.filter((x) => x.id !== l.id))}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
            <Button size="small" startIcon={<AddIcon />} sx={{ mt: 1 }} onClick={() => setLines((ls) => [...ls, { id: `m${Date.now().toString(36)}`, room: quoteRooms[0] ?? 'Bedroom', name: 'Wardrobe', length: null, width: null, height: null, quantity: 1, unit: 'nos' }])}>
              Add an item
            </Button>
          </Step>
        </Grid>
      </Grid>

      {quoteRooms.length > 0 && rooms.length > 0 && (
        <Step n={3} title="Which plan room is each quotation room?">
          <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5}>
            {quoteRooms.map((q) => (
              <TextField key={q} select size="small" label={q} value={map[q] ?? ''} onChange={(e) => setMapping((m) => ({ ...m, [q]: e.target.value }))} sx={{ minWidth: 190 }} data-testid="room-map">
                <MenuItem value="">
                  <em>Not on the plan</em>
                </MenuItem>
                {rooms.map((r) => (
                  <MenuItem key={r.id} value={r.id}>
                    {r.name}
                  </MenuItem>
                ))}
              </TextField>
            ))}
          </Stack>
        </Step>
      )}

      {(drawn.length > 0 || result.notFit.length > 0 || asks.length > 0) && (
        <Step n={4} title="Furniture layout">
          {result.northAssumed && (
            <Alert severity="info" sx={{ mb: 1.5 }}>
              Your quotation names walls by direction (like East or South). The layout takes north as the top of the plan. If north is on another side, set "North on the plan" in step 1.
            </Alert>
          )}
          {asks.length > 0 && (
            <Alert severity="info" sx={{ mb: 1.5 }}>
              {asks.map((a) => (
                <div key={a.room.id}>{a.question}</div>
              ))}
            </Alert>
          )}
          {result.notFit.length > 0 && (
            <Alert severity="warning" icon={<WarnIcon />} sx={{ mb: 2 }} data-testid="layout-notfit">
              <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
                {result.notFit.length === 1 ? '1 quotation item does not fit the plan' : `${result.notFit.length} quotation items do not fit the plan`}
              </Typography>
              {result.notFit.map((n, k) => (
                <Typography variant="body2" key={k}>
                  <b>
                    {n.room} · {n.label}:
                  </b>{' '}
                  {n.reason}
                </Typography>
              ))}
            </Alert>
          )}
          <Grid container spacing={2}>
            {drawn.map(({ room, quoteRooms: qrs, layout, assumedDoor }) => (
              <Grid item xs={12} md={6} xl={4} key={room.id}>
                <RoomCard
                  view={{ ...layout!, title: room.name, subtitle: `${ft(layout!.L)} x ${ft(layout!.W)} · items from ${qrs.join(', ')} · sizes in feet and inches` }}
                  fileName={`${room.name.replace(/[^\w]+/g, '-')}-layout.png`}
                >
                  {assumedDoor && (
                    <Typography variant="caption" color="info.main" sx={{ display: 'block', mt: 1 }}>
                      {assumedDoor}
                    </Typography>
                  )}
                  {layout!.warnings.length > 0 && (
                    <Box sx={{ mt: 1 }}>
                      {layout!.warnings.map((w) => (
                        <Typography variant="caption" color="warning.main" sx={{ display: 'block' }} key={w.text}>
                          {w.text}
                        </Typography>
                      ))}
                    </Box>
                  )}
                  <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.5} sx={{ mt: 1 }}>
                    {layout!.items.map((it) => (
                      <Chip key={it.key} size="small" label={`${it.label} ${ft(it.size[0])}`} />
                    ))}
                  </Stack>
                </RoomCard>
              </Grid>
            ))}
          </Grid>
          {result.notDrawn.length > 0 && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
              Not drawn (not floor units): {result.notDrawn.map((n) => `${n.room} · ${n.label}`).join(', ')}.
            </Typography>
          )}
        </Step>
      )}

      {!rooms.length && !lines.length && (
        <Card sx={{ p: 3, textAlign: 'center' }}>
          <Typography color="text.secondary">Upload a floor plan and a quotation (or pick saved ones) to see the layout.</Typography>
        </Card>
      )}
    </Box>
  );
}
