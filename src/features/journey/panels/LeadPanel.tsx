/** Screen 1, Lead Source: where the lead came from, who owns it, what the customer needs. */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Grid, MenuItem, Stack, TextField, Typography } from '@mui/material';
import PhoneIcon from '@mui/icons-material/CallOutlined';
import ArrowIcon from '@mui/icons-material/ArrowForwardRounded';
import SaveIcon from '@mui/icons-material/AssignmentIndOutlined';
import { journeyApi } from '../api';
import type { JLeadFull, JLeadRow } from '../types';
import { JOURNEY_SOURCES, Panel, SectionLabel, StatusChip, fmtDateTime, fromLocalInput, sourceLabel, toLocalInput } from '../ui';
import { useTeam } from '../hooks';
import { useNotify } from '../../../components/common/Notifier';

export const BUDGETS = [
  ['below_5L', 'Below ₹5L'],
  ['5_10L', '₹5–10L'],
  ['10_15L', '₹10–15L'],
  ['15_20L', '₹15–20L'],
  ['above_20L', 'Above ₹20L'],
  ['not_decided', 'Not decided'],
];
export const PROPERTY_TYPES = [
  ['new_apartment', 'Apartment (new)'],
  ['existing_house', 'Existing house'],
  ['villa', 'Villa'],
  ['independent_house', 'Independent house'],
  ['other', 'Other'],
];

