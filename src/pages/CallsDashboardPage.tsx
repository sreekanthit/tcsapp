/** AI calling dashboard: numbers, recent calls, consultations and follow-ups due. */
import { useEffect, useState } from 'react';
import { Alert, Box, Card, Chip, Grid, LinearProgress, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { PageHeader } from '../components/common/PageHeader';
import { callingApi, CallingError, needsServerMessage } from '../features/calling/api';
import { CallDetailDialog } from '../features/calling/CallDetailDialog';
import { CHANNEL_LABEL, fmtDateTime, KIND_LABEL, fmtDuration, LANG_LABEL, OUTCOME_LABEL, SCORE_COLOR, SOURCE_LABEL, STATUS_LABEL, VALUE_LABEL } from '../features/calling/labels';
import { getMode } from '../services/api';
import type { Appointment, CallLog, Stats } from '../features/calling/types';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const daysAgo = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() - n * 86400_000));

function Kpi({ label, value, hint, color }: { label: string; value: string | number; hint?: string; color?: string }) {
  return (
    <Card sx={{ p: 2, height: '100%' }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography variant="h4" sx={{ fontWeight: 700, color }}>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </Card>
  );
}

function Bars({ title, rows, names }: { title: string; rows: { key: string; count: number }[]; names: Record<string, string> }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Card sx={{ p: 2, height: '100%' }}>
      <Typography variant="subtitle2" gutterBottom>{title}</Typography>
      {rows.length ? rows.sort((a, b) => b.count - a.count).map((r) => (
        <Box key={r.key} sx={{ mb: 1 }}>
          <Stack direction="row" justifyContent="space-between"><Typography variant="body2">{names[r.key] ?? r.key}</Typography><Typography variant="body2">{r.count}</Typography></Stack>
          <LinearProgress variant="determinate" value={(r.count / max) * 100} color="secondary" sx={{ height: 6, borderRadius: 3 }} />
        </Box>
      )) : <Typography variant="body2" color="text.secondary">No data yet</Typography>}
    </Card>
  );
}

