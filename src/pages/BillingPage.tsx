/**
 * Billing & invoices: each client order with its payment schedule. Recording a
 * payment raises an invoice (amount received, date, pending balance) that can go
 * to the client on WhatsApp and email. Payment reminders and the client agreement
 * live here too. Test mode (AI Calling Setup) keeps every message unsent.
 */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, Grid, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import BellIcon from '@mui/icons-material/NotificationsActiveOutlined';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { useAppSelector } from '../hooks/store';
import { needsServerMessage } from '../features/calling/api';
import { getMode } from '../services/api';
import { AGREEMENT_STATUS, billingApi, fmtDay, inr, sendText, type DueReminder, type Order } from '../features/billing/api';
import { NewOrderDialog } from '../features/billing/NewOrderDialog';
import { OrderDialog } from '../features/billing/OrderDialog';

type Totals = { total: number; received: number; pending: number; overdue: number };

export default function BillingPage() {
  const notify = useNotify();
  const isAdmin = useAppSelector((s) => s.auth.user?.role === 'admin');
  const [status, setStatus] = useState('active');
  const [orders, setOrders] = useState<Order[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [due, setDue] = useState<DueReminder[]>([]);
  const [rem, setRem] = useState<{ testMode: boolean; auto: boolean } | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const load = async () => {
    try {
      const [o, r] = await Promise.all([billingApi.orders(status === 'all' ? undefined : status), billingApi.dueReminders()]);
      setOrders(o.orders);
      setTotals(o.totals);
      setDue(r.due);
      setRem({ testMode: r.testMode, auto: r.auto });
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    if (getMode() !== 'server') return setError(needsServerMessage.replace('AI calling', 'Billing'));
    void load();
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const sendDue = async () => {
    setSending(true);
    try {
      const r = await billingApi.sendDueReminders();
      const parts = r.reminders.flatMap((x) => x.results.map((y) => `${x.customerName}: ${sendText(y)}`));
      notify(r.count ? `${r.count} reminder${r.count > 1 ? 's' : ''}. ${parts.slice(0, 4).join(' · ')}` : 'No reminders were due', r.reminders.some((x) => x.results.some((y) => y.status === 'sent')) ? 'success' : 'info');
      void load();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Billing & Invoices"
        subtitle="Payment schedules, invoices for every payment, payment reminders and client agreements"
        actions={<Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreating(true)} disabled={!!error && getMode() !== 'server'}>New order</Button>}
      />
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}
      {rem?.testMode && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Test mode is on: invoices, reminders and agreement messages are only saved on the client’s history, not sent. Turn it off on the AI Calling Setup page once WhatsApp or email is set up.
        </Alert>
      )}

      {totals && (
        <Grid container spacing={2} sx={{ mb: 2 }}>
          {[['Contract value', totals.total, undefined], ['Received', totals.received, 'success.main'], ['Pending', totals.pending, undefined], ['Overdue', totals.overdue, totals.overdue ? 'error.main' : undefined]].map(([k, v, c]) => (
            <Grid item xs={6} md={3} key={k as string}>
              <Card sx={{ p: 2 }}><Typography variant="caption" color="text.secondary">{k as string}</Typography><Typography variant="h5" color={c as string | undefined}>{inr(v as number)}</Typography></Card>
            </Grid>
          ))}
        </Grid>
      )}

      {due.length > 0 && (
        <Card sx={{ p: 2, mb: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={1} sx={{ mb: 1 }}>
            <Box>
              <Typography variant="subtitle1" fontWeight={600}>Payment reminders due today</Typography>
              <Typography variant="caption" color="text.secondary">
                {rem?.auto && !rem.testMode ? 'These go by themselves in calling hours. You can also send them now.' : 'Send them now, or turn on automatic reminders on the AI Calling Setup page.'}
              </Typography>
            </Box>
            <Button variant="outlined" startIcon={<BellIcon />} onClick={sendDue} disabled={sending}>Send due reminders now</Button>
          </Stack>
          <Stack spacing={0.5}>
            {due.map((d) => (
              <Stack key={`${d.instalmentId}-${d.type}`} direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Chip size="small" color={d.type === 'overdue' ? 'error' : 'warning'} label={d.type === 'overdue' ? `${d.daysLate} day${d.daysLate === 1 ? '' : 's'} overdue` : 'Due soon'} />
                <Typography variant="body2"><b>{d.customerName}</b> · {d.label} · {inr(d.amount)} · due {fmtDay(d.dueDate)}</Typography>
                <Button size="small" onClick={() => setOpen(d.orderId)}>Open</Button>
              </Stack>
            ))}
          </Stack>
        </Card>
      )}

      <Card>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ p: 2, pb: 1 }}>
          <Typography variant="subtitle1" fontWeight={600}>Orders</Typography>
          <TextField select size="small" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 150 }}>
            <MenuItem value="active">Active</MenuItem><MenuItem value="completed">Completed</MenuItem><MenuItem value="cancelled">Cancelled</MenuItem><MenuItem value="all">All</MenuItem>
          </TextField>
        </Stack>
        {!orders.length ? (
          <Typography color="text.secondary" sx={{ p: 2, pt: 0 }}>No orders yet. Press “New order” when a client confirms: pick the client and their quotation, and the payment schedule fills in.</Typography>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow><TableCell>Order</TableCell><TableCell>Client</TableCell><TableCell align="right">Total</TableCell><TableCell align="right">Received</TableCell><TableCell align="right">Pending</TableCell><TableCell>Next payment</TableCell><TableCell>Agreement</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {orders.map((o) => {
                  const n = o.summary.next;
                  return (
                    <TableRow key={o.id} hover onClick={() => setOpen(o.id)} sx={{ cursor: 'pointer' }}>
                      <TableCell>{o.title}<Typography variant="caption" display="block" color="text.secondary">{o.number}</Typography></TableCell>
                      <TableCell>{o.customer.name}<Typography variant="caption" display="block" color="text.secondary">{o.customer.phone}</Typography></TableCell>
                      <TableCell align="right">{inr(o.summary.total)}</TableCell>
                      <TableCell align="right">{inr(o.summary.received)}</TableCell>
                      <TableCell align="right">{o.summary.fullyPaid ? <Chip size="small" color="success" label="Fully paid" /> : inr(o.summary.pending)}</TableCell>
                      <TableCell>
                        {n ? <>{inr(n.remaining)} · {n.label}<Typography variant="caption" display="block" color={n.overdue ? 'error' : 'text.secondary'}>{n.dueDate ? `${n.overdue ? 'Was due' : 'Due'} ${fmtDay(n.dueDate)}` : 'No due date'}</Typography></> : '—'}
                      </TableCell>
                      <TableCell>{o.agreement ? <Chip size="small" color={AGREEMENT_STATUS[o.agreement.status].color} label={AGREEMENT_STATUS[o.agreement.status].label} /> : <Typography variant="caption" color="text.secondary">Not made</Typography>}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      <NewOrderDialog open={creating} onClose={() => setCreating(false)} onCreated={(o) => { setCreating(false); notify(`Order ${o.number} created`, 'success'); void load(); setOpen(o.id); }} />
      <OrderDialog orderId={open} isAdmin={isAdmin} onClose={() => setOpen(null)} onChanged={() => void load()} />
    </>
  );
}
