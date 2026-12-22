/**
 * The quotations home: a dashboard (counts, monthly chart, recent, waiting,
 * approved and follow-ups), the full list with search and filters, the
 * follow-up list, and templates with reusable items. Calls and WhatsApp
 * messages only open when the person presses the button.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, InputAdornment, ListItemIcon, Menu, MenuItem, Skeleton, Stack, Tab, Tabs, TextField, Tooltip, Typography, useMediaQuery } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import LayoutIcon from '@mui/icons-material/DashboardCustomizeOutlined';
import { useNavigate } from 'react-router-dom';
import BoltIcon from '@mui/icons-material/BoltRounded';
import SearchIcon from '@mui/icons-material/SearchRounded';
import MoreIcon from '@mui/icons-material/MoreVertRounded';
import ViewIcon from '@mui/icons-material/VisibilityOutlined';
import EditIcon from '@mui/icons-material/EditOutlined';
import CopyIcon from '@mui/icons-material/ContentCopyRounded';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import ShareIcon from '@mui/icons-material/IosShareRounded';
import BranchIcon from '@mui/icons-material/CallSplitRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import PhoneIcon from '@mui/icons-material/PhoneOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import DoneIcon from '@mui/icons-material/TaskAltRounded';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import DraftIcon from '@mui/icons-material/EditNoteRounded';
import SendIcon from '@mui/icons-material/SendOutlined';
import ApprovedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import RejectedIcon from '@mui/icons-material/HighlightOffRounded';
import CalendarIcon from '@mui/icons-material/EventOutlined';
import ClearIcon from '@mui/icons-material/CloseRounded';
import { journeyApi } from '../journey/api';
import type { CodeQuotation, QuoteLite, QuoteOverview } from '../journey/types';
import { StatusChip, fmtDate, inr, useLoad } from '../journey/ui';
import { useNotify } from '../../components/common/Notifier';
import { useAppSelector } from '../../hooks/store';
import { buildCodeQuotationPdf } from '../../services/codeQuotationPdf';
import { Card } from './Wizard';
import { Library } from './Library';
import { OPEN, PALETTE as P, PROJECT_TYPES, STATUSES, isoDay, monthLabel, projectTypeLabel, telLink, whatsappLink } from './model';

export type HomeTab = 'dashboard' | 'list' | 'followups' | 'library';

export function QuotesHome({ tab, onTab, onNew, onQuick, onOpen, onUseTemplate }: { tab: HomeTab; onTab: (t: HomeTab) => void; onNew: () => void; onQuick: () => void; onOpen: (id: string, step?: number) => void; onUseTemplate: (id: string) => void }) {
  const navigate = useNavigate();
  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} spacing={1.5} sx={{ mb: 2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontSize: 26, fontWeight: 750, color: P.charcoal, letterSpacing: -0.4 }}>Quotations</Typography>
          <Typography sx={{ fontSize: 13.5, color: P.grey }}>Create, share and follow up on every quotation in one place</Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" color="inherit" startIcon={<LayoutIcon />} onClick={() => navigate('/quote-layout')} sx={{ borderColor: P.line, bgcolor: P.surface, whiteSpace: 'nowrap', flex: { xs: 1, sm: 'none' } }} data-testid="quote-layout-open">2D layout</Button>
          <Button variant="outlined" color="inherit" startIcon={<BoltIcon />} onClick={onQuick} sx={{ borderColor: P.line, bgcolor: P.surface, whiteSpace: 'nowrap', flex: { xs: 1, sm: 'none' } }} data-testid="quick-open">Quick quote</Button>
          <Button variant="contained" size="large" startIcon={<AddIcon />} onClick={onNew} sx={{ bgcolor: P.charcoal, '&:hover': { bgcolor: '#000' }, px: 2.5, whiteSpace: 'nowrap', flex: { xs: 1.6, sm: 'none' }, boxShadow: '0 6px 16px rgba(37,37,37,0.18)' }} data-testid="new-quote">Create New Quotation</Button>
        </Stack>
      </Stack>
      <Tabs value={tab} onChange={(_, v) => onTab(v)} variant="scrollable" sx={{ mb: 2.5, borderBottom: `1px solid ${P.line}`, '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, fontSize: 14, minHeight: 44 }, '& .MuiTabs-indicator': { bgcolor: P.charcoal, height: 2.5 } }}>
        <Tab value="dashboard" label="Dashboard" />
        <Tab value="list" label="All quotations" />
        <Tab value="followups" label="Follow-ups" />
        <Tab value="library" label="Templates and items" />
      </Tabs>
      {tab === 'dashboard' && <Dashboard onOpen={onOpen} onTab={onTab} onNew={onNew} />}
      {tab === 'list' && <QuoteList onOpen={onOpen} onNew={onNew} />}
      {tab === 'followups' && <FollowUps onOpen={onOpen} />}
      {tab === 'library' && <Library onUse={onUseTemplate} />}
    </Box>
  );
}

/* ----------------------------- Dashboard ----------------------------- */

