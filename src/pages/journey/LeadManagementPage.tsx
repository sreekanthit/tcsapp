/**
 * Lead Management, drawn to the spec's cover design: the journey stepper on
 * top, "Lead Sources" with tabs, source counts, search and the lead list on
 * the left, and the chosen lead's workspace on the right.
 *
 * The stage pages (Consultations, Site Visits, Design Studio, Code Generator)
 * reuse this page with the list narrowed to leads at that stage.
 */
import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, IconButton, InputAdornment, MenuItem, Skeleton, Stack, Tab, Tabs, TextField, Tooltip, Typography } from '@mui/material';
import FilterIcon from '@mui/icons-material/FilterListRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import SearchIcon from '@mui/icons-material/SearchRounded';
import ChevronIcon from '@mui/icons-material/ChevronRightRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import PeopleIcon from '@mui/icons-material/PeopleAltOutlined';
import TableIcon from '@mui/icons-material/TableRowsOutlined';
import { useSearchParams } from 'react-router-dom';
import { journeyApi } from '../../features/journey/api';
import type { JLeadRow, Stage } from '../../features/journey/types';
import { Empty, JOURNEY_SOURCES, JourneyHeader, LeadAvatar, Panel, STAGE_META, SourceIcon, StageChip, StatusChip, ago, fromLocalInput, goldPale, goldSoft, gold, sourceLabel, toLocalInput, useLoad } from '../../features/journey/ui';
import { LeadWorkspace } from '../../features/journey/LeadWorkspace';
import { LeadsTable } from '../../features/journey/LeadsTable';
import { BUDGETS, PROPERTY_TYPES } from '../../features/journey/panels/LeadPanel';
import { useTeam } from '../../features/journey/hooks';
import { useNotify } from '../../components/common/Notifier';
import { getMode } from '../../services/api';
import { brand } from '../../theme';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'closed', label: 'Closed' },
];

const PAGE: Partial<Record<Stage, { title: string; subtitle: string; empty: string }>> = {
  consultation: { title: 'Consultations', subtitle: 'Understand the customer before anyone visits the site', empty: 'No leads are at consultation right now.' },
  site_visit: { title: 'Site Visits', subtitle: 'Measurements, photos and site conditions, room by room', empty: 'No site visits are open right now.' },
  office_discussion: { title: 'Design Studio', subtitle: 'Office discussion with the customer. No prices here.', empty: 'No leads are in office discussion right now.' },
  design_code: { title: 'Code Generator', subtitle: 'One unique, permanent code per approved design', empty: 'No designs are waiting for a code.' },
};

export function NeedsServer() {
  return (
    <Panel>
      <Empty icon={<PeopleIcon />} title="This screen needs the company server" text="Leads, consultations, site visits, codes, quotations and follow-ups are shared by the whole team, so they are saved on the server. Sign in with your server account to use them." />
    </Panel>
  );
}

export default function LeadManagementPage({ stage }: { stage?: Stage }) {
  if (getMode() !== 'server') {
    const p = stage ? PAGE[stage] : undefined;
    return (
      <Box>
        <JourneyHeader title={p?.title ?? 'Lead Management'} subtitle={p?.subtitle ?? 'Track your leads from source to project closure'} current={stage ?? 'lead_source'} />
        <NeedsServer />
      </Box>
    );
  }
  return <LeadManagement stage={stage} />;
}

