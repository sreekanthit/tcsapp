/**
 * SALES AGENTS. Enter a customer and press Start: five agents work one after the other
 * (Working, step text, Done) and leave three message drafts and the next step date. A 3D
 * office shows each one at work; the cards below it say the same in words.
 * Anything missing is asked for, not guessed. Nothing is sent from here: a draft is edited, copied
 * or opened in WhatsApp with the text filled in, and the person presses send there. Only when a
 * person has turned automatic sending on (off at first, and it needs the WhatsApp Business API)
 * does the server send the Lead Agent's first message.
 */
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Box, Button, Card, Checkbox, Chip, FormControlLabel, FormHelperText, Grid, LinearProgress, Stack, Switch, TextField, Typography } from '@mui/material';
import LeadIcon from '@mui/icons-material/PersonSearchOutlined';
import FollowIcon from '@mui/icons-material/EventRepeatOutlined';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import VisitIcon from '@mui/icons-material/PlaceOutlined';
import ClosingIcon from '@mui/icons-material/HandshakeOutlined';
import StartIcon from '@mui/icons-material/PlayArrowRounded';
import CopyIcon from '@mui/icons-material/ContentCopyRounded';
import DateIcon from '@mui/icons-material/EventAvailableOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { useAppSelector } from '../hooks/store';
import { req } from '../features/calling/api';
import { getMode } from '../services/api';
import { AiCallCard, type CallResult } from '../components/salesagents/AiCallCard';
import { BRAND, companyPhone } from '../features/brand';
import {
  EMPTY_INPUT, SALES_AGENTS, answersFromLead, buildSalesPlan, longDay, questionsFor, whatsappDraftLink, whatsappNumber,
  type SalesAgentId, type SalesInput, type SalesPlan, type SalesQuestions,
} from '../features/salesagents/salesAgents';
import type { ScreenContent } from '../three/office/screens';
import { brand } from '../theme';

const OfficeStage = lazy(() => import('../components/salesagents/OfficeStage'));

type Status = 'Idle' | 'Working' | 'Done';
/** Long enough to watch each step; the person can skip ahead. */
const STEP_MS = 2600;
const LAST_TASKS = 'cubik.salesagents.lastTasks';
/** Automatic sending is off until a person turns it on, on this computer. */
const AUTO_SEND = 'cubik.salesagents.autoSend';
type Sent = { ok: true; text: string } | { ok: false; reason: string };

const ICONS: Record<SalesAgentId, JSX.Element> = {
  lead: <LeadIcon />, followup: <FollowIcon />, quotation: <QuoteIcon />, visit: <VisitIcon />, closing: <ClosingIcon />,
};
const TONE: Record<Status, { bg: string; fg: string }> = {
  Idle: { bg: '#efede8', fg: '#5e5b55' },
  Working: { bg: '#fbefd8', fg: '#8a5a12' },
  Done: { bg: '#dff3e3', fg: '#24733d' },
};
/** What is on the computer or mobile of the agent in each step: the real drafts being written. */
function screenFor(id: SalesAgentId, step: number, form: SalesInput, plan: SalesPlan): ScreenContent {
  const draft = (k: string) => plan.drafts.find((d) => d.id === k)!;
  const message = (k: string): ScreenContent => ({ kind: 'message', title: draft(k).title, text: draft(k).text });
  const details: ScreenContent = { kind: 'details', title: 'Customer details', text: `Name: ${form.name}\nFlat size: ${form.flatSize}\nBudget: ${form.budget}\nRequirement: ${form.requirement}` };
  const calendar: ScreenContent = { kind: 'calendar', title: 'Next step date', text: '', date: plan.nextStep.date };
  switch (id) {
    case 'lead': return step ? message('first') : details;
    case 'followup': return message('followup');
    case 'quotation': return step ? { kind: 'details', title: 'Quotation note', text: plan.brief } : details;
    case 'visit': return step ? message('visit') : calendar;
    default: return calendar;
  }
}

const allIdle = () => Object.fromEntries(SALES_AGENTS.map((a) => [a.id, 'Idle'])) as Record<SalesAgentId, Status>;

