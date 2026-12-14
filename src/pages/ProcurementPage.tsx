/**
 * Procurement: purchase requests, orders, deliveries, stock received and vendors.
 * Anyone can raise a request; an admin approves it, then it moves Ordered → Accepted → Processing → Delivered.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  Box, Button, Card, IconButton, InputAdornment, Menu, MenuItem, Select, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import MoreIcon from '@mui/icons-material/MoreVertRounded';
import SearchIcon from '@mui/icons-material/SearchRounded';
import TrendIcon from '@mui/icons-material/TrendingUpRounded';
import AcceptIcon from '@mui/icons-material/EventAvailableOutlined';
import ClockIcon from '@mui/icons-material/AccessTimeRounded';
import PayIcon from '@mui/icons-material/PaymentsOutlined';
import { useAppSelector } from '../hooks/store';
import { useNotify } from '../components/common/Notifier';
import { ACCENT, ErrorNote, Loading, PageHeader, Person, Pill, Segmented, StatCard, tableHead } from '../components/ops/ui';
import { PayDialog, PurchaseDialog, VendorDialog } from '../components/ops/dialogs';
import {
  PO_STATE_LABEL, PO_STATES, fmtDay, opsApi, opsError, rupees, short, type PoState, type PurchaseOrder, type Vendor,
} from '../features/ops/api';
import { brand } from '../theme';

const STATE_COLOR: Record<PoState, string> = {
  requested: ACCENT.amber, approved: ACCENT.teal, ordered: ACCENT.blue, accepted: ACCENT.green, processing: ACCENT.purple, delivered: '#2e7d4f', cancelled: brand.muted,
};
const PAY_LABEL = { not_initiated: ['Not paid', ACCENT.blue], partial: ['Part paid', ACCENT.amber], completed: ['Paid', ACCENT.green] } as const;

/** Orders table used here and on a site project's Procurement tab. */
export function PoTable({ rows, isAdmin, onChanged, onEdit, onPay }: {
  rows: PurchaseOrder[]; isAdmin: boolean; onChanged: () => void; onEdit: (po: PurchaseOrder) => void; onPay: (po: PurchaseOrder) => void;
}) {
  const notify = useNotify();
  const [menu, setMenu] = useState<{ el: HTMLElement; po: PurchaseOrder } | null>(null);
  const setState = async (po: PurchaseOrder, state: PoState) => {
    try { await opsApi.updatePurchase(po.id, { state }); notify(`${po.number}: ${PO_STATE_LABEL[state]}`, 'success'); onChanged(); } catch (e) { notify(opsError(e), 'error'); }
  };
  const allowed = (po: PurchaseOrder) => PO_STATES.filter((s) => s === po.state || isAdmin || (s !== 'approved' && po.state !== 'requested'));
  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>{['S. no.', 'Order', 'Vendor', 'Purchase order', 'Payment', 'Created by', 'Delivery date', 'Order state', ''].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}</TableRow>
        </TableHead>
        <TableBody>
          {rows.map((po, i) => {
            const [pl, pc] = PAY_LABEL[po.paymentState];
            return (
              <TableRow key={po.id} sx={{ bgcolor: po.overdueDays > 0 ? '#fdf0f2' : undefined }}>
                <TableCell>{i + 1}.</TableCell>
                <TableCell sx={{ minWidth: 210 }}><Typography variant="body2" sx={{ fontWeight: 600 }}>{po.title}</Typography><Typography variant="caption" color="text.secondary">{po.order ? po.order.title : 'Office stock'}</Typography></TableCell>
                <TableCell sx={{ minWidth: 140 }}>{po.vendor.name}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}><Typography variant="body2" sx={{ fontWeight: 600 }}>{po.number}</Typography><Typography variant="caption" color="text.secondary">{rupees(po.amount)}</Typography></TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}><Stack direction="row" spacing={0.7} alignItems="center"><Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: pc }} /><Typography variant="body2">{pl}</Typography></Stack>
                  {po.paidAmount > 0 && po.paymentState !== 'completed' && <Typography variant="caption" color="text.secondary">{rupees(po.paidAmount)} paid</Typography>}</TableCell>
                <TableCell><Person name={po.createdBy ?? 'Team'} sub={fmtDay(po.createdAt)} /></TableCell>
                <TableCell>{fmtDay(po.deliveryDate)}{po.overdueDays > 0 && <Typography variant="caption" sx={{ color: ACCENT.red, display: 'block', fontWeight: 700 }}>{po.overdueDays} days late</Typography>}</TableCell>
                <TableCell>
                  <Select size="small" value={po.state} onChange={(e) => setState(po, e.target.value as PoState)}
                    sx={{ minWidth: 160, fontSize: 13, fontWeight: 600, color: STATE_COLOR[po.state], bgcolor: `${STATE_COLOR[po.state]}14`, '& fieldset': { border: 0 } }}>
                    {allowed(po).map((s) => <MenuItem key={s} value={s}>{PO_STATE_LABEL[s]}</MenuItem>)}
                  </Select>
                </TableCell>
                <TableCell><IconButton size="small" onClick={(e) => setMenu({ el: e.currentTarget, po })}><MoreIcon fontSize="small" /></IconButton></TableCell>
              </TableRow>
            );
          })}
          {rows.length === 0 && <TableRow><TableCell colSpan={9} sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>No orders here.</TableCell></TableRow>}
        </TableBody>
      </Table>
      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => { if (menu) onEdit(menu.po); setMenu(null); }}>Edit order</MenuItem>
        <MenuItem disabled={menu?.po.paymentState === 'completed' || menu?.po.state === 'requested'} onClick={() => { if (menu) onPay(menu.po); setMenu(null); }}>Record payment</MenuItem>
        {isAdmin && <MenuItem sx={{ color: ACCENT.red }} onClick={async () => { if (menu) { try { await opsApi.removePurchase(menu.po.id); onChanged(); } catch (e) { notify(opsError(e), 'error'); } } setMenu(null); }}>Delete</MenuItem>}
      </Menu>
    </TableContainer>
  );
}

