/** AI calling setup (admin): test mode, calling rules, consultation slots, sales team, knowledge base, provider status. */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, Checkbox, Chip, Divider, FormControlLabel, Grid, IconButton, Stack, Switch, TextField, Typography,
} from '@mui/material';
import OkIcon from '@mui/icons-material/CheckCircleRounded';
import NoIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { callingApi, CallingError, needsServerMessage } from '../features/calling/api';
import { getMode } from '../services/api';
import type { CallingSettings, KnowledgeBase, Providers } from '../features/calling/types';
import { useAppSelector } from '../hooks/store';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const KB_FIELDS: [keyof KnowledgeBase, string, string][] = [
  ['companyProfile', 'About the company', ''],
  ['startingPricePerSqft', 'Starting price per sq.ft (₹)', ''],
  ['pricingNote', 'How pricing works', ''],
  ['plywood', 'Plywood', ''],
  ['laminates', 'Laminates', 'Leave empty if not confirmed – the AI then connects them to the team'],
  ['hardware', 'Hardware', ''],
  ['warranty', 'Warranty', ''],
  ['paymentSchedule', 'Payment schedule', ''],
  ['executionTimeline', 'Execution timeline', ''],
  ['designProcess', 'Design process', ''],
  ['visualization', '3D / visualization', ''],
  ['portfolio', 'Completed projects', ''],
  ['officeAddress', 'Office address', ''],
];

