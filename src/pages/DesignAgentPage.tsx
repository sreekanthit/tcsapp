/**
 * DESIGN AGENT. Enter the client, the room (type, size in feet, door, windows), the style,
 * colours, budget and special needs. The agent asks for anything missing, then gives:
 *  1. a 2D top view to scale with sizes, and warnings when a unit does not fit,
 *  2. the unit list (size, material, finish), with sizes you can change,
 *  3. the materials list, ready to send to a new quotation (rates left blank),
 *  4. a 3D render prompt for an image tool, and
 *  5. a short client summary in English and Tenglish (no price).
 * It runs in the browser (built-in rules): no AI key, nothing is charged.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Autocomplete, Box, Button, Card, Checkbox, Tab, Tabs, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, Grid, IconButton, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import AgentIcon from '@mui/icons-material/AutoAwesomeOutlined';
import SaveIcon from '@mui/icons-material/SaveOutlined';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import CopyIcon from '@mui/icons-material/ContentCopyRounded';
import DownloadIcon from '@mui/icons-material/DownloadRounded';
import EditIcon from '@mui/icons-material/EditOutlined';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import QuestionIcon from '@mui/icons-material/HelpOutlineRounded';
import WarnIcon from '@mui/icons-material/WarningAmberRounded';
import UndoIcon from '@mui/icons-material/UndoRounded';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { AgentPlan, downloadPlanPng, viewOfResult } from '../components/agent/AgentPlan';
import {
  BUDGET_INFO, NEED_LABELS, ROOM_LABELS, STYLE_INFO, WALL_LABELS, positionText, runDesignAgent, sizeText, spotLabels,
  type AgentInput, type AgentQuestion, type AgentResult, type AgentRoom, type AgentStyle, type AgentWindow, type Budget, type Need, type PlacedItem, type Spot, type Wall,
} from '../features/agent/designAgent';
import { agentApi, putQuoteHandoff, type SavedAgentDesign } from '../features/agent/agentApi';
import { getMode } from '../services/api';
import { inchesText as ft, parseFeetInches } from '../utils/format';

const LAST = 'cubik.agent.last';
const WALLS: Wall[] = ['top', 'right', 'bottom', 'left'];
const bedroom = (r?: AgentRoom) => r === 'master-bedroom' || r === 'bedroom' || r === 'kids-bedroom';

function loadLast(): AgentInput {
  try {
    return JSON.parse(localStorage.getItem(LAST) ?? '{}') as AgentInput;
  } catch {
    return {};
  }
}

/* ---------- Small inputs ---------- */

/** A size in feet, typed as 10, 10.5 or 10' 6". Commits when you leave the box. */
function FeetInput({ label, value, onChange, optional, helper }: { label: string; value?: number; onChange: (v: number | undefined) => void; optional?: boolean; helper?: string }) {
  const show = (v?: number) => (v ? ft(v * 12) : '');
  const [text, setText] = useState(show(value));
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setText(show(value));
    setBad(false);
  }, [value]);
  const commit = () => {
    if (!text.trim()) {
      setBad(false);
      onChange(undefined);
      return;
    }
    const inches = parseFeetInches(text);
    if (inches === null || inches <= 0) return setBad(true);
    setBad(false);
    onChange(Math.round((inches / 12) * 1000) / 1000);
  };
  return (
    <TextField
      size="small"
      fullWidth
      label={label}
      value={text}
      placeholder={optional ? 'If known' : "e.g. 10 or 10' 6\""}
      error={bad}
      helperText={bad ? 'Type feet, like 10 or 10\' 6"' : helper}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  );
}

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Box sx={{ mb: 3 }}>
      <Stack direction="row" alignItems="center" sx={{ mb: 1.25 }}>
        <Typography sx={{ fontWeight: 700, fontSize: 16, mr: 'auto' }}>
          {title}
        </Typography>
        {action}
      </Stack>
      {children}
    </Box>
  );
}

function CopyButton({ text, label, main, quiet }: { text: string; label: string; main?: boolean; quiet?: boolean }) {
  const notify = useNotify();
  return (
    <Button
      size={main ? 'medium' : 'small'}
      variant={main ? 'contained' : quiet ? 'text' : 'outlined'}
      startIcon={<CopyIcon fontSize="small" />}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(
          () => notify(`${label} copied`, 'success'),
          () => notify('Could not copy. Select the text and copy it.', 'error'),
        );
      }}
    >
      {label}
    </Button>
  );
}

