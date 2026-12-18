/**
 * Offers: write an offer once and send it to customers who agreed to receive
 * offers, on WhatsApp or email. Customers who did not agree, said "not
 * interested", opted out or got an offer recently are left out automatically.
 */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, List, ListItem, ListItemText, MenuItem,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography, CircularProgress,
} from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import SendIcon from '@mui/icons-material/SendRounded';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { useAppSelector } from '../hooks/store';
import { callingApi, CallingError, needsServerMessage } from '../features/calling/api';
import { fmtDateTime, LANG_LABEL, SOURCE_LABEL, STATUS_LABEL } from '../features/calling/labels';
import { getMode } from '../services/api';
import type { Lang, Offer, OfferAudience, OfferPreview, Score } from '../features/calling/types';
import { BRAND } from '../features/brand';

type Draft = Pick<Offer, 'title' | 'text' | 'channel' | 'audience'> & { id?: string };

const EMPTY: Draft = { title: '', text: { en: '', te: '', hi: '' }, channel: 'whatsapp', audience: { statuses: ['New', 'Contacted', 'Qualified'] } };
const CHANNELS: Record<Offer['channel'], string> = { whatsapp: 'WhatsApp', email: 'Email', both: 'WhatsApp, or email if no WhatsApp' };
const SCORES: Score[] = ['HOT', 'WARM', 'COLD'];
const LANGS: Lang[] = ['en', 'te', 'hi'];
const AUDIENCE_STATUSES = Object.fromEntries(Object.entries(STATUS_LABEL).filter(([k]) => k !== 'DoNotCall' && k !== 'NotInterested'));

const preview = (lang: Lang, text: string) =>
  ({
    en: `Hi Ravi, ${text} – ${BRAND.name}. Reply STOP to stop offers.`,
    te: `నమస్కారం Ravi గారు, ${text} – ${BRAND.name}. ఆఫర్లు వద్దంటే STOP అని రిప్లై చేయండి.`,
    hi: `नमस्ते Ravi जी, ${text} – ${BRAND.name}. ऑफ़र बंद करने के लिए STOP लिखकर भेजें।`,
  })[lang];

function resultText(o: Offer) {
  const r = o.result;
  if (!r) return '—';
  const left = Object.values(r.leftOut ?? {}).reduce((a, b) => a + b, 0);
  const parts = [r.testMode ? `${r.test} in a test run (nothing sent)` : `${r.sent} sent`];
  if (r.failed) parts.push(`${r.failed} failed`);
  if (left) parts.push(`${left} left out`);
  return parts.join(' · ');
}

