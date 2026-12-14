/**
 * "Follow up" for one customer / lead: AI call, WhatsApp or email message, and site updates.
 * Shows the consent and calling-hours checks before anything happens.
 */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, List, ListItem, ListItemIcon, ListItemText,
  MenuItem, Stack, Tab, Tabs, TextField, Typography, CircularProgress,
} from '@mui/material';
import OkIcon from '@mui/icons-material/CheckCircleRounded';
import NoIcon from '@mui/icons-material/CancelRounded';
import CallIcon from '@mui/icons-material/PhoneInTalkRounded';
import ChatIcon from '@mui/icons-material/WhatsApp';
import SiteIcon from '@mui/icons-material/ConstructionRounded';
import { SiteUpdatePanel } from './SiteUpdatePanel';
import { callingApi, CallingError } from './api';
import { TestCallConsole } from './TestCallConsole';
import { FOLLOW_UP_LABEL, fmtDateTime, SCORE_COLOR, STATUS_LABEL } from './labels';
import type { CallLog, CheckResult, Lang, Lead, MessageChannel } from './types';

const LANGS: { value: '' | Lang; label: string }[] = [
  { value: '', label: 'Auto (ask the customer)' },
  { value: 'en', label: 'English' },
  { value: 'te', label: 'Telugu' },
  { value: 'hi', label: 'Hindi' },
];

