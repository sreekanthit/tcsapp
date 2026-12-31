/**
 * AI PHONE CALL in Sales Agents. The AI talks to the customer, asks for the missing details and
 * fixes the visit; the answers come back to the form. It uses the app's AI Calling: a test call runs
 * in the browser and dials nobody. "Call now" appears only when live calls are set up and test mode
 * is off, and the server checks consent, calling hours and Do Not Call before every real call.
 */
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Card, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import CallIcon from '@mui/icons-material/PhoneInTalkRounded';
import { callingApi, CallingError } from '../../features/calling/api';
import { TestCallConsole } from '../../features/calling/TestCallConsole';
import { OUTCOME_LABEL } from '../../features/calling/labels';
import type { CallLog, CheckResult, Lang, Lead } from '../../features/calling/types';
import { answersFromLead, visitPlaceText, visitWhen, whatsappNumber, type FixedVisit } from '../../features/salesagents/salesAgents';
import { getMode } from '../../services/api';

export interface CallResult {
  lead: Lead;
  call: CallLog;
  visit: FixedVisit | null;
}

const LANGS: { value: Lang; label: string }[] = [
  { value: 'te', label: 'Telugu' },
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi' },
];
/** How often a real call is looked up until it ends, and when to stop looking. */
const LOOK_MS = 6000;
const LOOK_MAX = 150;

/** The lead for this number: the existing one, or a new one without any consent. */
async function leadFor(name: string, phone: string): Promise<Lead> {
  try {
    return await callingApi.createLead({ name, phone, source: 'manual', notes: 'Added from Sales Agents for an AI call.' });
  } catch (e) {
    const existing = e instanceof CallingError && e.status === 409 ? (e.body as { lead?: Lead } | null)?.lead : undefined;
    if (existing) return existing;
    throw e;
  }
}

/** The visit booked on this very call, if any. */
function visitOf(call: CallLog): FixedVisit | null {
  const state = (call as CallLog & { extracted?: { state?: { appointment?: { startsAt: string }; collected?: { visitPlace?: 'site' | 'office' } } } }).extracted?.state;
  return state?.appointment ? { startsAt: state.appointment.startsAt, place: state.collected?.visitPlace ?? null } : null;
}