export function LeadPanel({ lead, onChange, onGoTo }: { lead: JLeadFull; onChange: () => void; onGoTo: (s: 'consultation') => void }) {
  const notify = useNotify();
  const team = useTeam();
  const [f, setF] = useState<Partial<JLeadRow>>(lead);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  useEffect(() => setF(lead), [lead]);
  const set = (k: keyof JLeadRow) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));

  const save = async (assign = false) => {
    setBusy(true);
    try {
      await journeyApi.updateLead(lead.id, {
        name: f.name,
        email: f.email || null,
        source: f.source,
        campaign: f.campaign || null,
        sourceDetail: f.sourceDetail || null,
        receivedAt: f.receivedAt,
        assignedTo: f.assignedTo || null,
        priority: f.priority,
        language: f.language || null,
        location: f.location || null,
        propertyType: f.propertyType || null,
        bhk: f.bhk || null,
        requirement: f.requirement ?? '',
        budgetRange: f.budgetRange || null,
        preferredCallTime: f.preferredCallTime || null,
        ...(assign && lead.status === 'New' ? { status: 'Contacted' } : {}),
      });
      notify(assign && f.assignedTo ? `Saved and assigned to ${f.assignedTo}` : 'Lead saved', 'success');
      onChange();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const toConsultation = async () => {
    setBusy(true);
    try {
      await save();
      if (!lead.consultations.length) await journeyApi.createConsultation(lead.id, {});
      else await journeyApi.moveStage(lead.id, 'consultation');
      setMissing([]);
      notify('Moved to Consultation', 'success');
      onChange();
      onGoTo('consultation');
    } catch (e) {
      const body = (e as { body?: { missing?: string[] } }).body;
      if (body?.missing) setMissing(body.missing);
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={1.5}>
        <Typography sx={{ fontSize: 18, fontWeight: 700, flex: 1 }}>Lead Source — Capture & Assign</Typography>
        <StatusChip label={lead.statuses.lead_source} />
        <Typography variant="caption" color="text.secondary">Received {fmtDateTime(lead.receivedAt)}</Typography>
      </Stack>
      {missing.length > 0 && <Alert severity="warning">Before moving on, please add: {missing.join(', ')}</Alert>}
      <Grid container spacing={2}>
        <Grid item xs={12} md={6}>
          <Panel title="Source">
            <Grid container spacing={1.5}>
              <Grid item xs={6}>
                <TextField select fullWidth label="Lead source" value={f.source ?? 'other'} onChange={set('source')}>
                  {[...JOURNEY_SOURCES, ...(JOURNEY_SOURCES.includes(f.source as never) ? [] : [f.source as string])].map((s) => (
                    <MenuItem key={s} value={s}>{sourceLabel(s)}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={6}>
                <TextField select fullWidth label="Priority" value={f.priority ?? 'Medium'} onChange={set('priority')}>
                  {['High', 'Medium', 'Low'].map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12}><TextField fullWidth label="Campaign / ad name" value={f.campaign ?? ''} onChange={set('campaign')} /></Grid>
              <Grid item xs={12}><TextField fullWidth label="Source detail" placeholder="Post, form, who referred them…" value={f.sourceDetail ?? ''} onChange={set('sourceDetail')} /></Grid>
              <Grid item xs={6}>
                <TextField fullWidth type="datetime-local" label="Date received" InputLabelProps={{ shrink: true }} value={toLocalInput(f.receivedAt)} onChange={(e) => setF((p) => ({ ...p, receivedAt: fromLocalInput(e.target.value) ?? p.receivedAt }))} />
              </Grid>
              <Grid item xs={6}>
                <TextField select fullWidth label="Sales owner" value={f.assignedTo ?? ''} onChange={set('assignedTo')}>
                  <MenuItem value="">Not assigned</MenuItem>
                  {[...new Set([...team.map((t) => t.name), ...(f.assignedTo ? [f.assignedTo] : [])])].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
                </TextField>
              </Grid>
            </Grid>
          </Panel>
        </Grid>
        <Grid item xs={12} md={6}>
          <Panel title="Customer">
            <Grid container spacing={1.5}>
              <Grid item xs={6}><TextField fullWidth label="Name" value={f.name ?? ''} onChange={set('name')} /></Grid>
              <Grid item xs={6}><TextField fullWidth label="Phone" value={f.phone ?? ''} disabled helperText="Change the number from AI Calling leads" /></Grid>
              <Grid item xs={6}><TextField fullWidth label="Email" value={f.email ?? ''} onChange={set('email')} /></Grid>
              <Grid item xs={6}>
                <TextField select fullWidth label="Preferred language" value={f.language ?? ''} onChange={set('language')}>
                  <MenuItem value="">Not known</MenuItem>
                  <MenuItem value="en">English</MenuItem>
                  <MenuItem value="te">Telugu</MenuItem>
                  <MenuItem value="hi">Hindi</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={6}><TextField fullWidth label="Property location" value={f.location ?? ''} onChange={set('location')} /></Grid>
              <Grid item xs={3}>
                <TextField select fullWidth label="Property type" value={f.propertyType ?? ''} onChange={set('propertyType')}>
                  <MenuItem value="">—</MenuItem>
                  {PROPERTY_TYPES.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={3}><TextField fullWidth label="BHK" value={f.bhk ?? ''} onChange={set('bhk')} /></Grid>
            </Grid>
          </Panel>
        </Grid>
        <Grid item xs={12}>
          <Panel title="Requirement">
            <Grid container spacing={1.5}>
              <Grid item xs={12} md={6}><TextField fullWidth multiline minRows={3} label="Requirement summary" value={f.requirement ?? ''} onChange={set('requirement')} /></Grid>
              <Grid item xs={12} md={6}>
                <Stack spacing={1.5}>
                  <TextField select fullWidth label="Budget range" value={f.budgetRange ?? ''} onChange={set('budgetRange')}>
                    <MenuItem value="">Not known</MenuItem>
                    {BUDGETS.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
                  </TextField>
                  <TextField fullWidth label="Preferred contact time" value={f.preferredCallTime ?? ''} onChange={set('preferredCallTime')} />
                  <Box>
                    <SectionLabel sx={{ mb: 0.3 }}>Consent</SectionLabel>
                    <Typography variant="body2" color="text.secondary">
                      Calls {lead.consentCall ? 'yes' : 'no'} · WhatsApp {lead.consentWhatsapp ? 'yes' : 'no'} · Email {lead.consentEmail ? 'yes' : 'no'}
                    </Typography>
                  </Box>
                </Stack>
              </Grid>
            </Grid>
          </Panel>
        </Grid>
      </Grid>
      <Stack direction="row" spacing={1.2} justifyContent="flex-end" flexWrap="wrap" useFlexGap>
        <Button variant="outlined" startIcon={<PhoneIcon />} href={`tel:${lead.phone}`}>Call Customer</Button>
        <Button variant="outlined" startIcon={<SaveIcon />} disabled={busy} onClick={() => save(true)}>Save & Assign</Button>
        {lead.stage === 'lead_source' && (
          <Button variant="contained" color="secondary" endIcon={<ArrowIcon />} disabled={busy} onClick={toConsultation}>Move to Consultation</Button>
        )}
      </Stack>
    </Stack>
  );
}
