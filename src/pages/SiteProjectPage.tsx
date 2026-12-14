/**
 * One site project: header bar, money strip, planned vs actual progress, milestones,
 * cash flow, purchases, site updates, documents and team chat.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, Tab, Table, TableBody, TableCell,
  TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import BackIcon from '@mui/icons-material/ArrowBackRounded';
import EditIcon from '@mui/icons-material/EditOutlined';
import AddIcon from '@mui/icons-material/AddRounded';
import EyeIcon from '@mui/icons-material/VisibilityOutlined';
import EyeOffIcon from '@mui/icons-material/VisibilityOffOutlined';
import DocIcon from '@mui/icons-material/DescriptionOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { useAppSelector } from '../hooks/store';
import { useNotify } from '../components/common/Notifier';
import { ACCENT, ErrorNote, Loading, Pill, STAGE_COLOR, tableHead } from '../components/ops/ui';
import { ProjectChat } from '../components/ops/ProjectChat';
import { EXPENSE_LABEL, ExpenseDialog, PayDialog, PurchaseDialog } from '../components/ops/dialogs';
import { ProgressPair } from './SiteProjectsPage';
import { PoTable } from './ProcurementPage';
import {
  STAGE_LABEL, STAGES, fmtDay, opsApi, opsError, rupees, short, type Milestone, type ProjectDetail, type PurchaseOrder, type Stage,
} from '../features/ops/api';
import { brand } from '../theme';

type TabId = 'summary' | 'plan' | 'purchases' | 'expenses' | 'documents' | 'chat';

function Box2({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card sx={{ p: 2, height: '100%' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
        <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
        {action}
      </Stack>
      {children}
    </Card>
  );
}

function Tile({ value, label, color }: { value: ReactNode; label: string; color: string }) {
  return (
    <Box sx={{ p: 1.2, borderRadius: 2, bgcolor: `${color}14`, border: `1px solid ${color}33`, flex: 1 }}>
      <Typography sx={{ fontWeight: 700, color, fontSize: 18 }}>{value}</Typography>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
    </Box>
  );
}

/** Area chart of running cash (money in minus money out) by month. */
function CashChart({ data }: { data: ProjectDetail['cashflow'] }) {
  if (!data.length) return <Typography variant="body2" color="text.secondary">No payments yet. The chart fills in as money comes in and goes out.</Typography>;
  const W = 520, H = 170, P = 34;
  const vals = data.map((d) => d.cash);
  const max = Math.max(1, ...vals, ...data.map((d) => d.inflow));
  const min = Math.min(0, ...vals);
  const x = (i: number) => P + (data.length === 1 ? (W - P * 2) / 2 : (i * (W - P * 2)) / (data.length - 1));
  const y = (v: number) => H - 22 - ((v - min) / (max - min || 1)) * (H - 40);
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.cash)}`).join(' ');
  const area = `${line} L${x(data.length - 1)},${y(min)} L${x(0)},${y(min)} Z`;
  const ticks = [min, (min + max) / 2, max];
  return (
    <Box component="svg" viewBox={`0 0 ${W} ${H}`} sx={{ width: '100%', height: 'auto' }}>
      <defs><linearGradient id="cashfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={brand.gold} stopOpacity="0.45" /><stop offset="1" stopColor={brand.gold} stopOpacity="0.03" /></linearGradient></defs>
      {ticks.map((t) => (
        <g key={t}><line x1={P} x2={W - 8} y1={y(t)} y2={y(t)} stroke={brand.line} /><text x={2} y={y(t) + 4} fontSize="10" fill={brand.muted}>{short(t).replace('₹', '₹')}</text></g>
      ))}
      <path d={area} fill="url(#cashfill)" />
      <path d={line} fill="none" stroke={brand.gold} strokeWidth="2.5" />
      {data.map((d, i) => (
        <g key={d.month}>
          <circle cx={x(i)} cy={y(d.cash)} r="3.5" fill={brand.gold}><title>{`${d.month}: in ${rupees(d.inflow)}, out ${rupees(d.outflow)}, cash ${rupees(d.cash)}`}</title></circle>
          <text x={x(i)} y={H - 4} fontSize="10" textAnchor="middle" fill={brand.muted}>{new Date(`${d.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' })}</text>
        </g>
      ))}
    </Box>
  );
}

