/**
 * Site projects: every confirmed client order (from Billing) is a site project.
 * One line each with stage, planned vs actual progress, money and unread team chat.
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Badge, Box, Card, InputAdornment, LinearProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/SearchRounded';
import WorkIcon from '@mui/icons-material/HomeWorkOutlined';
import WalletIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import InflowIcon from '@mui/icons-material/SouthWestRounded';
import FlagIcon from '@mui/icons-material/OutlinedFlag';
import ChatIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import { ACCENT, ErrorNote, Loading, PageHeader, Person, Pill, STAGE_COLOR, Segmented, StatCard, tableHead } from '../components/ops/ui';
import { STAGE_LABEL, STAGES, fmtDay, opsApi, opsError, short, type ProjectListItem, type Stage } from '../features/ops/api';
import { brand } from '../theme';

export function ProgressPair({ estimated, actual, width = 150 }: { estimated: number; actual: number; width?: number }) {
  const ahead = actual >= estimated;
  return (
    <Stack spacing={0.4} sx={{ width }}>
      <Tooltip title={`Planned by today ${estimated}%`}>
        <LinearProgress variant="determinate" value={estimated} sx={{ height: 6, borderRadius: 3, bgcolor: brand.cream, '& .MuiLinearProgress-bar': { bgcolor: brand.sand } }} />
      </Tooltip>
      <Tooltip title={`Done ${actual}%`}>
        <LinearProgress variant="determinate" value={actual} sx={{ height: 6, borderRadius: 3, bgcolor: brand.cream, '& .MuiLinearProgress-bar': { bgcolor: ahead ? ACCENT.green : ACCENT.red } }} />
      </Tooltip>
      <Typography variant="caption" color="text.secondary">{actual}% done · plan {estimated}%</Typography>
    </Stack>
  );
}

export default function SiteProjectsPage() {
  const nav = useNavigate();
  const [rows, setRows] = useState<ProjectListItem[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [stage, setStage] = useState<'all' | Stage>('all');

  useEffect(() => { opsApi.projects().then(setRows).catch((e) => setError(opsError(e))); }, []);

  const shown = useMemo(() => (rows ?? []).filter((p) =>
    (stage === 'all' || p.stage === stage) &&
    (!q || `${p.title} ${p.number} ${p.customer.name} ${p.customer.city ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [rows, q, stage]);

  const t = useMemo(() => (rows ?? []).reduce((a, p) => ({
    value: a.value + p.money.projectValue, received: a.received + p.money.fundsReceived, dues: a.dues + p.money.receivableDues,
    late: a.late + (p.progress.actual < p.progress.estimated ? 1 : 0),
  }), { value: 0, received: 0, dues: 0, late: 0 }), [rows]);

  return (
    <Box>
      <PageHeader title="Site projects" sub="Every confirmed order from Billing shows here. Open one for its summary, plan, purchases and team chat." />
      {error ? <ErrorNote text={error} /> : !rows ? <Loading /> : (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2, mb: 3 }}>
            <StatCard label="Live projects" value={rows.filter((p) => p.stage !== 'completed').length} hint={`${rows.length} in all`} color={ACCENT.blue} icon={<WorkIcon fontSize="small" />} />
            <StatCard label="Project value" value={short(t.value)} color={ACCENT.purple} icon={<WalletIcon fontSize="small" />} />
            <StatCard label="Received" value={short(t.received)} hint={`${short(t.dues)} due now`} color={ACCENT.green} icon={<InflowIcon fontSize="small" />} />
            <StatCard label="Behind plan" value={t.late} hint="Done is less than planned by today" color={ACCENT.red} icon={<FlagIcon fontSize="small" />} />
          </Box>
          <Card>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" sx={{ p: 2 }}>
              <Segmented value={stage} onChange={setStage} options={[{ id: 'all', label: 'All' }, ...STAGES.map((s) => ({ id: s, label: STAGE_LABEL[s] }))]} />
              <TextField size="small" placeholder="Search client or project" value={q} onChange={(e) => setQ(e.target.value)}
                slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
            </Stack>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    {['Project', 'Client', 'Stage', 'Progress', 'Value', 'Received', 'Due now', 'Spent', 'Handover', ''].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {shown.map((p) => (
                    <TableRow key={p.id} hover sx={{ cursor: 'pointer' }} onClick={() => nav(`/site-projects/${p.id}`)}>
                      <TableCell><Typography variant="body2" sx={{ fontWeight: 600 }}>{p.title}</Typography><Typography variant="caption" color="text.secondary">{p.number}</Typography></TableCell>
                      <TableCell><Person name={p.customer.name} sub={p.customer.city ?? undefined} /></TableCell>
                      <TableCell><Pill label={STAGE_LABEL[p.stage]} color={STAGE_COLOR[p.stage]} /></TableCell>
                      <TableCell><ProgressPair estimated={p.progress.estimated} actual={p.progress.actual} /></TableCell>
                      <TableCell>{short(p.money.projectValue)}</TableCell>
                      <TableCell sx={{ color: ACCENT.green, fontWeight: 600 }}>{short(p.money.fundsReceived)}</TableCell>
                      <TableCell sx={{ color: p.money.receivableDues > 0 ? ACCENT.red : 'text.secondary', fontWeight: 600 }}>{short(p.money.receivableDues)}</TableCell>
                      <TableCell>{short(p.money.disbursed)}</TableCell>
                      <TableCell>{fmtDay(p.endDate)}</TableCell>
                      <TableCell>{p.unread > 0 && <Badge badgeContent={p.unread} color="error"><ChatIcon fontSize="small" color="action" /></Badge>}</TableCell>
                    </TableRow>
                  ))}
                  {shown.length === 0 && (
                    <TableRow><TableCell colSpan={10} sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>
                      {rows.length ? 'No project matches.' : 'No site projects yet. Create a client order in Billing and it shows here.'}
                    </TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </>
      )}
    </Box>
  );
}
