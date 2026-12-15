/**
 * Lead journey dashboard (spec): the funnel by stage, follow-ups and visits
 * due today, recent activity with who did it, and conversion. The Reports
 * page shows the same numbers with the source breakdown.
 */
import { Alert, Box, Button, Grid, Skeleton, Stack, Typography } from '@mui/material';
import ArrowIcon from '@mui/icons-material/ArrowForwardRounded';
import { useNavigate } from 'react-router-dom';
import { journeyApi } from '../../features/journey/api';
import { JOURNEY_SOURCES, Panel, STAGE_META, SourceIcon, StatusChip, fmtTime, fmtDateTime, gold, goldSoft, sourceLabel, useLoad } from '../../features/journey/ui';
import { Timeline, channelIcon } from '../../features/journey/panels/FollowUpPanel';
import { getMode } from '../../services/api';
import { brand } from '../../theme';

export function JourneyDashboard({ report = false }: { report?: boolean }) {
  if (getMode() !== 'server') return <Alert severity="info">The lead journey dashboard needs the company server, because leads are shared by the whole team.</Alert>;
  return <Board report={report} />;
}

function Board({ report }: { report: boolean }) {
  const navigate = useNavigate();
  const { data, error } = useLoad(() => journeyApi.summary(), []);
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!data) return <Grid container spacing={2}>{[0, 1, 2, 3].map((i) => <Grid key={i} item xs={6} md={3}><Skeleton variant="rounded" height={96} /></Grid>)}</Grid>;
  const max = Math.max(1, ...data.funnel.map((f) => f.count));
  const due = [...data.overdue, ...data.dueToday];

  return (
    <Stack spacing={2}>
      <Grid container spacing={2}>
        {[
          { k: 'Open leads', v: data.open, s: `${data.total} in all` },
          { k: 'Conversion', v: `${data.conversion}%`, s: `${data.won} won, ${data.lost} lost` },
          { k: 'Design codes made', v: data.codesMade, s: 'Approved designs' },
          { k: 'Quotations shared', v: data.quotesShared, s: 'With customers' },
        ].map((c) => (
          <Grid key={c.k} item xs={6} md={3}>
            <Panel pad={2}>
              <Typography sx={{ fontSize: 12.5, color: brand.muted }}>{c.k}</Typography>
              <Typography sx={{ fontSize: 28, fontWeight: 750, letterSpacing: -0.5 }}>{c.v}</Typography>
              <Typography sx={{ fontSize: 12, color: brand.muted }}>{c.s}</Typography>
            </Panel>
          </Grid>
        ))}
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} md={7}>
          <Panel title="Lead funnel" pad={2} sx={{ height: '100%' }} actions={<Button size="small" endIcon={<ArrowIcon />} onClick={() => navigate('/leads')}>Leads</Button>}>
            <Stack spacing={1}>
              {data.funnel.map((f) => (
                <Stack key={f.stage} direction="row" spacing={1.5} alignItems="center" role="button" tabIndex={0} onClick={() => navigate(STAGE_META[f.stage].path)} sx={{ cursor: 'pointer', '&:hover .bar': { filter: 'brightness(0.95)' } }}>
                  <Box sx={{ width: 30, height: 30, borderRadius: '50%', bgcolor: goldSoft, color: '#8a6328', display: 'grid', placeItems: 'center', flex: 'none', '& svg': { fontSize: 17 } }}>{STAGE_META[f.stage].icon}</Box>
                  <Typography sx={{ width: 130, fontSize: 13, fontWeight: 600, flex: 'none' }}>{STAGE_META[f.stage].label}</Typography>
                  <Box sx={{ flex: 1, height: 22, bgcolor: '#f5f1ea', borderRadius: '6px', overflow: 'hidden' }}>
                    <Box className="bar" sx={{ width: `${Math.max(f.count ? 4 : 0, (f.count / max) * 100)}%`, height: '100%', bgcolor: gold, borderRadius: '6px', transition: 'width .4s' }} />
                  </Box>
                  <Typography sx={{ width: 34, textAlign: 'right', fontWeight: 700, fontSize: 13.5 }}>{f.count}</Typography>
                </Stack>
              ))}
              <Stack direction="row" spacing={2} sx={{ pt: 1, pl: 5.5 }}>
                <Typography sx={{ fontSize: 12.5 }}><b>{data.won}</b> won</Typography>
                <Typography sx={{ fontSize: 12.5 }}><b>{data.lost}</b> lost</Typography>
                <Typography sx={{ fontSize: 12.5 }}><b>{data.onHold}</b> on hold</Typography>
              </Stack>
            </Stack>
          </Panel>
        </Grid>
        <Grid item xs={12} md={5}>
          <Panel title="Due today" pad={2} sx={{ height: '100%' }} actions={<Button size="small" endIcon={<ArrowIcon />} onClick={() => navigate('/follow-ups')}>Follow Ups</Button>}>
            <Stack spacing={0.8}>
              {due.slice(0, 6).map((f) => {
                const late = new Date(f.dueAt).getTime() < Date.now();
                return (
                  <Stack key={f.id} direction="row" spacing={1.2} alignItems="center" role="button" tabIndex={0} onClick={() => navigate(`/leads?lead=${f.leadId}`)} sx={{ cursor: 'pointer', p: 1, borderRadius: '8px', '&:hover': { bgcolor: '#faf6ef' } }}>
                    <Box sx={{ color: brand.muted, display: 'grid', '& svg': { fontSize: 18 } }}>{channelIcon(f.channel)}</Box>
                    <Typography noWrap sx={{ flex: 1, fontSize: 13, fontWeight: 600 }}>{f.lead?.name}</Typography>
                    <Typography sx={{ fontSize: 12, color: late ? '#b0392b' : brand.muted }}>{late ? fmtDateTime(f.dueAt) : fmtTime(f.dueAt)}</Typography>
                  </Stack>
                );
              })}
              {data.consultsToday.map((c) => (
                <Stack key={c.id} direction="row" spacing={1.2} alignItems="center" sx={{ p: 1 }}>
                  <StatusChip label="Consultation" />
                  <Typography noWrap sx={{ flex: 1, fontSize: 13 }}>{c.lead?.name}</Typography>
                  <Typography sx={{ fontSize: 12, color: brand.muted }}>{fmtTime(c.scheduledAt)}</Typography>
                </Stack>
              ))}
              {data.visitsToday.map((v) => (
                <Stack key={v.id} direction="row" spacing={1.2} alignItems="center" sx={{ p: 1 }}>
                  <StatusChip label="Site visit" />
                  <Typography noWrap sx={{ flex: 1, fontSize: 13 }}>{v.lead?.name}</Typography>
                  <Typography sx={{ fontSize: 12, color: brand.muted }}>{fmtTime(v.scheduledAt)}</Typography>
                </Stack>
              ))}
              {!due.length && !data.consultsToday.length && !data.visitsToday.length && <Typography variant="body2" color="text.secondary">Nothing due today.</Typography>}
            </Stack>
          </Panel>
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} md={report ? 6 : 7}>
          <Panel title="Recent activity" pad={2} sx={{ height: '100%' }}>
            <Timeline items={data.recent} showLead />
          </Panel>
        </Grid>
        <Grid item xs={12} md={report ? 6 : 5}>
          <Panel title="Leads by source" pad={2} sx={{ height: '100%' }}>
            <Stack spacing={1}>
              {JOURNEY_SOURCES.map((s) => {
                const n = data.sources[s] ?? 0;
                const pct = data.total ? Math.round((n / data.total) * 100) : 0;
                return (
                  <Stack key={s} direction="row" spacing={1.2} alignItems="center">
                    <SourceIcon source={s} />
                    <Typography sx={{ width: 120, fontSize: 13 }}>{sourceLabel(s)}</Typography>
                    <Box sx={{ flex: 1, height: 8, bgcolor: '#f5f1ea', borderRadius: 4 }}><Box sx={{ width: `${pct}%`, height: '100%', bgcolor: '#cfae78', borderRadius: 4 }} /></Box>
                    <Typography sx={{ width: 64, textAlign: 'right', fontSize: 12.5 }}><b>{n}</b> · {pct}%</Typography>
                  </Stack>
                );
              })}
            </Stack>
          </Panel>
        </Grid>
      </Grid>
    </Stack>
  );
}