/* ---------- The form ---------- */

function AgentForm({ input, set }: { input: AgentInput; set: (patch: Partial<AgentInput>) => void }) {
  const room = input.room;
  const wallLen = (w: Wall) => (w === 'top' || w === 'bottom' ? input.length : input.width);
  const wallItem = (w: Wall) => (
    <MenuItem key={w} value={w}>
      {`${WALL_LABELS[w][0].toUpperCase()}${WALL_LABELS[w].slice(1)}${wallLen(w) ? ` (${ft((wallLen(w) ?? 0) * 12)})` : ''}`}
    </MenuItem>
  );
  const windows = input.windows ?? [];
  const setWindow = (k: number, patch: Partial<AgentWindow>) => set({ windows: windows.map((w, j) => (j === k ? { ...w, ...patch } : w)) });
  const toggleNeed = (n: Need) => {
    const cur = input.needs ?? [];
    set({ needs: cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n] });
  };
  return (
    <Box>
      <Section title="Client">
        <Stack spacing={1.25}>
          <TextField size="small" fullWidth label="Client name" value={input.clientName ?? ''} onChange={(e) => set({ clientName: e.target.value })} />
          <TextField size="small" fullWidth label="Project name" placeholder="e.g. Kondapur flat, kitchen" value={input.projectName ?? ''} onChange={(e) => set({ projectName: e.target.value })} />
        </Stack>
      </Section>
      <Section title="Room">
        <Stack spacing={1.25}>
          <TextField select size="small" fullWidth label="Room type" value={room ?? ''} onChange={(e) => set({ room: e.target.value as AgentRoom })}>
            {(Object.keys(ROOM_LABELS) as AgentRoom[]).map((r) => (
              <MenuItem key={r} value={r}>
                {ROOM_LABELS[r]}
              </MenuItem>
            ))}
          </TextField>
          <Stack direction="row" spacing={1}>
            <FeetInput label="Length (top wall)" value={input.length} onChange={(v) => set({ length: v })} />
            <FeetInput label="Width (left wall)" value={input.width} onChange={(v) => set({ width: v })} />
          </Stack>
          <FeetInput label="Ceiling height" optional value={input.ceiling} onChange={(v) => set({ ceiling: v })} helper="Leave empty if not measured yet" />
        </Stack>
      </Section>
      <Section title="Door and windows">
        <Stack spacing={1.25}>
          <Stack direction="row" spacing={1}>
            <TextField select size="small" fullWidth label="Door wall" value={input.doorWall ?? ''} onChange={(e) => set({ doorWall: e.target.value as Wall })}>
              {WALLS.map(wallItem)}
            </TextField>
            <TextField select size="small" fullWidth label="Door position" value={input.doorPos ?? ''} disabled={!input.doorWall} onChange={(e) => set({ doorPos: e.target.value as Spot })}>
              {input.doorWall &&
                (Object.entries(spotLabels(input.doorWall)) as [Spot, string][]).map(([v, l]) => (
                  <MenuItem key={v} value={v}>
                    {l}
                  </MenuItem>
                ))}
            </TextField>
          </Stack>
          <Box sx={{ width: { xs: '50%' }, pr: 0.5 }}>
            <FeetInput label="Door width" value={input.doorWidth} onChange={(v) => set({ doorWidth: v })} />
          </Box>
          {windows.map((w, k) => (
            <Box key={k} sx={{ p: 1, border: '1px dashed', borderColor: 'divider', borderRadius: 2 }}>
              <Stack direction="row" spacing={1}>
                <TextField select size="small" fullWidth label={`Window ${k + 1} wall`} value={w.wall} onChange={(e) => setWindow(k, { wall: e.target.value as Wall })}>
                  {WALLS.map(wallItem)}
                </TextField>
                <TextField select size="small" fullWidth label="Position" value={w.pos} onChange={(e) => setWindow(k, { pos: e.target.value as Spot })}>
                  {(Object.entries(spotLabels(w.wall)) as [Spot, string][]).map(([v, l]) => (
                    <MenuItem key={v} value={v}>
                      {l}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
                <FeetInput label="Window width" value={w.width} onChange={(v) => setWindow(k, { width: v })} />
                <IconButton size="small" aria-label={`Remove window ${k + 1}`} onClick={() => set({ windows: windows.filter((_, j) => j !== k) })}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Stack>
            </Box>
          ))}
          <Stack direction="row" spacing={1} alignItems="center">
            <Button size="small" startIcon={<AddIcon />} onClick={() => set({ windows: [...windows, { wall: windows.length ? 'right' : 'top', pos: 'center' }] })}>
              Add a window
            </Button>
            <FormControlLabel control={<Checkbox size="small" checked={input.windows !== undefined && windows.length === 0} onChange={(e) => set({ windows: e.target.checked ? [] : undefined })} />} label={<Typography variant="body2">No window</Typography>} />
          </Stack>
        </Stack>
      </Section>
      <Section title="Look and budget">
        <Stack spacing={1.25}>
          <TextField select size="small" fullWidth label="Style" value={input.style ?? ''} onChange={(e) => set({ style: e.target.value as AgentStyle })}>
            {(Object.keys(STYLE_INFO) as AgentStyle[]).map((s) => (
              <MenuItem key={s} value={s}>
                {STYLE_INFO[s].label}
              </MenuItem>
            ))}
          </TextField>
          <TextField size="small" fullWidth label="Colours the client likes" placeholder="e.g. Sage green + white" value={input.colours ?? ''} onChange={(e) => set({ colours: e.target.value })} />
          <Box>
            <Typography variant="caption" color="text.secondary">
              Budget
            </Typography>
            <ToggleButtonGroup exclusive fullWidth size="small" value={input.budget ?? null} onChange={(_, v: Budget | null) => v && set({ budget: v })}>
              {(Object.keys(BUDGET_INFO) as Budget[]).map((b) => (
                <ToggleButton key={b} value={b} sx={{ textTransform: 'none' }}>
                  {BUDGET_INFO[b].label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Box>
        </Stack>
      </Section>
      <Section title="Special needs">
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75} sx={{ mb: 1 }}>
          <Chip label="Nothing special" color={input.needs && !input.needs.length ? 'primary' : 'default'} variant={input.needs && !input.needs.length ? 'filled' : 'outlined'} onClick={() => set({ needs: [] })} />
          {(Object.keys(NEED_LABELS) as Need[]).map((n) => {
            const on = !!input.needs?.includes(n);
            return <Chip key={n} label={NEED_LABELS[n]} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} onClick={() => toggleNeed(n)} />;
          })}
        </Stack>
        <TextField size="small" fullWidth multiline minRows={1} label="Anything else (optional)" placeholder="e.g. mixer grinder space, glass shutters" value={input.needsNote ?? ''} onChange={(e) => set({ needsNote: e.target.value })} />
        {input.needs?.includes('vastu') && (
          <TextField select size="small" fullWidth sx={{ mt: 1.25 }} label="Which wall faces north?" value={input.northWall ?? ''} onChange={(e) => set({ northWall: e.target.value as Wall })}>
            {WALLS.map(wallItem)}
          </TextField>
        )}
      </Section>
      {room && (
        <Section title={`${ROOM_LABELS[room]} details`}>
          <Stack spacing={1.25}>
            {bedroom(room) && (
              <Stack direction="row" spacing={1}>
                <TextField select size="small" fullWidth label="Bed" value={input.bed ?? ''} onChange={(e) => set({ bed: e.target.value as AgentInput['bed'] })}>
                  {['single', 'double', 'queen', 'king', 'bunk'].map((b) => (
                    <MenuItem key={b} value={b}>
                      {b[0].toUpperCase() + b.slice(1)}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField select size="small" fullWidth label="Wardrobe" value={input.wardrobe === undefined ? '' : input.wardrobe ? 'yes' : 'no'} onChange={(e) => set({ wardrobe: e.target.value === 'yes' })}>
                  <MenuItem value="yes">Yes</MenuItem>
                  <MenuItem value="no">No</MenuItem>
                </TextField>
              </Stack>
            )}
            {room === 'living' && (
              <TextField select size="small" fullWidth label="Seating" value={input.seating ?? ''} onChange={(e) => set({ seating: e.target.value as AgentInput['seating'] })}>
                <MenuItem value="3">3 seater</MenuItem>
                <MenuItem value="3+2">3 + 2</MenuItem>
                <MenuItem value="3+1+1">3 + 1 + 1</MenuItem>
                <MenuItem value="L">L-shape</MenuItem>
              </TextField>
            )}
            {(room === 'living' || room === 'tv-unit') && (
              <TextField select size="small" fullWidth label="TV wall" value={input.tvWall ?? ''} onChange={(e) => set({ tvWall: e.target.value as Wall })}>
                {WALLS.map(wallItem)}
              </TextField>
            )}
            {room === 'wardrobe' && (
              <TextField select size="small" fullWidth label="Wardrobe wall" value={input.wardrobeWall ?? ''} onChange={(e) => set({ wardrobeWall: e.target.value as Wall })}>
                {WALLS.map(wallItem)}
              </TextField>
            )}
            {room === 'dining' && (
              <TextField select size="small" fullWidth label="Seats" value={input.seats ?? ''} onChange={(e) => set({ seats: Number(e.target.value) as AgentInput['seats'] })}>
                {[4, 6, 8].map((n) => (
                  <MenuItem key={n} value={n}>
                    {n} seats
                  </MenuItem>
                ))}
              </TextField>
            )}
            {room !== 'kitchen' && room !== 'pooja' && room !== 'tv-unit' && room !== 'wardrobe' && (
              <TextField select size="small" fullWidth label="False ceiling with cove lights" value={input.falseCeiling === undefined ? '' : input.falseCeiling ? 'yes' : 'no'} onChange={(e) => set({ falseCeiling: e.target.value === 'yes' })}>
                <MenuItem value="yes">Yes</MenuItem>
                <MenuItem value="no">No</MenuItem>
              </TextField>
            )}
            {(room === 'kitchen' || room === 'pooja' || room === 'tv-unit' || room === 'wardrobe') && (
              <Typography variant="body2" color="text.secondary">
                Nothing more needed for this room.
              </Typography>
            )}
          </Stack>
        </Section>
      )}
    </Box>
  );
}

/* ---------- Questions ---------- */

function QuestionRow({ q, onAnswer }: { q: AgentQuestion; onAnswer: (key: keyof AgentInput, value: unknown) => void }) {
  const [text, setText] = useState('');
  const numeric = q.key === 'length' || q.key === 'width' || q.key === 'ceiling' || q.key === 'doorWidth';
  const send = () => {
    if (!text.trim()) return;
    if (numeric) {
      const inches = parseFeetInches(text);
      if (inches && inches > 0) onAnswer(q.key, Math.round((inches / 12) * 1000) / 1000);
    } else onAnswer(q.key, text.trim());
    setText('');
  };
  return (
    <Box sx={{ py: 1.1 }}>
      <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.75 }}>
        {q.text}
      </Typography>
      {q.options?.length ? (
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75}>
          {q.options.map((o) => (
            <Chip key={o.label} label={o.label} variant="outlined" color="primary" onClick={() => onAnswer(q.key, o.value)} />
          ))}
        </Stack>
      ) : null}
      {(!q.options?.length || q.key === 'colours') && (
        <Stack direction="row" spacing={1} sx={{ mt: q.options?.length ? 1 : 0 }}>
          <TextField size="small" fullWidth placeholder={numeric ? "Feet, e.g. 10 or 10' 6\"" : q.key === 'colours' ? 'Or type the colours' : 'Type here'} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} />
          <Button variant="contained" onClick={send} disabled={!text.trim()}>
            OK
          </Button>
        </Stack>
      )}
    </Box>
  );
}

/* ---------- Unit size editor ---------- */

function SizeDialog({ item, onClose, onSave, onReset }: { item: PlacedItem | null; onClose: () => void; onSave: (size: [number, number, number]) => void; onReset: () => void }) {
  const [vals, setVals] = useState(['', '', '']);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    if (item) setVals(item.size.map((v) => ft(v)));
    setBad(false);
  }, [item]);
  if (!item) return null;
  const save = () => {
    const parsed = vals.map((v) => parseFeetInches(v));
    if (parsed.some((v) => v === null || v <= 0)) return setBad(true);
    onSave(parsed.map((v) => Math.round((v as number) * 2) / 2) as [number, number, number]);
  };
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Change the size of {item.label.toLowerCase()}</DialogTitle>
      <DialogContent>
        <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
          {['Width (L)', 'Depth (W)', 'Height (H)'].map((l, k) => (
            <TextField key={l} size="small" label={l} value={vals[k]} error={bad} onChange={(e) => setVals((v) => v.map((x, j) => (j === k ? e.target.value : x)))} />
          ))}
        </Stack>
        <Typography variant="caption" color={bad ? 'error' : 'text.secondary'} sx={{ display: 'block', mt: 1 }}>
          {bad ? 'Type each size in feet and inches, like 7\' 6" or 2\'.' : 'The plan is drawn again with the new size. If it does not fit, you get a warning with the size that fits.'}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button startIcon={<UndoIcon />} onClick={onReset} sx={{ mr: 'auto' }}>
          Agent's size
        </Button>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save}>
          Apply
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ---------- Results ---------- */

const th = { fontWeight: 700, whiteSpace: 'nowrap' as const, bgcolor: 'rgba(176,141,87,0.08)' };

function Results({ r, onEditSize, onFix, onQuote }: { r: AgentResult; onEditSize: (it: PlacedItem) => void; onFix: (key: string, size: [number, number, number]) => void; onQuote: (what: 'units' | 'materials' | 'both') => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const notify = useNotify();
  const [sendWhat, setSendWhat] = useState<'units' | 'materials' | 'both'>('units');
  const edited = r.input.sizes ?? {};
  const fileBase = `${(r.input.clientName ?? 'client').trim().replace(/[^\w]+/g, '-')}-${r.input.room}`;
  const [tab, setTab] = useState(() => {
    const t = Number(sessionStorage.getItem('cubik.agent.tab'));
    return t >= 0 && t <= 4 ? t : 0;
  });
  const pick = (t: number) => {
    setTab(t);
    try {
      sessionStorage.setItem('cubik.agent.tab', String(t));
    } catch {
      /* ignore */
    }
  };
  return (
    <Stack spacing={2.5}>
      {r.warnings.length > 0 && (
        <Alert severity="warning" icon={<WarnIcon />}>
          <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
            Please check {r.warnings.length === 1 ? 'this' : `these ${r.warnings.length} points`}
          </Typography>
          <Stack spacing={0.75}>
            {r.warnings.map((w) => (
              <Stack key={w.text} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
                <Typography variant="body2" sx={{ flex: 1 }}>
                  {w.text}
                </Typography>
                {w.fix && (
                  <Button size="small" variant="outlined" color="warning" onClick={() => onFix(w.fix!.key, w.fix!.size)}>
                    {w.fix.label}
                  </Button>
                )}
              </Stack>
            ))}
          </Stack>
        </Alert>
      )}

      <Card sx={{ px: 1 }}>
        <Tabs value={tab} onChange={(_, v) => pick(v)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile data-testid="agent-tabs">
          {['2D Layout', 'Units', 'Materials', '3D Prompt', 'Client Summary'].map((l) => (
            <Tab key={l} label={l} sx={{ textTransform: 'none', fontWeight: 600, fontSize: 15, minHeight: 52 }} />
          ))}
        </Tabs>
      </Card>
      {tab === 0 && (
      <Card sx={{ p: { xs: 2, md: 3 } }}>
        <Stack direction="row" alignItems="center" sx={{ mb: 1 }} spacing={1}>
          <Typography variant="h5" sx={{ fontSize: 24, mr: 'auto' }}>2D layout</Typography>
          <Button variant="contained" startIcon={<DownloadIcon />} onClick={() => svgRef.current && downloadPlanPng(svgRef.current, `${fileBase}-plan.png`).catch((e) => notify((e as Error).message, 'error'))}>
            Download
          </Button>
        </Stack>
        <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }} data-testid="agent-plan">
          <AgentPlan ref={svgRef} r={viewOfResult(r)} />
        </Box>
        {r.notes.length > 0 && (
          <Box component="ul" sx={{ m: 0, mt: 1.25, pl: 2.5 }}>
            {r.notes.map((n) => (
              <Typography component="li" variant="body2" color="text.secondary" key={n} sx={{ mb: 0.25 }}>
                {n}
              </Typography>
            ))}
          </Box>
        )}
      </Card>
      )}

      {tab === 1 && (
      <Card sx={{ p: { xs: 2, md: 3 } }}>
        <Typography variant="h5" sx={{ fontSize: 24, mb: 2 }}>Unit list</Typography>
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: 720 }} data-testid="agent-units">
            <TableHead>
              <TableRow>
                <TableCell sx={th}>Unit</TableCell>
                <TableCell sx={th}>Size (L x W x H)</TableCell>
                <TableCell sx={th}>Where</TableCell>
                <TableCell sx={th}>Material</TableCell>
                <TableCell sx={th}>Finish</TableCell>
                <TableCell sx={th} />
              </TableRow>
            </TableHead>
            <TableBody>
              {r.items.map((it) => (
                <TableRow key={it.key} hover>
                  <TableCell sx={{ fontWeight: 600 }}>
                    {it.label}
                    {it.marks?.length ? <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{it.marks.map((m) => m.label).join(', ')} on this run</Typography> : null}
                    {it.note && !it.marks?.length ? <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{it.note}</Typography> : null}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {sizeText(it.size)}
                    {edited[it.key] && <Chip size="small" label="changed" sx={{ ml: 0.75, height: 18, fontSize: 11 }} />}
                  </TableCell>
                  <TableCell>{positionText(it).replace(/^against the /, '')}</TableCell>
                  <TableCell>{it.material}</TableCell>
                  <TableCell>{it.finish}</TableCell>
                  <TableCell padding="checkbox">
                    <Tooltip title="Change size">
                      <IconButton size="small" aria-label={`Change size of ${it.label}`} onClick={() => onEditSize(it)}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Card>
      )}

      {tab === 2 && (
      <Card sx={{ p: { xs: 2, md: 3 } }}>
        <Typography variant="h5" sx={{ fontSize: 24, mb: 2 }}>Materials list</Typography>
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: 520 }} data-testid="agent-materials">
            <TableHead>
              <TableRow>
                <TableCell sx={th}>Material / hardware</TableCell>
                <TableCell sx={th}>Specification</TableCell>
                <TableCell sx={th} align="right">
                  Qty
                </TableCell>
                <TableCell sx={th}>Unit</TableCell>
                <TableCell sx={th}>Rate</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {r.materials.map((m) => (
                <TableRow key={m.name}>
                  <TableCell sx={{ fontWeight: 600 }}>{m.name}</TableCell>
                  <TableCell>{m.spec}</TableCell>
                  <TableCell align="right">{m.qty}</TableCell>
                  <TableCell>{m.unit}</TableCell>
                  <TableCell sx={{ color: 'text.disabled' }}>to fill</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        <Typography variant="body2" sx={{ fontWeight: 700, mt: 2, mb: 0.5 }}>
          Quotation lines
        </Typography>
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: 520 }}>
            <TableBody>
              {r.quoteItems.map((q) => (
                <TableRow key={q.name + q.size}>
                  <TableCell sx={{ fontWeight: 600 }}>{q.name}</TableCell>
                  <TableCell>{q.size}</TableCell>
                  <TableCell align="right">{q.quantity}</TableCell>
                  <TableCell>{q.unit}</TableCell>
                  <TableCell sx={{ color: 'text.disabled' }}>rate to fill</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} sx={{ mt: 1.5 }}>
          <ToggleButtonGroup exclusive size="small" value={sendWhat} onChange={(_, v) => v && setSendWhat(v)}>
            <ToggleButton value="units" sx={{ textTransform: 'none' }}>Quotation lines</ToggleButton>
            <ToggleButton value="materials" sx={{ textTransform: 'none' }}>Materials</ToggleButton>
            <ToggleButton value="both" sx={{ textTransform: 'none' }}>Both</ToggleButton>
          </ToggleButtonGroup>
          <Button variant="contained" startIcon={<QuoteIcon />} onClick={() => onQuote(sendWhat)} data-testid="agent-quote">
            Make quotation
          </Button>
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
          Opens a new quotation with these lines and the rates left blank for you to fill.
        </Typography>
      </Card>
      )}

      {tab === 3 && (
      <Card sx={{ p: { xs: 2, md: 3 } }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }} flexWrap="wrap" useFlexGap>
          <Typography variant="h5" sx={{ fontSize: 24, mr: 'auto' }}>3D render prompt</Typography>
          <CopyButton text={r.negativePrompt} label="Copy negative" quiet />
          <CopyButton text={r.prompt} label="Copy prompt" main />
        </Stack>
        <Box sx={{ p: 1.5, bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 2, fontSize: 14, lineHeight: 1.55 }} data-testid="agent-prompt">
          {r.prompt}
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          Negative prompt: {r.negativePrompt}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
          Paste it into any image tool to get the 3D picture. The app does not make the image itself, so nothing is charged.
        </Typography>
      </Card>
      )}

      {tab === 4 && (
      <Card sx={{ p: { xs: 2, md: 3 } }}>
        <Typography variant="h5" sx={{ fontSize: 24, mb: 2 }}>Client summary (no price)</Typography>
        <Grid container spacing={1.5}>
          {(
            [
              ['English', r.summary.english],
              ['Tenglish', r.summary.tenglish],
            ] as const
          ).map(([lang, text]) => (
            <Grid item xs={12} md={6} key={lang}>
              <Box sx={{ p: 1.5, bgcolor: '#e9f7ef', borderRadius: 2, height: '100%' }} data-testid={`agent-summary-${lang.toLowerCase()}`}>
                <Stack direction="row" alignItems="center" sx={{ mb: 0.75 }}>
                  <Typography variant="caption" sx={{ fontWeight: 700, mr: 'auto' }}>
                    {lang}
                  </Typography>
                  <CopyButton text={text} label="Copy" main={lang === 'English'} />
                </Stack>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
                  {text}
                </Typography>
              </Box>
            </Grid>
          ))}
        </Grid>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          Copy it and paste it into WhatsApp yourself. Nothing is sent from here.
        </Typography>
      </Card>
      )}
    </Stack>
  );
}

/* ---------- Page ---------- */

export default function DesignAgentPage() {
  const notify = useNotify();
  const navigate = useNavigate();
  const [input, setInput] = useState<AgentInput>(loadLast);
  const [savedId, setSavedId] = useState<string | null>(() => localStorage.getItem(`${LAST}.id`));
  const [saved, setSaved] = useState<SavedAgentDesign[]>([]);
  const [editing, setEditing] = useState<PlacedItem | null>(null);
  const [busy, setBusy] = useState(false);
  const result = useMemo(() => runDesignAgent(input), [input]);

  useEffect(() => {
    try {
      localStorage.setItem(LAST, JSON.stringify(input));
      if (savedId) localStorage.setItem(`${LAST}.id`, savedId);
      else localStorage.removeItem(`${LAST}.id`);
    } catch {
      /* ignore */
    }
  }, [input, savedId]);
  useEffect(() => {
    agentApi.list().then(setSaved, () => undefined);
  }, []);

  const set = (patch: Partial<AgentInput>) => setInput((i) => ({ ...i, ...patch }));
  const answer = (key: keyof AgentInput, value: unknown) => setInput((i) => ({ ...i, [key]: value }));
  const setSize = (key: string, size: [number, number, number] | null) =>
    setInput((i) => {
      const sizes = { ...(i.sizes ?? {}) };
      if (size) sizes[key] = size;
      else delete sizes[key];
      return { ...i, sizes };
    });

  const save = async () => {
    if (!input.clientName?.trim() || !input.projectName?.trim()) {
      notify('Enter the client name and project name to save', 'error');
      return;
    }
    setBusy(true);
    try {
      const row = await agentApi.save(savedId, input);
      setSavedId(row.id);
      setSaved((s) => [row, ...s.filter((x) => x.id !== row.id)]);
      notify(`Saved under ${row.clientName}, ${row.projectName}`, 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (row: SavedAgentDesign) => {
    try {
      await agentApi.remove(row.id);
      setSaved((s) => s.filter((x) => x.id !== row.id));
      if (savedId === row.id) setSavedId(null);
      notify('Design deleted', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  const quote = (what: 'units' | 'materials' | 'both') => {
    if (!result.ok) return;
    if (getMode() !== 'server') {
      notify('Quotations need the server. In this offline demo the lists stay here.', 'info');
      return;
    }
    const items = what === 'units' ? result.quoteItems : what === 'materials' ? result.materialQuoteItems : [...result.quoteItems, ...result.materialQuoteItems];
    putQuoteHandoff({
      customerName: input.clientName?.trim() ?? '',
      projectName: input.projectName?.trim() ?? '',
      projectType: input.room === 'kitchen' ? 'kitchen' : input.room === 'wardrobe' ? 'wardrobe' : 'custom',
      items,
    });
    navigate('/journey-quotations?new=1&from=agent');
  };

  const current = saved.find((s) => s.id === savedId) ?? null;
  return (
    <Box>
      <PageHeader
        title="Design Agent"
        subtitle="Room plan, unit list, materials, 3D prompt and client summary. Built in and free: no AI key, nothing is charged."
        actions={
          <Button variant="outlined" startIcon={<QuoteIcon />} onClick={() => navigate('/quote-layout')}>
            Layout from a quotation
          </Button>
        }
      />
      <Card sx={{ p: 2, mb: 3, display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
        <Box sx={{ width: 38, height: 38, borderRadius: '12px', display: { xs: 'none', sm: 'grid' }, placeItems: 'center', bgcolor: 'rgba(176,141,87,0.12)', color: 'primary.main' }}>
          <AgentIcon />
        </Box>
        <Autocomplete
          sx={{ flex: '1 1 260px', minWidth: 220 }}
          size="small"
          options={saved}
          value={current}
          getOptionLabel={(s) => `${s.clientName} · ${s.projectName}`}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          onChange={(_, s) => {
            if (!s) return;
            setInput(s.input);
            setSavedId(s.id);
          }}
          renderOption={(props, s) => (
            <li {...props} key={s.id}>
              <Box sx={{ flex: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {s.clientName} · {s.projectName}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {ROOM_LABELS[s.roomType as AgentRoom] ?? s.roomType} · {new Date(s.updatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                </Typography>
              </Box>
              <IconButton
                size="small"
                aria-label="Delete design"
                onClick={(e) => {
                  e.stopPropagation();
                  void remove(s);
                }}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </li>
          )}
          renderInput={(p) => <TextField {...p} label={saved.length ? `Saved designs (${saved.length})` : 'Saved designs'} placeholder="Open a client's design" />}
        />
        <Button
          startIcon={<AddIcon />}
          onClick={() => {
            setInput({});
            setSavedId(null);
          }}
        >
          New
        </Button>
        <Button variant="contained" startIcon={<SaveIcon />} disabled={busy} onClick={save} data-testid="agent-save">
          {savedId ? 'Save changes' : 'Save design'}
        </Button>
        <Button sx={{ display: { md: 'none' } }} onClick={() => document.getElementById('agent-results')?.scrollIntoView({ behavior: 'smooth' })}>
          {result.ok ? 'See the plan' : 'See questions'}
        </Button>
      </Card>
      <Grid container spacing={3}>
        <Grid item xs={12} md={5} lg={4}>
          <Card sx={{ p: { xs: 2, md: 2.5 } }}>
            <AgentForm input={input} set={set} />
            {Object.keys(input.sizes ?? {}).length > 0 && (
              <>
                <Divider sx={{ mb: 1.5 }} />
                <Button size="small" startIcon={<UndoIcon />} onClick={() => set({ sizes: {} })}>
                  Undo all size changes
                </Button>
              </>
            )}
          </Card>
        </Grid>
        <Grid item xs={12} md={7} lg={8} id="agent-results">
          {result.ok ? (
            <Results r={result} onEditSize={setEditing} onFix={(k, s) => setSize(k, s)} onQuote={quote} />
          ) : (
            <Card sx={{ p: 2 }} data-testid="agent-questions">
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
                <QuestionIcon color="primary" />
                <Typography sx={{ fontWeight: 700 }}>
                  {result.questions.length === 1 ? 'One detail before I draw the plan' : `${result.questions.length} details before I draw the plan`}
                </Typography>
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Answer here or in the form. I don't guess sizes or positions.
              </Typography>
              <Divider />
              {result.questions.map((q) => (
                <Box key={q.key + q.text}>
                  <QuestionRow q={q} onAnswer={answer} />
                  <Divider />
                </Box>
              ))}
            </Card>
          )}
        </Grid>
      </Grid>
      <SizeDialog
        item={editing}
        onClose={() => setEditing(null)}
        onSave={(s) => {
          if (editing) setSize(editing.key, s);
          setEditing(null);
        }}
        onReset={() => {
          if (editing) setSize(editing.key, null);
          setEditing(null);
        }}
      />
    </Box>
  );
}
