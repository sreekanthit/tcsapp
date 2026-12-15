/**
 * Lead Management as a table, drawn to the "Lead Tracking" picture: lead count
 * and value on top, a Lead Status and Filter By bar, and one row per lead with
 * a coloured status you can change in place, the phone, the next follow-up and
 * when the lead came in. Click a name to open the lead's full journey.
 */
import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, IconButton, InputAdornment, ListItemText, MenuItem, Select, Skeleton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import SearchIcon from '@mui/icons-material/SearchRounded';
import FilterIcon from '@mui/icons-material/FilterAltOutlined';
import SplitIcon from '@mui/icons-material/VerticalSplitOutlined';
import ResetIcon from '@mui/icons-material/FilterAltOffOutlined';
import ChatIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import CalendarAddIcon from '@mui/icons-material/EditCalendarOutlined';
import CallIcon from '@mui/icons-material/CallRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { journeyApi } from './api';
import type { JLeadRow, Stage } from './types';
import { JOURNEY_SOURCES, Panel, STAGES, SourceIcon, fmtDate, fmtTime, gold, goldPale, sourceLabel, stageIndex, useLoad } from './ui';
import { MarkLostDialog, ScheduleFollowUpDialog } from './panels/FollowUpPanel';
import { useTeam } from './hooks';
import { useNotify } from '../../components/common/Notifier';
import { brand } from '../../theme';

/** Status shown in the table: the stage, or the outcome once a lead is closed. */
type StatusKey = Stage | 'won' | 'lost' | 'on_hold';
const STATUS_LABEL: Record<StatusKey, string> = {
  lead_source: 'New',
  consultation: 'Consultation',
  site_visit: 'Site Visit',
  office_discussion: 'Office Discussion',
  design_code: 'Generate Code',
  quotation: 'Quotation',
  follow_up: 'Follow Up',
  won: 'Won',
  on_hold: 'On Hold',
  lost: 'Lost',
};
const STATUS_TONE: Record<StatusKey, [string, string]> = {
  lead_source: ['#d7ecfb', '#1f5f8f'],
  consultation: ['#cfe3fb', '#1d4f99'],
  site_visit: ['#d9f0df', '#256b3b'],
  office_discussion: ['#e9defb', '#5d3b9e'],
  design_code: ['#e9defb', '#5d3b9e'],
  quotation: ['#fde3cf', '#9a4d14'],
  follow_up: ['#fbe7bf', '#8a5a12'],
  won: ['#cfeed8', '#1d6a36'],
  on_hold: ['#e9e8e4', '#57544e'],
  lost: ['#fbd9d4', '#a3302a'],
};
const statusOf = (l: JLeadRow): StatusKey => (l.outcome === 'open' ? l.stage : l.outcome);
const ALL_STATUSES = Object.keys(STATUS_LABEL) as StatusKey[];

const FILTER_BY = [
  { id: '', label: 'All leads' },
  { id: 'due', label: 'Follow-up due' },
  { id: 'high', label: 'High priority' },
  { id: 'unassigned', label: 'Not assigned' },
  ...JOURNEY_SOURCES.map((s) => ({ id: `src:${s}`, label: `Source: ${sourceLabel(s)}` })),
];

const IST = 'Asia/Kolkata';
const inrPlain = (n: number) => `INR ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n))}`;
/** "+91 98480 12345" shown as "+91 984XX 123XX"; the full number is on hover and on the call button. */
function maskPhone(p: string) {
  const d = p.replace(/\D/g, '').slice(-10);
  if (d.length < 10) return p;
  return `+91 ${d.slice(0, 3)}XX ${d.slice(5, 8)}XX`;
}
const waLink = (p: string) => `https://wa.me/${(p.replace(/\D/g, '').length === 10 ? '91' : '') + p.replace(/\D/g, '')}`;
function dueState(iso?: string | null): 'none' | 'overdue' | 'today' | 'later' {
  if (!iso) return 'none';
  const t = new Date(iso);
  const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(d);
  if (t.getTime() < Date.now()) return 'overdue';
  return day(t) === day(new Date()) ? 'today' : 'later';
}
const shortDate = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: IST, day: 'numeric', month: 'short' }).format(new Date(iso));

