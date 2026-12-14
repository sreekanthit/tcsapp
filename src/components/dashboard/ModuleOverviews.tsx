/**
 * Dashboard module tabs: one short overview per area (Payments, Site projects, Procurement,
 * Attendance, Communication). Each shows only its own cards and one table, with a button
 * that opens the full page. Data comes from the same server calls as the full pages.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Box, Button, Card, Grid, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import ArrowIcon from '@mui/icons-material/ArrowForwardRounded';
import WalletIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import InIcon from '@mui/icons-material/SouthWestRounded';
import OutIcon from '@mui/icons-material/NorthEastRounded';
import DueIcon from '@mui/icons-material/EventBusyOutlined';
import SiteIcon from '@mui/icons-material/HomeWorkOutlined';
import LateIcon from '@mui/icons-material/ReportProblemOutlined';
import DoneIcon from '@mui/icons-material/TaskAltRounded';
import ChatIcon from '@mui/icons-material/ForumOutlined';
import CartIcon from '@mui/icons-material/ShoppingCartOutlined';
import ApproveIcon from '@mui/icons-material/FactCheckOutlined';
import TruckIcon from '@mui/icons-material/LocalShippingOutlined';
import PeopleIcon from '@mui/icons-material/GroupsOutlined';
import PresentIcon from '@mui/icons-material/HowToRegOutlined';
import AbsentIcon from '@mui/icons-material/PersonOffOutlined';
import LeaveIcon from '@mui/icons-material/EventNoteOutlined';
import HomeIcon from '@mui/icons-material/HomeOutlined';
import WaIcon from '@mui/icons-material/WhatsApp';
import { ACCENT, ErrorNote, Loading, Person, Pill, STAGE_COLOR, StatCard, colorFor, initials, tableHead } from '../ops/ui';
import { ProgressPair } from '../../pages/SiteProjectsPage';
import {
  PO_STATE_LABEL, STAGE_LABEL, fmtDay, fmtTime, hm, opsApi, opsError, rupees, short,
  type AttendanceDay, type ChatThread, type Finance, type ProjectListItem, type PurchaseOrder, type WhatsAppThread,
} from '../../features/ops/api';
import { brand } from '../../theme';

/** Loads once per tab open; shows the server note in demo mode. */
function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    load().then((d) => live && setData(d)).catch((e) => live && setError(opsError(e)));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { data, error };
}

function Cards({ children }: { children: ReactNode }) {
  return <Box><Grid container spacing={2}>{children}</Grid></Box>;
}
const cell = (n: number) => ({ item: true as const, xs: 12, sm: 6, md: 12 / n });

