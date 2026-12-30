/**
 * SALES AGENTS. Enter a customer and press Start: five agents work one after the other
 * (Working, step text, Done) and leave three message drafts and the next step date.
 * Anything missing is asked for, not guessed. Nothing is sent from here: drafts are only
 * shown, edited and copied.
 */
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Card, Chip, Grid, LinearProgress, Stack, TextField, Typography } from '@mui/material';
import LeadIcon from '@mui/icons-material/PersonSearchOutlined';
import FollowIcon from '@mui/icons-material/EventRepeatOutlined';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import VisitIcon from '@mui/icons-material/PlaceOutlined';
import ClosingIcon from '@mui/icons-material/HandshakeOutlined';
import StartIcon from '@mui/icons-material/PlayArrowRounded';
import CopyIcon from '@mui/icons-material/ContentCopyRounded';
import DateIcon from '@mui/icons-material/EventAvailableOutlined';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { useAppSelector } from '../hooks/store';
import { BRAND, companyPhone } from '../features/brand';
import {
  EMPTY_INPUT, SALES_AGENTS, buildSalesPlan, longDay, questionsFor,
  type SalesAgentId, type SalesInput, type SalesPlan, type SalesQuestions,
} from '../features/salesagents/salesAgents';
import { brand } from '../theme';

type Status = 'Idle' | 'Working' | 'Done';
const STEP_MS = 900;
const LAST_TASKS = 'cubik.salesagents.lastTasks';

const ICONS: Record<SalesAgentId, JSX.Element> = {
  lead: <LeadIcon />, followup: <FollowIcon />, quotation: <QuoteIcon />, visit: <VisitIcon />, closing: <ClosingIcon />,
};
const TONE: Record<Status, { bg: string; fg: string }> = {
  Idle: { bg: '#efede8', fg: '#5e5b55' },
  Working: { bg: '#fbefd8', fg: '#8a5a12' },
  Done: { bg: '#dff3e3', fg: '#24733d' },
};
const allIdle = () => Object.fromEntries(SALES_AGENTS.map((a) => [a.id, 'Idle'])) as Record<SalesAgentId, Status>;

function loadTasks(): Partial<Record<SalesAgentId, string>> {
  try {
    return JSON.parse(localStorage.getItem(LAST_TASKS) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

export default function SalesAgentsPage() {
  const notify = useNotify();
  const company = useAppSelector((s) => s.pricing.rules.company);
  const [form, setForm] = useState<SalesInput>(EMPTY_INPUT);
  const [questions, setQuestions] = useState<SalesQuestions>({});
  const [status, setStatus] = useState(allIdle);
  const [step, setStep] = useState('');
  const [tasks, setTasks] = useState(loadTasks);
  const [running, setRunning] = useState(false);
  const [plan, setPlan] = useState<SalesPlan | null>(null);
  const alive = useRef(true);
  const results = useRef<HTMLDivElement>(null);

  // Leaving the screen stops the run.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (plan) results.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [plan]);

  const set = (k: keyof SalesInput) => (e: { target: { value: string } }) => {
    const { value } = e.target;
    setForm((f) => ({ ...f, [k]: value }));
    setQuestions((q) => ({ ...q, [k]: undefined }));
  };

  const start = async () => {
    const missing = questionsFor(form);
    setQuestions(missing);
    if (Object.keys(missing).length) return;

    const address = /^your studio address/i.test(company.address.trim()) ? '' : company.address.trim();
    const next = buildSalesPlan(form, { name: BRAND.name, phone: companyPhone(company.phone), address });
    const name = form.name.trim();
    const done = { ...tasks };
    setPlan(null);
    setStatus(allIdle());
    setRunning(true);
    for (const a of SALES_AGENTS) {
      setStatus((s) => ({ ...s, [a.id]: 'Working' }));
      for (const text of a.steps) {
        setStep(text);
        await new Promise((ok) => setTimeout(ok, STEP_MS));
        if (!alive.current) return;
      }
      done[a.id] = a.task(name);
      setTasks({ ...done });
      try {
        localStorage.setItem(LAST_TASKS, JSON.stringify(done));
      } catch {
        /* private mode */
      }
      setStatus((s) => ({ ...s, [a.id]: 'Done' }));
    }
    setStep('');
    setRunning(false);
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

  const asked = Object.values(questions).filter(Boolean).length;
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
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mt: 2 }}>
          <Button type="submit" variant="contained" color="primary" size="large" startIcon={<StartIcon />} disabled={running}>
            {running ? 'Agents are working' : 'Start Sales Agents'}
          </Button>
          <Typography variant="body2" color="text.secondary">Drafts only. No message is sent from this screen.</Typography>
        </Stack>
      </Card>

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
                {st === 'Working' ? `${step}…` : <><Box component="span" sx={{ color: brand.muted }}>Last task: </Box>{tasks[a.id] ?? 'None yet'}</>}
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
                <Typography variant="body2" color="text.secondary">{plan.nextStep.label}. This date is a suggestion and is not saved in Follow Ups.</Typography>
                <Typography variant="body2" color="text.secondary">Quotation note: {plan.brief}</Typography>
              </Box>
            </Stack>
          </Card>
          <Typography sx={{ fontWeight: 700, mb: 1 }}>{plan.drafts.length} drafts ready</Typography>
          <Grid container spacing={2}>
            {plan.drafts.map((d) => (
              <Grid item xs={12} lg={4} key={d.id}>
                <Card sx={{ p: 2, height: '100%' }} data-testid={`draft-${d.id}`}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ mb: 1.2 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 14.5 }}>{d.title}</Typography>
                    <Chip size="small" label="Draft" />
                  </Stack>
                  <TextField fullWidth multiline minRows={8} value={d.text} onChange={(e) => editDraft(d.id, e.target.value)} inputProps={{ 'aria-label': d.title }} />
                  <Button size="small" startIcon={<CopyIcon />} onClick={() => void copy(d.text)} sx={{ mt: 1 }}>Copy message</Button>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Box>
      )}
    </Box>
  );
}