function Dashboard({ onOpen, onTab, onNew }: { onOpen: (id: string) => void; onTab: (t: HomeTab) => void; onNew: () => void }) {
  const { data, error } = useLoad(() => journeyApi.quotationOverview(), []);
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!data) return <DashSkeleton />;
  const c = data.counts;
  const cards: { label: string; value: number; sub: string; icon: ReactNode; tone: [string, string] }[] = [
    { label: 'Total quotations', value: c.total, sub: inr(data.values.total), icon: <QuoteIcon />, tone: [P.beigeSoft, P.charcoal] },
    { label: 'Draft', value: c.Draft, sub: 'Not sent yet', icon: <DraftIcon />, tone: ['#F1EFEA', '#5f5a52'] },
    { label: 'Sent', value: c.Sent, sub: `${inr(data.values.open)} waiting`, icon: <SendIcon />, tone: ['#ECEBF7', '#4a4a8a'] },
    { label: 'Approved', value: c.Approved, sub: inr(data.values.approved), icon: <ApprovedIcon />, tone: [P.greenSoft, P.green] },
    { label: 'Rejected', value: c.Rejected, sub: c.Expired ? `${c.Expired} expired` : 'Closed', icon: <RejectedIcon />, tone: [P.redSoft, P.red] },
  ];
  if (!c.total)
    return (
      <Card>
        <Stack alignItems="center" spacing={1.2} sx={{ py: 6, textAlign: 'center' }}>
          <Box sx={{ width: 64, height: 64, borderRadius: '18px', bgcolor: P.beigeSoft, display: 'grid', placeItems: 'center', '& svg': { fontSize: 32 } }}><QuoteIcon /></Box>
          <Typography sx={{ fontSize: 18, fontWeight: 700 }}>Your first quotation takes a few minutes</Typography>
          <Typography sx={{ color: P.grey, maxWidth: 420, fontSize: 13.5 }}>Pick the customer, choose the project type, list the items room by room, and share a clean PDF.</Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={onNew} sx={{ mt: 1, bgcolor: P.charcoal }}>Create New Quotation</Button>
        </Stack>
      </Card>
    );
  return (
    <Stack spacing={2.5}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' }, gap: 1.6 }}>
        {cards.map((k) => (
          <Box key={k.label} sx={{ bgcolor: P.surface, border: `1px solid ${P.line}`, borderRadius: '14px', p: 2, boxShadow: '0 1px 2px rgba(37,37,37,0.03)' }} data-testid={`card-${k.label}`}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <Typography sx={{ fontSize: 12.5, color: P.grey, fontWeight: 600, flex: 1 }}>{k.label}</Typography>
              <Box sx={{ width: 30, height: 30, borderRadius: '9px', display: 'grid', placeItems: 'center', bgcolor: k.tone[0], color: k.tone[1], '& svg': { fontSize: 18 } }}>{k.icon}</Box>
            </Stack>
            <Typography sx={{ fontSize: 28, fontWeight: 750, color: P.charcoal, mt: 0.5, lineHeight: 1.2 }}>{k.value}</Typography>
            <Typography sx={{ fontSize: 12, color: P.grey }}>{k.sub}</Typography>
          </Box>
        ))}
      </Box>
      <Grid container spacing={2.5}>
        <Grid item xs={12} md={8}>
          <Card title="Monthly quotations" sub="Value quoted and value approved, last six months"><MonthChart months={data.months} /></Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card title="Upcoming follow-ups" actions={<Button size="small" onClick={() => onTab('followups')} sx={{ color: P.charcoal }}>View all</Button>}>
            <MiniList rows={data.followUps} empty="No follow-ups planned" onOpen={onOpen} right={(r) => <FollowDate iso={r.nextFollowUpAt} />} />
          </Card>
        </Grid>
        <Grid item xs={12} md={4}><Card title="Recent quotations" actions={<Button size="small" onClick={() => onTab('list')} sx={{ color: P.charcoal }}>View all</Button>}><MiniList rows={data.recent} empty="Nothing yet" onOpen={onOpen} right={(r) => <StatusChip label={r.status} />} /></Card></Grid>
        <Grid item xs={12} md={4}><Card title="Waiting for the customer"><MiniList rows={data.pending} empty="No quotation is waiting" onOpen={onOpen} right={(r) => <Typography sx={{ fontSize: 11.5, color: P.grey }}>Sent {fmtDate(r.sharedAt)}</Typography>} /></Card></Grid>
        <Grid item xs={12} md={4}><Card title="Recently approved"><MiniList rows={data.approved} empty="No approvals yet" onOpen={onOpen} right={(r) => <Typography sx={{ fontSize: 11.5, color: P.green, fontWeight: 600 }}>{fmtDate(r.approvedAt)}</Typography>} /></Card></Grid>
      </Grid>
    </Stack>
  );
}

