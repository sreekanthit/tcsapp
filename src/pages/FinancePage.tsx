/**
 * Finance: payments dashboard for all site projects.
 * Money in comes from Billing & Invoices (client orders, schedules and payments).
 * Money out comes from purchase orders and site expenses.
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Button, Card, IconButton, InputAdornment, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow,
  Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/SearchRounded';
import RefreshIcon from '@mui/icons-material/RefreshRounded';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import { useAppSelector } from '../hooks/store';
import { useNotify } from '../components/common/Notifier';
import { ACCENT, ErrorNote, Loading, PageHeader, Person, Pill, STAGE_COLOR, tableHead } from '../components/ops/ui';
import { PayDialog } from '../components/ops/dialogs';
import { STAGE_LABEL, fmtDay, opsApi, opsError, rupees, short, type Finance, type PurchaseOrder } from '../features/ops/api';
import { brand } from '../theme';

type TabId = 'payments' | 'receivables' | 'payables' | 'tds' | 'approvals';
const IN_BG = '#eef7f1';
const OUT_BG = '#fdf2f3';

function Figure({ value, label, dot }: { value: string; label: string; dot?: string }) {
  return (
    <Box>
      <Typography sx={{ fontWeight: 700, fontSize: 18, whiteSpace: 'nowrap' }}>{value}</Typography>
      <Stack direction="row" spacing={0.6} alignItems="center">
        {dot && <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: dot }} />}
        <Typography variant="caption" color="text.secondary" noWrap>{label}</Typography>
      </Stack>
    </Box>
  );
}

function SummaryCard({ tag, tagColor, children }: { tag?: string; tagColor?: string; children: React.ReactNode }) {
  return (
    <Card sx={{ p: 2, position: 'relative' }}>
      {tag && <Box sx={{ position: 'absolute', top: 10, right: 12, px: 1, py: 0.2, borderRadius: 1, fontSize: 11, fontWeight: 700, color: tagColor, bgcolor: `${tagColor}1a`, border: `1px solid ${tagColor}55` }}>{tag}</Box>}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.5, pt: tag ? 2 : 0, alignItems: 'end' }}>{children}</Box>
    </Card>
  );
}

function csv(f: Finance) {
  const head = ['Client', 'Project', 'Order', 'Stage', 'Project value', 'Funds received', 'Total receivables', 'Receivable dues', 'Estimated expenses', 'Disbursed', 'Total payables', 'Payables dues', 'Cash', 'Expected P&L'];
  const lines = f.rows.map((r) => [r.customer.name, r.title, r.number, STAGE_LABEL[r.stage], r.money.projectValue, r.money.fundsReceived, r.money.totalReceivables, r.money.receivableDues,
    r.money.estExpenses, r.money.disbursed, r.money.totalPayables, r.money.payableDues, r.money.cash, r.money.expectedPL]);
  const text = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = `cubik-spaces-payments-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

export default function FinancePage() {
  const nav = useNavigate();
  const notify = useNotify();
  const isAdmin = useAppSelector((s) => s.auth.user?.role === 'admin');
  const [f, setF] = useState<Finance | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<TabId>('payments');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [per, setPer] = useState(25);
  const [paying, setPaying] = useState<PurchaseOrder | null>(null);
  const [updated, setUpdated] = useState<Date | null>(null);

  const load = () => opsApi.finance().then((d) => { setF(d); setUpdated(new Date()); }).catch((e) => setError(opsError(e)));
  useEffect(() => { void load(); }, []);

  const has = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase());
  const rows = useMemo(() => (f?.rows ?? []).filter((r) => has(`${r.customer.name} ${r.title} ${r.number}`)), [f, q]); // eslint-disable-line react-hooks/exhaustive-deps

  const approve = async (po: PurchaseOrder, state: 'approved' | 'cancelled') => {
    try { await opsApi.updatePurchase(po.id, { state }); notify(`${po.number} ${state === 'approved' ? 'approved' : 'rejected'}`, 'success'); void load(); } catch (e) { notify(opsError(e), 'error'); }
  };

  const t = f?.totals;
  return (
    <Box>
      <PageHeader title="Payments dashboard" sub="Money in from Billing & Invoices, money out from purchase orders and site expenses."
        actions={<>
          <Button variant="outlined" onClick={() => nav('/billing')}>Billing & invoices</Button>
          {f && <Tooltip title="Download as Excel (CSV)"><IconButton onClick={() => csv(f)}><DownloadIcon /></IconButton></Tooltip>}
          <Tooltip title="Refresh"><IconButton onClick={load}><RefreshIcon /></IconButton></Tooltip>
          {updated && <Typography variant="caption" color="text.secondary">Updated {updated.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</Typography>}
        </>} />
      {error ? <ErrorNote text={error} /> : !f || !t ? <Loading /> : (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '0.9fr 1.1fr 1.1fr' }, gap: 2, mb: 2 }}>
            <SummaryCard>
              <Figure value={String(t.projects)} label="Total projects" />
              <Figure value={short(t.expectedPL)} label="Expected P&L" />
              <Figure value={short(t.projectValue)} label="Project value" />
            </SummaryCard>
            <SummaryCard tag="Inflow" tagColor={ACCENT.blue}>
              <Figure value={short(t.totalReceivables)} label="Total receivables" dot={ACCENT.green} />
              <Figure value={short(t.fundsReceived)} label="Funds received" dot={ACCENT.blue} />
              <Figure value={short(t.receivableDues)} label="Receivable dues" dot={ACCENT.purple} />
            </SummaryCard>
            <SummaryCard tag="Outflow" tagColor={ACCENT.amber}>
              <Figure value={short(t.estExpenses)} label="Est. expenses" dot={ACCENT.red} />
              <Figure value={short(t.disbursed)} label="Disbursed" dot={ACCENT.purple} />
              <Figure value={short(t.payableDues)} label="Payables due" dot={ACCENT.amber} />
            </SummaryCard>
          </Box>

          <Card>
            <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} sx={{ px: 2, borderBottom: `1px solid ${brand.line}` }}>
              <Tabs value={tab} onChange={(_, v) => { setTab(v); setPage(0); }} variant="scrollable">
                <Tab value="payments" label="Payments" /><Tab value="receivables" label={`Receivables (${f.receivables.length})`} />
                <Tab value="payables" label={`Payables (${f.payables.length})`} /><Tab value="tds" label="TDS deductions" />
                <Tab value="approvals" label={`Approvals (${f.approvals.length})`} />
              </Tabs>
              <TextField size="small" placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} sx={{ my: 1 }}
                slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
            </Stack>

            {tab === 'payments' && (
              <>
                <TableContainer>
                  <Table size="small" sx={{ '& td, & th': { borderRight: `1px solid ${brand.line}`, fontSize: 13 } }}>
                    <TableHead>
                      <TableRow>
                        {[['Client', 0], ['Project', 0], ['Project value (₹)', 0], ['Funds received (₹)', 1], ['Total receivables (₹)', 1], ['Receivable dues (₹)', 1],
                          ['Estimated expenses (₹)', 2], ['Disbursed (₹)', 2], ['Total payables (₹)', 2], ['Payables dues (₹)', 2], ['Cash (₹)', 0], ['Expected P&L (₹)', 0]].map(([h, k]) => (
                          <TableCell key={h} sx={{ ...tableHead, textTransform: 'none', letterSpacing: 0, fontSize: 12, lineHeight: 1.3, whiteSpace: 'normal', minWidth: 92, textAlign: 'center', bgcolor: k === 1 ? IN_BG : k === 2 ? OUT_BG : brand.ivory }}>{h}</TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {rows.slice(page * per, page * per + per).map((r) => {
                        const m = r.money;
                        const c = (v: number, bg?: string, color?: string) => <TableCell sx={{ textAlign: 'center', bgcolor: bg, color, whiteSpace: 'nowrap' }}>{Math.round(v).toLocaleString('en-IN')}</TableCell>;
                        return (
                          <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => nav(`/site-projects/${r.id}`)}>
                            <TableCell sx={{ minWidth: 170 }}><Person name={r.customer.name} sub={r.customer.city ?? undefined} /></TableCell>
                            <TableCell sx={{ minWidth: 220 }}><Typography variant="body2" sx={{ fontWeight: 600 }}>{r.title}</Typography><Pill label={STAGE_LABEL[r.stage]} color={STAGE_COLOR[r.stage]} /></TableCell>
                            {c(m.projectValue)}
                            {c(m.fundsReceived, IN_BG)}{c(m.totalReceivables, IN_BG)}{c(m.receivableDues, IN_BG, m.receivableDues > 0 ? ACCENT.red : undefined)}
                            {c(m.estExpenses, OUT_BG)}{c(m.disbursed, OUT_BG)}{c(m.totalPayables, OUT_BG)}{c(m.payableDues, OUT_BG, m.payableDues > 0 ? ACCENT.amber : undefined)}
                            {c(m.cash, undefined, m.cash < 0 ? ACCENT.red : ACCENT.green)}{c(m.expectedPL, undefined, m.expectedPL < 0 ? ACCENT.red : undefined)}
                          </TableRow>
                        );
                      })}
                      {rows.length === 0 && <TableRow><TableCell colSpan={12} sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>{f.rows.length ? 'Nothing matches.' : 'No client orders yet. Create one in Billing & invoices and it shows here.'}</TableCell></TableRow>}
                    </TableBody>
                  </Table>
                </TableContainer>
                <TablePagination component="div" count={rows.length} page={page} rowsPerPage={per} rowsPerPageOptions={[10, 25, 50]} labelRowsPerPage="Items per page"
                  onPageChange={(_, p) => setPage(p)} onRowsPerPageChange={(e) => { setPer(Number(e.target.value)); setPage(0); }} />
              </>
            )}

            {tab === 'receivables' && (
              <Table size="small">
                <TableHead><TableRow>{['Client', 'Project', 'Instalment', 'Amount', 'Received', 'Pending', 'Due date'].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {f.receivables.filter((r) => has(`${r.client} ${r.project} ${r.label}`)).map((r, i) => (
                    <TableRow key={`${r.orderId}${i}`} hover sx={{ cursor: 'pointer', bgcolor: r.overdue ? OUT_BG : undefined }} onClick={() => nav(`/site-projects/${r.orderId}`)}>
                      <TableCell>{r.client}</TableCell><TableCell>{r.project}</TableCell><TableCell>{r.label}</TableCell>
                      <TableCell>{rupees(r.amount)}</TableCell><TableCell sx={{ color: ACCENT.green }}>{rupees(r.received)}</TableCell>
                      <TableCell sx={{ fontWeight: 700, color: r.pending > 0 ? ACCENT.red : 'text.secondary' }}>{rupees(r.pending)}</TableCell>
                      <TableCell>{fmtDay(r.dueDate)}{r.overdue && <Typography variant="caption" sx={{ color: ACCENT.red, display: 'block', fontWeight: 700 }}>Overdue</Typography>}</TableCell>
                    </TableRow>
                  ))}
                  {f.receivables.length === 0 && <TableRow><TableCell colSpan={7} sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>No pending client instalments.</TableCell></TableRow>}
                </TableBody>
              </Table>
            )}

            {tab === 'payables' && (
              <Table size="small">
                <TableHead><TableRow>{['Ref', 'For', 'Vendor', 'Project', 'Amount', 'Paid', 'Due', 'Due date', ''].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {f.payables.filter((p) => has(`${p.ref} ${p.title} ${p.vendor} ${p.project}`)).map((p) => (
                    <TableRow key={`${p.kind}${p.id}`}>
                      <TableCell><b>{p.ref}</b><Typography variant="caption" color="text.secondary" component="div">{p.kind === 'purchase' ? 'Purchase order' : 'Expense'}</Typography></TableCell>
                      <TableCell>{p.title}</TableCell><TableCell>{p.vendor}</TableCell><TableCell>{p.project}</TableCell>
                      <TableCell>{rupees(p.amount)}</TableCell><TableCell sx={{ color: ACCENT.green }}>{rupees(p.paid)}</TableCell>
                      <TableCell sx={{ fontWeight: 700, color: ACCENT.amber }}>{rupees(p.due)}</TableCell><TableCell>{fmtDay(p.dueDate)}</TableCell>
                      <TableCell>
                        {p.kind === 'purchase'
                          ? <Button size="small" onClick={async () => { const list = await opsApi.purchases(p.orderId ?? undefined); setPaying(list.find((x) => x.id === p.id) ?? null); }}>Pay</Button>
                          : <Button size="small" onClick={async () => { await opsApi.updateExpense(p.id, { paidAmount: p.paid + p.due }); notify('Marked paid', 'success'); void load(); }}>Mark paid</Button>}
                      </TableCell>
                    </TableRow>
                  ))}
                  {f.payables.length === 0 && <TableRow><TableCell colSpan={9} sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>Nothing owed to vendors.</TableCell></TableRow>}
                </TableBody>
              </Table>
            )}

            {tab === 'tds' && (
              <Table size="small">
                <TableHead><TableRow>{['Vendor', 'Payments', 'Paid to vendor', 'TDS deducted'].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {f.tds.filter((r) => has(r.vendor)).map((r) => (
                    <TableRow key={r.vendor}><TableCell>{r.vendor}</TableCell><TableCell>{r.entries}</TableCell><TableCell>{rupees(r.paid)}</TableCell><TableCell sx={{ fontWeight: 700 }}>{rupees(r.tds)}</TableCell></TableRow>
                  ))}
                  <TableRow><TableCell colSpan={3} sx={{ fontWeight: 700 }}>Total TDS to deposit</TableCell><TableCell sx={{ fontWeight: 700 }}>{rupees(t.tds)}</TableCell></TableRow>
                </TableBody>
              </Table>
            )}

            {tab === 'approvals' && (
              <Table size="small">
                <TableHead><TableRow>{['Order', 'Vendor', 'Project', 'Amount', 'Asked by', ''].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {f.approvals.map((po) => (
                    <TableRow key={po.id}>
                      <TableCell><b>{po.number}</b> · {po.title}</TableCell><TableCell>{po.vendor.name}</TableCell><TableCell>{po.order?.title ?? 'Office stock'}</TableCell>
                      <TableCell>{rupees(po.amount)}</TableCell><TableCell>{po.createdBy ?? '—'} · {fmtDay(po.createdAt)}</TableCell>
                      <TableCell>{isAdmin ? <Stack direction="row" spacing={1}><Button size="small" variant="contained" onClick={() => approve(po, 'approved')}>Approve</Button><Button size="small" color="error" onClick={() => approve(po, 'cancelled')}>Reject</Button></Stack> : <Typography variant="caption" color="text.secondary">Waiting for an admin</Typography>}</TableCell>
                    </TableRow>
                  ))}
                  {f.approvals.length === 0 && <TableRow><TableCell colSpan={6} sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>No orders waiting for approval.</TableCell></TableRow>}
                </TableBody>
              </Table>
            )}
          </Card>
        </>
      )}
      <PayDialog open={!!paying} po={paying} onClose={() => setPaying(null)} onSaved={() => { setPaying(null); notify('Payment saved', 'success'); void load(); }} />
    </Box>
  );
}