export function LeadsTable({ onOpen, onSplit, onAdd, reloadKey }: { onOpen: (id: string, stage?: Stage) => void; onSplit: () => void; onAdd: () => void; reloadKey: number }) {
  const notify = useNotify();
  const team = useTeam();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [statuses, setStatuses] = useState<StatusKey[]>([]);
  const [filterBy, setFilterBy] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [followFor, setFollowFor] = useState<JLeadRow | null>(null);
  const [lostFor, setLostFor] = useState<JLeadRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const source = filterBy.startsWith('src:') ? filterBy.slice(4) : undefined;
  const { data, error, loading, reload } = useLoad(() => journeyApi.leads({ filter: 'all', q: debounced || undefined, source }), [debounced, source, reloadKey]);

  const rows = useMemo(() => {
    let list = data?.leads ?? [];
    if (statuses.length) list = list.filter((l) => statuses.includes(statusOf(l)));
    if (filterBy === 'due') list = list.filter((l) => ['overdue', 'today'].includes(dueState(l.nextFollowUpDue)));
    if (filterBy === 'high') list = list.filter((l) => l.priority === 'High');
    if (filterBy === 'unassigned') list = list.filter((l) => !l.assignedTo);
    return list;
  }, [data, statuses, filterBy]);
  const value = useMemo(() => rows.reduce((s, l) => s + (l.value ?? 0), 0), [rows]);
  const allPicked = rows.length > 0 && rows.every((r) => picked.includes(r.id));

  const changeStatus = async (l: JLeadRow, to: StatusKey) => {
    if (to === statusOf(l)) return;
    if (to === 'lost') return setLostFor(l);
    setBusyId(l.id);
    try {
      if (to === 'won' || to === 'on_hold') await journeyApi.setOutcome(l.id, to);
      else {
        if (l.outcome !== 'open') await journeyApi.setOutcome(l.id, 'open');
        if (to !== l.stage) await journeyApi.moveStage(l.id, to);
      }
      notify(`${l.name}: ${STATUS_LABEL[to]}`, 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusyId(null);
      void reload();
    }
  };

  const assign = async (who: string) => {
    const ids = [...picked];
    try {
      await Promise.all(ids.map((id) => journeyApi.updateLead(id, { assignedTo: who || null })));
      notify(who ? `${ids.length} lead(s) assigned to ${who}` : `${ids.length} lead(s) unassigned`, 'success');
      setPicked([]);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      void reload();
    }
  };

  const cell = { fontSize: 13, py: 1.1, borderColor: '#efe9df' };
  const head = { fontSize: 13, fontWeight: 700, color: brand.ink, bgcolor: '#faf7f2', borderColor: '#ebe4d8', whiteSpace: 'nowrap' as const, py: 1.3 };

  return (
    <Panel pad={0} sx={{ overflow: 'hidden' }}>
      {/* Title */}
      <Box sx={{ px: 2.4, py: 1.6, borderBottom: '1px solid #efe9df' }}>
        <Typography sx={{ fontSize: 19, fontWeight: 700 }}>Leads</Typography>
      </Box>
      {/* Count, value and actions */}
      <Stack direction="row" alignItems="center" spacing={3} sx={{ px: 2.4, py: 1.5 }}>
        <Box>
          <Typography sx={{ fontSize: 12.5, color: brand.muted }}>Leads Count:</Typography>
          <Typography sx={{ fontSize: 18, fontWeight: 600, color: '#2f7fc1' }}>{data ? rows.length : '…'}</Typography>
        </Box>
        <Box sx={{ width: '1px', alignSelf: 'stretch', bgcolor: '#ebe4d8' }} />
        <Box>
          <Tooltip title="The newest quotation's total, or the customer's budget where there is no quotation yet">
            <Typography sx={{ fontSize: 12.5, color: brand.muted }}>Leads Value:</Typography>
          </Tooltip>
          <Typography sx={{ fontSize: 18, fontWeight: 600, color: '#2f7fc1' }}>{data ? inrPlain(value) : '…'}</Typography>
        </Box>
        <Box sx={{ flex: 1 }} />
        <Tooltip title="Split view: list on the left, journey on the right">
          <IconButton onClick={onSplit} sx={{ border: '1px solid #ddd5c8', borderRadius: '10px', width: 40, height: 40 }}><SplitIcon fontSize="small" /></IconButton>
        </Tooltip>
        <Tooltip title={showFilters ? 'Hide filters' : 'Show filters'}>
          <IconButton onClick={() => setShowFilters((s) => !s)} sx={{ borderRadius: '10px', width: 40, height: 40, bgcolor: showFilters ? gold : '#f3ede4', color: showFilters ? '#fff' : brand.ink, '&:hover': { bgcolor: showFilters ? '#a2772f' : '#ebe2d4' } }}><FilterIcon fontSize="small" /></IconButton>
        </Tooltip>
        <Button variant="contained" color="secondary" startIcon={<AddIcon />} onClick={onAdd}>Add Lead</Button>
      </Stack>

      {/* Filters */}
      {showFilters && (
        <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mx: 2.4, mb: 1.8, px: 1.6, py: 1.4, borderRadius: '10px', bgcolor: '#fbf4ef', border: '1px solid #f3e4da' }}>
          <TextField select size="small" label="Lead Status" value={statuses} sx={{ width: 240, bgcolor: '#fff' }}
            SelectProps={{
              multiple: true,
              displayEmpty: true,
              renderValue: (v) => {
                const list = v as StatusKey[];
                if (!list.length) return <Typography sx={{ fontSize: 13.5, color: brand.muted }}>All statuses</Typography>;
                return (
                  <Stack direction="row" spacing={0.8} alignItems="center">
                    <Chip size="small" label={STATUS_LABEL[list[0]]} sx={{ height: 22, bgcolor: STATUS_TONE[list[0]][0], color: STATUS_TONE[list[0]][1], fontWeight: 600 }} />
                    {list.length > 1 && <Typography sx={{ fontSize: 13 }}>+{list.length - 1}</Typography>}
                  </Stack>
                );
              },
            }}
            InputLabelProps={{ shrink: true }}
            onChange={(e) => setStatuses(e.target.value as unknown as StatusKey[])}>
            {ALL_STATUSES.map((s) => (
              <MenuItem key={s} value={s} dense>
                <Checkbox size="small" checked={statuses.includes(s)} sx={{ py: 0.2 }} />
                <ListItemText primary={STATUS_LABEL[s]} primaryTypographyProps={{ fontSize: 13.5 }} />
              </MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Filter By" value={filterBy} onChange={(e) => setFilterBy(e.target.value)} sx={{ width: 240, bgcolor: '#fff' }} InputLabelProps={{ shrink: true }} SelectProps={{ displayEmpty: true }}>
            {FILTER_BY.map((f) => <MenuItem key={f.id} value={f.id}>{f.id ? f.label : 'Select Other Filters'}</MenuItem>)}
          </TextField>
          <Tooltip title="Clear filters">
            <span><IconButton disabled={!statuses.length && !filterBy && !q} onClick={() => { setStatuses([]); setFilterBy(''); setQ(''); }}><ResetIcon /></IconButton></span>
          </Tooltip>
          <Box sx={{ flex: 1 }} />
          <TextField size="small" placeholder="Search name, phone, lead ID…" value={q} onChange={(e) => setQ(e.target.value)} sx={{ width: 260, bgcolor: '#fff' }}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
        </Stack>
      )}

      {picked.length > 0 && (
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mx: 2.4, mb: 1.5, px: 1.6, py: 0.8, borderRadius: '10px', bgcolor: goldPale }}>
          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{picked.length} selected</Typography>
          <Select size="small" displayEmpty value="" onChange={(e) => void assign(String(e.target.value === '__none' ? '' : e.target.value))} sx={{ minWidth: 180, bgcolor: '#fff', fontSize: 13 }} renderValue={() => 'Assign to…'}>
            <MenuItem value="__none">Not assigned</MenuItem>
            {team.map((m) => <MenuItem key={m.id} value={m.name}>{m.name}</MenuItem>)}
          </Select>
          <Button size="small" color="inherit" onClick={() => setPicked([])}>Clear</Button>
        </Stack>
      )}

      {error && <Alert severity="error" sx={{ mx: 2.4, mb: 1.5 }}>{error}</Alert>}

      <TableContainer sx={{ maxHeight: 'calc(100vh - 330px)', minHeight: 260, borderTop: '1px solid #ebe4d8' }}>
        <Table stickyHeader size="small" sx={{ minWidth: 1080 }}>
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox" sx={head}>
                <Checkbox size="small" checked={allPicked} indeterminate={!allPicked && picked.length > 0} onChange={() => setPicked(allPicked ? [] : rows.map((r) => r.id))} />
              </TableCell>
              <TableCell sx={head}>ID</TableCell>
              <TableCell sx={head}>Client Name</TableCell>
              <TableCell sx={{ ...head, textAlign: 'center' }}>Status</TableCell>
              <TableCell sx={head}>Phone</TableCell>
              <TableCell sx={{ ...head, textAlign: 'center' }}>Follow Up</TableCell>
              <TableCell sx={head}>Created Date</TableCell>
              <TableCell sx={head}>Owner</TableCell>
              <TableCell sx={{ ...head, textAlign: 'center' }}>Contact</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && !data && [0, 1, 2, 3, 4, 5].map((i) => (
              <TableRow key={i}><TableCell colSpan={9} sx={cell}><Skeleton height={34} /></TableCell></TableRow>
            ))}
            {rows.map((l) => {
              const st = statusOf(l);
              const due = dueState(l.nextFollowUpDue);
              const on = picked.includes(l.id);
              return (
                <TableRow key={l.id} hover selected={on} sx={{ '&.Mui-selected': { bgcolor: goldPale }, '&.Mui-selected:hover': { bgcolor: goldPale } }}>
                  <TableCell padding="checkbox" sx={cell}>
                    <Checkbox size="small" checked={on} onChange={() => setPicked((p) => (on ? p.filter((x) => x !== l.id) : [...p, l.id]))} />
                  </TableCell>
                  <TableCell sx={{ ...cell, color: brand.muted, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12.5, whiteSpace: 'nowrap' }}>{l.leadCode?.replace(/^LD-\d{4}-0*/, '') || '—'}</TableCell>
                  <TableCell sx={{ ...cell, maxWidth: 240 }}>
                    <Stack direction="row" spacing={1.2} alignItems="center" role="button" tabIndex={0} onClick={() => onOpen(l.id)} onKeyDown={(e) => e.key === 'Enter' && onOpen(l.id)} sx={{ cursor: 'pointer', '&:hover .nm': { color: gold, textDecoration: 'underline' } }}>
                      <ChatIcon sx={{ fontSize: 19, color: '#e08a8a' }} />
                      <Box sx={{ minWidth: 0 }}>
                        <Typography className="nm" noWrap sx={{ fontSize: 13.5, fontWeight: 600 }}>{l.name}</Typography>
                        <Stack direction="row" spacing={0.6} alignItems="center">
                          <SourceIcon source={l.source} size={14} />
                          <Typography noWrap sx={{ fontSize: 11.5, color: brand.muted }}>{[l.bhk, l.location].filter(Boolean).join(' • ') || sourceLabel(l.source)}</Typography>
                        </Stack>
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ ...cell, width: 210 }}>
                    <Select size="small" value={st} disabled={busyId === l.id} onChange={(e) => void changeStatus(l, e.target.value as StatusKey)}
                      renderValue={(v) => STATUS_LABEL[v as StatusKey]}
                      sx={{ width: '100%', height: 34, borderRadius: 999, bgcolor: STATUS_TONE[st][0], color: STATUS_TONE[st][1], fontWeight: 700, fontSize: 13, textAlign: 'center', '& fieldset': { border: 'none' }, '& .MuiSelect-icon': { color: STATUS_TONE[st][1] }, '& .MuiSelect-select': { py: 0.6 } }}>
                      {STAGES.map((s) => {
                        const back = stageIndex(s) < stageIndex(l.stage);
                        return (
                          <MenuItem key={s} value={s} disabled={back} dense>
                            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: STATUS_TONE[s][1], mr: 1.2 }} />
                            {l.outcome !== 'open' && s === l.stage ? `Reopen at ${STATUS_LABEL[s]}` : STATUS_LABEL[s]}
                          </MenuItem>
                        );
                      })}
                      {(['won', 'on_hold', 'lost'] as const).map((s) => (
                        <MenuItem key={s} value={s} dense>
                          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: STATUS_TONE[s][1], mr: 1.2 }} />
                          {STATUS_LABEL[s]}
                        </MenuItem>
                      ))}
                    </Select>
                  </TableCell>
                  <TableCell sx={{ ...cell, whiteSpace: 'nowrap' }}>
                    <Tooltip title={l.phone}><span>{maskPhone(l.phone)}</span></Tooltip>
                  </TableCell>
                  <TableCell sx={{ ...cell, textAlign: 'center', width: 120 }}>
                    {due === 'none' ? (
                      <Tooltip title="Schedule a follow-up">
                        <IconButton size="small" onClick={() => setFollowFor(l)} sx={{ bgcolor: '#fdeeee', color: '#d9534f', borderRadius: '8px', '&:hover': { bgcolor: '#fbe1e1' } }}><CalendarAddIcon fontSize="small" /></IconButton>
                      </Tooltip>
                    ) : (
                      <Tooltip title={due === 'overdue' ? 'Overdue. Open the follow-up' : 'Open the follow-up'}>
                        <Stack direction="row" spacing={0.8} alignItems="center" justifyContent="center" role="button" tabIndex={0} onClick={() => onOpen(l.id, 'follow_up')} onKeyDown={(e) => e.key === 'Enter' && onOpen(l.id, 'follow_up')}
                          sx={{ cursor: 'pointer', px: 1, py: 0.4, borderRadius: '8px', bgcolor: due === 'later' ? '#f6f3ee' : '#fdeeee' }}>
                          <Box sx={{ position: 'relative', display: 'flex' }}>
                            <CalendarAddIcon sx={{ fontSize: 18, color: due === 'later' ? brand.muted : '#d9534f' }} />
                            {due !== 'later' && <Box sx={{ position: 'absolute', top: -5, right: -6, width: 13, height: 13, borderRadius: '50%', bgcolor: '#e0453a', color: '#fff', fontSize: 9, fontWeight: 700, display: 'grid', placeItems: 'center' }}>!</Box>}
                          </Box>
                          <Box sx={{ textAlign: 'left', lineHeight: 1.1 }}>
                            <Typography sx={{ fontSize: 12, fontWeight: 600, lineHeight: 1.2 }}>{shortDate(l.nextFollowUpDue!)}</Typography>
                            <Typography sx={{ fontSize: 11, color: brand.muted, lineHeight: 1.2 }}>{fmtTime(l.nextFollowUpDue)}</Typography>
                          </Box>
                        </Stack>
                      </Tooltip>
                    )}
                  </TableCell>
                  <TableCell sx={{ ...cell, whiteSpace: 'nowrap' }}>
                    <Typography sx={{ fontSize: 12.5 }}>{fmtDate(l.createdAt)}</Typography>
                    <Typography sx={{ fontSize: 11.5, color: brand.muted }}>{fmtTime(l.createdAt)}</Typography>
                  </TableCell>
                  <TableCell sx={{ ...cell, whiteSpace: 'nowrap', color: l.assignedTo ? brand.ink : brand.muted }}>{l.assignedTo ?? 'Not assigned'}</TableCell>
                  <TableCell sx={{ ...cell, textAlign: 'center', whiteSpace: 'nowrap' }}>
                    {l.consentCall !== false && (
                      <Tooltip title={`Call ${l.phone}`}>
                        <IconButton size="small" component="a" href={`tel:${l.phone}`} sx={{ bgcolor: '#e9533f', color: '#fff', borderRadius: '9px', mr: 0.8, '&:hover': { bgcolor: '#d1442f' } }}><CallIcon sx={{ fontSize: 17 }} /></IconButton>
                      </Tooltip>
                    )}
                    {l.consentWhatsapp !== false && (
                      <Tooltip title="Open WhatsApp chat">
                        <IconButton size="small" component="a" href={waLink(l.phone)} target="_blank" rel="noreferrer" sx={{ bgcolor: '#25d366', color: '#fff', borderRadius: '9px', '&:hover': { bgcolor: '#1fb757' } }}><WhatsAppIcon sx={{ fontSize: 17 }} /></IconButton>
                      </Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {data && !rows.length && (
              <TableRow><TableCell colSpan={9} sx={{ ...cell, textAlign: 'center', py: 5, color: brand.muted }}>{debounced || statuses.length || filterBy ? 'No leads match these filters.' : 'No leads yet. Add your first lead.'}</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {followFor && <ScheduleFollowUpDialog open leadId={followFor.id} leadName={followFor.name} defaultOwner={followFor.assignedTo} onClose={() => setFollowFor(null)} onSaved={() => { setFollowFor(null); void reload(); }} />}
      {lostFor && <MarkLostDialog open leadId={lostFor.id} leadName={lostFor.name} onClose={() => setLostFor(null)} onSaved={() => { setLostFor(null); void reload(); }} />}
    </Panel>
  );
}