export default function OffersPage() {
  const notify = useNotify();
  const isAdmin = useAppSelector((s) => s.auth.user?.role === 'admin');
  const [offers, setOffers] = useState<Offer[]>([]);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState<Draft | null>(null);
  const [sendFor, setSendFor] = useState<Offer | null>(null);

  const load = () => callingApi.offers().then(setOffers).catch((e: CallingError) => setError(e.message));
  useEffect(() => {
    if (getMode() !== 'server') return setError(needsServerMessage);
    void load();
  }, []);

  const remove = async (o: Offer) => {
    try {
      await callingApi.deleteOffer(o.id);
      setOffers((x) => x.filter((y) => y.id !== o.id));
    } catch (e) {
      notify((e as CallingError).message, 'error');
    }
  };

  return (
    <>
      <PageHeader
        title="Offers"
        subtitle="Send an offer or new designs to customers who agreed to receive offers"
        actions={<Button variant="contained" startIcon={<AddIcon />} onClick={() => setEdit(structuredClone(EMPTY))}>New offer</Button>}
      />
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}
      <Alert severity="info" sx={{ mb: 2 }}>
        Offers go only to customers who said yes to offers (on a call, a form or the Follow up screen). Customers who opted out, said not interested or got an offer in the last few days are left out, and every message tells them how to stop.
      </Alert>
      <Card>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Offer</TableCell>
                <TableCell>Send by</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Result</TableCell>
                <TableCell>Created</TableCell>
                <TableCell align="right" />
              </TableRow>
            </TableHead>
            <TableBody>
              {offers.map((o) => (
                <TableRow key={o.id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>{o.title}</Typography>
                    <Typography variant="caption" color="text.secondary">{o.text.en}</Typography>
                  </TableCell>
                  <TableCell>{CHANNELS[o.channel]}</TableCell>
                  <TableCell>
                    <Chip size="small" color={o.status === 'sent' ? 'success' : 'default'} label={o.status === 'sent' ? `Sent ${fmtDateTime(o.sentAt)}` : o.status === 'sending' ? 'Sending…' : 'Draft'} />
                  </TableCell>
                  <TableCell>{resultText(o)}</TableCell>
                  <TableCell>{fmtDateTime(o.createdAt)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {o.status === 'draft' && (
                      <>
                        <Tooltip title="Edit"><IconButton size="small" onClick={() => setEdit({ id: o.id, title: o.title, text: { en: o.text.en, te: o.text.te ?? '', hi: o.text.hi ?? '' }, channel: o.channel, audience: o.audience ?? {} })}><EditIcon fontSize="small" /></IconButton></Tooltip>
                        <Tooltip title="Check who gets it, then send"><IconButton size="small" color="primary" onClick={() => setSendFor(o)}><SendIcon fontSize="small" /></IconButton></Tooltip>
                      </>
                    )}
                    {isAdmin && <Tooltip title="Delete"><IconButton size="small" onClick={() => void remove(o)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>}
                  </TableCell>
                </TableRow>
              ))}
              {!offers.length && (
                <TableRow><TableCell colSpan={6}><Typography color="text.secondary" sx={{ py: 2 }}>No offers yet. Use New offer to write one.</Typography></TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
      <OfferEditor draft={edit} onClose={() => setEdit(null)} onSaved={(o) => { setEdit(null); setOffers((x) => [o, ...x.filter((y) => y.id !== o.id)]); }} />
      <SendDialog offer={sendFor} canSend={isAdmin} onClose={() => setSendFor(null)} onSent={(o) => { setOffers((x) => x.map((y) => (y.id === o.id ? o : y))); }} />
    </>
  );
}

function OfferEditor({ draft, onClose, onSaved }: { draft: Draft | null; onClose: () => void; onSaved: (o: Offer) => void }) {
  const [d, setD] = useState<Draft | null>(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setD(draft);
    setError('');
  }, [draft]);
  if (!d) return null;

  const setA = <K extends keyof OfferAudience>(k: K, v: OfferAudience[K]) => setD({ ...d, audience: { ...d.audience, [k]: v } });
  const multi = (k: 'statuses' | 'sources' | 'languages' | 'scores', label: string, options: Record<string, string>) => (
    <Grid item xs={12} sm={6}>
      <TextField
        select fullWidth size="small" label={label} value={(d.audience[k] as string[] | undefined) ?? []}
        SelectProps={{ multiple: true, renderValue: (v) => ((v as string[]).length ? (v as string[]).map((x) => options[x] ?? x).join(', ') : 'Any') }}
        onChange={(e) => setA(k, (typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value) as never)}
        InputLabelProps={{ shrink: true }}
        helperText="Leave empty for any"
      >
        {Object.entries(options).map(([value, l]) => <MenuItem key={value} value={value}>{l}</MenuItem>)}
      </TextField>
    </Grid>
  );

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const body = {
        title: d.title.trim(), channel: d.channel,
        text: { en: d.text.en.trim(), ...(d.text.te?.trim() ? { te: d.text.te.trim() } : {}), ...(d.text.hi?.trim() ? { hi: d.text.hi.trim() } : {}) },
        audience: Object.fromEntries(Object.entries(d.audience).filter(([, v]) => (Array.isArray(v) ? v.length : !!v))) as OfferAudience,
      };
      onSaved(d.id ? await callingApi.updateOffer(d.id, body) : await callingApi.createOffer(body));
    } catch (e) {
      setError((e as CallingError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{d.id ? 'Edit offer' : 'New offer'}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={8}><TextField fullWidth size="small" label="Name (for you)" placeholder="e.g. December kitchen offer" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></Grid>
          <Grid item xs={12} sm={4}>
            <TextField select fullWidth size="small" label="Send by" value={d.channel} onChange={(e) => setD({ ...d, channel: e.target.value as Offer['channel'] })}>
              {Object.entries(CHANNELS).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
            </TextField>
          </Grid>
          {LANGS.map((l) => (
            <Grid item xs={12} key={l}>
              <TextField
                fullWidth multiline minRows={2} size="small" label={`Offer in ${LANG_LABEL[l]}${l === 'en' ? '' : ' (optional, else English is used)'}`}
                placeholder={l === 'en' ? 'e.g. get 10% off on modular kitchens booked before 31 December' : ''}
                value={d.text[l] ?? ''} onChange={(e) => setD({ ...d, text: { ...d.text, [l]: e.target.value } })} inputProps={{ maxLength: 500 }}
                helperText={d.text[l]?.trim() ? `Customer sees: ${preview(l, d.text[l]!.trim())}` : undefined}
              />
            </Grid>
          ))}
          <Grid item xs={12}><Typography variant="subtitle2" sx={{ mt: 1 }}>Who should get it</Typography></Grid>
          {multi('statuses', 'Lead status', AUDIENCE_STATUSES)}
          {multi('sources', 'Came from', SOURCE_LABEL)}
          {multi('languages', 'Language', { en: 'English', te: 'Telugu', hi: 'Hindi' })}
          {multi('scores', 'Score', Object.fromEntries(SCORES.map((s) => [s, s])))}
          <Grid item xs={6}><TextField fullWidth size="small" type="date" label="Added from" InputLabelProps={{ shrink: true }} value={d.audience.createdFrom ?? ''} onChange={(e) => setA('createdFrom', e.target.value || null)} helperText="e.g. only new customers" /></Grid>
          <Grid item xs={6}><TextField fullWidth size="small" type="date" label="Added until" InputLabelProps={{ shrink: true }} value={d.audience.createdTo ?? ''} onChange={(e) => setA('createdTo', e.target.value || null)} /></Grid>
        </Grid>
        {d.channel !== 'email' && (
          <Alert severity="info" sx={{ mt: 2 }}>WhatsApp offers go out with your approved marketing template (WHATSAPP_OFFER_TEMPLATE). Keep the offer to one line: WhatsApp does not allow line breaks inside a template value.</Alert>
        )}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={busy || d.title.trim().length < 2 || d.text.en.trim().length < 5} onClick={save}>Save draft</Button>
      </DialogActions>
    </Dialog>
  );
}

function SendDialog({ offer, canSend, onClose, onSent }: { offer: Offer | null; canSend: boolean; onClose: () => void; onSent: (o: Offer) => void }) {
  const notify = useNotify();
  const [p, setP] = useState<OfferPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Offer | null>(null);

  useEffect(() => {
    setP(null);
    setError('');
    setDone(null);
    if (offer) callingApi.previewOffer(offer.id).then(setP).catch((e: CallingError) => setError(e.message));
  }, [offer]);
  if (!offer) return null;

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const o = await callingApi.sendOffer(offer.id);
      setDone(o);
      onSent(o);
      notify(o.result?.testMode ? 'Test run finished. Nothing was sent.' : 'Offer sent', 'success');
    } catch (e) {
      setError((e as CallingError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Send “{offer.title}”</DialogTitle>
      <DialogContent dividers>
        {!p && !error && <CircularProgress size={24} />}
        {p && !done && (
          <Stack spacing={1.5}>
            <Typography>
              <b>{p.eligible}</b> of {p.matched} matching customers can get this offer
              {p.eligible ? ` (${p.whatsapp} on WhatsApp, ${p.email} by email).` : '.'}
            </Typography>
            {!!p.leftOut.length && (
              <Box>
                <Typography variant="subtitle2">Left out</Typography>
                <List dense disablePadding>
                  {p.leftOut.map((x) => <ListItem key={x.reason} disableGutters sx={{ py: 0 }}><ListItemText primary={`${x.count} · ${x.reason}`} /></ListItem>)}
                </List>
              </Box>
            )}
            {!!p.sample.length && (
              <Box>
                <Typography variant="subtitle2">Will get it</Typography>
                <Typography variant="body2" color="text.secondary">
                  {p.sample.map((x) => `${x.name} (${x.channel === 'email' ? 'email' : 'WhatsApp'}, ${LANG_LABEL[x.language] ?? x.language})`).join(', ')}
                  {p.eligible > p.sample.length ? ` and ${p.eligible - p.sample.length} more` : ''}
                </Typography>
              </Box>
            )}
            {p.testMode ? (
              <Alert severity="info">Test mode is on. A test run records each message on the customer's history and sends nothing. The offer stays a draft so you can send it for real later.</Alert>
            ) : (
              <Alert severity="warning">This sends real WhatsApp messages and emails to {p.eligible} customers. It cannot be undone.</Alert>
            )}
            {!canSend && <Alert severity="info">Only an admin can send offers.</Alert>}
          </Stack>
        )}
        {done && <Alert severity="success">{resultText(done)}</Alert>}
        {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{done ? 'Close' : 'Cancel'}</Button>
        {!done && canSend && p && (
          <Button variant="contained" startIcon={<SendIcon />} disabled={busy || !p.eligible} onClick={send}>
            {p.testMode ? `Test run for ${p.eligible}` : `Send to ${p.eligible} customers`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
