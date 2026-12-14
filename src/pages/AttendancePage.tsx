/**
 * Attendance: today's live board (present, absent, leave, work from home), each person's
 * check-in and check-out, where they are, site visits, hours worked and a month score.
 * Everyone checks themselves in; an admin can correct any day.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Avatar, Box, Button, Card, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, MenuItem, Stack,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/SearchRounded';
import RefreshIcon from '@mui/icons-material/RefreshRounded';
import EditIcon from '@mui/icons-material/EditOutlined';
import PeopleIcon from '@mui/icons-material/GroupsOutlined';
import PresentIcon from '@mui/icons-material/HowToRegOutlined';
import AbsentIcon from '@mui/icons-material/PersonOffOutlined';
import LeaveIcon from '@mui/icons-material/EventBusyOutlined';
import HomeIcon from '@mui/icons-material/HomeOutlined';
import PlaceIcon from '@mui/icons-material/PlaceOutlined';
import { useAppSelector } from '../hooks/store';
import { useNotify } from '../components/common/Notifier';
import { ACCENT, ErrorNote, Loading, PageHeader, Pill, Segmented, StatCard, colorFor, initials, tableHead } from '../components/ops/ui';
import { fmtTime, hm, opsApi, opsError, todayIso, type AttendanceDay, type AttendanceRecord } from '../features/ops/api';
import { brand } from '../theme';

type Filter = 'all' | 'present' | 'absent' | 'leave' | 'wfh' | 'not_in';
const STATUS: Record<string, [string, string]> = {
  present: ['Present', ACCENT.green], absent: ['Absent', ACCENT.red], leave: ['On leave', ACCENT.amber], wfh: ['Work from home', ACCENT.purple], not_in: ['Not in yet', brand.muted],
};
const PLACE: Record<string, string> = { office: 'Office', site: 'At site', visit: 'Client visit', home: 'Home' };

function Score({ value }: { value: number }) {
  const color = value >= 80 ? ACCENT.green : value >= 50 ? ACCENT.amber : ACCENT.red;
  return (
    <Tooltip title="Days present this month, out of working days (Mon to Sat, leave not counted)">
      <Box sx={{ position: 'relative', width: 38, height: 38 }}>
        <CircularProgress variant="determinate" value={100} size={38} thickness={4} sx={{ color: brand.cream, position: 'absolute' }} />
        <CircularProgress variant="determinate" value={value} size={38} thickness={4} sx={{ color, position: 'absolute' }} />
        <Typography sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 10.5, fontWeight: 700, color }}>{value}%</Typography>
      </Box>
    </Tooltip>
  );
}

function MyDay({ onChanged }: { onChanged: () => void }) {
  const notify = useNotify();
  const [me, setMe] = useState<AttendanceRecord | null | undefined>(undefined);
  const [place, setPlace] = useState('office');
  const [note, setNote] = useState('');
  const [visit, setVisit] = useState('60');
  const load = () => opsApi.myAttendance().then(setMe).catch(() => setMe(null));
  useEffect(() => { void load(); }, []);
  const act = async (f: () => Promise<unknown>, msg: string) => {
    try { await f(); notify(msg, 'success'); await load(); onChanged(); } catch (e) { notify(opsError(e), 'error'); }
  };
  if (me === undefined) return null;
  return (
    <Card sx={{ p: 2, mb: 2, bgcolor: brand.charcoal, color: '#fff' }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="overline" sx={{ color: brand.sand }}>My day</Typography>
          <Typography sx={{ fontWeight: 600 }}>
            {!me?.checkInAt ? 'You have not checked in today.' : me.checkOutAt ? `Checked out at ${fmtTime(me.checkOutAt)} · worked ${hm(me.workedMin)}` : `Checked in at ${fmtTime(me.checkInAt)} · ${PLACE[me.place ?? 'office']}${me.placeNote ? `, ${me.placeNote}` : ''}`}
          </Typography>
          {!!me?.visits && <Typography variant="caption" sx={{ color: 'rgba(255,255,255,.65)' }}>{me.visits} visits · {hm(me.visitMinutes)}</Typography>}
        </Box>
        {!me?.checkInAt && (
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <TextField select size="small" value={place} onChange={(e) => setPlace(e.target.value)} sx={{ bgcolor: '#fff', borderRadius: 1, minWidth: 140 }}>
              {Object.entries(PLACE).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
            </TextField>
            <TextField size="small" placeholder="Site or area (optional)" value={note} onChange={(e) => setNote(e.target.value)} sx={{ bgcolor: '#fff', borderRadius: 1 }} />
            <Button variant="contained" sx={{ bgcolor: brand.gold, '&:hover': { bgcolor: brand.sand } }} onClick={() => act(() => opsApi.checkIn(place, note || undefined), 'Checked in')}>Check in</Button>
          </Stack>
        )}
        {me?.checkInAt && !me.checkOutAt && (
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <TextField size="small" type="number" label="Visit minutes" value={visit} onChange={(e) => setVisit(e.target.value)} sx={{ bgcolor: '#fff', borderRadius: 1, width: 130 }} />
            <Button variant="outlined" sx={{ color: '#fff', borderColor: 'rgba(255,255,255,.4)' }} onClick={() => act(() => opsApi.addVisit(Number(visit) || 60), 'Visit added')}>Add site visit</Button>
            <Button variant="contained" sx={{ bgcolor: brand.gold, '&:hover': { bgcolor: brand.sand } }} onClick={() => act(() => opsApi.checkOut(), 'Checked out')}>Check out</Button>
          </Stack>
        )}
      </Stack>
    </Card>
  );
}

const hhmm = (d: string | null | undefined) => (d ? new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }) : '');

function EditDay({ row, day, onClose, onSaved }: { row: AttendanceDay['rows'][number] | null; day: string; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ status: 'present', checkIn: '', checkOut: '', place: 'office', placeNote: '', note: '' });
  const [error, setError] = useState('');
  useEffect(() => {
    if (!row) return;
    const r = row.record;
    setF({ status: row.status === 'not_in' ? 'present' : row.status, checkIn: hhmm(r?.checkInAt) || '09:30', checkOut: hhmm(r?.checkOutAt), place: r?.place ?? 'office', placeNote: r?.placeNote ?? '', note: r?.note ?? '' });
    setError('');
  }, [row]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const working = f.status === 'present' || f.status === 'wfh';
  const save = async () => {
    if (!row) return;
    try {
      await opsApi.setAttendance(row.user.id, day, { status: f.status, checkIn: working ? f.checkIn || null : null, checkOut: working ? f.checkOut || null : null, place: working ? f.place : null, placeNote: f.placeNote || null, note: f.note || null });
      onSaved();
    } catch (e) { setError(opsError(e)); }
  };
  return (
    <Dialog open={!!row} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{row?.user.name} · {day}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="warning">{error}</Alert>}
          <TextField select label="Status" value={f.status} onChange={set('status')}>
            {['present', 'wfh', 'leave', 'absent'].map((s) => <MenuItem key={s} value={s}>{STATUS[s][0]}</MenuItem>)}
          </TextField>
          {working && (
            <>
              <Stack direction="row" spacing={2}>
                <TextField type="time" label="Check in" fullWidth value={f.checkIn} onChange={set('checkIn')} slotProps={{ inputLabel: { shrink: true } }} />
                <TextField type="time" label="Check out" fullWidth value={f.checkOut} onChange={set('checkOut')} slotProps={{ inputLabel: { shrink: true } }} />
              </Stack>
              <TextField select label="Where" value={f.place} onChange={set('place')}>{Object.entries(PLACE).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
              <TextField label="Site or area" value={f.placeNote} onChange={set('placeNote')} />
            </>
          )}
          <TextField label="Note" value={f.note} onChange={set('note')} />
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Cancel</Button><Button variant="contained" onClick={save}>Save</Button></DialogActions>
    </Dialog>
  );
}

export default function AttendancePage() {
  const isAdmin = useAppSelector((s) => s.auth.user?.role === 'admin');
  const [day, setDay] = useState(todayIso());
  const [data, setData] = useState<AttendanceDay | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [sortScore, setSortScore] = useState(false);
  const [editing, setEditing] = useState<AttendanceDay['rows'][number] | null>(null);
  const [updated, setUpdated] = useState<Date | null>(null);

  const load = () => opsApi.attendance(day).then((d) => { setData(d); setUpdated(new Date()); }).catch((e) => setError(opsError(e)));
  useEffect(() => {
    void load();
    const timer = window.setInterval(load, 60000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  const rows = useMemo(() => {
    const list = (data?.rows ?? []).filter((r) => (filter === 'all' || r.status === filter) && (!q || r.user.name.toLowerCase().includes(q.toLowerCase())));
    return sortScore ? [...list].sort((a, b) => b.score - a.score) : list;
  }, [data, filter, q, sortScore]);

  const t = data?.totals;
  return (
    <Box>
      <PageHeader title="Attendance" sub={data?.isToday ? "Today's attendance, updated every minute." : 'Attendance for the day you picked.'}
        actions={<>
          <TextField type="date" size="small" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
          {updated && <Typography variant="caption" color="text.secondary">Updated {updated.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</Typography>}
          <IconButton onClick={load}><RefreshIcon /></IconButton>
        </>} />
      {error ? <ErrorNote text={error} /> : !data || !t ? <Loading /> : (
        <>
          {data.isToday && <MyDay onChanged={load} />}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, 1fr)' }, gap: 2, mb: 2 }}>
            <StatCard label="Total" value={t.total} color={ACCENT.blue} icon={<PeopleIcon fontSize="small" />} hint={t.notIn ? `${t.notIn} not in yet` : undefined} />
            <StatCard label="Present" value={t.present} color={ACCENT.green} icon={<PresentIcon fontSize="small" />} />
            <StatCard label="Absent" value={t.absent} color={ACCENT.red} icon={<AbsentIcon fontSize="small" />} />
            <StatCard label="On leave" value={t.leave} color={ACCENT.amber} icon={<LeaveIcon fontSize="small" />} />
            <StatCard label="Work from home" value={t.wfh} color={ACCENT.purple} icon={<HomeIcon fontSize="small" />} />
          </Box>
          <Card>
            <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={1.5} sx={{ p: 2 }}>
              <Segmented value={filter} onChange={setFilter} options={[
                { id: 'all', label: `All (${t.total})` }, { id: 'present', label: 'Present' }, { id: 'absent', label: 'Absent' }, { id: 'leave', label: 'On leave' }, { id: 'wfh', label: 'WFH' },
                ...(data.isToday ? [{ id: 'not_in' as Filter, label: 'Not in yet' }] : []),
              ]} />
              <TextField size="small" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
            </Stack>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ ...tableHead, cursor: 'pointer' }} onClick={() => setSortScore((s) => !s)}>Name and score {sortScore ? '↓' : '⇅'}</TableCell>
                    {['Status', 'Last location', 'Check in and out', 'Visits', 'Worked', ...(isAdmin ? [''] : [])].map((h) => <TableCell key={h} sx={tableHead}>{h}</TableCell>)}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((r) => {
                    const rec = r.record;
                    const [label, color] = STATUS[r.status];
                    const under = rec?.checkOutAt && r.overtimeMin < 0;
                    return (
                      <TableRow key={r.user.id} hover>
                        <TableCell>
                          <Stack direction="row" spacing={1.2} alignItems="center" justifyContent="space-between" sx={{ minWidth: 200 }}>
                            <Stack direction="row" spacing={1} alignItems="center">
                              <Avatar sx={{ width: 28, height: 28, fontSize: 12, bgcolor: colorFor(r.user.name) }}>{initials(r.user.name)}</Avatar>
                              <Box><Typography variant="body2" sx={{ fontWeight: 600 }}>{r.user.name}</Typography><Typography variant="caption" color="text.secondary" sx={{ textTransform: 'capitalize' }}>{r.user.role}</Typography></Box>
                            </Stack>
                            <Score value={r.score} />
                          </Stack>
                        </TableCell>
                        <TableCell><Pill label={label} color={color} /></TableCell>
                        <TableCell sx={{ maxWidth: 260 }}>
                          {rec?.place ? (
                            <Stack direction="row" spacing={0.6} alignItems="flex-start">
                              <PlaceIcon sx={{ fontSize: 16, color: ACCENT.red, mt: 0.2 }} />
                              <Box><Typography variant="body2" sx={{ fontWeight: 600 }}>{rec.checkOutAt ? 'Checked out' : 'Checked in'}, {PLACE[rec.place]}</Typography>
                                {rec.placeNote && <Typography variant="caption" color="text.secondary" noWrap component="div">{rec.placeNote}</Typography>}</Box>
                            </Stack>
                          ) : <Typography variant="caption" color="text.secondary">{rec?.note ?? '—'}</Typography>}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2">{rec?.checkInAt ? `${fmtTime(rec.checkInAt)} → ${rec.checkOutAt ? fmtTime(rec.checkOutAt) : 'now'}` : '—'}</Typography>
                          {rec?.checkInAt && <Typography variant="caption" color="text.secondary">{hm(r.workedMin)}</Typography>}
                        </TableCell>
                        <TableCell>{rec?.visits ? <><Typography variant="body2">{hm(rec.visitMinutes)}</Typography><Typography variant="caption" color="text.secondary">{rec.visits} visits</Typography></> : '—'}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{r.workedMin ? hm(r.workedMin) : '0h'}</Typography>
                          {rec?.checkOutAt && r.overtimeMin !== 0 && (
                            <Typography variant="caption" sx={{ color: under ? ACCENT.red : ACCENT.green, fontWeight: 600 }}>{under ? `${hm(-r.overtimeMin)} short` : `+${hm(r.overtimeMin)} overtime`}</Typography>
                          )}
                        </TableCell>
                        {isAdmin && <TableCell><IconButton size="small" onClick={() => setEditing(r)}><EditIcon fontSize="small" /></IconButton></TableCell>}
                      </TableRow>
                    );
                  })}
                  {rows.length === 0 && <TableRow><TableCell colSpan={7} sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>Nobody here.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>A full day is {hm(data.standardMin)}. Location is what each person picks when checking in.</Typography>
        </>
      )}
      <EditDay row={editing} day={day} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />
    </Box>
  );
}