type TabId = 'requests' | 'orders' | 'deliveries' | 'inventory' | 'vendors';

export default function ProcurementPage() {
  const notify = useNotify();
  const isAdmin = useAppSelector((s) => s.auth.user?.role === 'admin');
  const [tab, setTab] = useState<TabId>('orders');
  const [filter, setFilter] = useState<'approved' | 'pending' | 'items'>('approved');
  const [pos, setPos] = useState<PurchaseOrder[] | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [poOpen, setPoOpen] = useState(false);
  const [poEdit, setPoEdit] = useState<PurchaseOrder | null>(null);
  const [paying, setPaying] = useState<PurchaseOrder | null>(null);
  const [vOpen, setVOpen] = useState(false);
  const [vEdit, setVEdit] = useState<Vendor | null>(null);

  const load = () => Promise.all([opsApi.purchases(), opsApi.vendors()]).then(([p, v]) => { setPos(p); setVendors(v); }).catch((e) => setError(opsError(e)));
  useEffect(() => { void load(); }, []);

  const match = (po: PurchaseOrder) => !q || `${po.title} ${po.number} ${po.vendor.name} ${po.order?.title ?? ''}`.toLowerCase().includes(q.toLowerCase());
  const live = useMemo(() => (pos ?? []).filter((p) => p.state !== 'cancelled'), [pos]);
  const requests = live.filter((p) => p.state === 'requested');
  const approved = live.filter((p) => p.state !== 'requested');
  const accepted = approved.filter((p) => ['accepted', 'processing', 'delivered'].includes(p.state));
  const due = approved.filter((p) => p.overdueDays > 0);
  const pay = { not: approved.filter((p) => p.paymentState === 'not_initiated').length, part: approved.filter((p) => p.paymentState === 'partial').length, done: approved.filter((p) => p.paymentState === 'completed').length };
  const sum = (l: PurchaseOrder[]) => l.reduce((a, p) => a + p.amount, 0);

  const items = useMemo(() => {
    const map = new Map<string, { name: string; unit: string; ordered: number; received: number; value: number }>();
    approved.forEach((po) => po.items.forEach((it) => {
      const key = `${it.name.trim().toLowerCase()}|${it.unit ?? ''}`;
      const r = map.get(key) ?? { name: it.name.trim(), unit: it.unit ?? '', ordered: 0, received: 0, value: 0 };
      r.ordered += it.qty;
      if (po.state === 'delivered') { r.received += it.qty; r.value += it.qty * it.rate; }
      map.set(key, r);
    }));
    return [...map.values()].sort((a, b) => b.value - a.value);
  }, [approved]);

  const ordersShown = (filter === 'pending' ? requests : approved).filter(match);
  const delivering = approved.filter((p) => !['delivered', 'approved'].includes(p.state)).filter(match).sort((a, b) => (a.deliveryDate ?? '9').localeCompare(b.deliveryDate ?? '9'));

  const total = pay.not + pay.part + pay.done || 1;
  return (
    <Box>
      <PageHeader title="Procurement" sub="Purchase orders to vendors, for site projects or office stock."
        actions={<>
          <TextField size="small" placeholder="Search orders" value={q} onChange={(e) => setQ(e.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setPoEdit(null); setPoOpen(true); }}>{isAdmin ? 'Create order' : 'Request order'}</Button>
        </>} />
      {error ? <ErrorNote text={error} /> : !pos ? <Loading /> : (
        <>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, borderBottom: `1px solid ${brand.line}` }} variant="scrollable">
            <Tab value="requests" label={`Requests (${requests.length})`} /><Tab value="orders" label="Orders" /><Tab value="deliveries" label="Deliveries" />
            <Tab value="inventory" label="Inventory" /><Tab value="vendors" label={`Vendors (${vendors.length})`} />
          </Tabs>

          {tab === 'orders' && (
            <>
              <Box sx={{ mb: 2 }}><Segmented value={filter} onChange={setFilter} options={[{ id: 'approved', label: 'Approved orders' }, { id: 'pending', label: `Approval pending (${requests.length})` }]} /></Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2, mb: 2 }}>
                <StatCard label="Total orders" value={<>{approved.length} <Box component="span" sx={{ fontSize: 14, color: ACCENT.blue }}>{short(sum(approved))}</Box></>} color={ACCENT.blue} icon={<TrendIcon fontSize="small" />} />
                <StatCard label="Accepted orders" value={<>{accepted.length} <Box component="span" sx={{ fontSize: 14, color: ACCENT.green }}>{short(sum(accepted))}</Box></>} color={ACCENT.green} icon={<AcceptIcon fontSize="small" />} />
                <StatCard label="Orders late" value={<>{due.length} <Box component="span" sx={{ fontSize: 14, color: ACCENT.red }}>{short(sum(due))}</Box></>} color={ACCENT.red} icon={<ClockIcon fontSize="small" />} />
                <Card sx={{ p: 2, borderLeft: `4px solid ${ACCENT.purple}` }}>
                  <Stack direction="row" justifyContent="space-between"><Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>Payment status</Typography><PayIcon fontSize="small" sx={{ color: ACCENT.purple }} /></Stack>
                  <Stack direction="row" sx={{ height: 6, borderRadius: 3, overflow: 'hidden', my: 1.2, bgcolor: brand.cream }}>
                    <Box sx={{ width: `${(pay.not / total) * 100}%`, bgcolor: ACCENT.blue }} /><Box sx={{ width: `${(pay.part / total) * 100}%`, bgcolor: ACCENT.amber }} /><Box sx={{ width: `${(pay.done / total) * 100}%`, bgcolor: ACCENT.green }} />
                  </Stack>
                  <Stack direction="row" spacing={1.5}>{[['Not paid', pay.not, ACCENT.blue], ['Part', pay.part, ACCENT.amber], ['Paid', pay.done, ACCENT.green]].map(([l, n, c]) => (
                    <Typography key={l as string} variant="caption"><Box component="span" sx={{ color: c as string }}>●</Box> {l} ({n})</Typography>
                  ))}</Stack>
                </Card>
              </Box>
              <Card><PoTable rows={ordersShown} isAdmin={isAdmin} onChanged={load} onEdit={(po) => { setPoEdit(po); setPoOpen(true); }} onPay={setPaying} /></Card>
            </>
          )}

          {tab === 'requests' && (
            <Card>
              <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>{isAdmin ? 'Set a request to Approved, then Ordered once you place it with the vendor.' : 'Your requests wait here until an admin approves them.'}</Typography>
              <PoTable rows={requests.filter(match)} isAdmin={isAdmin} onChanged={load} onEdit={(po) => { setPoEdit(po); setPoOpen(true); }} onPay={setPaying} />
            </Card>
          )}

          {tab === 'deliveries' && (
            <Card>
              <Table size="small">
                <TableHead><TableRow>{['Order', 'Vendor', 'Project', 'Expected', 'State', ''].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {delivering.map((po) => (
                    <TableRow key={po.id} sx={{ bgcolor: po.overdueDays > 0 ? '#fdf0f2' : undefined }}>
                      <TableCell><b>{po.number}</b> · {po.title}</TableCell><TableCell>{po.vendor.name}</TableCell><TableCell>{po.order?.title ?? 'Office stock'}</TableCell>
                      <TableCell>{fmtDay(po.deliveryDate)}{po.overdueDays > 0 && <Typography variant="caption" sx={{ color: ACCENT.red, display: 'block' }}>{po.overdueDays} days late</Typography>}</TableCell>
                      <TableCell><Pill label={PO_STATE_LABEL[po.state]} color={STATE_COLOR[po.state]} /></TableCell>
                      <TableCell><Button size="small" variant="outlined" onClick={async () => { try { await opsApi.updatePurchase(po.id, { state: 'delivered' }); notify(`${po.number} delivered`, 'success'); void load(); } catch (e) { notify(opsError(e), 'error'); } }}>Mark delivered</Button></TableCell>
                    </TableRow>
                  ))}
                  {delivering.length === 0 && <TableRow><TableCell colSpan={6} sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>Nothing on the way.</TableCell></TableRow>}
                  {approved.filter((p) => p.state === 'delivered').slice(0, 10).map((po) => (
                    <TableRow key={po.id} sx={{ opacity: 0.7 }}>
                      <TableCell><b>{po.number}</b> · {po.title}</TableCell><TableCell>{po.vendor.name}</TableCell><TableCell>{po.order?.title ?? 'Office stock'}</TableCell>
                      <TableCell>{fmtDay(po.deliveredAt)}</TableCell><TableCell><Pill label="Delivered" color={STATE_COLOR.delivered} /></TableCell><TableCell />
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}

          {tab === 'inventory' && (
            <Card>
              <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Items from approved orders, added up by name. Received counts delivered orders.</Typography>
              <Table size="small">
                <TableHead><TableRow>{['Item', 'Unit', 'Ordered', 'Received', 'Pending', 'Received value'].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {items.filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase())).map((i) => (
                    <TableRow key={`${i.name}|${i.unit}`}>
                      <TableCell>{i.name}</TableCell><TableCell>{i.unit || '—'}</TableCell><TableCell>{i.ordered}</TableCell><TableCell sx={{ color: ACCENT.green }}>{i.received}</TableCell>
                      <TableCell sx={{ color: i.ordered > i.received ? ACCENT.amber : 'text.secondary' }}>{i.ordered - i.received}</TableCell><TableCell>{rupees(i.value)}</TableCell>
                    </TableRow>
                  ))}
                  {items.length === 0 && <TableRow><TableCell colSpan={6} sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>Add items to an order and they show here.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </Card>
          )}

          {tab === 'vendors' && (
            <Card>
              <Stack direction="row" justifyContent="flex-end" sx={{ p: 2 }}><Button startIcon={<AddIcon />} variant="outlined" onClick={() => { setVEdit(null); setVOpen(true); }}>Add vendor</Button></Stack>
              <Table size="small">
                <TableHead><TableRow>{['Vendor', 'Supplies', 'Phone', 'GSTIN', 'Orders', 'Ordered', 'Paid', ''].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {vendors.filter((v) => !q || v.name.toLowerCase().includes(q.toLowerCase())).map((v) => (
                    <TableRow key={v.id} hover>
                      <TableCell><Person name={v.name} sub={v.email ?? undefined} /></TableCell><TableCell>{v.category ?? '—'}</TableCell><TableCell>{v.phone ?? '—'}</TableCell><TableCell>{v.gstin ?? '—'}</TableCell>
                      <TableCell>{v.orders ?? 0}</TableCell><TableCell>{rupees(v.ordered ?? 0)}</TableCell><TableCell sx={{ color: ACCENT.green }}>{rupees(v.paid ?? 0)}</TableCell>
                      <TableCell><Tooltip title="Edit"><Button size="small" onClick={() => { setVEdit(v); setVOpen(true); }}>Edit</Button></Tooltip></TableCell>
                    </TableRow>
                  ))}
                  {vendors.length === 0 && <TableRow><TableCell colSpan={8} sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>No vendors yet.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </Card>
          )}
        </>
      )}
      <PurchaseDialog open={poOpen} edit={poEdit} onClose={() => setPoOpen(false)} onSaved={(po) => { setPoOpen(false); notify(`${po.number} saved${po.state === 'requested' ? ', waiting for approval' : ''}`, 'success'); void load(); }} />
      <PayDialog open={!!paying} po={paying} onClose={() => setPaying(null)} onSaved={() => { setPaying(null); notify('Payment saved', 'success'); void load(); }} />
      <VendorDialog open={vOpen} edit={vEdit} onClose={() => setVOpen(false)} onSaved={() => { setVOpen(false); void load(); }} />
    </Box>
  );
}