export default function CallsDashboardPage() {
  const [f, setF] = useState({ from: daysAgo(30), to: today(), language: '', source: '', status: '', budget: '', assignedTo: '' });
  const [stats, setStats] = useState<Stats | null>(null);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (getMode() !== 'server') return setError(needsServerMessage);
    Promise.all([callingApi.stats(f), callingApi.calls({ ...f, limit: '50' }), callingApi.appointments()])
      .then(([s, c, a]) => { setStats(s); setCalls(c); setAppts(a); setError(''); })
      .catch((e: CallingError) => setError(e.message));
  }, [f]);

  const sel = (k: keyof typeof f, label: string, o: Record<string, string>) => (
    <TextField select size="small" label={label} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} sx={{ minWidth: 130 }}>
      <MenuItem value="">All</MenuItem>
      {Object.entries(o).map(([k2, l]) => <MenuItem key={k2} value={k2}>{l}</MenuItem>)}
    </TextField>
  );
  const upcoming = appts.filter((a) => a.status === 'confirmed' && new Date(a.startsAt) >= new Date(Date.now() - 3600_000)).slice(0, 8);

  return (
    <>
      <PageHeader title="AI Calls Dashboard" subtitle="Calls, leads, consultations and follow-ups" actions={stats?.testMode ? <Chip color="secondary" label="Test mode: no real calls" /> : undefined} />
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}
      <Card sx={{ p: 2, mb: 2 }}>
        <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
          <TextField size="small" type="date" label="From" InputLabelProps={{ shrink: true }} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
          <TextField size="small" type="date" label="To" InputLabelProps={{ shrink: true }} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
          {sel('language', 'Language', { en: 'English', te: 'Telugu', hi: 'Hindi' })}
          {sel('source', 'Source', SOURCE_LABEL)}
          {sel('status', 'Lead status', STATUS_LABEL)}
          {sel('budget', 'Budget', Object.fromEntries(['below_5L', '5_10L', '10_15L', '15_20L', 'above_20L', 'not_decided'].map((k) => [k, VALUE_LABEL[k]])))}
          {stats?.salesTeam.length ? sel('assignedTo', 'Sales executive', Object.fromEntries(stats.salesTeam.map((n) => [n, n]))) : null}
        </Stack>
      </Card>
      {stats?.live && (
        <Card sx={{ p: 2, mb: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} justifyContent="space-between" sx={{ mb: 1 }}>
            <Typography variant="subtitle1" fontWeight={600}>Live calling today</Typography>
            <Typography variant="caption" color="text.secondary">
              {stats.testMode
                ? 'Test mode: no real calls are placed'
                : `${stats.live.autoNewLeads ? 'New leads: on' : 'New leads: off'} · ${stats.live.autoFollowUps ? 'Follow-ups: on' : 'Follow-ups: off'} · up to ${stats.live.maxConcurrentCalls} at a time`}
            </Typography>
          </Stack>
          <Grid container spacing={2}>
            {[
              ['Due to call now', stats.live.eligibleNow, 'Agreed to calls, not opted out'],
              ['On a call now', stats.live.activeNow, `Limit ${stats.live.maxConcurrentCalls}`],
              ['Completed today', stats.live.completedToday],
              ['Not answered or failed', stats.live.failedToday],
              ['Stopped by checks', stats.live.blockedToday, 'Consent, DND, hours or limits'],
              ['Visit requests', stats.visitRequests ?? 0, 'Wanted a visit, no time booked yet'],
            ].map(([l, val, hint]) => (
              <Grid item xs={6} sm={4} md={2} key={String(l)}><Kpi label={String(l)} value={val as number} hint={hint as string | undefined} /></Grid>
            ))}
          </Grid>
        </Card>
      )}
      {stats && (
        <Grid container spacing={2} sx={{ mb: 2 }}>
          {[
            ['Total leads', stats.totalLeads],
            ['Calls attempted', stats.callsAttempted],
            ['Calls connected', stats.callsConnected],
            ['Missed calls', stats.missedCalls],
            ['Qualified leads', stats.qualifiedLeads],
            ['Hot leads', stats.hotLeads, `${stats.warmLeads} warm · ${stats.coldLeads} cold`, '#c62828'],
            ['Consultations booked', stats.appointmentsBooked],
            ['Follow-ups pending', stats.followUpPending, `${stats.followUpDue} due now`],
            ['Converted', stats.converted],
            ['Conversion rate', `${stats.conversionRate}%`],
          ].map(([l, val, hint, color]) => (
            <Grid item xs={6} sm={4} md={2.4} key={String(l)}><Kpi label={String(l)} value={val as number} hint={hint as string | undefined} color={color as string | undefined} /></Grid>
          ))}
          <Grid item xs={12} md={4}><Bars title="Call outcomes" rows={stats.byOutcome} names={OUTCOME_LABEL} /></Grid>
          <Grid item xs={12} md={4}><Bars title="Leads by source" rows={stats.bySource} names={SOURCE_LABEL} /></Grid>
          <Grid item xs={12} md={4}><Bars title="Leads by language" rows={stats.byLanguage} names={LANG_LABEL} /></Grid>
        </Grid>
      )}
      <Grid container spacing={2}>
        <Grid item xs={12} lg={8}>
          <Card>
            <Typography variant="subtitle1" sx={{ p: 2, pb: 0, fontWeight: 600 }}>Recent calls and messages</Typography>
            <TableContainer>
              <Table size="small">
                <TableHead><TableRow><TableCell>When</TableCell><TableCell>Lead</TableCell><TableCell>Type</TableCell><TableCell>Outcome</TableCell><TableCell>Summary</TableCell></TableRow></TableHead>
                <TableBody>
                  {calls.map((c) => (
                    <TableRow key={c.id} hover sx={{ cursor: 'pointer' }} onClick={() => setOpen(c.id)}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(c.createdAt)}<Typography variant="caption" display="block" color="text.secondary">{fmtDuration(c.durationSec)}</Typography></TableCell>
                      <TableCell>{c.lead?.name}{c.lead && <Chip size="small" sx={{ ml: 0.5 }} color={SCORE_COLOR[c.lead.score]} label={c.lead.score} />}</TableCell>
                      <TableCell>{c.channel === 'voice' ? 'Call' : `${CHANNEL_LABEL[c.channel] ?? c.channel}${c.kind ? ` · ${KIND_LABEL[c.kind] ?? c.kind}` : ''}`}{c.mode === 'test' ? ' (test)' : ''}{c.language ? ` · ${LANG_LABEL[c.language]}` : ''}</TableCell>
                      <TableCell>{OUTCOME_LABEL[c.outcome ?? ''] ?? c.outcome ?? c.status}</TableCell>
                      <TableCell sx={{ maxWidth: 360 }}><Typography variant="body2" noWrap>{c.blockedReason ?? c.summary ?? c.messageText}</Typography></TableCell>
                    </TableRow>
                  ))}
                  {!calls.length && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>No calls in this period</TableCell></TableRow>}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Grid>
        <Grid item xs={12} lg={4}>
          <Card sx={{ p: 2 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }} gutterBottom>Upcoming consultations</Typography>
            {upcoming.map((a) => (
              <Box key={a.id} sx={{ py: 1, borderBottom: '1px solid #eee' }}>
                <Typography variant="body2" fontWeight={600}>{fmtDateTime(a.startsAt)}</Typography>
                <Typography variant="body2">{a.lead?.name} · {a.lead?.phone}</Typography>
                <Typography variant="caption" color="text.secondary">{a.location ?? a.lead?.location ?? 'Place to confirm'}{a.createdVia === 'test_call' ? ' · booked on a test call' : a.createdVia === 'ai_call' ? ' · booked by AI' : ''}</Typography>
              </Box>
            ))}
            {!upcoming.length && <Typography variant="body2" color="text.secondary">No consultations booked</Typography>}
          </Card>
        </Grid>
      </Grid>
      <CallDetailDialog callId={open} onClose={() => setOpen(null)} />
    </>
  );
}