function LeadManagement({ stage }: { stage?: Stage }) {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState('all');
  const [source, setSource] = useState('');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [adding, setAdding] = useState(false);
  const [showSources, setShowSources] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data, error, loading, reload } = useLoad(() => journeyApi.leads({ filter: stage ? undefined : tab, q: debounced || undefined, source: source || undefined, stage }), [tab, debounced, source, stage]);
  const selectedId = params.get('lead') ?? undefined;
  const leads = data?.leads ?? [];

  // Open the first lead when nothing is chosen yet, as the design shows.
  useEffect(() => {
    if (!selectedId && leads.length && (stage || params.get('view') === 'split')) setParams((p) => { p.set('lead', leads[0].id); return p; }, { replace: true });
  }, [selectedId, leads, setParams, stage, params]);

  const select = (id: string) => setParams((p) => { p.set('lead', id); return p; });
  // "+ Create → New lead" in the top bar opens the Add Lead form here.
  useEffect(() => {
    if (params.get('new') === '1' && !stage) {
      setAdding(true);
      setParams((p) => { p.delete('new'); return p; }, { replace: true });
    }
  }, [params, setParams, stage]);
  const p = stage ? PAGE[stage] : undefined;
  const total = useMemo(() => Object.values(data?.sources ?? {}).reduce((a, b) => a + b, 0), [data]);
  // The main Lead Management page opens as the table; the stage pages keep the split view.
  const view = stage ? 'split' : params.get('view') === 'split' ? 'split' : 'table';
  const setView = (v: 'split' | 'table') => setParams((x) => { if (v === 'table') { x.delete('view'); x.delete('lead'); x.delete('stage'); } else x.set('view', 'split'); return x; });
  const [tableKey, setTableKey] = useState(0);
  const openStage = (params.get('stage') as Stage | null) ?? stage;
  const header = <JourneyHeader title={p?.title ?? 'Lead Management'} subtitle={p?.subtitle ?? 'Track your leads from source to project closure'} current={stage ?? 'lead_source'} />;
  const addDialog = <AddLeadDialog open={adding} onClose={() => setAdding(false)} onCreated={(id) => { setAdding(false); void reload(); setTableKey((k) => k + 1); if (view === 'split') select(id); }} />;

  if (view === 'table')
    return (
      <Box>
        {header}
        <LeadsTable reloadKey={tableKey} onAdd={() => setAdding(true)} onSplit={() => setView('split')}
          onOpen={(id, s) => setParams((x) => { x.set('view', 'split'); x.set('lead', id); if (s) x.set('stage', s); else x.delete('stage'); return x; })} />
        {addDialog}
      </Box>
    );

  // Design Studio needs the whole width for the configurator, so the lead list becomes a picker on top.
  if (stage === 'office_discussion')
    return (
      <Box>
        {header}
        <Panel pad={1.4} sx={{ mb: 2 }}>
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography sx={{ fontSize: 14, fontWeight: 700 }}>Customer</Typography>
            <TextField select size="small" value={selectedId ?? ''} onChange={(e) => select(e.target.value)} sx={{ minWidth: 320 }} SelectProps={{ displayEmpty: true }}>
              {!leads.length && <MenuItem value="">{loading ? 'Loading…' : p?.empty}</MenuItem>}
              {leads.map((l) => <MenuItem key={l.id} value={l.id}>{l.name}{l.leadCode ? ` · ${l.leadCode}` : ''}{l.location ? ` · ${l.location}` : ''}</MenuItem>)}
            </TextField>
            <TextField size="small" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} sx={{ width: 220 }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
            <Typography sx={{ fontSize: 12.5, color: brand.muted }}>{leads.length} in office discussion</Typography>
          </Stack>
        </Panel>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        {selectedId ? <LeadWorkspace key={selectedId} leadId={selectedId} initialStage={stage} onLeadChanged={() => void reload()} /> : <Panel><Empty icon={<PeopleIcon />} title="Choose a customer" text={p?.empty ?? ''} /></Panel>}
      </Box>
    );

  return (
    <Box>
      {header}
      <Grid container spacing={2}>
        <Grid item xs={12} md={4} lg={3.4}>
          <Panel pad={1.8} sx={{ position: { md: 'sticky' }, top: { md: 76 } }}
            title={stage ? `${STAGE_META[stage].label} (${leads.length})` : 'Lead Sources'}
            actions={
              <Stack direction="row" spacing={0.5} alignItems="center">
                {!stage && <Tooltip title="Table view"><IconButton size="small" onClick={() => setView('table')}><TableIcon fontSize="small" /></IconButton></Tooltip>}
                {!stage && <Tooltip title={showSources ? 'Hide sources' : 'Show sources'}><IconButton size="small" onClick={() => setShowSources((s) => !s)}><FilterIcon fontSize="small" /></IconButton></Tooltip>}
                {!stage && <Button size="small" variant="contained" color="secondary" startIcon={<AddIcon />} onClick={() => setAdding(true)}>Add Lead</Button>}
              </Stack>
            }>
            {!stage && (
              <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ minHeight: 36, mb: 1, borderBottom: '1px solid #efe9df', '& .MuiTab-root': { minHeight: 36, minWidth: 0, px: 0.3, fontSize: { xs: 11.5, xl: 12.5 }, whiteSpace: 'nowrap', letterSpacing: { xs: -0.2, xl: 0 }, textTransform: 'none', fontWeight: 600 }, '& .Mui-selected': { color: `${brand.ink} !important` }, '& .MuiTabs-indicator': { bgcolor: gold } }}>
                {TABS.map((t) => (
                  <Tab key={t.id} value={t.id} label={<span>{t.id === 'in_progress' ? <><Box component="span" sx={{ display: { xs: 'none', xl: 'inline' } }}>In </Box>Progress</> : t.label}{data?.counts?.[t.id] != null ? ` (${data.counts[t.id]})` : ''}</span>} />
                ))}
              </Tabs>
            )}
            {!stage && showSources && (
              <Stack sx={{ mb: 1.2 }}>
                {JOURNEY_SOURCES.map((s) => {
                  const on = source === s;
                  const n = data?.sources?.[s] ?? 0;
                  return (
                    <Stack key={s} direction="row" alignItems="center" spacing={1.2} role="button" tabIndex={0} onClick={() => setSource(on ? '' : s)} onKeyDown={(e) => e.key === 'Enter' && setSource(on ? '' : s)}
                      sx={{ px: 1, py: 0.75, borderRadius: '8px', cursor: 'pointer', bgcolor: on ? goldSoft : 'transparent', '&:hover': { bgcolor: on ? goldSoft : goldPale } }}>
                      <SourceIcon source={s} />
                      <Typography sx={{ flex: 1, fontSize: 13, fontWeight: on ? 700 : 500 }}>{sourceLabel(s)}</Typography>
                      <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{n}</Typography>
                      <ChevronIcon sx={{ fontSize: 17, color: '#b3aa9c' }} />
                    </Stack>
                  );
                })}
                {source && <Button size="small" startIcon={<CloseIcon />} onClick={() => setSource('')} sx={{ alignSelf: 'flex-start', mt: 0.5 }}>Show all {total} leads</Button>}
              </Stack>
            )}
            <TextField size="small" fullWidth placeholder="Search name, phone, lead ID…" value={q} onChange={(e) => setQ(e.target.value)} sx={{ mb: 1 }}
              InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
            {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
            <Stack spacing={0.4} sx={{ maxHeight: { md: 'calc(100vh - 330px)' }, minHeight: 200, overflowY: 'auto', mx: -0.5, px: 0.5 }}>
              {loading && !data && [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} variant="rounded" height={52} />)}
              {leads.map((l) => <LeadRow key={l.id} lead={l} selected={l.id === selectedId} onClick={() => select(l.id)} />)}
              {data && !leads.length && <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>{debounced || source ? 'No leads match.' : p?.empty ?? 'No leads yet. Add your first lead.'}</Typography>}
            </Stack>
          </Panel>
        </Grid>
        <Grid item xs={12} md={8} lg={8.6}>
          {selectedId ? (
            <LeadWorkspace key={`${selectedId}-${openStage ?? ''}`} leadId={selectedId} initialStage={openStage} onLeadChanged={() => void reload()} />
          ) : (
            <Panel><Empty icon={<PeopleIcon />} title="Choose a lead" text="Pick a lead on the left to see its journey." /></Panel>
          )}
        </Grid>
      </Grid>
      {addDialog}
    </Box>
  );
}