function DashSkeleton() {
  return (
    <Stack spacing={2.5}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' }, gap: 1.6 }}>{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} variant="rounded" height={104} />)}</Box>
      <Grid container spacing={2.5}><Grid item xs={12} md={8}><Skeleton variant="rounded" height={280} /></Grid><Grid item xs={12} md={4}><Skeleton variant="rounded" height={280} /></Grid></Grid>
    </Stack>
  );
}

function FollowDate({ iso }: { iso: string | null }) {
  if (!iso) return null;
  const late = new Date(iso).getTime() < Date.now() - 864e5 / 2;
  return <Typography sx={{ fontSize: 11.5, fontWeight: 600, color: late ? P.red : P.amber }}>{late ? 'Due ' : ''}{fmtDate(iso)}</Typography>;
}

function MiniList({ rows, empty, onOpen, right }: { rows: QuoteLite[]; empty: string; onOpen: (id: string) => void; right: (r: QuoteLite) => ReactNode }) {
  if (!rows.length) return <Typography sx={{ fontSize: 13, color: P.grey, py: 3, textAlign: 'center' }}>{empty}</Typography>;
  return (
    <Stack spacing={0.4}>
      {rows.map((r) => (
        <Stack key={r.id} direction="row" spacing={1.2} alignItems="center" role="button" tabIndex={0} onClick={() => onOpen(r.id)} onKeyDown={(e) => e.key === 'Enter' && onOpen(r.id)}
          sx={{ p: 1, mx: -1, borderRadius: '10px', cursor: 'pointer', '&:hover, &:focus-visible': { bgcolor: P.beigePale, outline: 'none' } }}>
          <Box sx={{ width: 32, height: 32, borderRadius: '50%', bgcolor: P.beigeSoft, display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{(r.customerName || '?').slice(0, 1).toUpperCase()}</Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600 }}>{r.customerName || '—'}</Typography>
            <Typography noWrap sx={{ fontSize: 11.5, color: P.grey }}>{r.number} · {inr(r.grandTotal)}</Typography>
          </Box>
          {right(r)}
        </Stack>
      ))}
    </Stack>
  );
}