function EditDialog({ p, open, onClose, onSaved }: { p: ProjectDetail; open: boolean; onClose: () => void; onSaved: (p: ProjectDetail) => void }) {
  const [f, setF] = useState({ stage: p.stage, owner: p.owner ?? '', startDate: p.startDate?.slice(0, 10) ?? '', endDate: p.endDate?.slice(0, 10) ?? '' });
  const [error, setError] = useState('');
  useEffect(() => { if (open) setF({ stage: p.stage, owner: p.owner ?? '', startDate: p.startDate?.slice(0, 10) ?? '', endDate: p.endDate?.slice(0, 10) ?? '' }); }, [open, p]);
  const save = async () => {
    try { onSaved(await opsApi.updateProject(p.id, { stage: f.stage as Stage, owner: f.owner || null, startDate: f.startDate || null, endDate: f.endDate || null })); } catch (e) { setError(opsError(e)); }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Project details</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="warning">{error}</Alert>}
          <TextField select label="Stage" value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value as Stage })}>
            {STAGES.map((s) => <MenuItem key={s} value={s}>{STAGE_LABEL[s]}</MenuItem>)}
          </TextField>
          <TextField label="Project owner" placeholder="Who runs this site" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} />
          <TextField type="date" label="Start date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField type="date" label="Handover date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Cancel</Button><Button variant="contained" onClick={save}>Save</Button></DialogActions>
    </Dialog>
  );
}

function PlanTab({ p, onSaved }: { p: ProjectDetail; onSaved: (p: ProjectDetail) => void }) {
  const notify = useNotify();
  const [list, setList] = useState<Milestone[]>(p.milestones);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { setList(p.milestones); setDirty(false); }, [p.milestones]);
  const set = (i: number, patch: Partial<Milestone>) => { setList((l) => l.map((m, k) => (k === i ? { ...m, ...patch } : m))); setDirty(true); };
  const save = async (useDefault = false) => {
    try { onSaved(await opsApi.saveMilestones(p.id, list, useDefault)); notify(useDefault ? 'Standard plan added' : 'Plan saved', 'success'); } catch (e) { notify(opsError(e), 'error'); }
  };
  return (
    <Card sx={{ p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }} flexWrap="wrap" useFlexGap gap={1}>
        <Typography color="text.secondary" variant="body2">Each step has planned dates and a weight. Done steps make the actual progress; planned dates make the planned progress.</Typography>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" onClick={() => save(true)} disabled={!p.startDate || !p.endDate}>Use standard interior plan</Button>
          <Button startIcon={<AddIcon />} onClick={() => { setList((l) => [...l, { title: '', plannedStart: null, plannedEnd: null, weight: 1, status: 'pending' }]); setDirty(true); }}>Add step</Button>
          <Button variant="contained" disabled={!dirty} onClick={() => save()}>Save plan</Button>
        </Stack>
      </Stack>
      {(!p.startDate || !p.endDate) && <Alert severity="info" sx={{ mb: 2 }}>Set the start and handover dates (pencil at the top) to use the standard plan.</Alert>}
      <Table size="small">
        <TableHead><TableRow>{['Step', 'Planned start', 'Planned end', 'Weight', 'Status', ''].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}</TableRow></TableHead>
        <TableBody>
          {list.map((m, i) => {
            const late = m.status !== 'done' && m.plannedEnd && m.plannedEnd < new Date().toISOString().slice(0, 10);
            return (
              <TableRow key={m.id ?? `n${i}`} sx={{ bgcolor: late ? '#fdf0f2' : undefined }}>
                <TableCell><TextField size="small" variant="standard" fullWidth value={m.title} onChange={(e) => set(i, { title: e.target.value })} /></TableCell>
                <TableCell><TextField size="small" type="date" variant="standard" value={m.plannedStart ?? ''} onChange={(e) => set(i, { plannedStart: e.target.value || null })} /></TableCell>
                <TableCell><TextField size="small" type="date" variant="standard" value={m.plannedEnd ?? ''} onChange={(e) => set(i, { plannedEnd: e.target.value || null })} /></TableCell>
                <TableCell sx={{ width: 80 }}><TextField size="small" type="number" variant="standard" value={m.weight} onChange={(e) => set(i, { weight: Number(e.target.value) || 1 })} /></TableCell>
                <TableCell sx={{ width: 150 }}>
                  <TextField select size="small" variant="standard" value={m.status} onChange={(e) => set(i, { status: e.target.value as Milestone['status'] })}>
                    <MenuItem value="pending">Not started</MenuItem><MenuItem value="in_progress">In progress</MenuItem><MenuItem value="done">Done</MenuItem>
                  </TextField>
                  {late && <Typography variant="caption" sx={{ color: ACCENT.red, display: 'block' }}>Late</Typography>}
                </TableCell>
                <TableCell><IconButton size="small" onClick={() => { setList((l) => l.filter((_, k) => k !== i)); setDirty(true); }}><DeleteIcon fontSize="small" /></IconButton></TableCell>
              </TableRow>
            );
          })}
          {list.length === 0 && <TableRow><TableCell colSpan={6} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>No plan yet.</TableCell></TableRow>}
        </TableBody>
      </Table>
    </Card>
  );
}

