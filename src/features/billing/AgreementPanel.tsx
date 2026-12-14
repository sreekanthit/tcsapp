/**
 * The client agreement: a draft made from the order, quotation and payment schedule.
 * The team edits it, shares it with the client to read, and both sign it themselves;
 * the app only records the date it was signed.
 */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Checkbox, IconButton, MenuItem, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import OpenIcon from '@mui/icons-material/OpenInNewRounded';
import SendIcon from '@mui/icons-material/SendRounded';
import { useNotify } from '../../components/common/Notifier';
import { LANG_LABEL } from '../calling/labels';
import type { Lang } from '../calling/types';
import { AGREEMENT_STATUS, billingApi, fmtDay, sendColor, sendText, today, type AgreementRow, type Channel, type OrderDetail, type Section, type SendResult } from './api';

export function AgreementPanel({ order, isAdmin, onChanged }: { order: OrderDetail; isAdmin: boolean; onChanged: () => void }) {
  const notify = useNotify();
  const a = order.agreement;
  const [sections, setSections] = useState<Section[]>(a?.sections ?? []);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [share, setShare] = useState(false);
  const [signed, setSigned] = useState(false);
  const [sent, setSent] = useState<SendResult[]>([]);

  useEffect(() => {
    setSections(a?.sections ?? []);
    setDirty(false);
  }, [a?.id, a?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (f: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try {
      await f();
      if (ok) notify(ok, 'success');
      onChanged();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!a) {
    return (
      <Box>
        <Typography sx={{ mb: 1 }}>Make the agreement from this order. It fills in the client, site, contract value, payment schedule, materials and warranty from your settings. You can change every line before sharing it.</Typography>
        <Alert severity="info" sx={{ mb: 2 }}>The agreement is a draft for you and the client to read and sign yourselves. It is a starting template, not legal advice: have a lawyer look at it once, then reuse it.</Alert>
        <Button variant="contained" disabled={busy} onClick={() => run(() => billingApi.createAgreement(order.id), 'Agreement draft made')}>Make agreement draft</Button>
      </Box>
    );
  }

  const locked = a.status === 'signed' || a.status === 'cancelled';
  const st = AGREEMENT_STATUS[a.status];
  const todo = sections.filter((s) => s.body.includes('[Fill in')).length;
  const set = (i: number, patch: Partial<Section>) => {
    setSections(sections.map((s, j) => (j === i ? { ...s, ...patch } : s)));
    setDirty(true);
  };

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography fontWeight={600}>{a.number}</Typography>
          <Chip size="small" color={st.color} label={st.label} />
          {a.signedAt && <Typography variant="body2" color="text.secondary">on {fmtDay(a.signedAt)}</Typography>}
        </Stack>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button size="small" startIcon={<OpenIcon />} href={a.docUrl} target="_blank" rel="noopener" disabled={dirty}>Open / print</Button>
          {!locked && <Button size="small" startIcon={<SendIcon />} onClick={() => setShare(true)} disabled={dirty}>Share with client</Button>}
          {!locked && <Button size="small" variant="outlined" onClick={() => setSigned(true)} disabled={dirty}>Mark as signed</Button>}
          {(a.status !== 'cancelled' && (a.status !== 'signed' || isAdmin)) && (
            <Button size="small" color="error" onClick={() => window.confirm('Cancel this agreement? You can then make a new draft.') && run(() => billingApi.cancelAgreement(a.id), 'Agreement cancelled')}>Cancel agreement</Button>
          )}
          {a.status === 'cancelled' && <Button size="small" variant="contained" onClick={() => run(() => billingApi.createAgreement(order.id), 'New draft made')}>Make a new draft</Button>}
        </Stack>
      </Stack>
      {dirty && <Alert severity="info" sx={{ mb: 1.5 }}>Save your changes before opening or sharing the agreement.</Alert>}
      {!locked && todo > 0 && <Alert severity="warning" sx={{ mb: 1.5 }}>{todo} part{todo > 1 ? 's' : ''} still say “[Fill in …]”. Fill them in before sharing it with the client.</Alert>}
      {!locked && <Alert severity="info" sx={{ mb: 1.5 }}>A starting template, not legal advice: have a lawyer look at it once. You and the client sign it yourselves (on paper or by e-sign); then mark it as signed here.</Alert>}
      {a.signedNote && <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{a.signedNote}</Typography>}
      {sent.length > 0 && <Stack direction="row" spacing={1} sx={{ mb: 1.5 }} flexWrap="wrap" useFlexGap>{sent.map((r) => <Chip key={r.channel} size="small" color={sendColor(r)} label={sendText(r)} />)}</Stack>}

      <Stack spacing={1.5}>
        {sections.map((s, i) => (
          <Card key={i} variant="outlined" sx={{ p: 1.5 }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography color="text.secondary" sx={{ minWidth: 22 }}>{i + 1}.</Typography>
              <TextField size="small" fullWidth value={s.title} onChange={(e) => set(i, { title: e.target.value })} disabled={locked} inputProps={{ style: { fontWeight: 600 } }} />
              {!locked && <Tooltip title="Remove this part"><IconButton onClick={() => { setSections(sections.filter((_, j) => j !== i)); setDirty(true); }}><DeleteIcon /></IconButton></Tooltip>}
            </Stack>
            <TextField fullWidth multiline minRows={2} size="small" sx={{ mt: 1 }} value={s.body} onChange={(e) => set(i, { body: e.target.value })} disabled={locked}
              error={!locked && s.body.includes('[Fill in')} />
          </Card>
        ))}
      </Stack>
      {!locked && (
        <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
          <Button startIcon={<AddIcon />} onClick={() => { setSections([...sections, { title: 'New part', body: '' }]); setDirty(true); }}>Add a part</Button>
          <Box flex={1} />
          <Button onClick={() => { setSections(a.sections); setDirty(false); }} disabled={!dirty}>Undo changes</Button>
          <Button variant="contained" disabled={!dirty || busy} onClick={() => run(async () => { await billingApi.saveAgreement(a.id, sections); setDirty(false); }, 'Agreement saved')}>Save changes</Button>
        </Stack>
      )}

      <ShareDialog open={share} order={order} agreement={a} onClose={() => setShare(false)}
        onDone={(r) => { setShare(false); setSent(r); onChanged(); }} />
      <SignedDialog open={signed} onClose={() => setSigned(false)} onSave={(d, n) => run(async () => { await billingApi.agreementSigned(a.id, d, n); setSigned(false); }, 'Recorded as signed')} />
    </Box>
  );
}

function ShareDialog({ open, order, agreement, onClose, onDone }: { open: boolean; order: OrderDetail; agreement: AgreementRow; onClose: () => void; onDone: (r: SendResult[]) => void }) {
  const notify = useNotify();
  const [ch, setCh] = useState<Record<Channel, boolean>>({ whatsapp: true, email: true });
  const [lang, setLang] = useState<Lang>('en');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setLang(order.client?.language ?? 'en');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = async () => {
    setBusy(true);
    try {
      const r = await billingApi.shareAgreement(agreement.id, (Object.keys(ch) as Channel[]).filter((c) => ch[c]), lang);
      notify(r.sent.some((x) => x.status === 'sent') ? 'Sent to the client' : 'Saved on the client’s history (not sent)', r.sent.some((x) => x.status === 'sent') ? 'success' : 'info');
      onDone(r.sent);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Share the draft with {order.customer.name}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 1 }}>The client gets a message that the draft agreement {agreement.number} is ready to read{agreement.publicUrl ? ', with a link to it' : ''}.</Typography>
        {!agreement.publicUrl && <Alert severity="info" sx={{ mb: 1 }}>No link goes in the message until PUBLIC_URL is set on the server. Until then, print it or save it as PDF and send it yourself.</Alert>}
        <FormControlLabel control={<Checkbox checked={ch.whatsapp} onChange={(e) => setCh({ ...ch, whatsapp: e.target.checked })} />} label="WhatsApp" />
        <FormControlLabel control={<Checkbox checked={ch.email} onChange={(e) => setCh({ ...ch, email: e.target.checked })} />} label="Email" />
        <TextField select fullWidth size="small" label="Language of the message" value={lang} onChange={(e) => setLang(e.target.value as Lang)} sx={{ mt: 1 }}>
          {(['en', 'te', 'hi'] as Lang[]).map((l) => <MenuItem key={l} value={l}>{LANG_LABEL[l]}</MenuItem>)}
        </TextField>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={go} disabled={busy || (!ch.whatsapp && !ch.email)}>Share</Button>
      </DialogActions>
    </Dialog>
  );
}

function SignedDialog({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (day: string, note: string) => void }) {
  const [day, setDay] = useState(today());
  const [note, setNote] = useState('');
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Mark as signed</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>Do this after you and the client have both signed it. The app only records the date; it does not sign for anyone.</Typography>
        <TextField fullWidth type="date" label="Signed on" value={day} onChange={(e) => setDay(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ mb: 2 }} />
        <TextField fullWidth label="Note (optional)" placeholder="Signed on paper at our office" value={note} onChange={(e) => setNote(e.target.value)} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={() => onSave(day, note)} disabled={!day}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}