function MonthChart({ months }: { months: QuoteOverview['months'] }) {
  const max = Math.max(1, ...months.map((m) => Math.max(m.createdValue, m.approvedValue)));
  const short = (n: number) => (n >= 1e7 ? `${(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `${(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(Math.round(n)));
  const H = 180;
  return (
    <Box>
      <Stack direction="row" spacing={2} sx={{ mb: 1.5, fontSize: 12, color: P.grey }}>
        <Stack direction="row" spacing={0.6} alignItems="center"><Box sx={{ width: 10, height: 10, borderRadius: 3, bgcolor: '#D9D3C9' }} /><span>Quoted</span></Stack>
        <Stack direction="row" spacing={0.6} alignItems="center"><Box sx={{ width: 10, height: 10, borderRadius: 3, bgcolor: P.beige }} /><span>Approved</span></Stack>
      </Stack>
      <Stack direction="row" alignItems="flex-end" spacing={{ xs: 1, md: 2.5 }} sx={{ height: H + 46, borderBottom: `1px solid ${P.line}`, px: 1 }}>
        {months.map((m) => (
          <Stack key={m.month} alignItems="center" sx={{ flex: 1 }}>
            <Stack direction="row" alignItems="flex-end" spacing={0.6} sx={{ height: H }}>
              {[[m.createdValue, '#D9D3C9', m.created], [m.approvedValue, P.beige, m.approved]].map(([v, color, count], i) => (
                <Tooltip key={i} title={`${i ? 'Approved' : 'Quoted'}: ${count} · ${inr(v as number)}`}>
                  <Stack alignItems="center" justifyContent="flex-end" sx={{ height: '100%' }}>
                    {(v as number) > 0 && <Typography sx={{ fontSize: 10, color: P.grey, mb: 0.3 }}>{short(v as number)}</Typography>}
                    <Box sx={{ width: { xs: 12, md: 22 }, height: Math.max(3, ((v as number) / max) * (H - 18)), bgcolor: color as string, borderRadius: '6px 6px 2px 2px', transition: 'height .4s' }} />
                  </Stack>
                </Tooltip>
              ))}
            </Stack>
            <Typography sx={{ fontSize: 12, color: P.grey, mt: 1 }}>{monthLabel(m.month)}</Typography>
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}

/* ----------------------------- List ----------------------------- */

function useDebounced<T>(v: T, ms = 250) {
  const [x, setX] = useState(v);
  useEffect(() => {
    const t = window.setTimeout(() => setX(v), ms);
    return () => window.clearTimeout(t);
  }, [v, ms]);
  return x;
}

/** Row actions shared by the list and the follow-ups. */
function useQuoteActions(reload: () => void, onOpen: (id: string, step?: number) => void) {
  const notify = useNotify();
  const rules = useAppSelector((s) => s.pricing.rules);
  const [ask, setAsk] = useState<null | { kind: 'delete' | 'revise'; q: CodeQuotation }>(null);
  const run = async <T,>(fn: () => Promise<T>, ok: string) => {
    try {
      const r = await fn();
      notify(ok, 'success');
      return r;
    } catch (e) {
      notify((e as Error).message, 'error');
      return undefined;
    }
  };
  const download = async (q: CodeQuotation) => {
    const full = q.items ? q : await journeyApi.quotation(q.id);
    buildCodeQuotationPdf(full, rules.company, rules.quotationTerms).save(`${full.number}${full.version > 1 ? `-v${full.version}` : ''}.pdf`);
  };
  const dialog = (
    <Dialog open={!!ask} onClose={() => setAsk(null)} maxWidth="xs" fullWidth>
      <DialogTitle>{ask?.kind === 'delete' ? `Delete ${ask.q.number}?` : `Create revision ${ask ? ask.q.version + 1 : ''}?`}</DialogTitle>
      <DialogContent>
        <Typography variant="body2">{ask?.kind === 'delete' ? `The quotation for ${ask.q.customerName || 'this customer'} and all its versions leave the list. The record is kept in the history.` : `Version ${ask?.q.version} stays on record as it is. The revision starts as a draft.`}</Typography>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={() => setAsk(null)}>Cancel</Button>
        <Button variant="contained" color={ask?.kind === 'delete' ? 'error' : 'primary'} onClick={async () => {
          const a = ask!;
          setAsk(null);
          if (a.kind === 'delete') {
            if (await run(() => journeyApi.deleteQuotation(a.q.id), `${a.q.number} deleted`) !== undefined) reload();
          } else {
            const r = await run(() => journeyApi.reviseQuotation(a.q.id), 'Revision started');
            if (r) onOpen(r.id, 2);
          }
        }}>{ask?.kind === 'delete' ? 'Delete' : 'Create revision'}</Button>
      </DialogActions>
    </Dialog>
  );
  return {
    dialog,
    download,
    duplicate: async (q: CodeQuotation) => {
      const r = await run(() => journeyApi.duplicateQuotation(q.id), 'Copy made as a new draft');
      if (r) onOpen(r.id, 0);
    },
    askDelete: (q: CodeQuotation) => setAsk({ kind: 'delete', q }),
    askRevise: (q: CodeQuotation) => setAsk({ kind: 'revise', q }),
    shareText: (q: CodeQuotation) => `Hello ${q.customerName}, this is about quotation ${q.number} for ${q.projectName || projectTypeLabel(q.projectType)} (${inr(q.grandTotal)}) from ${rules.company.name}.`,
  };
}

function QuoteList({ onOpen, onNew }: { onOpen: (id: string, step?: number) => void; onNew: () => void }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const dq = useDebounced(q);
  const list = useLoad(() => journeyApi.quotations({ q: dq.trim() || undefined, status, projectType: type, from: from || undefined, to: to || undefined }), [dq, status, type, from, to]);
  const acts = useQuoteActions(() => void list.reload(), onOpen);
  const [menu, setMenu] = useState<{ el: HTMLElement; q: CodeQuotation } | null>(null);
  const phone = !useMediaQuery('(min-width:900px)');
  const filtered = !!(q || status !== 'all' || type !== 'all' || from || to);
  const rows = list.data ?? [];
  return (
    <Stack spacing={2}>
      <Card>
        <Stack spacing={1.5}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.2}>
            <TextField size="small" fullWidth placeholder="Search by customer, mobile, number or project" value={q} onChange={(e) => setQ(e.target.value)} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>, endAdornment: q ? <IconButton size="small" onClick={() => setQ('')}><ClearIcon fontSize="small" /></IconButton> : undefined }} inputProps={{ 'data-testid': 'list-search' }} />
            <TextField select size="small" label="Project" value={type} onChange={(e) => setType(e.target.value)} sx={{ minWidth: 170 }}>
              <MenuItem value="all">All projects</MenuItem>
              {PROJECT_TYPES.map((p) => <MenuItem key={p.id} value={p.id}>{p.label}</MenuItem>)}
            </TextField>
            <TextField size="small" type="date" label="From" InputLabelProps={{ shrink: true }} value={from} onChange={(e) => setFrom(e.target.value)} sx={{ minWidth: 150 }} />
            <TextField size="small" type="date" label="To" InputLabelProps={{ shrink: true }} value={to} onChange={(e) => setTo(e.target.value)} sx={{ minWidth: 150 }} />
          </Stack>
          <Stack direction="row" spacing={0.8} flexWrap="wrap" useFlexGap alignItems="center">
            {['all', ...STATUSES].map((s) => (
              <Chip key={s} label={s === 'all' ? 'All' : s} size="small" onClick={() => setStatus(s)} sx={{ fontWeight: 600, bgcolor: status === s ? P.charcoal : P.offWhite, color: status === s ? '#fff' : P.charcoal, border: `1px solid ${status === s ? P.charcoal : P.line}`, '&:hover': { bgcolor: status === s ? P.charcoal : P.beigeSoft } }} />
            ))}
            {filtered && <Button size="small" onClick={() => { setQ(''); setStatus('all'); setType('all'); setFrom(''); setTo(''); }} sx={{ color: P.grey }}>Clear filters</Button>}
          </Stack>
        </Stack>
      </Card>

      <Card>
        {list.error && <Alert severity="error">{list.error}</Alert>}
        {!list.data && !list.error && <Stack spacing={1}>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} variant="rounded" height={46} />)}</Stack>}
        {list.data && !rows.length && (
          <Stack alignItems="center" spacing={1} sx={{ py: 6, color: P.grey, textAlign: 'center' }}>
            <QuoteIcon sx={{ fontSize: 40, color: '#cfc6b8' }} />
            <Typography sx={{ fontWeight: 700, color: P.charcoal }}>{filtered ? 'No quotation matches these filters' : 'No quotations yet'}</Typography>
            {filtered ? <Typography sx={{ fontSize: 13 }}>Try another search or clear the filters.</Typography> : <Button variant="contained" startIcon={<AddIcon />} onClick={onNew} sx={{ bgcolor: P.charcoal, mt: 1 }}>Create New Quotation</Button>}
          </Stack>
        )}
        {rows.length > 0 && phone && (
          <Stack spacing={1}>
            {rows.map((r) => (
              <Box key={r.id} onClick={() => onOpen(r.id)} sx={{ p: 1.4, border: `1px solid ${P.line}`, borderRadius: '12px', cursor: 'pointer' }}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography noWrap sx={{ fontWeight: 650, fontSize: 14 }}>{r.customerName || '—'}</Typography>
                    <Typography noWrap sx={{ fontSize: 12, color: P.grey }}>{r.number}{r.version > 1 ? ` v${r.version}` : ''} · {r.projectName || projectTypeLabel(r.projectType)}</Typography>
                  </Box>
                  <Box sx={{ textAlign: 'right' }}><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{inr(r.grandTotal)}</Typography><StatusChip label={r.status} /></Box>
                  <IconButton size="small" onClick={(e) => { e.stopPropagation(); setMenu({ el: e.currentTarget, q: r }); }}><MoreIcon fontSize="small" /></IconButton>
                </Stack>
              </Box>
            ))}
          </Stack>
        )}
        {rows.length > 0 && !phone && (
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& th': { textAlign: 'left', fontSize: 12, color: P.grey, fontWeight: 600, py: 1, px: 1.2, borderBottom: `1px solid ${P.line}` }, '& td': { py: 1.2, px: 1.2, fontSize: 13.5, borderBottom: `1px solid ${P.line}` }, '& tbody tr': { cursor: 'pointer' }, '& tbody tr:hover': { bgcolor: P.beigePale } }} data-testid="quote-table">
            <thead><tr><th>Quotation</th><th>Customer</th><th>Project</th><th>Status</th><th style={{ textAlign: 'right' }}>Amount</th><th>Updated</th><th style={{ width: 44 }} /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} onClick={() => onOpen(r.id)}>
                  <td><b>{r.number}</b>{r.version > 1 && <Box component="span" sx={{ color: P.grey, ml: 0.6 }}>v{r.version}</Box>}</td>
                  <td><Box sx={{ fontWeight: 600 }}>{r.customerName || '—'}</Box><Box sx={{ fontSize: 12, color: P.grey }}>{r.customerPhone}</Box></td>
                  <td><Box>{r.projectName || '—'}</Box><Box sx={{ fontSize: 12, color: P.grey }}>{[projectTypeLabel(r.projectType), r.bhk].filter(Boolean).join(' · ')}</Box></td>
                  <td><StatusChip label={r.status} /></td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{inr(r.grandTotal)}</td>
                  <td style={{ color: P.grey, fontSize: 12.5 }}>{fmtDate(r.updatedAt)}</td>
                  <td><IconButton size="small" aria-label="Actions" onClick={(e) => { e.stopPropagation(); setMenu({ el: e.currentTarget, q: r }); }}><MoreIcon fontSize="small" /></IconButton></td>
                </tr>
              ))}
            </tbody>
          </Box>
        )}
      </Card>
      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        {menu && [
          <MenuItem key="v" onClick={() => { onOpen(menu.q.id, 4); setMenu(null); }}><ListItemIcon><ViewIcon fontSize="small" /></ListItemIcon>View</MenuItem>,
          menu.q.status === 'Draft' ? <MenuItem key="e" onClick={() => { onOpen(menu.q.id, 2); setMenu(null); }}><ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>Edit</MenuItem> : <MenuItem key="r" onClick={() => { acts.askRevise(menu.q); setMenu(null); }}><ListItemIcon><BranchIcon fontSize="small" /></ListItemIcon>Create revision</MenuItem>,
          <MenuItem key="c" onClick={() => { void acts.duplicate(menu.q); setMenu(null); }}><ListItemIcon><CopyIcon fontSize="small" /></ListItemIcon>Duplicate</MenuItem>,
          <MenuItem key="d" onClick={() => { void acts.download(menu.q); setMenu(null); }}><ListItemIcon><DownloadIcon fontSize="small" /></ListItemIcon>Download PDF</MenuItem>,
          <MenuItem key="s" onClick={() => { onOpen(menu.q.id, 4); setMenu(null); }}><ListItemIcon><ShareIcon fontSize="small" /></ListItemIcon>Share</MenuItem>,
          <MenuItem key="x" disabled={menu.q.status === 'Approved'} onClick={() => { acts.askDelete(menu.q); setMenu(null); }} sx={{ color: P.red }}><ListItemIcon><DeleteIcon fontSize="small" sx={{ color: P.red }} /></ListItemIcon>Delete</MenuItem>,
        ]}
      </Menu>
      {acts.dialog}
    </Stack>
  );
}