function LeadRow({ lead, selected, onClick }: { lead: JLeadRow; selected: boolean; onClick: () => void }) {
  const place = [lead.bhk, lead.location].filter(Boolean).join(' • ');
  return (
    <Stack direction="row" spacing={1.2} alignItems="center" role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => e.key === 'Enter' && onClick()}
      sx={{ px: 1, py: 0.9, borderRadius: '10px', cursor: 'pointer', bgcolor: selected ? goldSoft : 'transparent', border: '1px solid', borderColor: selected ? '#ecd9b5' : 'transparent', '&:hover': { bgcolor: selected ? goldSoft : goldPale } }}>
      <LeadAvatar name={lead.name} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 650 }}>{lead.name}</Typography>
        <Typography noWrap sx={{ fontSize: 11.5, color: brand.muted }}>{place || sourceLabel(lead.source)}{lead.priority === 'High' ? ' • High priority' : ''}</Typography>
      </Box>
      <Stack alignItems="flex-end" spacing={0.3}>
        <StageChip label={lead.pill} />
        <Typography sx={{ fontSize: 10.5, color: '#a39a8c' }}>{ago(lead.updatedAt)}</Typography>
      </Stack>
    </Stack>
  );
}

const BHK = ['1 BHK', '2 BHK', '3 BHK', '4 BHK', '5 BHK', 'Villa', 'Office', 'Other'];

function AddLeadDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const notify = useNotify();
  const team = useTeam();
  const blank = { name: '', phone: '', email: '', source: 'instagram', campaign: '', sourceDetail: '', receivedAt: new Date().toISOString() as string | null, priority: 'Medium', assignedTo: '', propertyType: '', bhk: '', location: '', budgetRange: '', requirement: '', preferredCallTime: '', consentCall: true, consentWhatsapp: true, consentEmail: false };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setF({ ...blank, receivedAt: new Date().toISOString() }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const save = async () => {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { ...f };
      for (const k of ['email', 'campaign', 'sourceDetail', 'assignedTo', 'propertyType', 'bhk', 'location', 'budgetRange', 'preferredCallTime']) if (!body[k]) body[k] = null;
      const l = await journeyApi.createLead(body as Partial<JLeadRow>);
      notify(`Lead ${l.leadCode ?? ''} added`, 'success');
      onCreated(l.id);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Add lead</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 12.5, fontWeight: 700, mt: 0.5, mb: 1 }}>Lead source</Typography>
        <Grid container spacing={1.5}>
          <Grid item xs={6} sm={3}><TextField select fullWidth size="small" label="Source" value={f.source} onChange={set('source')}>{JOURNEY_SOURCES.map((s) => <MenuItem key={s} value={s}>{sourceLabel(s)}</MenuItem>)}</TextField></Grid>
          <Grid item xs={6} sm={3}><TextField fullWidth size="small" label="Campaign / ad" value={f.campaign} onChange={set('campaign')} /></Grid>
          <Grid item xs={6} sm={3}><TextField fullWidth size="small" label="Source detail" placeholder="Post, form, who referred" value={f.sourceDetail} onChange={set('sourceDetail')} /></Grid>
          <Grid item xs={6} sm={3}><TextField fullWidth size="small" type="datetime-local" label="Received" InputLabelProps={{ shrink: true }} value={toLocalInput(f.receivedAt)} onChange={(e) => setF((p) => ({ ...p, receivedAt: fromLocalInput(e.target.value) }))} /></Grid>
          <Grid item xs={6} sm={3}><TextField select fullWidth size="small" label="Owner" value={f.assignedTo} onChange={set('assignedTo')}><MenuItem value="">Not assigned</MenuItem>{team.map((m) => <MenuItem key={m.id} value={m.name}>{m.name}</MenuItem>)}</TextField></Grid>
          <Grid item xs={6} sm={3}><TextField select fullWidth size="small" label="Priority" value={f.priority} onChange={set('priority')}>{['High', 'Medium', 'Low'].map((x) => <MenuItem key={x} value={x}>{x}</MenuItem>)}</TextField></Grid>
        </Grid>
        <Typography sx={{ fontSize: 12.5, fontWeight: 700, mt: 2, mb: 1 }}>Customer</Typography>
        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={4}><TextField fullWidth size="small" required label="Name" value={f.name} onChange={set('name')} autoFocus /></Grid>
          <Grid item xs={6} sm={4}><TextField fullWidth size="small" required label="Phone" value={f.phone} onChange={set('phone')} /></Grid>
          <Grid item xs={6} sm={4}><TextField fullWidth size="small" label="Email" value={f.email} onChange={set('email')} /></Grid>
          <Grid item xs={6} sm={3}><TextField select fullWidth size="small" label="Property type" value={f.propertyType} onChange={set('propertyType')}><MenuItem value="">—</MenuItem>{PROPERTY_TYPES.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField></Grid>
          <Grid item xs={6} sm={3}><TextField select fullWidth size="small" label="BHK" value={f.bhk} onChange={set('bhk')}><MenuItem value="">—</MenuItem>{BHK.map((b) => <MenuItem key={b} value={b}>{b}</MenuItem>)}</TextField></Grid>
          <Grid item xs={6} sm={3}><TextField fullWidth size="small" label="Location" placeholder="Kondapur" value={f.location} onChange={set('location')} /></Grid>
          <Grid item xs={6} sm={3}><TextField select fullWidth size="small" label="Budget" value={f.budgetRange} onChange={set('budgetRange')}><MenuItem value="">—</MenuItem>{BUDGETS.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField></Grid>
          <Grid item xs={12} sm={8}><TextField fullWidth size="small" label="Requirement" placeholder="Wardrobes, kitchen, TV unit…" value={f.requirement} onChange={set('requirement')} /></Grid>
          <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Best time to contact" value={f.preferredCallTime} onChange={set('preferredCallTime')} /></Grid>
        </Grid>
        <Stack direction="row" spacing={2} sx={{ mt: 1.5 }}>
          <Typography sx={{ fontSize: 12.5, fontWeight: 700, alignSelf: 'center' }}>Consent</Typography>
          {(['consentCall', 'consentWhatsapp', 'consentEmail'] as const).map((k) => (
            <FormControlLabel key={k} control={<Checkbox size="small" checked={f[k]} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.checked }))} />} label={{ consentCall: 'Calls', consentWhatsapp: 'WhatsApp', consentEmail: 'Email' }[k]} />
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <StatusChip label="New" />
        <Box sx={{ flex: 1 }} />
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" color="secondary" disabled={busy || !f.name.trim() || !f.phone.trim()} onClick={save}>Add Lead</Button>
      </DialogActions>
    </Dialog>
  );
}