export default function CallingSettingsPage() {
  const notify = useNotify();
  const [s, setS] = useState<CallingSettings | null>(null);
  const [p, setP] = useState<Providers | null>(null);
  const [error, setError] = useState('');
  // Other companies on the app stay in test mode until they bring their own phone number and WhatsApp account.
  const shared = useAppSelector((st) => !!st.auth.company && !st.auth.company.isOwner);

  useEffect(() => {
    if (getMode() !== 'server') return setError(needsServerMessage);
    callingApi.settings().then((r) => { setS(r.settings); setP(r.providers); }).catch((e: CallingError) => setError(e.message));
  }, []);

  if (!s || !p) return (<><PageHeader title="AI Calling Setup" />{error && <Alert severity="warning">{error}</Alert>}</>);

  const set = <K extends keyof CallingSettings>(k: K, val: CallingSettings[K]) => setS({ ...s, [k]: val });
  const num = (k: keyof CallingSettings, label: string, helper?: string) => (
    <Grid item xs={6} md={3}>
      <TextField fullWidth size="small" type="number" label={label} helperText={helper} value={s[k] as number} onChange={(e) => set(k, Number(e.target.value) as never)} />
    </Grid>
  );
  const days = (k: 'callDays' | 'appointmentDays') => (
    <Stack direction="row" flexWrap="wrap">
      {DAYS.map((d, i) => (
        <FormControlLabel key={d} control={<Checkbox size="small" checked={s[k].includes(i)} onChange={(e) => set(k, e.target.checked ? [...s[k], i].sort() : s[k].filter((x) => x !== i))} />} label={d} />
      ))}
    </Stack>
  );
  const save = async () => {
    try {
      const r = await callingApi.saveSettings(s);
      setS(r.settings);
      setP(r.providers);
      notify('AI calling settings saved', 'success');
    } catch (e) {
      notify((e as CallingError).message, 'error');
    }
  };
  const ready = (ok: boolean, label: string, detail: string) => (
    <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ py: 0.5 }}>
      {ok ? <OkIcon color="success" fontSize="small" /> : <NoIcon color="disabled" fontSize="small" />}
      <Box><Typography variant="body2" fontWeight={600}>{label}</Typography><Typography variant="caption" color="text.secondary">{detail}</Typography></Box>
    </Stack>
  );

  return (
    <>
      <PageHeader title="AI Calling Setup" subtitle="Rules the AI follows on every call and message" actions={<Button variant="contained" onClick={save}>Save</Button>} />
      <Grid container spacing={2}>
        <Grid item xs={12} md={7}>
          <Card sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle1" fontWeight={600}>Mode</Typography>
            {shared && <Alert severity="info" sx={{ my: 1 }}>Calls, WhatsApp and emails stay in test mode for your company: nothing is sent to customers. Live sending needs your own phone number and WhatsApp account. Please contact The Cubik Spaces to set them up.</Alert>}
            <FormControlLabel control={<Switch checked={s.testMode} disabled={shared} onChange={(e) => set('testMode', e.target.checked)} />} label={s.testMode ? 'Test mode: calls run in the browser, messages are only saved' : 'Live: real calls, WhatsApp messages and emails'} />
            <FormControlLabel control={<Switch checked={s.autoFollowUps} onChange={(e) => set('autoFollowUps', e.target.checked)} />} label="Automatic follow-up calls (only when live)" />
            <FormControlLabel control={<Switch checked={s.autoCallNewLeads} onChange={(e) => set('autoCallNewLeads', e.target.checked)} />} label="Call new leads automatically when they agreed to calls (only when live)" />
          </Card>
          <Card sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle1" fontWeight={600} gutterBottom>Calling rules</Typography>
            <Grid container spacing={1.5}>
              {num('callStartHour', 'Calls from (hour)', '9 or later')}
              {num('callEndHour', 'Calls until (hour)', '21 or earlier')}
              {num('maxCallsPerLeadPerDay', 'Max calls per lead per day')}
              {num('maxConcurrentCalls', 'AI calls at the same time', 'All leads together')}
              {num('maxUnansweredCalls', 'Stop after unanswered calls')}
              {num('retryAfterHours', 'Retry unanswered after (hours)')}
              {num('warmFollowUpDays', 'Warm lead: call after (days)')}
              {num('coldFollowUpDays', 'Cold lead: call after (days)')}
              {num('afterConsultationDays', 'After consultation (days)')}
            </Grid>
            <Typography variant="body2" sx={{ mt: 1 }}>Calling days</Typography>
            {days('callDays')}
            <Divider sx={{ my: 1.5 }} />
            <FormControlLabel control={<Switch checked={s.recordCalls} onChange={(e) => set('recordCalls', e.target.checked)} />} label="Record calls (the AI asks for permission first)" />
            <Grid container spacing={1.5} sx={{ mt: 0 }}>{num('retentionDays', 'Delete recordings after (days)', 'Summaries are kept')}</Grid>
          </Card>
          <Card sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle1" fontWeight={600} gutterBottom>Messages to customers</Typography>
            <FormControlLabel control={<Switch checked={s.sendCallSummary} onChange={(e) => set('sendCallSummary', e.target.checked)} />} label="After each call, send the customer a short summary of what was discussed (WhatsApp, or email if they chose email)" />
            <Grid container spacing={1.5} sx={{ mt: 0 }}>{num('offerMinGapDays', 'Days between offers to one customer', 'Offers go only to customers who said yes')}</Grid>
            <Typography variant="caption" color="text.secondary">Site updates are sent from the Follow up button on a customer. Offers are on the Offers page. Every message tells the customer how to stop.</Typography>
          </Card>
          <Card sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle1" fontWeight={600} gutterBottom>Payment reminders</Typography>
            <FormControlLabel control={<Switch checked={s.autoBillReminders} onChange={(e) => set('autoBillReminders', e.target.checked)} />} label="Send payment reminders to clients by themselves (WhatsApp and email, in calling hours, only when test mode is off)" />
            <Grid container spacing={1.5} sx={{ mt: 0 }}>
              {num('billReminderDaysBefore', 'Remind this many days before the due date', '0 = no reminder before')}
              {num('billOverdueEveryDays', 'When overdue, remind every (days)')}
              {num('billMaxOverdueReminders', 'Most overdue reminders per payment')}
            </Grid>
            <Typography variant="caption" color="text.secondary">Orders, invoices and agreements are on the Billing & Invoices page. Each order can also turn reminders off.</Typography>
          </Card>
          <Card sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle1" fontWeight={600} gutterBottom>Consultation slots</Typography>
            <Grid container spacing={1.5}>
              {num('appointmentStartHour', 'From (hour)')}
              {num('appointmentEndHour', 'Until (hour)')}
              {num('appointmentSlotMin', 'Slot length (minutes)')}
              {num('appointmentsPerSlot', 'Designers per slot')}
            </Grid>
            {days('appointmentDays')}
          </Card>
          <Card sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle1" fontWeight={600}>Knowledge base</Typography>
            <Typography variant="body2" color="text.secondary" gutterBottom>The AI only says what is written here. Anything empty, it does not guess: it says "Let me connect you with our interior consultant for accurate information."</Typography>
            <FormControlLabel
              sx={{ mb: 1 }}
              control={<Switch checked={!!s.knowledgeBase.priceApproved} onChange={(e) => set('knowledgeBase', { ...s.knowledgeBase, priceApproved: e.target.checked })} />}
              label="Say the starting price on calls and in call summaries"
            />
            {!s.knowledgeBase.priceApproved && (
              <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1 }}>
                Off: the AI says the designer shares pricing after understanding the requirements. Turn it on once the partners confirm what the price includes, GST and how long it is valid.
              </Typography>
            )}
            <Grid container spacing={1.5}>
              {KB_FIELDS.map(([k, label, helper]) => (
                <Grid item xs={12} sm={k === 'startingPricePerSqft' ? 6 : 12} key={String(k)}>
                  <TextField
                    fullWidth size="small" multiline={k !== 'startingPricePerSqft'} label={label} helperText={helper || undefined} type={k === 'startingPricePerSqft' ? 'number' : 'text'}
                    value={(s.knowledgeBase[k] as string | number) ?? ''}
                    onChange={(e) => set('knowledgeBase', { ...s.knowledgeBase, [k]: k === 'startingPricePerSqft' ? Number(e.target.value) : e.target.value })}
                  />
                </Grid>
              ))}
            </Grid>
          </Card>
        </Grid>
        <Grid item xs={12} md={5}>
          <Card sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle1" fontWeight={600} gutterBottom>What is set up</Typography>
            {ready(true, 'Test calls in the browser', 'Works now, no accounts needed')}
            {ready(p.llm.ready, `AI brain: ${p.llm.model}`, p.llm.provider === 'script' ? 'Built-in sales script. Add an OpenAI or Gemini key for freer conversation.' : 'AI model connected')}
            {ready(p.speech.ready, 'Telugu / Hindi / English voice (Sarvam AI)', 'SARVAM_API_KEY in server/.env')}
            {ready(p.telephony.ready, 'Phone calls (Exotel)', 'EXOTEL_* values and TELEPHONY_PROVIDER=exotel')}
            {ready(!!p.publicUrl && p.webhookSecretSet, 'Public address and webhook secret', 'PUBLIC_URL (https) and CALLING_WEBHOOK_SECRET')}
            {ready(p.messaging.ready, 'WhatsApp messages', 'WHATSAPP_* values, approved templates, MESSAGING_PROVIDER=whatsapp')}
            {ready(!!p.messaging.firstMessage, 'WhatsApp first message (Sales Agents)', 'WHATSAPP_LEAD_TEMPLATE, WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID')}
            {ready(p.messaging.updates, 'WhatsApp call summaries and site updates', 'WHATSAPP_UPDATE_TEMPLATE (utility template)')}
            {ready(p.messaging.offers, 'WhatsApp offers', 'WHATSAPP_OFFER_TEMPLATE (marketing template)')}
            {ready(!!p.messaging.billing, 'WhatsApp invoices and payment reminders', 'WHATSAPP_BILLING_TEMPLATE (utility template), or the update template')}
            {ready(p.email.ready, `Email (${p.email.provider})`, 'EMAIL_PROVIDER=resend or sendgrid, EMAIL_API_KEY, EMAIL_FROM')}
            {ready(p.metaLeads.ready, 'Facebook / Instagram lead ads', 'META_VERIFY_TOKEN and META_PAGE_ACCESS_TOKEN')}
            <Divider sx={{ my: 1 }} />
            <Chip color={p.liveCallsReady ? 'success' : 'default'} label={p.liveCallsReady ? 'Live calls are ready' : 'Live calls not ready yet'} />
            <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 1 }}>Step-by-step setup: docs/AI-CALLING.md in the project folder.</Typography>
          </Card>
          <Card sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={600}>Sales team for transfers</Typography>
            <Typography variant="body2" color="text.secondary" gutterBottom>When a customer asks for a person, the call goes to this team during calling hours. Put the same numbers in the Exotel Connect applet.</Typography>
            {s.salesTeam.map((m, i) => (
              <Stack direction="row" spacing={1} key={i} sx={{ mb: 1 }}>
                <TextField size="small" label="Name" value={m.name} onChange={(e) => set('salesTeam', s.salesTeam.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <TextField size="small" label="Mobile" value={m.phone} onChange={(e) => set('salesTeam', s.salesTeam.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)))} />
                <IconButton onClick={() => set('salesTeam', s.salesTeam.filter((_, j) => j !== i))}><DeleteIcon /></IconButton>
              </Stack>
            ))}
            <Button startIcon={<AddIcon />} onClick={() => set('salesTeam', [...s.salesTeam, { name: '', phone: '' }])}>Add person</Button>
          </Card>
        </Grid>
      </Grid>
    </>
  );
}