/* ----------------------------- Follow-ups ----------------------------- */

function FollowUps({ onOpen }: { onOpen: (id: string, step?: number) => void }) {
  const list = useLoad(() => journeyApi.quotations({ status: 'Sent' }), []);
  const expired = useLoad(() => journeyApi.quotations({ status: 'Expired' }), []);
  const acts = useQuoteActions(() => void list.reload(), onOpen);
  const [mark, setMark] = useState<CodeQuotation | null>(null);
  const rows = useMemo(() => [...(list.data ?? []), ...(expired.data ?? [])].sort((a, b) => +new Date(a.nextFollowUpAt ?? '2999-01-01') - +new Date(b.nextFollowUpAt ?? '2999-01-01')), [list.data, expired.data]);
  const phone = !useMediaQuery('(min-width:1000px)');
  if (list.error) return <Alert severity="error">{list.error}</Alert>;
  const actions = (r: CodeQuotation) => (
    <Stack direction="row" spacing={0.6} justifyContent="flex-end" onClick={(e) => e.stopPropagation()}>
      <Tooltip title={r.customerPhone ? `Call ${r.customerPhone}` : 'No mobile number'}><span><IconButton size="small" component="a" href={r.customerPhone ? telLink(r.customerPhone) : undefined} disabled={!r.customerPhone} sx={{ border: `1px solid ${P.line}` }} aria-label="Call"><PhoneIcon fontSize="small" /></IconButton></span></Tooltip>
      <Tooltip title="Open WhatsApp with a message ready. You press send."><span><IconButton size="small" component="a" href={r.customerPhone ? whatsappLink(r.customerPhone, acts.shareText(r)) : undefined} target="_blank" rel="noopener noreferrer" disabled={!r.customerPhone} sx={{ border: `1px solid ${P.line}`, color: '#1f7a47' }} aria-label="WhatsApp"><WhatsAppIcon fontSize="small" /></IconButton></span></Tooltip>
      <Tooltip title="Download the PDF to share"><IconButton size="small" onClick={() => void acts.download(r)} sx={{ border: `1px solid ${P.line}` }} aria-label="Share PDF"><DownloadIcon fontSize="small" /></IconButton></Tooltip>
      <Button size="small" variant="outlined" color="inherit" startIcon={<DoneIcon />} onClick={() => setMark(r)} sx={{ borderColor: P.line, whiteSpace: 'nowrap' }} data-testid={`mark-${r.number}`}>Followed up</Button>
    </Stack>
  );
  return (
    <Stack spacing={2}>
      <Alert severity="info" icon={<CalendarIcon />} sx={{ bgcolor: P.beigePale, color: P.charcoal, '& .MuiAlert-icon': { color: P.beige } }}>Quotations waiting for the customer's answer. Calls and WhatsApp open on your phone only when you press them.</Alert>
      <Card>
        {!list.data && <Stack spacing={1}>{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} variant="rounded" height={52} />)}</Stack>}
        {list.data && !rows.length && <Typography sx={{ py: 5, textAlign: 'center', color: P.grey }}>Nothing to follow up. Sent quotations show here until the customer answers.</Typography>}
        {rows.length > 0 && phone && (
          <Stack spacing={1}>
            {rows.map((r) => (
              <Box key={r.id} sx={{ p: 1.4, border: `1px solid ${P.line}`, borderRadius: '12px' }} onClick={() => onOpen(r.id, 4)}>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}><Typography noWrap sx={{ fontWeight: 650 }}>{r.customerName}</Typography><Typography sx={{ fontSize: 12, color: P.grey }}>{r.number} · {inr(r.grandTotal)} · sent {fmtDate(r.sharedAt)}</Typography></Box>
                  <StatusChip label={r.status} />
                </Stack>
                <Stack direction="row" alignItems="center"><Box sx={{ flex: 1, fontSize: 12 }}>Next: <FollowDate iso={r.nextFollowUpAt} />{!r.nextFollowUpAt && '—'}</Box>{actions(r)}</Stack>
              </Box>
            ))}
          </Stack>
        )}
        {rows.length > 0 && !phone && (
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& th': { textAlign: 'left', fontSize: 12, color: P.grey, fontWeight: 600, py: 1, px: 1, borderBottom: `1px solid ${P.line}` }, '& td': { py: 1.1, px: 1, fontSize: 13.5, borderBottom: `1px solid ${P.line}` }, '& tbody tr:hover': { bgcolor: P.beigePale, cursor: 'pointer' } }} data-testid="followup-table">
            <thead><tr><th>Customer</th><th>Mobile</th><th style={{ textAlign: 'right' }}>Amount</th><th>Sent</th><th>Last follow-up</th><th>Next follow-up</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} onClick={() => onOpen(r.id, 4)}>
                  <td><Box sx={{ fontWeight: 600 }}>{r.customerName}</Box><Box sx={{ fontSize: 12, color: P.grey }}>{r.number}</Box></td>
                  <td>{r.customerPhone || '—'}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{inr(r.grandTotal)}</td>
                  <td style={{ fontSize: 12.5 }}>{fmtDate(r.sharedAt)}</td>
                  <td style={{ fontSize: 12.5 }}>{fmtDate(r.lastFollowUpAt)}{r.followUpNote && <Box sx={{ fontSize: 11.5, color: P.grey, maxWidth: 180 }} title={r.followUpNote}>{r.followUpNote.slice(0, 40)}{r.followUpNote.length > 40 ? '…' : ''}</Box>}</td>
                  <td>{r.nextFollowUpAt ? <FollowDate iso={r.nextFollowUpAt} /> : '—'}</td>
                  <td><StatusChip label={r.status} /></td>
                  <td>{actions(r)}</td>
                </tr>
              ))}
            </tbody>
          </Box>
        )}
      </Card>
      <MarkDialog q={mark} onClose={() => setMark(null)} onDone={() => { setMark(null); void list.reload(); void expired.reload(); }} />
      {acts.dialog}
    </Stack>
  );
}

