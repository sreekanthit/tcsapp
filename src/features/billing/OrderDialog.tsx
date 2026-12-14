/**
 * One order: payments with their invoices, the payment schedule with reminders,
 * the client's message settings and the agreement.
 */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, Grid, IconButton, LinearProgress,
  Menu, MenuItem, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/CloseRounded';
import OpenIcon from '@mui/icons-material/OpenInNewRounded';
import SendIcon from '@mui/icons-material/SendRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import BellIcon from '@mui/icons-material/NotificationsActiveOutlined';
import { useNotify } from '../../components/common/Notifier';
import { fmtDateTime, KIND_LABEL, LANG_LABEL } from '../calling/labels';
import type { Lang } from '../calling/types';
import { AgreementPanel } from './AgreementPanel';
import { ScheduleEditor } from './ScheduleEditor';
import {
  billingApi, CHANNEL_NAME, fmtDay, inr, METHOD_LABEL, sendColor, sendText, today, type Channel, type Instalment, type OrderDetail, type PayMethod, type SendResult, type StepInput,
} from './api';

const STEP_CHIP: Record<Instalment['status'], { label: string; color: 'success' | 'warning' | 'default' }> = { paid: { label: 'Paid', color: 'success' }, part: { label: 'Part paid', color: 'warning' }, pending: { label: 'Pending', color: 'default' } };

