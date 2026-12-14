/**
 * Site updates for one customer: the team writes what happened on site today,
 * and on save the client gets it on WhatsApp or email (if they agreed to updates).
 */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, FormControlLabel, IconButton, List, ListItem, ListItemText, MenuItem, Stack, Switch, TextField, Tooltip, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import SaveIcon from '@mui/icons-material/SendRounded';
import { callingApi, CallingError } from './api';
import { MESSAGE_STATUS_LABEL } from './labels';
import type { Lang, Lead, MessageChannel, SiteUpdate } from './types';

const STAGES = ['Site measurement', 'Design approval', 'Material delivery', 'Carpentry', 'Kitchen installation', 'Wardrobes', 'False ceiling', 'Electrical', 'Painting', 'Final cleaning', 'Handover'];

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const fmtDay = (d: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));

const STATUS_COLOR: Record<string, 'success' | 'info' | 'warning' | 'default' | 'error'> = { sent: 'success', test: 'info', blocked: 'warning', not_sent: 'default', failed: 'error' };

export function SiteUpdatePanel({ lead, channel, lang, testMode }: { lead: Lead; channel: MessageChannel; lang: Lang; testMode: boolean }) {
  const [list, setList] = useState<SiteUpdate[] | null>(null);
  const [day, setDay] = useState(today());
  const [stage, setStage] = useState('');
  const [text, setText] = useState('');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ severity: 'success' | 'info' | 'warning'; text: string } | null>(null);

  useEffect(() => {
    setList(null);
    callingApi.siteUpdates(lead.id).then(setList).catch((e: CallingError) => setError(e.message));
  }, [lead.id]);

  const save = async () => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const r = await callingApi.addSiteUpdate(lead.id, { day, text: text.trim(), stage: stage || null, notify, channel, language: lang });
      setList((l) => [r.update, ...(l ?? [])]);
      setText('');
      const m = r.message;
      if (!m) setResult({ severity: 'info', text: 'Saved. No message was sent to the client.' });
      else if (m.status === 'sent') setResult({ severity: 'success', text: `Saved and sent to the client on ${m.channel === 'email' ? 'email' : 'WhatsApp'}.` });
      else if (m.status === 'test') setResult({ severity: 'info', text: `Saved. Test mode: this ${m.channel === 'email' ? 'email' : 'WhatsApp message'} was recorded, not sent.\n\n${m.text ?? ''}` });
      else setResult({ severity: 'warning', text: `Saved, but no message went to the client: ${m.reason ?? m.status}.` });
    } catch (e) {
      setError((e as CallingError).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (u: SiteUpdate) => {
    try {
      await callingApi.deleteSiteUpdate(lead.id, u.id);
      setList((l) => (l ?? []).filter((x) => x.id !== u.id));
    } catch (e) {
      setError((e as CallingError).message);
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        <TextField size="small" type="date" label="Date" value={day} onChange={(e) => setDay(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ minWidth: 170 }} />
        <TextField size="small" select label="Stage (optional)" value={stage} onChange={(e) => setStage(e.target.value)} sx={{ minWidth: 220 }}>
          <MenuItem value="">None</MenuItem>
          {STAGES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
        </TextField>
      </Stack>
      <TextField multiline minRows={3} label="What happened on site" placeholder="e.g. Kitchen base units fixed today. Countertop comes on Thursday." value={text} onChange={(e) => setText(e.target.value)} inputProps={{ maxLength: 800 }} />
      <Stack direction="row" spacing={2} alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap>
        <FormControlLabel control={<Switch checked={notify} onChange={(e) => setNotify(e.target.checked)} />} label={`Message the client on ${channel === 'email' ? 'email' : 'WhatsApp'} when I save`} />
        <Button variant="contained" startIcon={<SaveIcon />} disabled={busy || text.trim().length < 3} onClick={save}>
          {notify ? (testMode ? 'Save (test message)' : 'Save and send') : 'Save'}
        </Button>
      </Stack>
      {notify && !(channel === 'email' ? lead.consentEmail && lead.email : lead.consentWhatsapp) && (
        <Alert severity="warning">The client has not agreed to {channel === 'email' ? 'email updates' : 'WhatsApp messages'}, so the update will be saved without a message. Tick their consent above if they agreed.</Alert>
      )}
      {result && <Alert severity={result.severity} sx={{ whiteSpace: 'pre-wrap' }}>{result.text}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}

      <Box>
        <Typography variant="subtitle2" gutterBottom>Earlier updates</Typography>
        {list && list.length === 0 && <Typography variant="body2" color="text.secondary">No site updates yet.</Typography>}
        <List dense disablePadding>
          {(list ?? []).map((u) => (
            <ListItem key={u.id} disableGutters secondaryAction={
              <Tooltip title="Delete this update (a message already sent stays sent)">
                <IconButton edge="end" size="small" onClick={() => void remove(u)}><DeleteIcon fontSize="small" /></IconButton>
              </Tooltip>
            }>
              <ListItemText
                primary={<Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <b>{fmtDay(u.day)}</b>
                  {u.stage && <Chip size="small" variant="outlined" label={u.stage} />}
                  {u.messageStatus && <Chip size="small" color={STATUS_COLOR[u.messageStatus] ?? 'default'} label={MESSAGE_STATUS_LABEL[u.messageStatus] ?? u.messageStatus} />}
                </Stack>}
                secondary={u.text}
              />
            </ListItem>
          ))}
        </List>
      </Box>
    </Stack>
  );
}