function MarkDialog({ q, onClose, onDone }: { q: CodeQuotation | null; onClose: () => void; onDone: () => void }) {
  const notify = useNotify();
  const [note, setNote] = useState('');
  const [next, setNext] = useState('');
  const [status, setStatus] = useState<string>('');
  useEffect(() => {
    if (q) {
      setNote('');
      setStatus('');
      setNext(isoDay(new Date(Date.now() + 3 * 864e5)));
    }
  }, [q]);
  if (!q) return null;
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Followed up with {q.customerName}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.6} sx={{ mt: 0.5 }}>
          <TextField label="What did they say?" multiline minRows={2} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
          <TextField select label="Their answer" value={status} onChange={(e) => setStatus(e.target.value)}>
            <MenuItem value="">No change</MenuItem>
            {(['Viewed', 'Negotiation', 'Approved', 'Rejected'] as const).filter((s) => s !== q.status).map((s) => <MenuItem key={s} value={s}>{s === 'Negotiation' ? 'In negotiation' : s}</MenuItem>)}
          </TextField>
          {!['Approved', 'Rejected'].includes(status) && <TextField type="date" label="Next follow-up" InputLabelProps={{ shrink: true }} value={next} onChange={(e) => setNext(e.target.value)} />}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" sx={{ bgcolor: P.charcoal }} data-testid="mark-save" onClick={async () => {
          try {
            await journeyApi.quotationFollowUp(q.id, { done: true, note, next: ['Approved', 'Rejected'].includes(status) ? null : next ? new Date(`${next}T10:00:00+05:30`).toISOString() : null });
            if (status && OPEN.includes(q.status)) await journeyApi.setQuotationStatus(q.id, status as 'Viewed');
            notify('Follow-up recorded', 'success');
            onDone();
          } catch (e) {
            notify((e as Error).message, 'error');
          }
        }}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}