function loadTasks(): Partial<Record<SalesAgentId, string>> {
  try {
    return JSON.parse(localStorage.getItem(LAST_TASKS) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

/** If this device cannot show 3D, the office is left out and the cards below still do the whole job. */
class OfficeFallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Alert severity="info">The office view cannot be shown on this device. The agents work as usual below.</Alert> : this.props.children;
  }
}

export default function SalesAgentsPage() {
  const notify = useNotify();
  const company = useAppSelector((s) => s.pricing.rules.company);
  const [form, setForm] = useState<SalesInput>(EMPTY_INPUT);
  const [questions, setQuestions] = useState<SalesQuestions>({});
  const [status, setStatus] = useState(allIdle);
  const [step, setStep] = useState(0);
  const [writing, setWriting] = useState<SalesPlan | null>(null);
  const [tasks, setTasks] = useState(loadTasks);
  const [running, setRunning] = useState(false);
  const [plan, setPlan] = useState<SalesPlan | null>(null);
  /** Who the drafts on screen are for; kept apart from the form, which may already hold the next customer. */
  const [to, setTo] = useState({ name: '', phone: '' });
  /** Can the server send the first message by itself? null while asking, or with no server. */
  const [autoReady, setAutoReady] = useState<{ ready: boolean; reason: string | null } | null>(null);
  const [auto, setAuto] = useState(() => { try { return localStorage.getItem(AUTO_SEND) === 'on'; } catch { return false; } });
  const [agreed, setAgreed] = useState(false);
  const [askAgreed, setAskAgreed] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  /** What the AI phone call learned about the customer now in the form. */
  const [called, setCalled] = useState<CallResult | null>(null);
  const autoOn = auto && !!autoReady?.ready;
  const alive = useRef(true);
  const skip = useRef<(() => void) | null>(null);
  const hurry = useRef(false);
  const office = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);

  // Leaving the screen stops the run.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (getMode() !== 'server') return;
    let on = true;
    req<{ ready: boolean; reason: string | null }>('/sales-agents/auto-send').then((r) => on && setAutoReady(r)).catch(() => undefined);
    return () => { on = false; };
  }, []);
  const turnAuto = (on: boolean) => {
    setAuto(on);
    setAskAgreed(false);
    try {
      localStorage.setItem(AUTO_SEND, on ? 'on' : 'off');
    } catch {
      /* private mode */
    }
  };
  useEffect(() => {
    if (plan) results.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [plan]);

  const set = (k: keyof SalesInput) => (e: { target: { value: string } }) => {
    const { value } = e.target;
    setForm((f) => ({ ...f, [k]: value }));
    setQuestions((q) => ({ ...q, [k]: undefined }));
    // The agreement belongs to one customer: a new name or number needs a new tick.
    if (k === 'name' || k === 'phone') {
      setAgreed(false);
      setCalled(null);
    }
  };
  /** The customer's answers go into the empty fields; what was typed by hand is kept. */
  const onCalled = (r: CallResult) => {
    setCalled(r);
    const said = answersFromLead(r.lead);
    setForm((f) => ({ ...f, flatSize: f.flatSize.trim() || said.flatSize, budget: f.budget.trim() || said.budget, requirement: f.requirement.trim() || said.requirement }));
    setQuestions({});
  };

  const start = async () => {
    const missing = questionsFor(form);
    const sending = autoOn;
    if (sending && !missing.phone && !whatsappNumber(form.phone)?.startsWith('91')) missing.phone = 'What is the WhatsApp number? Automatic sending needs an Indian mobile number.';
    const mustAgree = sending && !agreed;
    setAskAgreed(mustAgree);
    setQuestions(missing);
    if (Object.keys(missing).length || mustAgree) return;

    const address = /^your studio address/i.test(company.address.trim()) ? '' : company.address.trim();
    const next = buildSalesPlan(form, { name: BRAND.name, phone: companyPhone(company.phone), address }, new Date(), called?.visit ?? undefined);
    const name = form.name.trim();
    const done = { ...tasks };
    setPlan(null);
    setSent(null);
    setAgreed(false);
    setStatus(allIdle());
    setWriting(next);
    setRunning(true);
    hurry.current = false;
    office.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    for (const a of SALES_AGENTS) {
      setStatus((s) => ({ ...s, [a.id]: 'Working' }));
      for (let i = 0; i < a.steps.length; i++) {
        setStep(i);
        if (!hurry.current)
          await new Promise<void>((ok) => {
            const timer = setTimeout(ok, STEP_MS);
            skip.current = () => { clearTimeout(timer); ok(); };
          });
        if (!alive.current) return;
      }
      done[a.id] = a.task(name);
      if (a.id === 'lead' && sending) {
        const result: Sent = await req<{ text: string }>('/sales-agents/first-message', { method: 'POST', body: JSON.stringify({ ...form, replyTo: companyPhone(company.phone), agreed: true }) })
          .then((r) => ({ ok: true as const, text: r.text }))
          .catch((e: unknown) => ({ ok: false as const, reason: e instanceof Error ? e.message : 'Unknown error' }));
        if (!alive.current) return;
        setSent(result);
        done.lead = result.ok ? `First message sent to ${name} on WhatsApp` : `First message for ${name} was not sent`;
      }
      setTasks({ ...done });
      try {
        localStorage.setItem(LAST_TASKS, JSON.stringify(done));
      } catch {
        /* private mode */
      }
      setStatus((s) => ({ ...s, [a.id]: 'Done' }));
    }
    setStep(0);
    setRunning(false);
    setTo({ name, phone: form.phone });
    setPlan(next);
  };

  const editDraft = (id: string, text: string) => setPlan((p) => p && { ...p, drafts: p.drafts.map((d) => (d.id === id ? { ...d, text } : d)) });
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('Message copied', 'success');
    } catch {
      notify('Could not copy. Select the text and copy it.', 'error');
    }
  };

  const waNumber = whatsappNumber(to.phone);
  const now = SALES_AGENTS.find((a) => status[a.id] === 'Working');
  const stepText = now?.steps[step] ?? '';
  const asked = Object.values(questions).filter(Boolean).length + (askAgreed ? 1 : 0);
  const field = (k: keyof SalesInput, label: string, placeholder: string, extra: { required?: boolean; type?: string } = {}) => (
    <TextField fullWidth label={label} placeholder={placeholder} value={form[k]} onChange={set(k)} disabled={running} error={!!questions[k]} helperText={questions[k]} {...extra} />
  );

  return (
    <Box>
      <PageHeader title="Sales Agents" subtitle="Five agents prepare the messages for a customer. You check them and send them yourself." />

      <Card component="form" noValidate onSubmit={(e: React.FormEvent) => { e.preventDefault(); if (!running) void start(); }} sx={{ p: 2.5, mb: 2.5 }}>
        {asked > 0 && <Alert severity="warning" sx={{ mb: 2 }}>The agents have not started. Please answer {asked === 1 ? 'the question' : `the ${asked} questions`} below first.</Alert>}
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={4}>{field('name', 'Customer name', 'Ravi', { required: true })}</Grid>
          <Grid item xs={12} sm={6} md={4}>{field('phone', 'Phone (optional)', '98765 43210', { type: 'tel' })}</Grid>
          <Grid item xs={12} sm={6} md={4}>{field('flatSize', 'Flat size', '3BHK', { required: true })}</Grid>
          <Grid item xs={12} sm={6} md={4}>{field('budget', 'Budget', '10 lakhs', { required: true })}</Grid>
          <Grid item xs={12} md={8}>{field('requirement', 'Requirement', 'Kitchen + wardrobe', { required: true })}</Grid>
        </Grid>
        {autoReady && (
          <Box data-testid="auto-send" sx={{ mt: 2, p: 1.5, borderRadius: '12px', border: `1px solid ${autoOn ? '#9fd5b5' : '#e7e2d8'}`, bgcolor: autoOn ? '#f1faf4' : undefined }}>
            <FormControlLabel control={<Switch checked={autoOn} disabled={running || !autoReady.ready} onChange={(e) => turnAuto(e.target.checked)} />} label="Send the first message automatically" />
            <Typography variant="body2" color="text.secondary">
              {autoReady.reason ?? (autoOn ? 'The Lead Agent sends the approved WhatsApp message as soon as it finishes. It cannot be taken back.' : 'Off. You open each draft in WhatsApp and press send yourself.')}
            </Typography>
            {autoOn && <FormControlLabel sx={{ mt: 0.5 }} control={<Checkbox checked={agreed} disabled={running} onChange={(e) => { setAgreed(e.target.checked); setAskAgreed(false); }} />} label="This customer agreed to get WhatsApp messages from us" />}
            {askAgreed && <FormHelperText error>Did the customer agree to WhatsApp messages? Tick this, or turn automatic sending off.</FormHelperText>}
          </Box>
        )}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mt: 2 }}>
          <Button type="submit" variant="contained" color="primary" size="large" startIcon={<StartIcon />} disabled={running}>
            {running ? 'Agents are working' : 'Start Sales Agents'}
          </Button>
          {running && <Button onClick={() => { hurry.current = true; skip.current?.(); }}>Skip to the drafts</Button>}
          <Typography variant="body2" color="text.secondary">{autoOn ? 'Only the first message is sent by itself. The other two stay drafts.' : 'Nothing is sent by itself. You press send in WhatsApp.'}</Typography>
        </Stack>
      </Card>

      <AiCallCard name={form.name} phone={form.phone} disabled={running} result={called} onResult={onCalled} />

      <Box ref={office} sx={{ mb: 2.5 }}>
        <OfficeFallback>
          <Suspense fallback={<Box sx={{ height: { xs: 340, sm: 480, lg: 640 }, borderRadius: '18px', bgcolor: '#1b1d27' }} />}>
            <OfficeStage status={status} step={step} stepText={stepText} content={now && writing ? screenFor(now.id, step, form, writing) : undefined} company={BRAND.name} owner={BRAND.isOwner} stepMs={STEP_MS} caption={now ? `${now.name}: ${stepText}` : ''} />
          </Suspense>
        </OfficeFallback>
      </Box>

      <Box aria-live="polite" sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(5, 1fr)' }, mb: 2.5 }}>
        {SALES_AGENTS.map((a) => {
          const st = status[a.id];
          return (
            <Card key={a.id} data-testid={`agent-${a.id}`} sx={{ p: 2, position: 'relative', overflow: 'hidden', minHeight: 168, borderColor: st === 'Working' ? brand.gold : undefined }}>
              {st === 'Working' && <LinearProgress color="secondary" sx={{ position: 'absolute', top: 0, left: 0, right: 0 }} />}
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.2 }}>
                <Box sx={{ display: 'grid', color: '#8a6d3b' }}>{ICONS[a.id]}</Box>
                <Chip size="small" label={st} sx={{ bgcolor: TONE[st].bg, color: TONE[st].fg }} />
              </Stack>
              <Typography sx={{ fontWeight: 700, fontSize: 15 }}>{a.name}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12.5 }}>{a.role}</Typography>
              <Typography sx={{ mt: 1.2, fontSize: 12.5, overflowWrap: 'anywhere' }}>
                {st === 'Working' ? `${stepText}…` : <><Box component="span" sx={{ color: brand.muted }}>Last task: </Box>{tasks[a.id] ?? 'None yet'}</>}
              </Typography>
            </Card>
          );
        })}
      </Box>

      {plan && (
        <Box ref={results} data-testid="sales-results">
          <Card sx={{ p: 2, mb: 2 }}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <DateIcon sx={{ color: '#8a6d3b' }} />
              <Box>
                <Typography sx={{ fontWeight: 700 }}>Next step: {longDay(plan.nextStep.date)}</Typography>
                <Typography variant="body2" color="text.secondary">{plan.nextStep.label}. {plan.visitFixed ? 'It is saved with the lead in AI Calling Leads.' : 'This date is a suggestion and is not saved in Follow Ups.'}</Typography>
                <Typography variant="body2" color="text.secondary">Quotation note: {plan.brief}</Typography>
              </Box>
            </Stack>
          </Card>
          {sent && (sent.ok
            ? <Alert severity="success" sx={{ mb: 2, whiteSpace: 'pre-line' }}>{`WhatsApp accepted the first message to ${to.name}. This text was sent:\n\n${sent.text}`}</Alert>
            : <Alert severity="error" sx={{ mb: 2 }}>The first message to {to.name} was not sent: {sent.reason} You can still open the draft below in WhatsApp.</Alert>)}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ sm: 'flex-start' }} sx={{ mb: 1.5 }}>
            <Typography sx={{ fontWeight: 700 }}>{plan.drafts.length} drafts ready</Typography>
            <TextField size="small" type="tel" label={`WhatsApp number of ${to.name}`} placeholder="98765 43210" value={to.phone} onChange={(e) => setTo((t) => ({ ...t, phone: e.target.value }))} error={!!to.phone.trim() && !waNumber}
              helperText={waNumber ? `Opens the chat with +${waNumber}` : to.phone.trim() ? 'This number does not look complete.' : 'Enter the number to open WhatsApp.'} sx={{ width: { sm: 300 } }} />
          </Stack>
          <Grid container spacing={2}>
            {plan.drafts.map((d) => (
              <Grid item xs={12} lg={4} key={d.id}>
                <Card sx={{ p: 2, height: '100%' }} data-testid={`draft-${d.id}`}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ mb: 1.2 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 14.5 }}>{d.title}</Typography>
                    <Chip size="small" label={d.id === 'first' && sent?.ok ? 'Already sent' : 'Draft'} />
                  </Stack>
                  <TextField fullWidth multiline minRows={8} value={d.text} onChange={(e) => editDraft(d.id, e.target.value)} inputProps={{ 'aria-label': d.title }} />
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1.2 }}>
                    <Button size="small" variant="contained" startIcon={<WhatsAppIcon />} disabled={!waNumber || !d.text.trim()} component="a" href={waNumber ? whatsappDraftLink(waNumber, d.text) : undefined} target="_blank" rel="noopener noreferrer" sx={{ bgcolor: '#1f7a47', '&:hover': { bgcolor: '#185f37' } }}>Open in WhatsApp</Button>
                    <Button size="small" startIcon={<CopyIcon />} onClick={() => void copy(d.text)}>Copy message</Button>
                  </Stack>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Box>
      )}
    </Box>
  );
}