export function AiCallCard({ name, phone, disabled, result, onResult }: { name: string; phone: string; disabled: boolean; result: CallResult | null; onResult: (r: CallResult) => void }) {
  const [lead, setLead] = useState<Lead | null>(null);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [lang, setLang] = useState<Lang>('te');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [test, setTest] = useState<{ id: string; reply: string; language: Lang; brain?: string } | null>(null);
  const [liveCall, setLiveCall] = useState<string | null>(null);
  const [testDone, setTestDone] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const server = getMode() === 'server';
  const number = whatsappNumber(phone);
  const ready = server && !!name.trim() && !!number?.startsWith('91');
  const live = !!check?.providers.liveCallsReady && !check.testMode;
  const fail = (e: unknown) => alive.current && setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');

  const finished = async (call: CallLog, of: Lead) => {
    const fresh = await callingApi.lead(of.id).catch(() => of);
    if (alive.current) onResult({ lead: fresh, call, visit: visitOf(call) });
  };

  const open = async () => {
    setBusy(true);
    setError('');
    try {
      const l = await leadFor(name.trim(), number!.slice(2));
      const c = await callingApi.check(l.id, 'voice');
      if (!alive.current) return;
      setTest(null);
      setTestDone(false);
      setLiveCall(null);
      setAgreed(l.consentCall);
      if (l.language) setLang(l.language);
      setCheck(c);
      setLead(l);
    } catch (e) {
      fail(e);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const startTest = async () => {
    if (!lead) return;
    setBusy(true);
    setError('');
    try {
      const r = await callingApi.startTestCall(lead.id, lang, true);
      if (r.callId && r.reply) setTest({ id: r.callId, reply: r.reply, language: r.language ?? lang, brain: r.brain });
      else setError(r.reason ?? 'The test call could not start.');
    } catch (e) {
      fail(e);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const startLive = async () => {
    if (!lead || !agreed) return;
    setBusy(true);
    setError('');
    try {
      const l = await callingApi.updateLead(lead.id, { language: lang, ...(lead.consentCall ? {} : { consentCall: true, consentNote: 'Customer agreed to a call from us (ticked in Sales Agents).' }) });
      const r = await callingApi.startLiveCall(l.id);
      if (!alive.current) return;
      setLead(l);
      if (!r.allowed) setError(`Not called: ${r.reason}`);
      else if (r.error) setError(r.error);
      else setLiveCall(r.call.id);
    } catch (e) {
      fail(e);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  // A real call runs on the server. Look until it has ended, then bring the answers back.
  useEffect(() => {
    if (!liveCall || !lead) return;
    let looks = 0;
    const timer = setInterval(async () => {
      looks += 1;
      const c = await callingApi.call(liveCall).catch(() => null);
      if (!alive.current) return;
      const over = !!c && !['queued', 'ringing', 'in_progress'].includes(c.status);
      if (over || looks >= LOOK_MAX) clearInterval(timer);
      if (!over) return;
      setLiveCall(null);
      setLead(null);
      await finished(c, lead);
    }, LOOK_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveCall]);

  const close = () => {
    // Closing in the middle of a test call ends it, so it does not stay open on the server.
    if (test && !testDone) void callingApi.endCall(test.id).catch(() => undefined);
    setTest(null);
    setLead(null);
  };

  const said = result ? answersFromLead(result.lead) : null;
  const refused = result && ['opted_out', 'not_interested'].includes(result.call.outcome ?? '');

  return (
    <Card sx={{ p: 2.5, mb: 2.5 }} data-testid="ai-call">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
        <Box>
          <Typography sx={{ fontWeight: 700 }}>AI phone call</Typography>
          <Typography variant="body2" color="text.secondary">
            {!server ? 'The AI call needs the server version of the app. It does not run in the demo.' : ready ? 'The AI talks to the customer, asks for the details and fixes the visit.' : 'Enter only the name and an Indian mobile number above. The AI asks the customer for the rest.'}
          </Typography>
        </Box>
        <Button variant="outlined" size="large" startIcon={<CallIcon />} disabled={!ready || disabled || busy || !!liveCall} onClick={() => void open()} sx={{ flexShrink: 0 }}>AI call to customer</Button>
      </Stack>
      {error && !lead && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}

      {result && said && (
        <Alert data-testid="call-result" severity={refused ? 'warning' : result.visit ? 'success' : 'info'} sx={{ mt: 2 }}>
          <Typography variant="subtitle2">{result.visit ? `Visit fixed: ${visitWhen(result.visit)}` : `Call ended: ${OUTCOME_LABEL[result.call.outcome ?? ''] ?? result.call.status}`}{result.call.mode === 'test' && ' (test call)'}</Typography>
          {result.visit && <Typography variant="body2">{visitPlaceText(result.visit)}.</Typography>}
          {!refused && <Typography variant="body2">Flat size: {said.flatSize || 'not told'} · Budget: {said.budget || 'not told'} · Requirement: {said.requirement || 'not told'}</Typography>}
          {result.call.nextAction && <Typography variant="body2"><b>Next:</b> {result.call.nextAction}</Typography>}
          {refused ? <Typography variant="body2">Please do not send this customer the drafts.</Typography> : <Typography variant="body2">{Object.values(said).some(Boolean) ? 'The answers are in the form; what you typed yourself is kept. Press Start Sales Agents to write the messages.' : 'The customer did not give any details yet.'}</Typography>}
          <Typography variant="body2" component={Link} to="/leads/ai" sx={{ color: 'inherit' }}>Open AI Calling Leads</Typography>
        </Alert>
      )}

      <Dialog open={!!lead} onClose={(_, why) => { if (why !== 'backdropClick') close(); }} maxWidth="md" fullWidth>
        <DialogTitle>AI call to {name.trim()}<Typography variant="body2" color="text.secondary">+{number}</Typography></DialogTitle>
        <DialogContent>
          {lead?.optedOut && <Alert severity="warning" sx={{ mb: 2 }}>This customer asked not to be called. Only a test call is possible.</Alert>}
          {!test && (
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField select label="Language" value={lang} onChange={(e) => setLang(e.target.value as Lang)} disabled={!!liveCall} sx={{ maxWidth: 260 }}>
                {LANGS.map((l) => <MenuItem key={l.value} value={l.value}>{l.label}</MenuItem>)}
              </TextField>
              <Alert severity="info">
                Test call: you play the customer and type or speak the answers. Nobody is phoned.
                {!live && ' Real calls are not turned on yet: they need a calling account and test mode off (see AI Calling Setup).'}
              </Alert>
              {live && !lead?.optedOut && <FormControlLabel control={<Checkbox checked={agreed} disabled={!!liveCall} onChange={(e) => setAgreed(e.target.checked)} />} label="This customer agreed to get a call from us" />}
              {liveCall && <Alert severity="success">Calling now. When the call ends, the answers and the visit come to this screen. You can close this window, but stay on Sales Agents.</Alert>}
            </Stack>
          )}
          {test && lead && <TestCallConsole callId={test.id} firstReply={test.reply} firstLanguage={test.language} brain={test.brain} onEnded={(c) => { setTestDone(true); void finished(c, lead); }} />}
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>{testDone ? 'Done' : 'Close'}</Button>
          {!test && <Button variant={live ? 'outlined' : 'contained'} disabled={busy || !!liveCall} onClick={() => void startTest()}>Start test call</Button>}
          {!test && live && !lead?.optedOut && <Button variant="contained" startIcon={<CallIcon />} disabled={busy || !agreed || !!liveCall} onClick={() => void startLive()}>Call now</Button>}
        </DialogActions>
      </Dialog>
    </Card>
  );
}