function Section({ title, sub, action, to, children }: { title: string; sub?: string; action: string; to: string; children: ReactNode }) {
  const nav = useNavigate();
  return (
    <Card sx={{ overflow: 'hidden' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2.5, py: 1.75, borderBottom: `1px solid ${brand.line}` }}>
        <Box>
          <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
          {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
        </Box>
        <Button size="small" endIcon={<ArrowIcon />} onClick={() => nav(to)}>{action}</Button>
      </Stack>
      <Box sx={{ overflowX: 'auto' }}>{children}</Box>
    </Card>
  );
}

function Empty({ text }: { text: string }) {
  return <Typography color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>{text}</Typography>;
}

/* ---------------------------------------------------------------- Payments */

export function PaymentsOverview() {
  const { data: f, error } = useLoad<Finance>(opsApi.finance);
  if (error) return <ErrorNote text={error} />;
  if (!f) return <Loading />;
  const t = f.totals;
  const rows = [...f.rows].sort((a, b) => b.money.receivableDues - a.money.receivableDues).slice(0, 6);
  return (
    <Stack spacing={2.5}>
      <Cards>
        <Grid {...cell(4)}><StatCard label="Project value" value={short(t.projectValue)} hint={`${t.projects} projects`} color={ACCENT.blue} icon={<WalletIcon />} /></Grid>
        <Grid {...cell(4)}><StatCard label="Received from clients" value={short(t.fundsReceived)} hint={`Due by today ${short(t.totalReceivables)}`} color={ACCENT.green} icon={<InIcon />} /></Grid>
        <Grid {...cell(4)}><StatCard label="Client dues" value={short(t.receivableDues)} hint="Instalments due, not received" color={ACCENT.red} icon={<DueIcon />} /></Grid>
        <Grid {...cell(4)}><StatCard label="Vendor dues" value={short(t.payableDues)} hint={`Paid out ${short(t.disbursed)}`} color={ACCENT.amber} icon={<OutIcon />} /></Grid>
      </Cards>
      <Section title="Client dues by project" sub="Highest dues first" action="Open Payments" to="/finance">
        {rows.length === 0 ? <Empty text="No client orders yet. Orders from Billing & Invoices show here." /> : (
          <Table size="small">
            <TableHead><TableRow>
              <TableCell sx={tableHead}>Project</TableCell><TableCell sx={tableHead}>Stage</TableCell>
              <TableCell sx={tableHead} align="right">Value</TableCell><TableCell sx={tableHead} align="right">Received</TableCell>
              <TableCell sx={tableHead} align="right">Dues</TableCell><TableCell sx={tableHead} align="right">Expected P&amp;L</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} hover>
                  <TableCell sx={{ minWidth: 220 }}><Person name={r.customer.name} sub={r.title} /></TableCell>
                  <TableCell><Pill label={STAGE_LABEL[r.stage]} color={STAGE_COLOR[r.stage]} /></TableCell>
                  <TableCell align="right">{rupees(r.money.projectValue)}</TableCell>
                  <TableCell align="right" sx={{ color: ACCENT.green }}>{rupees(r.money.fundsReceived)}</TableCell>
                  <TableCell align="right" sx={{ color: r.money.receivableDues > 0 ? ACCENT.red : 'text.secondary', fontWeight: 600 }}>{rupees(r.money.receivableDues)}</TableCell>
                  <TableCell align="right">{rupees(r.money.expectedPL)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </Stack>
  );
}

/* ---------------------------------------------------------------- Site projects */

export function ProjectsOverview() {
  const { data: list, error } = useLoad<ProjectListItem[]>(opsApi.projects);
  const nav = useNavigate();
  if (error) return <ErrorNote text={error} />;
  if (!list) return <Loading />;
  const active = list.filter((p) => p.stage !== 'completed');
  const delayed = active.filter((p) => p.progress.actual < p.progress.estimated || p.progress.milestones.delayed > 0);
  const unread = list.reduce((a, p) => a + p.unread, 0);
  return (
    <Stack spacing={2.5}>
      <Cards>
        <Grid {...cell(4)}><StatCard label="Active projects" value={active.length} hint={`${list.length - active.length} completed`} color={ACCENT.blue} icon={<SiteIcon />} /></Grid>
        <Grid {...cell(4)}><StatCard label="On track" value={active.length - delayed.length} color={ACCENT.green} icon={<DoneIcon />} /></Grid>
        <Grid {...cell(4)}><StatCard label="Behind plan" value={delayed.length} hint="Done less than planned by today" color={ACCENT.red} icon={<LateIcon />} /></Grid>
        <Grid {...cell(4)}><StatCard label="Unread team messages" value={unread} color={ACCENT.purple} icon={<ChatIcon />} /></Grid>
      </Cards>
      <Section title="Site projects" sub="Planned vs done for each confirmed order" action="Open Site projects" to="/site-projects">
        {active.length === 0 ? <Empty text="No active site projects yet. Each confirmed client order becomes one." /> : (
          <Table size="small">
            <TableHead><TableRow>
              <TableCell sx={tableHead}>Project</TableCell><TableCell sx={tableHead}>Stage</TableCell><TableCell sx={tableHead}>Progress</TableCell>
              <TableCell sx={tableHead}>Handover</TableCell><TableCell sx={tableHead} align="right">Client dues</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {active.slice(0, 8).map((p) => (
                <TableRow key={p.id} hover sx={{ cursor: 'pointer' }} onClick={() => nav(`/site-projects/${p.id}`)}>
                  <TableCell sx={{ minWidth: 220 }}><Person name={p.customer.name} sub={p.title} /></TableCell>
                  <TableCell><Pill label={STAGE_LABEL[p.stage]} color={STAGE_COLOR[p.stage]} /></TableCell>
                  <TableCell><ProgressPair estimated={p.progress.estimated} actual={p.progress.actual} /></TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDay(p.endDate)}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600, color: p.money.receivableDues > 0 ? ACCENT.red : 'text.secondary' }}>{rupees(p.money.receivableDues)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </Stack>
  );
}

/* ---------------------------------------------------------------- Procurement */

const PO_COLOR: Record<string, string> = { requested: ACCENT.amber, approved: ACCENT.teal, ordered: ACCENT.blue, accepted: ACCENT.blue, processing: ACCENT.purple, delivered: ACCENT.green, cancelled: '#999' };

export function ProcurementOverview() {
  const { data: pos, error } = useLoad<PurchaseOrder[]>(() => opsApi.purchases());
  if (error) return <ErrorNote text={error} />;
  if (!pos) return <Loading />;
  const live = pos.filter((p) => p.state !== 'cancelled');
  const open = live.filter((p) => p.state !== 'delivered' && p.state !== 'requested');
  const waiting = live.filter((p) => p.state === 'requested');
  const late = open.filter((p) => p.overdueDays > 0);
  const unpaid = live.filter((p) => p.state !== 'requested').reduce((a, p) => a + Math.max(0, p.amount - p.paidAmount - p.tdsAmount), 0);
  const recent = [...live].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  return (
    <Stack spacing={2.5}>
      <Cards>
        <Grid {...cell(4)}><StatCard label="Open orders" value={open.length} hint={short(open.reduce((a, p) => a + p.amount, 0))} color={ACCENT.blue} icon={<CartIcon />} /></Grid>
        <Grid {...cell(4)}><StatCard label="Waiting for approval" value={waiting.length} color={ACCENT.amber} icon={<ApproveIcon />} /></Grid>
        <Grid {...cell(4)}><StatCard label="Late deliveries" value={late.length} color={ACCENT.red} icon={<TruckIcon />} /></Grid>
        <Grid {...cell(4)}><StatCard label="Unpaid to vendors" value={short(unpaid)} color={ACCENT.purple} icon={<OutIcon />} /></Grid>
      </Cards>
      <Section title="Latest purchase orders" action="Open Procurement" to="/procurement">
        {recent.length === 0 ? <Empty text="No purchase orders yet." /> : (
          <Table size="small">
            <TableHead><TableRow>
              <TableCell sx={tableHead}>Order</TableCell><TableCell sx={tableHead}>Vendor</TableCell><TableCell sx={tableHead}>Project</TableCell>
              <TableCell sx={tableHead}>State</TableCell><TableCell sx={tableHead}>Delivery</TableCell><TableCell sx={tableHead} align="right">Amount</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {recent.map((p) => (
                <TableRow key={p.id} hover>
                  <TableCell sx={{ minWidth: 200 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.title}</Typography>
                    <Typography variant="caption" color="text.secondary">{p.number}</Typography>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{p.vendor.name}</TableCell>
                  <TableCell sx={{ minWidth: 160 }}>{p.order?.title ?? '—'}</TableCell>
                  <TableCell><Pill label={PO_STATE_LABEL[p.state]} color={PO_COLOR[p.state] ?? ACCENT.blue} /></TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap', color: p.overdueDays > 0 ? ACCENT.red : undefined }}>
                    {p.state === 'delivered' ? `Delivered ${fmtDay(p.deliveredAt)}` : fmtDay(p.deliveryDate)}{p.overdueDays > 0 ? ` · ${p.overdueDays}d late` : ''}
                  </TableCell>
                  <TableCell align="right">{rupees(p.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </Stack>
  );
}

/* ---------------------------------------------------------------- Attendance */

const STATUS: Record<string, { label: string; color: string }> = {
  present: { label: 'Present', color: ACCENT.green }, absent: { label: 'Absent', color: ACCENT.red },
  leave: { label: 'On leave', color: ACCENT.amber }, wfh: { label: 'Work from home', color: ACCENT.purple }, not_in: { label: 'Not in yet', color: '#8a8a8a' },
};
const PLACE: Record<string, string> = { office: 'Office', site: 'At site', visit: 'Client visit', home: 'Home' };

export function AttendanceOverview() {
  const { data: d, error } = useLoad<AttendanceDay>(() => opsApi.attendance());
  if (error) return <ErrorNote text={error} />;
  if (!d) return <Loading />;
  const t = d.totals;
  return (
    <Stack spacing={2.5}>
      <Cards>
        <Grid {...cell(5)}><StatCard label="Team" value={t.total} hint={t.notIn ? `${t.notIn} not in yet` : undefined} color={ACCENT.blue} icon={<PeopleIcon />} /></Grid>
        <Grid {...cell(5)}><StatCard label="Present" value={t.present} color={ACCENT.green} icon={<PresentIcon />} /></Grid>
        <Grid {...cell(5)}><StatCard label="Absent" value={t.absent} color={ACCENT.red} icon={<AbsentIcon />} /></Grid>
        <Grid {...cell(5)}><StatCard label="On leave" value={t.leave} color={ACCENT.amber} icon={<LeaveIcon />} /></Grid>
        <Grid {...cell(5)}><StatCard label="Work from home" value={t.wfh} color={ACCENT.purple} icon={<HomeIcon />} /></Grid>
      </Cards>
      <Section title="Today's team" sub="Check in, place and hours worked" action="Open Attendance" to="/attendance">
        {d.rows.length === 0 ? <Empty text="No team members yet." /> : (
          <Table size="small">
            <TableHead><TableRow>
              <TableCell sx={tableHead}>Name</TableCell><TableCell sx={tableHead}>Status</TableCell><TableCell sx={tableHead}>Place</TableCell>
              <TableCell sx={tableHead}>Check in and out</TableCell><TableCell sx={tableHead} align="right">Worked</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {d.rows.map((r) => (
                <TableRow key={r.user.id} hover>
                  <TableCell sx={{ minWidth: 180 }}><Person name={r.user.name} sub={r.user.role} /></TableCell>
                  <TableCell><Pill label={STATUS[r.status].label} color={STATUS[r.status].color} /></TableCell>
                  <TableCell sx={{ minWidth: 140 }}>{r.record?.place ? `${PLACE[r.record.place] ?? r.record.place}${r.record.placeNote ? `, ${r.record.placeNote}` : ''}` : '—'}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{r.record?.checkInAt ? `${fmtTime(r.record.checkInAt)} to ${r.record.checkOutAt ? fmtTime(r.record.checkOutAt) : 'now'}` : '—'}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{r.workedMin ? hm(r.workedMin) : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </Stack>
  );
}

/* ---------------------------------------------------------------- Communication */

export function CommunicationOverview() {
  const { data, error } = useLoad<[ChatThread[], WhatsAppThread[]]>(() => Promise.all([opsApi.chatThreads(), opsApi.whatsapp()]));
  const nav = useNavigate();
  if (error) return <ErrorNote text={error} />;
  if (!data) return <Loading />;
  const [threads, wa] = data;
  const unread = threads.reduce((a, t) => a + t.unread, 0);
  const inbound = wa.reduce((a, w) => a + w.inbound, 0);
  const recent = threads.filter((t) => t.last).sort((a, b) => b.last!.createdAt.localeCompare(a.last!.createdAt)).slice(0, 6);
  const waRecent = [...wa].sort((a, b) => (b.messages[b.messages.length - 1]?.createdAt ?? '').localeCompare(a.messages[a.messages.length - 1]?.createdAt ?? '')).slice(0, 6);
  const row = (key: string, name: string, title: string, text: string, time: string, badge: number, onClick: () => void) => (
    <Stack key={key} direction="row" spacing={1.2} alignItems="center" onClick={onClick} sx={{ px: 2.5, py: 1.2, cursor: 'pointer', borderBottom: `1px solid ${brand.line}`, '&:hover': { bgcolor: brand.ivory } }}>
      <Avatar sx={{ width: 32, height: 32, fontSize: 12, fontWeight: 700, bgcolor: `${colorFor(name)}22`, color: colorFor(name) }}>{initials(name)}</Avatar>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{title}</Typography>
        <Typography variant="caption" color="text.secondary" noWrap component="div">{text}</Typography>
      </Box>
      <Stack alignItems="flex-end" spacing={0.3}>
        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{time}</Typography>
        {badge > 0 && <Box sx={{ minWidth: 18, height: 18, px: 0.6, borderRadius: 9, bgcolor: 'error.main', color: '#fff', fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{badge}</Box>}
      </Stack>
    </Stack>
  );
  return (
    <Stack spacing={2.5}>
      <Cards>
        <Grid {...cell(3)}><StatCard label="Unread team messages" value={unread} hint={`${threads.length} project chats`} color={ACCENT.purple} icon={<ChatIcon />} /></Grid>
        <Grid {...cell(3)}><StatCard label="WhatsApp from leads" value={inbound} hint={`${wa.length} conversations`} color={ACCENT.green} icon={<WaIcon />} /></Grid>
        <Grid {...cell(3)}><StatCard label="Active chats" value={recent.length} hint="Projects with messages" color={ACCENT.blue} icon={<SiteIcon />} /></Grid>
      </Cards>
      <Box><Grid container spacing={2}>
        <Grid item xs={12} md={6}>
          <Section title="Team chat" sub="Latest message in each project" action="Open Team chat" to="/team-chat">
            {recent.length === 0 ? <Empty text="No team messages yet." /> : recent.map((t) => row(t.id, t.client, t.title, `${t.last!.userName}: ${t.last!.body}`, fmtTime(t.last!.createdAt), t.unread, () => nav('/team-chat')))}
          </Section>
        </Grid>
        <Grid item xs={12} md={6}>
          <Section title="WhatsApp inbox" sub="Messages to and from leads" action="Open inbox" to="/team-chat">
            {waRecent.length === 0 ? <Empty text="No WhatsApp messages yet." /> : waRecent.map((w) => {
              const m = w.messages[w.messages.length - 1];
              return row(w.lead.id, w.lead.name, w.lead.name, m?.messageText ?? m?.summary ?? `${w.count} messages`, m ? fmtTime(m.createdAt) : '', w.inbound, () => nav('/team-chat'));
            })}
          </Section>
        </Grid>
      </Grid></Box>
    </Stack>
  );
}
