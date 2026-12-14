/**
 * Leads & follow-ups: every enquiry (Facebook, Instagram, website, WhatsApp,
 * customers, callers) with its score, what the AI learnt and the next step.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, IconButton, InputAdornment, MenuItem,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import SearchIcon from '@mui/icons-material/SearchRounded';
import EditIcon from '@mui/icons-material/EditOutlined';
import CallIcon from '@mui/icons-material/PhoneInTalkRounded';
import HistoryIcon from '@mui/icons-material/HistoryRounded';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { callingApi, CallingError, needsServerMessage } from '../features/calling/api';
import { FollowUpDialog } from '../features/calling/FollowUpDialog';
import { CallDetailDialog } from '../features/calling/CallDetailDialog';
import { CHANNEL_LABEL, FOLLOW_UP_LABEL, fmtDateTime, KIND_LABEL, LANG_LABEL, OUTCOME_LABEL, SCORE_COLOR, SOURCE_LABEL, STATUS_LABEL, v, VALUE_LABEL } from '../features/calling/labels';
import { getMode } from '../services/api';
import type { ConsentRecord, Lead } from '../features/calling/types';

const opts = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>);
const PICK = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, VALUE_LABEL[k]]));

export default function LeadsPage() {
  const notify = useNotify();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [error, setError] = useState('');
  const [f, setF] = useState({ q: '', score: '', status: '', source: '', language: '', followUp: '' });
  const [follow, setFollow] = useState<Lead | null>(null);
  const [edit, setEdit] = useState<Partial<Lead> | null>(null);
  const [history, setHistory] = useState<Lead | null>(null);
  const [callId, setCallId] = useState<string | null>(null);

  const load = () => callingApi.leads(f).then(setLeads).catch((e: CallingError) => setError(e.message));
  useEffect(() => {
    if (getMode() !== 'server') return setError(needsServerMessage);
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);

  const changed = (l: Lead) => setLeads((x) => x.map((y) => (y.id === l.id ? { ...y, ...l } : y)));

  return (
    <>
      <PageHeader
        title="Leads & Follow-ups"
        subtitle="Every enquiry, its score and the next step. Use Follow up for an AI call, a WhatsApp or email message, or a site update for the client."
        actions={<Button variant="contained" startIcon={<AddIcon />} onClick={() => setEdit({ source: 'manual', consentCall: false, consentWhatsapp: false })}>Add lead</Button>}
      />
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}
      <Card sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={1.5}>
          <Grid item xs={12} md={4}>
            <TextField fullWidth size="small" placeholder="Search name, phone or area" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }} />
          </Grid>
          {([
            ['score', 'Score', { HOT: 'Hot', WARM: 'Warm', COLD: 'Cold' }],
            ['status', 'Status', STATUS_LABEL],
            ['source', 'Source', SOURCE_LABEL],
            ['language', 'Language', { en: 'English', te: 'Telugu', hi: 'Hindi' }],
            ['followUp', 'Follow-up', { due: 'Due now', pending: 'Scheduled' }],
          ] as [keyof typeof f, string, Record<string, string>][]).map(([k, label, o]) => (
            <Grid item xs={6} md={1.6} key={k}>
              <TextField select fullWidth size="small" label={label} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
                <MenuItem value="">All</MenuItem>
                {opts(o)}
              </TextField>
            </Grid>
          ))}
        </Grid>
      </Card>
      <Card>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Lead</TableCell>
                <TableCell>Score</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Requirement</TableCell>
                <TableCell>Next step</TableCell>
                <TableCell>Last call</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {leads.map((l) => (
                <TableRow key={l.id} hover>
                  <TableCell>
                    <Typography fontWeight={600}>{l.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{l.phone} · {SOURCE_LABEL[l.source] ?? l.source}{l.language ? ` · ${LANG_LABEL[l.language]}` : ''}</Typography>
                    <Stack direction="row" spacing={0.5} sx={{ mt: 0.3 }}>
                      {l.optedOut && <Chip size="small" color="error" label="Opted out" />}
                      {l.dnd && <Chip size="small" color="warning" label="DND" />}
                      {!l.consentCall && !l.optedOut && <Chip size="small" variant="outlined" label="No call consent" />}
                    </Stack>
                  </TableCell>
                  <TableCell><Chip size="small" color={SCORE_COLOR[l.score]} label={`${l.score} ${l.scoreValue}`} /></TableCell>
                  <TableCell>{STATUS_LABEL[l.status] ?? l.status}</TableCell>
                  <TableCell sx={{ maxWidth: 220 }}>
                    <Typography variant="body2">{[l.bhk, l.sizeSqft ? `${l.sizeSqft} sq.ft` : '', l.propertyType ? v(l.propertyType) : ''].filter(Boolean).join(' · ') || '—'}</Typography>
                    <Typography variant="caption" color="text.secondary">{[l.location, l.budgetRange ? v(l.budgetRange) : '', l.startTimeline ? v(l.startTimeline) : ''].filter(Boolean).join(' · ')}</Typography>
                  </TableCell>
                  <TableCell>
                    {l.nextFollowUpAt ? (
                      <>
                        <Typography variant="body2" color={new Date(l.nextFollowUpAt) <= new Date() ? 'error.main' : 'text.primary'}>{fmtDateTime(l.nextFollowUpAt)}</Typography>
                        <Typography variant="caption" color="text.secondary">{FOLLOW_UP_LABEL[l.followUpReason ?? ''] ?? l.followUpReason}</Typography>
                      </>
                    ) : '—'}
                  </TableCell>
                  <TableCell sx={{ maxWidth: 300 }}>
                    <Typography variant="body2" sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{l.summary || '—'}</Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Follow up: AI call or WhatsApp message"><IconButton size="small" color="secondary" onClick={() => setFollow(l)}><CallIcon fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title="Calls and messages"><IconButton size="small" onClick={() => callingApi.lead(l.id).then(setHistory)}><HistoryIcon fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title="Edit"><IconButton size="small" onClick={() => setEdit(l)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
              {!leads.length && !error && (
                <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5, color: 'text.secondary' }}>No leads yet. Add one, or open a customer and press Follow up.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <FollowUpDialog lead={follow} open={!!follow} onClose={() => { setFollow(null); void load(); }} onChanged={changed} />
      <LeadDialog lead={edit} onClose={() => setEdit(null)} onSaved={(l) => { setEdit(null); notify('Lead saved', 'success'); void load(); void l; }} />
      <HistoryDialog lead={history} onClose={() => setHistory(null)} onOpen={setCallId} onChanged={() => { setHistory(null); notify('Recorded: this customer will not be called or messaged again', 'success'); void load(); }} />
      <CallDetailDialog callId={callId} onClose={() => setCallId(null)} />
    </>
  );
}

const CONSENT_CHANNEL: Record<string, string> = { call: 'Calls', whatsapp: 'WhatsApp / SMS', email: 'Email', offers: 'Offers' };
const CONSENT_SOURCE: Record<string, string> = {
  website_form: 'Website form', meta_form: 'Facebook / Instagram form', staff: 'Team', ai_call: 'AI call', test_call: 'Test call',
  whatsapp_reply: 'WhatsApp reply', email_link: 'Email link', import: 'Import',
};

function HistoryDialog({ lead, onClose, onOpen, onChanged }: { lead: Lead | null; onClose: () => void; onOpen: (id: string) => void; onChanged: () => void }) {
  const [consents, setConsents] = useState<ConsentRecord[] | null>(null);
  const [stopOpen, setStopOpen] = useState(false);
  const [stopWords, setStopWords] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    setConsents(null);
    setStopOpen(false);
    setStopWords('');
    setError('');
    if (lead?.id && getMode() === 'server') callingApi.consents(lead.id).then(setConsents).catch(() => setConsents([]));
  }, [lead?.id]);
  const optOut = async () => {
    if (!lead) return;
    setError('');
    try {
      await callingApi.optOut(lead.id, stopWords.trim());
      onChanged();
    } catch (e) {
      setError((e as CallingError).message);
    }
  };
  return (
    <Dialog open={!!lead} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{lead?.name}: calls, messages and appointments</DialogTitle>
      <DialogContent dividers>
        {lead?.appointments?.length === 0 && lead.wantsConsultation && <Alert severity="info" sx={{ mb: 1 }}>Wants a visit or consultation, but no time is booked yet.</Alert>}
        {lead?.appointments?.map((a) => (
          <Alert key={a.id} severity={a.status === 'cancelled' ? 'warning' : 'success'} sx={{ mb: 1 }}>
            Consultation {fmtDateTime(a.startsAt)} · {a.status}{a.createdVia === 'test_call' ? ' · booked on a test call' : ''}
          </Alert>
        ))}
        <Stack spacing={1}>
          {lead?.calls?.map((c) => (
            <Card key={c.id} variant="outlined" sx={{ p: 1.2, cursor: 'pointer' }} onClick={() => onOpen(c.id)}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography variant="body2" fontWeight={600}>{c.channel === 'voice' ? 'Call' : `${CHANNEL_LABEL[c.channel] ?? c.channel}${c.kind ? ` · ${KIND_LABEL[c.kind] ?? c.kind}` : ''}`}</Typography>
                <Chip size="small" label={OUTCOME_LABEL[c.outcome ?? ''] ?? c.outcome ?? c.status} />
                {c.mode === 'test' && <Chip size="small" variant="outlined" label="Test" />}
                <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>{fmtDateTime(c.createdAt)}</Typography>
              </Stack>
              <Typography variant="body2" color="text.secondary">{c.blockedReason ?? c.summary ?? c.messageText ?? ''}</Typography>
            </Card>
          ))}
          {!lead?.calls?.length && <Typography color="text.secondary">No calls or messages yet.</Typography>}
        </Stack>
        <Typography variant="subtitle2" sx={{ mt: 2, mb: 0.5 }}>Consent history</Typography>
        {consents === null && getMode() === 'server' && <Typography variant="body2" color="text.secondary">Loading…</Typography>}
        {consents?.length === 0 && <Typography variant="body2" color="text.secondary">No consent recorded yet.</Typography>}
        <Stack spacing={0.75}>
          {consents?.map((c) => (
            <Card key={c.id} variant="outlined" sx={{ p: 1 }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Chip size="small" color={c.granted ? 'success' : 'error'} label={`${CONSENT_CHANNEL[c.channel] ?? c.channel}: ${c.granted ? 'agreed' : 'withdrawn'}`} />
                <Typography variant="caption">{CONSENT_SOURCE[c.source] ?? c.source}{c.recordedBy && !['customer', 'ai'].includes(c.recordedBy) ? ` · recorded by ${c.recordedBy}` : ''}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>{fmtDateTime(c.createdAt)}</Typography>
              </Stack>
              {c.wording && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{c.wording}</Typography>}
            </Card>
          ))}
        </Stack>
        {lead && !lead.optedOut && stopOpen && (
          <Card variant="outlined" sx={{ p: 1.5, mt: 2 }}>
            <Typography variant="body2" gutterBottom>This stops every call, WhatsApp message, email and offer to this customer, and saves it in the consent history.</Typography>
            <TextField fullWidth size="small" multiline minRows={2} label="How did the customer ask?" placeholder="e.g. Called the office on 14 Dec and said please don't call again" value={stopWords} onChange={(e) => setStopWords(e.target.value)} />
            {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
            <Stack direction="row" spacing={1} justifyContent="flex-end" sx={{ mt: 1 }}>
              <Button onClick={() => setStopOpen(false)}>Cancel</Button>
              <Button color="error" variant="contained" disabled={stopWords.trim().length < 3} onClick={optOut}>Stop all contact</Button>
            </Stack>
          </Card>
        )}
      </DialogContent>
      <DialogActions>
        {lead && !lead.optedOut && !stopOpen && getMode() === 'server' && <Button color="error" onClick={() => setStopOpen(true)} sx={{ mr: 'auto' }}>Customer asked to stop</Button>}
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

function LeadDialog({ lead, onClose, onSaved }: { lead: Partial<Lead> | null; onClose: () => void; onSaved: (l: Lead) => void }) {
  const [d, setD] = useState<Partial<Lead>>({});
  const [error, setError] = useState('');
  useEffect(() => {
    setD(lead ?? {});
    setError('');
  }, [lead]);
  const set = (k: keyof Lead, val: unknown) => setD((x) => ({ ...x, [k]: val }));
  const services = useMemo(() => PICK(['complete_home', 'kitchen', 'wardrobes', 'bedrooms', 'tv_unit', 'pooja_unit', 'turnkey', 'living_room', 'false_ceiling', 'lighting']), []);

  const save = async () => {
    setError('');
    try {
      const body: Partial<Lead> = {
        name: d.name, phone: d.phone, email: d.email || null, source: d.source, language: d.language || null, propertyType: d.propertyType || null, bhk: d.bhk || null,
        sizeSqft: d.sizeSqft ? Number(d.sizeSqft) : null, location: d.location || null, startTimeline: d.startTimeline || null, budgetRange: d.budgetRange || null,
        services: d.services ?? [], assignedTo: d.assignedTo || null, consentCall: !!d.consentCall, consentWhatsapp: !!d.consentWhatsapp, consentEmail: !!d.consentEmail, consentOffers: !!d.consentOffers, consentNote: d.consentNote || null,
        dnd: !!d.dnd, notes: d.notes ?? '', status: d.status,
      };
      const l = d.id ? await callingApi.updateLead(d.id, body) : await callingApi.createLead(body);
      onSaved(l);
    } catch (e) {
      setError((e as CallingError).message);
    }
  };

  const sel = (k: keyof Lead, label: string, o: Record<string, string>, xs = 6) => (
    <Grid item xs={12} sm={xs}>
      <TextField select fullWidth size="small" label={label} value={(d[k] as string) ?? ''} onChange={(e) => set(k, e.target.value)}>
        <MenuItem value="">—</MenuItem>
        {opts(o)}
      </TextField>
    </Grid>
  );

  return (
    <Dialog open={!!lead} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{d.id ? 'Edit lead' : 'Add lead'}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={6}><TextField fullWidth size="small" label="Name" value={d.name ?? ''} onChange={(e) => set('name', e.target.value)} /></Grid>
          <Grid item xs={12} sm={6}><TextField fullWidth size="small" label="Mobile number" value={d.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></Grid>
          <Grid item xs={12} sm={6}><TextField fullWidth size="small" label="Email" value={d.email ?? ''} onChange={(e) => set('email', e.target.value)} /></Grid>
          {sel('source', 'Source', SOURCE_LABEL)}
          {sel('language', 'Language', { en: 'English', te: 'Telugu', hi: 'Hindi' }, 4)}
          {sel('propertyType', 'Property', PICK(['new_apartment', 'existing_house', 'villa', 'independent_house', 'other']), 4)}
          <Grid item xs={6} sm={2}><TextField fullWidth size="small" label="BHK" value={d.bhk ?? ''} onChange={(e) => set('bhk', e.target.value)} /></Grid>
          <Grid item xs={6} sm={2}><TextField fullWidth size="small" type="number" label="Sq.ft" value={d.sizeSqft ?? ''} onChange={(e) => set('sizeSqft', e.target.value)} /></Grid>
          <Grid item xs={12} sm={6}><TextField fullWidth size="small" label="Area / community" value={d.location ?? ''} onChange={(e) => set('location', e.target.value)} /></Grid>
          {sel('startTimeline', 'Start', PICK(['immediate', '1_3_months', '3_6_months', 'later', 'unknown']), 3)}
          {sel('budgetRange', 'Budget', PICK(['below_5L', '5_10L', '10_15L', '15_20L', 'above_20L', 'not_decided']), 3)}
          <Grid item xs={12} sm={6}>
            <TextField select fullWidth size="small" label="Services" SelectProps={{ multiple: true }} value={d.services ?? []} onChange={(e) => set('services', e.target.value as unknown as string[])}>
              {opts(services)}
            </TextField>
          </Grid>
          {d.id ? sel('status', 'Status', STATUS_LABEL, 3) : null}
          <Grid item xs={12} sm={3}><TextField fullWidth size="small" label="Sales executive" value={d.assignedTo ?? ''} onChange={(e) => set('assignedTo', e.target.value)} /></Grid>
          <Grid item xs={12}>
            <Typography variant="subtitle2">Consent</Typography>
            <FormControlLabel control={<Checkbox checked={!!d.consentCall} onChange={(e) => set('consentCall', e.target.checked)} />} label="Agreed to calls" />
            <FormControlLabel control={<Checkbox checked={!!d.consentWhatsapp} onChange={(e) => set('consentWhatsapp', e.target.checked)} />} label="Agreed to WhatsApp" />
            <FormControlLabel control={<Checkbox checked={!!d.consentEmail} onChange={(e) => set('consentEmail', e.target.checked)} />} label="Agreed to email updates" />
            <FormControlLabel control={<Checkbox checked={!!d.consentOffers} onChange={(e) => set('consentOffers', e.target.checked)} />} label="Wants offers and new designs" />
            <FormControlLabel control={<Checkbox checked={!!d.dnd} onChange={(e) => set('dnd', e.target.checked)} />} label="On DND list" />
            <TextField fullWidth size="small" label="How they agreed" placeholder="e.g. Ticked the consent box on the website form" value={d.consentNote ?? ''} onChange={(e) => set('consentNote', e.target.value)} />
          </Grid>
          <Grid item xs={12}><TextField fullWidth multiline minRows={2} size="small" label="Notes" value={d.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Grid>
        </Grid>
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}