export default function SiteProjectPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const notify = useNotify();
  const isAdmin = useAppSelector((s) => s.auth.user?.role === 'admin');
  const [p, setP] = useState<ProjectDetail | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<TabId>('summary');
  const [hideMoney, setHideMoney] = useState(false);
  const [editing, setEditing] = useState(false);
  const [poOpen, setPoOpen] = useState(false);
  const [poEdit, setPoEdit] = useState<PurchaseOrder | null>(null);
  const [paying, setPaying] = useState<PurchaseOrder | null>(null);
  const [expOpen, setExpOpen] = useState(false);

  const load = () => opsApi.project(id).then(setP).catch((e) => setError(opsError(e)));
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  if (error) return <ErrorNote text={error} />;
  if (!p) return <Loading />;
  const m = p.money;
  const hide = (v: string) => (hideMoney ? '•••' : v);
  const ms = p.progress.milestones;

  const header = [
    ['Client', p.customer.name], ['Project', `${p.title} · ${p.number}`], ['Start', fmtDay(p.startDate)], ['Handover', fmtDay(p.endDate)],
  ];

  return (
    <Box>
      <Box sx={{ bgcolor: brand.charcoal, color: '#fff', borderRadius: 2, px: 2, py: 1.2, mb: 2, display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center' }}>
        {header.map(([k, v]) => (
          <Box key={k}><Typography variant="caption" sx={{ color: brand.sand, textTransform: 'uppercase', letterSpacing: 1 }}>{k}</Typography><Typography variant="body2" sx={{ fontWeight: 600 }}>{v}</Typography></Box>
        ))}
        <Box sx={{ ml: 'auto' }}><Pill label={STAGE_LABEL[p.stage]} color={STAGE_COLOR[p.stage]} /></Box>
      </Box>

      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <IconButton onClick={() => nav('/site-projects')}><BackIcon /></IconButton>
        <Typography variant="h5">Project summary</Typography>
        <Button size="small" startIcon={hideMoney ? <EyeIcon /> : <EyeOffIcon />} onClick={() => setHideMoney((h) => !h)}>{hideMoney ? 'Show money' : 'Hide money'}</Button>
        <Tooltip title="Stage, owner and dates"><IconButton size="small" onClick={() => setEditing(true)}><EditIcon fontSize="small" /></IconButton></Tooltip>
        <Box sx={{ flex: 1 }} />
        <Typography variant="body2" color="text.secondary">Owner: <b>{p.owner ?? 'Not set'}</b></Typography>
      </Stack>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" sx={{ mb: 2, borderBottom: `1px solid ${brand.line}` }}>
        <Tab value="summary" label="Summary" /><Tab value="plan" label="Plan" /><Tab value="purchases" label={`Procurement (${p.purchases.length})`} />
        <Tab value="expenses" label="Expenses" /><Tab value="documents" label="Documents" /><Tab value="chat" label="Team chat" />
      </Tabs>

      {tab === 'summary' && (
        <>
          <Card sx={{ p: 1.5, mb: 2, bgcolor: '#fbf6ee', display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 1.5 }}>
            {[
              ['Project value', short(m.projectValue), brand.ink], ['Received', short(m.fundsReceived), ACCENT.green],
              ['Client dues now', short(m.receivableDues), m.receivableDues > 0 ? ACCENT.red : brand.muted], ['Balance to bill', short(m.balance), brand.ink],
              ['Paid out', short(m.disbursed), brand.ink], ['Vendor dues', short(m.payableDues), m.payableDues > 0 ? ACCENT.amber : brand.muted],
              ['Cash in hand', short(m.cash), m.cash >= 0 ? ACCENT.green : ACCENT.red], ['Expected P&L', short(m.expectedPL), m.expectedPL >= 0 ? ACCENT.green : ACCENT.red],
            ].map(([k, v, c]) => (
              <Box key={k}><Typography variant="caption" color="text.secondary">{k}</Typography><Typography sx={{ fontWeight: 700, color: c }}>{hide(v)}</Typography></Box>
            ))}
          </Card>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr 340px' }, gap: 2 }}>
            <Stack spacing={2}>
              <Box2 title="Project progress">
                <ProgressPair estimated={p.progress.estimated} actual={p.progress.actual} width={300} />
                <Alert severity={p.progress.actual >= p.progress.estimated ? 'success' : 'warning'} sx={{ mt: 1.5, py: 0 }}>
                  {p.progress.actual >= p.progress.estimated ? `On or ahead of plan by ${p.progress.actual - p.progress.estimated}%` : `Behind plan by ${p.progress.estimated - p.progress.actual}%`}
                </Alert>
              </Box2>
              <Box2 title="Cash flow"><CashChart data={hideMoney ? [] : p.cashflow} /></Box2>
            </Stack>
            <Stack spacing={2}>
              <Box2 title="Milestones" action={<Button size="small" onClick={() => setTab('plan')}>Open plan</Button>}>
                <Stack direction="row" spacing={1}>
                  <Tile value={ms.completed} label="Done" color={ACCENT.green} />
                  <Tile value={ms.atRisk} label="At risk" color={ACCENT.amber} />
                  <Tile value={ms.inProgress} label="In progress" color={ACCENT.blue} />
                </Stack>
                <Box sx={{ mt: 1.5, p: 1.2, borderRadius: 2, bgcolor: ms.delayDays > 0 ? '#fdf0f2' : '#eef7f1' }}>
                  <Typography variant="caption" color="text.secondary">Expected delay</Typography>
                  <Typography sx={{ fontWeight: 700, color: ms.delayDays > 0 ? ACCENT.red : ACCENT.green }}>{ms.delayDays > 0 ? `${ms.delayDays} days (${ms.delayed} steps late)` : 'No delay'}</Typography>
                </Box>
              </Box2>
              <Box2 title="Procurement" action={<Button size="small" onClick={() => setTab('purchases')}>Open</Button>}>
                <Stack direction="row" spacing={1}>
                  <Tile value={p.procurement.deliveryPending} label="Delivery pending" color={ACCENT.red} />
                  <Tile value={p.procurement.delivered} label="Delivered" color={ACCENT.green} />
                  <Tile value={p.procurement.atRisk} label="At risk" color={ACCENT.amber} />
                </Stack>
                <Typography variant="body2" sx={{ mt: 1.5 }}>Open order value: <b>{hide(rupees(p.procurement.openValue))}</b></Typography>
              </Box2>
            </Stack>
            <Stack spacing={2}>
              <Box2 title="Team chat" action={<Button size="small" onClick={() => setTab('chat')}>Open</Button>}><ProjectChat orderId={p.id} height={260} /></Box2>
              <Box2 title={`Site updates (${p.siteUpdates.length})`}>
                {p.siteUpdates.length === 0 ? <Typography variant="body2" color="text.secondary">Site updates added on the lead show here.</Typography> : (
                  <Stack spacing={1}>{p.siteUpdates.slice(0, 5).map((s) => (
                    <Box key={s.id}><Typography variant="caption" color="text.secondary">{fmtDay(s.day)}{s.createdBy ? ` · ${s.createdBy}` : ''}</Typography><Typography variant="body2">{s.text}</Typography></Box>
                  ))}</Stack>
                )}
              </Box2>
              <Box2 title="Documents" action={<Button size="small" onClick={() => setTab('documents')}>All</Button>}>
                <Stack spacing={0.8}>
                  {[...p.documents.designs.map((d) => `${d.name} (${d.room})`), ...p.documents.quotations.map((q) => `Quotation ${q.number}`), ...p.documents.agreements.map((a) => `Agreement ${a.number}`)].slice(0, 5).map((t) => (
                    <Stack key={t} direction="row" spacing={1} alignItems="center"><DocIcon fontSize="small" sx={{ color: brand.gold }} /><Typography variant="body2" noWrap>{t}</Typography></Stack>
                  ))}
                  {p.documents.designs.length + p.documents.quotations.length + p.documents.agreements.length === 0 && <Typography variant="body2" color="text.secondary">No documents yet.</Typography>}
                </Stack>
              </Box2>
            </Stack>
          </Box>
        </>
      )}

      {tab === 'plan' && <PlanTab p={p} onSaved={setP} />}

      {tab === 'purchases' && (
        <Card>
          <Stack direction="row" justifyContent="flex-end" sx={{ p: 2 }}><Button variant="contained" startIcon={<AddIcon />} onClick={() => { setPoEdit(null); setPoOpen(true); }}>Create order</Button></Stack>
          <PoTable rows={p.purchases} isAdmin={isAdmin} onChanged={load} onEdit={(po) => { setPoEdit(po); setPoOpen(true); }} onPay={setPaying} />
        </Card>
      )}

      {tab === 'expenses' && (
        <Card>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ p: 2 }}>
            <Typography variant="body2" color="text.secondary">Labour, transport and other site costs that are not purchase orders.</Typography>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setExpOpen(true)}>Add expense</Button>
          </Stack>
          <Table size="small">
            <TableHead><TableRow>{['Expense', 'Type', 'Amount', 'Paid', 'Due', 'Due date', 'Added by', ''].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {p.expenses.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>{e.title}</TableCell><TableCell>{EXPENSE_LABEL[e.category] ?? e.category}</TableCell>
                  <TableCell>{rupees(e.amount)}</TableCell><TableCell sx={{ color: ACCENT.green }}>{rupees(e.paidAmount)}</TableCell>
                  <TableCell sx={{ color: e.amount - e.paidAmount > 0 ? ACCENT.red : 'text.secondary' }}>{rupees(e.amount - e.paidAmount - e.tdsAmount)}</TableCell>
                  <TableCell>{fmtDay(e.dueDate)}</TableCell><TableCell>{e.createdBy ?? '—'}</TableCell>
                  <TableCell>
                    {e.paidAmount < e.amount && <Button size="small" onClick={async () => { await opsApi.updateExpense(e.id, { paidAmount: e.amount - e.tdsAmount }); notify('Marked paid', 'success'); void load(); }}>Mark paid</Button>}
                    {isAdmin && <IconButton size="small" onClick={async () => { await opsApi.removeExpense(e.id); void load(); }}><DeleteIcon fontSize="small" /></IconButton>}
                  </TableCell>
                </TableRow>
              ))}
              {p.expenses.length === 0 && <TableRow><TableCell colSpan={8} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>No expenses yet.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Card>
      )}

      {tab === 'documents' && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2 }}>
          <Box2 title="Designs">{p.documents.designs.map((d) => <Typography key={d.id} variant="body2" sx={{ cursor: 'pointer', mb: 0.6 }} onClick={() => nav(`/designer/${d.id}`)}>{d.name} · {d.room}</Typography>)}{!p.documents.designs.length && <Typography variant="body2" color="text.secondary">None</Typography>}</Box2>
          <Box2 title="Quotations">{p.documents.quotations.map((q) => <Typography key={q.id} variant="body2" sx={{ mb: 0.6 }}>{q.number} · {rupees(q.total)} · {q.status}</Typography>)}{!p.documents.quotations.length && <Typography variant="body2" color="text.secondary">None</Typography>}</Box2>
          <Box2 title="Agreements">{p.documents.agreements.map((a) => <Typography key={a.id} variant="body2" sx={{ mb: 0.6 }}>{a.number} · {a.status}</Typography>)}{!p.documents.agreements.length && <Typography variant="body2" color="text.secondary">None</Typography>}</Box2>
        </Box>
      )}

      {tab === 'chat' && <Card sx={{ p: 2 }}><ProjectChat orderId={p.id} height="calc(100vh - 330px)" /></Card>}

      <EditDialog p={p} open={editing} onClose={() => setEditing(false)} onSaved={(np) => { setP(np); setEditing(false); notify('Saved', 'success'); }} />
      <PurchaseDialog open={poOpen} orderId={p.id} edit={poEdit} onClose={() => setPoOpen(false)} onSaved={(po) => { setPoOpen(false); notify(`${po.number} saved`, 'success'); void load(); }} />
      <PayDialog open={!!paying} po={paying} onClose={() => setPaying(null)} onSaved={() => { setPaying(null); notify('Payment saved', 'success'); void load(); }} />
      <ExpenseDialog open={expOpen} orderId={p.id} onClose={() => setExpOpen(false)} onSaved={() => { setExpOpen(false); void load(); }} />
    </Box>
  );
}