export function OrderDialog({ orderId, isAdmin, onClose, onChanged }: { orderId: string | null; isAdmin: boolean; onClose: () => void; onChanged: () => void }) {
  const theme = useTheme();
  const small = useMediaQuery(theme.breakpoints.down('sm'));
  const notify = useNotify();
  const [o, setO] = useState<OrderDetail | null>(null);
  const [tab, setTab] = useState(0);
  const [error, setError] = useState('');

  const load = () => orderId && billingApi.order(orderId).then(setO).catch((e: Error) => setError(e.message));
  useEffect(() => {
    setO(null); setTab(0); setError('');
    void load();
  }, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps
  const changed = () => {
    void load();
    onChanged();
  };

  const s = o?.summary;
  return (
    <Dialog open={!!orderId} onClose={onClose} maxWidth="lg" fullWidth fullScreen={small}>
      <DialogTitle sx={{ pr: 6 }}>
        {o ? <>{o.title}<Typography variant="body2" color="text.secondary">{o.number} · {o.customer.name} · {o.customer.phone}{o.quotation ? ` · Quotation ${o.quotation.number}` : ''}</Typography></> : 'Order'}
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error">{error}</Alert>}
        {!o && !error && <Box sx={{ textAlign: 'center', py: 6 }}><CircularProgress /></Box>}
        {o && s && (
          <>
            <Grid container spacing={2} sx={{ mb: 1 }}>
              {[['Total (incl. GST)', inr(s.total)], ['Received', inr(s.received)], ['Pending balance', s.fullyPaid ? 'Fully paid' : inr(s.pending)], ['Next payment', s.next ? `${inr(s.next.remaining)}${s.next.dueDate ? ` · ${fmtDay(s.next.dueDate)}` : ''}` : '—']].map(([k, v]) => (
                <Grid item xs={6} md={3} key={k}><Typography variant="caption" color="text.secondary">{k}</Typography><Typography variant="h6" color={k === 'Next payment' && s.next?.overdue ? 'error' : undefined}>{v}</Typography></Grid>
              ))}
            </Grid>
            <LinearProgress variant="determinate" value={s.total ? Math.min(100, (s.received / s.total) * 100) : 0} sx={{ height: 8, borderRadius: 4, mb: 2 }} />
            {o.status !== 'active' && <Alert severity="info" sx={{ mb: 2 }}>This order is {o.status}. Reminders do not go for it.</Alert>}
            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" sx={{ mb: 2 }}>
              <Tab label="Payments & invoices" />
              <Tab label="Schedule & reminders" />
              <Tab label={`Agreement${o.agreement ? ` (${o.agreement.status})` : ''}`} />
              <Tab label="Order details" />
            </Tabs>
            {tab === 0 && <PaymentsTab o={o} isAdmin={isAdmin} onChanged={changed} />}
            {tab === 1 && <ScheduleTab o={o} onChanged={changed} />}
            {tab === 2 && <AgreementPanel order={o} isAdmin={isAdmin} onChanged={changed} />}
            {tab === 3 && <DetailsTab o={o} isAdmin={isAdmin} onChanged={changed} onDeleted={() => { notify('Order deleted', 'success'); onChanged(); onClose(); }} />}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Client consent (shared by the tabs) ---------------- */

function ClientMessages({ o, onChanged }: { o: OrderDetail; onChanged: () => void }) {
  const notify = useNotify();
  const c = o.client;
  const [email, setEmail] = useState(c?.email ?? o.customer.email ?? '');
  useEffect(() => setEmail(c?.email ?? o.customer.email ?? ''), [c?.email, o.customer.email]);
  const save = async (patch: { whatsapp?: boolean; email?: boolean }) => {
    try {
      await billingApi.consent(o.id, { ...patch, emailAddress: email.trim() || null });
      onChanged();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  if (c?.optedOut) return <Alert severity="warning" sx={{ mb: 2 }}>This client asked to stop messages, so no WhatsApp or email goes to them. Share invoices by hand if they ask.</Alert>;
  return (
    <Box sx={{ mb: 2, p: 1.5, borderRadius: 1, bgcolor: 'action.hover' }}>
      <Typography variant="body2" fontWeight={600}>The client agreed to get payment messages on</Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
        <FormControlLabel control={<Checkbox checked={!!c?.consentWhatsapp} onChange={(e) => save({ whatsapp: e.target.checked })} />} label={`WhatsApp (${o.customer.phone})`} />
        <FormControlLabel control={<Checkbox checked={!!c?.consentEmail} onChange={(e) => save({ email: e.target.checked })} disabled={!email.trim()} />} label="Email" />
        <TextField size="small" label="Email address" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => email.trim() !== (c?.email ?? '') && email.trim() && save({})} sx={{ minWidth: 240 }} />
      </Stack>
      <Typography variant="caption" color="text.secondary">Tick only what the client agreed to. Without a tick, that channel is skipped and the message is only saved on their history.</Typography>
    </Box>
  );
}

const SendChips = ({ list }: { list: SendResult[] }) => (
  <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>{list.map((r, i) => <Tooltip key={i} title={fmtDateTime(r.at)}><Chip size="small" variant="outlined" color={sendColor(r)} label={sendText(r)} /></Tooltip>)}</Stack>
);

/* ---------------- Payments ---------------- */

function PaymentsTab({ o, isAdmin, onChanged }: { o: OrderDetail; isAdmin: boolean; onChanged: () => void }) {
  const notify = useNotify();
  const s = o.summary;
  const [amount, setAmount] = useState<number>(s.next?.remaining ?? 0);
  const [day, setDay] = useState(today());
  const [method, setMethod] = useState<PayMethod>('upi');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [send, setSend] = useState<Record<Channel, boolean>>({ whatsapp: true, email: true });
  const [lang, setLang] = useState<Lang>(o.client?.language ?? 'en');
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ invoice: string; docUrl: string; sent: SendResult[] } | null>(null);
  const [menu, setMenu] = useState<{ el: HTMLElement; id: string } | null>(null);

  const record = async () => {
    setBusy(true);
    try {
      const r = await billingApi.recordPayment(o.id, { amount, receivedAt: day, method, reference: reference.trim() || undefined, note: note.trim() || undefined, send: (Object.keys(send) as Channel[]).filter((c) => send[c]), language: lang });
      setLast({ invoice: r.payment.invoiceNumber, docUrl: r.payment.docUrl, sent: r.sent });
      setAmount(r.order.summary.next?.remaining ?? 0);
      setReference(''); setNote('');
      notify(`Invoice ${r.payment.invoiceNumber} raised`, 'success');
      onChanged();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const resend = async (id: string, ch: Channel) => {
    setMenu(null);
    try {
      const r = await billingApi.resendInvoice(id, [ch], lang);
      notify(sendText(r.sent[0]), r.sent[0].status === 'sent' ? 'success' : 'info');
      onChanged();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  const remove = async (id: string) => {
    if (!window.confirm('Delete this payment and its invoice?')) return;
    try {
      await billingApi.deletePayment(id);
      onChanged();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  const latestId = [...o.payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.id;

  return (
    <Box>
      <ClientMessages o={o} onChanged={onChanged} />
      {!s.fullyPaid && o.status !== 'cancelled' && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle1" fontWeight={600} gutterBottom>Record a payment</Typography>
          <Grid container spacing={1.5}>
            <Grid item xs={6} sm={3}><TextField fullWidth size="small" label="Amount received (₹)" type="number" value={amount || ''} onChange={(e) => setAmount(Number(e.target.value))} helperText={`Pending ${inr(s.pending)}`} /></Grid>
            <Grid item xs={6} sm={3}><TextField fullWidth size="small" label="Received on" type="date" value={day} onChange={(e) => setDay(e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
            <Grid item xs={6} sm={3}>
              <TextField select fullWidth size="small" label="Mode" value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
                {(Object.keys(METHOD_LABEL) as PayMethod[]).map((m) => <MenuItem key={m} value={m}>{METHOD_LABEL[m]}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={3}><TextField fullWidth size="small" label="UTR / cheque no. (optional)" value={reference} onChange={(e) => setReference(e.target.value)} /></Grid>
            <Grid item xs={12}><TextField fullWidth size="small" label="Note on the invoice (optional)" value={note} onChange={(e) => setNote(e.target.value)} /></Grid>
          </Grid>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} sx={{ mt: 1 }}>
            <Typography variant="body2">Send the invoice to the client on</Typography>
            <FormControlLabel control={<Checkbox checked={send.whatsapp} onChange={(e) => setSend({ ...send, whatsapp: e.target.checked })} />} label="WhatsApp" />
            <FormControlLabel control={<Checkbox checked={send.email} onChange={(e) => setSend({ ...send, email: e.target.checked })} />} label="Email" />
            <TextField select size="small" label="Language" value={lang} onChange={(e) => setLang(e.target.value as Lang)} sx={{ minWidth: 120 }}>
              {(['en', 'te', 'hi'] as Lang[]).map((l) => <MenuItem key={l} value={l}>{LANG_LABEL[l]}</MenuItem>)}
            </TextField>
            <Box flex={1} />
            <Button variant="contained" onClick={record} disabled={busy || !(amount > 0)}>Save payment & raise invoice</Button>
          </Stack>
          {amount > 0 && <Typography variant="caption" color="text.secondary">The invoice will show {inr(amount)} received on {fmtDay(day)} and a pending balance of {inr(Math.max(0, s.pending - amount))}.</Typography>}
          {last && (
            <Alert severity="success" sx={{ mt: 1.5 }} action={<Button size="small" href={last.docUrl} target="_blank" rel="noopener" startIcon={<OpenIcon />}>Open invoice</Button>}>
              Invoice {last.invoice} raised.{last.sent.length > 0 && <Box sx={{ mt: 0.5 }}><SendChips list={last.sent} /></Box>}
            </Alert>
          )}
        </Box>
      )}
      {s.fullyPaid && <Alert severity="success" sx={{ mb: 2 }}>Fully paid.</Alert>}

      <Typography variant="subtitle1" fontWeight={600} gutterBottom>Payments and invoices</Typography>
      {!o.payments.length ? <Typography color="text.secondary">No payments yet.</Typography> : (
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><TableCell>Invoice</TableCell><TableCell>Received on</TableCell><TableCell align="right">Amount</TableCell><TableCell align="right">Received to date</TableCell><TableCell align="right">Balance</TableCell><TableCell>Messages</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {[...o.payments].reverse().map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{p.invoiceNumber}<Typography variant="caption" display="block" color="text.secondary">{METHOD_LABEL[p.method]}{p.reference ? ` · ${p.reference}` : ''}</Typography></TableCell>
                  <TableCell>{fmtDay(p.receivedAt)}</TableCell>
                  <TableCell align="right">{inr(p.amount)}</TableCell>
                  <TableCell align="right">{inr(p.receivedToDate)}</TableCell>
                  <TableCell align="right">{inr(p.balanceAfter)}</TableCell>
                  <TableCell>{p.messages.length ? <SendChips list={p.messages.slice(-2)} /> : <Typography variant="caption" color="text.secondary">Not sent</Typography>}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Open / print invoice"><IconButton size="small" href={p.docUrl} target="_blank" rel="noopener"><OpenIcon fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title="Send invoice to the client"><IconButton size="small" onClick={(e) => setMenu({ el: e.currentTarget, id: p.id })}><SendIcon fontSize="small" /></IconButton></Tooltip>
                    {isAdmin && p.id === latestId && <Tooltip title="Delete (only the latest payment)"><IconButton size="small" onClick={() => remove(p.id)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        {(['whatsapp', 'email'] as Channel[]).map((c) => <MenuItem key={c} onClick={() => menu && resend(menu.id, c)}>Send on {CHANNEL_NAME[c]}</MenuItem>)}
      </Menu>
      <MessageHistory o={o} />
    </Box>
  );
}

function MessageHistory({ o }: { o: OrderDetail }) {
  if (!o.messages.length) return null;
  return (
    <Box sx={{ mt: 3 }}>
      <Typography variant="subtitle1" fontWeight={600} gutterBottom>Messages to the client</Typography>
      <Stack spacing={1}>
        {o.messages.slice(0, 12).map((m) => (
          <Box key={m.id} sx={{ p: 1, border: 1, borderColor: 'divider', borderRadius: 1 }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography variant="body2" fontWeight={600}>{KIND_LABEL[m.kind] ?? m.kind}</Typography>
              <Chip size="small" label={CHANNEL_NAME[m.channel as Channel] ?? m.channel} />
              <Chip size="small" color={m.status === 'blocked' ? 'warning' : m.mode === 'live' ? 'success' : 'default'} label={m.status === 'blocked' ? `Not sent: ${m.blockedReason}` : m.mode === 'live' ? 'Sent' : 'Saved only (test mode)'} />
              <Typography variant="caption" color="text.secondary">{fmtDateTime(m.createdAt)}{m.triggeredBy === 'auto' ? ' · automatic' : ''}</Typography>
            </Stack>
            {m.messageText && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>{m.messageText}</Typography>}
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

/* ---------------- Schedule and reminders ---------------- */

function ScheduleTab({ o, onChanged }: { o: OrderDetail; onChanged: () => void }) {
  const notify = useNotify();
  const s = o.summary;
  const [edit, setEdit] = useState<StepInput[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const remind = async (i: Instalment) => {
    setBusy(i.id);
    try {
      const r = await billingApi.remind(i.id, ['whatsapp', 'email']);
      notify(r.results.map(sendText).join(' · '), r.results.some((x) => x.status === 'sent') ? 'success' : 'info');
      onChanged();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };
  const save = async () => {
    if (!edit) return;
    setBusy('save');
    try {
      await billingApi.updateOrder(o.id, { instalments: edit });
      setEdit(null);
      notify('Payment schedule saved', 'success');
      onChanged();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };
  const toggle = async (on: boolean) => {
    try {
      await billingApi.updateOrder(o.id, { remindersOn: on });
      onChanged();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  return (
    <Box>
      <ClientMessages o={o} onChanged={onChanged} />
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} sx={{ mb: 1 }}>
        <FormControlLabel control={<Switch checked={o.remindersOn} onChange={(e) => toggle(e.target.checked)} />} label="Send payment reminders for this order automatically" />
        {!edit && <Button onClick={() => setEdit(s.instalments.map((i) => ({ id: i.id, label: i.label, amount: i.amount, dueDate: i.dueDate })))}>Edit schedule</Button>}
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
        Automatic reminders go a few days before each due date and again while it is overdue, in calling hours, only when test mode is off. Change the days on the AI Calling Setup page.
      </Typography>
      {s.scheduleMismatch && !edit && <Alert severity="warning" sx={{ mb: 1.5 }}>The payment steps add up to {inr(s.scheduleTotal)}, but the total is {inr(s.total)}. Edit the schedule.</Alert>}
      {edit ? (
        <Box>
          <ScheduleEditor steps={edit} total={s.total} onChange={setEdit} />
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Money already received counts against the steps from the top, so keep the paid steps first.</Typography>
          <Stack direction="row" spacing={1} justifyContent="flex-end" sx={{ mt: 1 }}>
            <Button onClick={() => setEdit(null)}>Cancel</Button>
            <Button variant="contained" onClick={save} disabled={busy === 'save'}>Save schedule</Button>
          </Stack>
        </Box>
      ) : (
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><TableCell>Payment step</TableCell><TableCell>Due date</TableCell><TableCell align="right">Amount</TableCell><TableCell align="right">Paid</TableCell><TableCell>Status</TableCell><TableCell>Reminders</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {s.instalments.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>{i.label}</TableCell>
                  <TableCell>{fmtDay(i.dueDate)}</TableCell>
                  <TableCell align="right">{inr(i.amount)}</TableCell>
                  <TableCell align="right">{inr(i.paid)}</TableCell>
                  <TableCell>
                    <Chip size="small" color={STEP_CHIP[i.status].color} label={i.status === 'part' ? `Part paid, ${inr(i.remaining)} left` : STEP_CHIP[i.status].label} />
                    {i.overdue && <Chip size="small" color="error" label="Overdue" sx={{ ml: 0.5 }} />}
                  </TableCell>
                  <TableCell><Typography variant="caption" color="text.secondary">{i.lastReminderAt ? `Last ${fmtDateTime(i.lastReminderAt)}` : '—'}</Typography></TableCell>
                  <TableCell align="right">
                    {i.status !== 'paid' && (
                      <Tooltip title="Send a reminder for this payment now (WhatsApp and email)">
                        <span><Button size="small" startIcon={<BellIcon />} onClick={() => remind(i)} disabled={busy === i.id}>Remind</Button></span>
                      </Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <MessageHistory o={o} />
    </Box>
  );
}

/* ---------------- Order details ---------------- */

function DetailsTab({ o, isAdmin, onChanged, onDeleted }: { o: OrderDetail; isAdmin: boolean; onChanged: () => void; onDeleted: () => void }) {
  const notify = useNotify();
  const [f, setF] = useState({ title: o.title, total: o.total, status: o.status, startDate: o.startDate ?? '', siteAddress: o.siteAddress ?? '', notes: o.notes, gstIncluded: o.gstIncluded });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await billingApi.updateOrder(o.id, { ...f, startDate: f.startDate || null, siteAddress: f.siteAddress.trim() || null });
      notify('Order saved', 'success');
      onChanged();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm('Delete this order?')) return;
    try {
      await billingApi.deleteOrder(o.id);
      onDeleted();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  return (
    <Box>
      <Grid container spacing={2}>
        <Grid item xs={12} sm={8}><TextField fullWidth label="Work" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Grid>
        <Grid item xs={12} sm={4}><TextField fullWidth type="number" label="Total contract value (₹)" value={f.total} onChange={(e) => setF({ ...f, total: Number(e.target.value) })} helperText="Change the schedule to match" /></Grid>
        <Grid item xs={12} sm={8}><TextField fullWidth label="Site address" value={f.siteAddress} onChange={(e) => setF({ ...f, siteAddress: e.target.value })} /></Grid>
        <Grid item xs={6} sm={2}><TextField fullWidth type="date" label="Planned start" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} InputLabelProps={{ shrink: true }} /></Grid>
        <Grid item xs={6} sm={2}>
          <TextField select fullWidth label="Status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as typeof f.status })}>
            <MenuItem value="active">Active</MenuItem><MenuItem value="completed">Completed</MenuItem><MenuItem value="cancelled">Cancelled</MenuItem>
          </TextField>
        </Grid>
        <Grid item xs={12}><FormControlLabel control={<Switch checked={f.gstIncluded} onChange={(e) => setF({ ...f, gstIncluded: e.target.checked })} />} label="The total includes GST" /></Grid>
        <Grid item xs={12}><TextField fullWidth multiline minRows={2} label="Notes (only for the team)" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Grid>
      </Grid>
      <Divider sx={{ my: 2 }} />
      <DialogActions sx={{ px: 0 }}>
        {isAdmin && <Button color="error" onClick={remove} disabled={o.payments.length > 0}>Delete order</Button>}
        <Box flex={1} />
        <Button variant="contained" onClick={save} disabled={busy}>Save</Button>
      </DialogActions>
      {isAdmin && o.payments.length > 0 && <Typography variant="caption" color="text.secondary">An order with payments cannot be deleted; set it to Cancelled instead, so its invoices stay on record.</Typography>}
    </Box>
  );
}