export function FollowUpDialog({ lead: initial, open, onClose, onChanged }: { lead: Lead | null; open: boolean; onClose: () => void; onChanged?: (l: Lead) => void }) {
  const [lead, setLead] = useState<Lead | null>(initial);
  const [tab, setTab] = useState<'call' | 'message' | 'site'>('call');
  const [channel, setChannel] = useState<MessageChannel>('whatsapp');
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [lang, setLang] = useState<'' | Lang>('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [call, setCall] = useState<{ id: string; reply: string; language: Lang; brain?: string } | null>(null);
  const [msgText, setMsgText] = useState('');
  const [msgResult, setMsgResult] = useState<string>('');
  const [consentNote, setConsentNote] = useState('');

  useEffect(() => {
    setLead(initial);
    setCall(null);
    setError('');
    setMsgResult('');
    setTab('call');
    setLang((initial?.language as Lang) ?? '');
    setConsentNote('');
    setChannel(!initial?.consentWhatsapp && initial?.consentEmail && initial?.email ? 'email' : 'whatsapp');
  }, [initial, open]);

  useEffect(() => {
    if (!open || !lead) return;
    setCheck(null);
    callingApi.check(lead.id, tab === 'call' ? 'voice' : channel).then(setCheck).catch((e: CallingError) => setError(e.message));
  }, [open, lead, tab, channel]);

  if (!lead) return null;

  const patch = async (p: Partial<Lead>) => {
    setBusy(true);
    setError('');
    try {
      const l = await callingApi.updateLead(lead.id, { ...p, ...(consentNote ? { consentNote } : {}) });
      setLead(l);
      onChanged?.(l);
    } catch (e) {
      setError((e as CallingError).message);
    } finally {
      setBusy(false);
    }
  };

  const startTest = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await callingApi.startTestCall(lead.id, lang || null, !check?.allowed);
      if (r.callId && r.reply) setCall({ id: r.callId, reply: r.reply, language: r.language ?? 'en', brain: r.brain });
      else setError(r.reason ?? 'The call could not start.');
    } catch (e) {
      setError((e as CallingError).message);
    } finally {
      setBusy(false);
    }
  };

  const startLive = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await callingApi.startLiveCall(lead.id);
      if (!r.allowed) setError(`Not called: ${r.reason}`);
      else if (r.error) setError(r.error);
      else setMsgResult('Calling the customer now. The summary and answers are saved to this lead when the call ends.');
    } catch (e) {
      setError((e as CallingError).message);
    } finally {
      setBusy(false);
    }
  };

  const sendMessage = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await callingApi.message(lead.id, { kind: 'follow_up', channel, language: (lang || 'en') as Lang, text: msgText || undefined });
      if (!r.allowed) setError(`Not sent: ${r.reason}`);
      else setMsgResult(r.sent ? `${channel === 'email' ? 'Email' : 'WhatsApp message'} sent.` : `Test mode: the message below was saved on the lead, not sent.\n\n${r.call.messageText}`);
    } catch (e) {
      setError((e as CallingError).message);
    } finally {
      setBusy(false);
    }
  };

  const ended = async (c: CallLog) => {
    void c;
    const l = await callingApi.lead(lead.id).catch(() => null);
    if (l) {
      setLead(l);
      onChanged?.(l);
    }
  };

  const testMode = check?.testMode ?? true;
  const liveReady = !!check?.providers.liveCallsReady && !testMode;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <span>Follow up: {lead.name}</span>
          <Chip size="small" color={SCORE_COLOR[lead.score]} label={lead.score} />
          <Chip size="small" variant="outlined" label={STATUS_LABEL[lead.status] ?? lead.status} />
          {testMode && <Chip size="small" color="secondary" label="Test mode" />}
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {lead.phone}
          {lead.nextFollowUpAt && ` · Next follow-up ${fmtDateTime(lead.nextFollowUpAt)} (${FOLLOW_UP_LABEL[lead.followUpReason ?? ''] ?? lead.followUpReason})`}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        {call ? (
          <TestCallConsole callId={call.id} firstReply={call.reply} firstLanguage={call.language} brain={call.brain} onEnded={ended} />
        ) : (
          <Stack spacing={2}>
            <Tabs value={tab} onChange={(_, t) => setTab(t)}>
              <Tab value="call" icon={<CallIcon />} iconPosition="start" label="AI call" />
              <Tab value="message" icon={<ChatIcon />} iconPosition="start" label="Send message" />
              <Tab value="site" icon={<SiteIcon />} iconPosition="start" label="Site update" />
            </Tabs>

            {lead.summary && (
              <Alert severity="info" icon={false}>
                <Typography variant="caption" color="text.secondary">Last call</Typography>
                <Typography variant="body2">{lead.summary}</Typography>
                {lead.nextAction && <Typography variant="body2"><b>Next:</b> {lead.nextAction}</Typography>}
              </Alert>
            )}

            <Box>
              <Typography variant="subtitle2" gutterBottom>Consent and contact rules</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} flexWrap="wrap" useFlexGap>
                <FormControlLabel disabled={busy || lead.optedOut} control={<Checkbox checked={lead.consentCall} onChange={(e) => void patch({ consentCall: e.target.checked })} />} label="Agreed to calls" />
                <FormControlLabel disabled={busy || lead.optedOut} control={<Checkbox checked={lead.consentWhatsapp} onChange={(e) => void patch({ consentWhatsapp: e.target.checked })} />} label="Agreed to WhatsApp" />
                <FormControlLabel disabled={busy || lead.optedOut || !lead.email} control={<Checkbox checked={lead.consentEmail} onChange={(e) => void patch({ consentEmail: e.target.checked })} />} label={lead.email ? 'Agreed to email updates' : 'Email updates (no email saved)'} />
                <FormControlLabel disabled={busy || lead.optedOut} control={<Checkbox checked={lead.consentOffers} onChange={(e) => void patch({ consentOffers: e.target.checked })} />} label="Wants offers" />
                <FormControlLabel disabled={busy} control={<Checkbox checked={lead.dnd} onChange={(e) => void patch({ dnd: e.target.checked })} />} label="On DND list" />
                <FormControlLabel disabled={busy} control={<Checkbox color="error" checked={lead.optedOut} onChange={(e) => void patch({ optedOut: e.target.checked })} />} label="Opted out" />
              </Stack>
              {!lead.consentCall && !lead.optedOut && (
                <TextField size="small" fullWidth label="How did they agree? (saved with the consent)" placeholder="e.g. Agreed on the phone with Srikanth on 14 Dec" value={consentNote} onChange={(e) => setConsentNote(e.target.value)} sx={{ mt: 1 }} />
              )}
              {lead.consentNote && <Typography variant="caption" color="text.secondary">Consent: {lead.consentNote}</Typography>}
            </Box>

            <Box>
              <Typography variant="subtitle2" gutterBottom>Checks before {tab === 'call' ? 'calling' : `sending ${channel === 'email' ? 'email' : 'WhatsApp'}`}</Typography>
              {!check ? (
                <CircularProgress size={20} />
              ) : (
                <List dense disablePadding>
                  {check.checks.map((c) => (
                    <ListItem key={c.id} disableGutters sx={{ py: 0 }}>
                      <ListItemIcon sx={{ minWidth: 30 }}>{c.ok ? <OkIcon color="success" fontSize="small" /> : <NoIcon color="error" fontSize="small" />}</ListItemIcon>
                      <ListItemText primary={c.message} />
                    </ListItem>
                  ))}
                </List>
              )}
              {check && !check.allowed && (
                <Alert severity="warning" sx={{ mt: 1 }}>
                  A real {tab === 'call' ? 'call' : 'message'} would be blocked: {check.reason}.{check.nextWindow ? ` Next allowed time: ${fmtDateTime(check.nextWindow)}.` : ''}
                  {tab === 'call' && ' You can still practise with a test call.'}
                </Alert>
              )}
            </Box>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <TextField select size="small" label="Language" value={lang} onChange={(e) => setLang(e.target.value as '' | Lang)} sx={{ minWidth: 240 }}>
                {LANGS.filter((l) => tab === 'call' || l.value).map((l) => <MenuItem key={l.value} value={l.value}>{l.label}</MenuItem>)}
              </TextField>
              {tab !== 'call' && (
                <TextField select size="small" label="Send by" value={channel} onChange={(e) => setChannel(e.target.value as MessageChannel)} sx={{ minWidth: 180 }}>
                  <MenuItem value="whatsapp">WhatsApp</MenuItem>
                  <MenuItem value="email">Email</MenuItem>
                </TextField>
              )}
            </Stack>

            {tab === 'site' && <SiteUpdatePanel lead={lead} channel={channel} lang={(lang || 'en') as Lang} testMode={testMode} />}

            {tab === 'message' && (
              <TextField multiline minRows={2} label="Message (optional)" placeholder="Leave empty for the standard follow-up message" value={msgText} onChange={(e) => setMsgText(e.target.value)} helperText={channel === 'email' ? 'Every email has a line telling them how to stop emails.' : 'Sent with your approved WhatsApp template. Every message tells them they can reply STOP.'} />
            )}
            {msgResult && <Alert severity="success" sx={{ whiteSpace: 'pre-wrap' }}>{msgResult}</Alert>}
            {testMode && tab === 'call' && (
              <Typography variant="body2" color="text.secondary">
                Test mode is on: the test call runs here in the browser. You answer as the customer and the AI talks exactly as it would on the phone. When it ends, everything is saved to this lead.
              </Typography>
            )}
          </Stack>
        )}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        {!call && tab === 'call' && (
          <>
            <Button variant={liveReady ? 'outlined' : 'contained'} disabled={busy || !check || lead.optedOut} onClick={startTest}>
              {check && !check.allowed ? 'Practice test call' : 'Start test call'}
            </Button>
            {liveReady && (
              <Button variant="contained" color="secondary" startIcon={<CallIcon />} disabled={busy || !check?.allowed} onClick={startLive}>Call now</Button>
            )}
          </>
        )}
        {!call && tab === 'message' && (
          <Button variant="contained" startIcon={<ChatIcon />} disabled={busy || !check?.allowed} onClick={sendMessage}>{testMode ? 'Save test message' : channel === 'email' ? 'Send email' : 'Send WhatsApp'}</Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
