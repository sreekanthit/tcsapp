/**
 * Screen 5, Generate Design Code. A code is made only here, by the Generate
 * button and a confirm step. It is shown only after the server has saved it,
 * it never changes, and a second click cannot make a second code.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Stack, TextField, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/CheckCircleRounded';
import CrossIcon from '@mui/icons-material/CancelRounded';
import CopyIcon from '@mui/icons-material/ContentCopyRounded';
import CodeIcon from '@mui/icons-material/QrCode2Rounded';
import ArrowIcon from '@mui/icons-material/ArrowForwardRounded';
import BackIcon from '@mui/icons-material/ChevronLeftRounded';
import VerifiedIcon from '@mui/icons-material/VerifiedOutlined';
import { useNavigate } from 'react-router-dom';
import { journeyApi } from '../api';
import type { JLeadFull } from '../types';
import { Empty, Panel, SectionLabel, StatusChip, fmtDateTime, gold, goldPale, goldSoft, roomLabel } from '../ui';
import { useNotify } from '../../../components/common/Notifier';
import { brand } from '../../../theme';

type Check = { key: string; label: string; ok: boolean };

export function CodePanel({ lead, onChange, onGoTo }: { lead: JLeadFull; onChange: () => void; onGoTo: (s: 'office_discussion' | 'quotation') => void }) {
  const notify = useNotify();
  const navigate = useNavigate();
  const [designId, setDesignId] = useState<string | undefined>(lead.designs[0]?.id);
  const design = lead.designs.find((d) => d.id === designId) ?? lead.designs[0];
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [made, setMade] = useState<string | null>(null);

  useEffect(() => {
    setChecks(null);
    setMade(null);
  }, [design?.id]);

  const allCodes = useMemo(() => lead.designs.flatMap((d) => d.codes.map((c) => ({ ...c, designName: d.name, version: d.version }))).sort((a, b) => b.generatedAt.localeCompare(a.generatedAt)), [lead.designs]);
  if (!design) return <Empty icon={<CodeIcon />} title="No design to code yet" text="Make the design in Office Discussion first. The code is made from a saved design." action={<Button onClick={() => onGoTo('office_discussion')}>Go to Office Discussion</Button>} />;

  const code = design.codes.find((c) => c.status === 'Generated') ?? design.codes[0];
  const visit = lead.siteVisits.find((v) => v.id === design.siteVisitId);

  const validate = async () => {
    setChecking(true);
    try {
      const r = await journeyApi.checkDesign(design.id);
      setChecks(r.checks);
      if (r.ready) notify('Everything needed is in place', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setChecking(false);
    }
  };

  const generate = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const r = await journeyApi.generateCode(design.id);
      setMade(r.code);
      setConfirm(false);
      notify(`Design code ${r.code} generated`, 'success');
      onChange();
    } catch (e) {
      setConfirm(false);
      notify((e as Error).message, 'error');
      onChange();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const shown = made ?? code?.code;
  const ready = !!checks && checks.every((c) => c.ok);

  return (
    <Stack spacing={1.6}>
      <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap" useFlexGap>
        <Typography sx={{ fontSize: 18, fontWeight: 700, flex: 1 }}>Generate Design Code</Typography>
        <TextField select size="small" value={design.id} onChange={(e) => setDesignId(e.target.value)} sx={{ minWidth: 230 }}>
          {lead.designs.map((d) => <MenuItem key={d.id} value={d.id}>Version {d.version}{d.codes[0] ? ` · ${d.codes[0].code}` : ' · no code yet'}</MenuItem>)}
        </TextField>
      </Stack>

      <Grid container spacing={1.6}>
        <Grid item xs={12} md={5}>
          <Panel title="Design summary" pad={1.8} sx={{ height: '100%' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: '120px 1fr', rowGap: 0.8, fontSize: 13, '& .k': { color: brand.muted }, '& .v': { fontWeight: 600 } }}>
              <span className="k">Customer</span><span className="v">{lead.name}</span>
              <span className="k">Lead ID</span><span className="v">{lead.leadCode ?? '—'}</span>
              <span className="k">Site visit</span><span className="v">{visit ? `${visit.status === 'Submitted' ? 'Measurements submitted' : 'Not submitted'}${visit.submittedAt ? `, ${fmtDateTime(visit.submittedAt)}` : ''}` : 'None linked'}</span>
              <span className="k">Design</span><span className="v">Version {design.version}{design.name && design.name !== `Version ${design.version}` ? `, ${design.name}` : ''}</span>
              <span className="k">Designer</span><span className="v">{design.designer || '—'}</span>
              <span className="k">Approval</span><span className="v">{({ Pending: 'Pending', Approved: 'Approved by customer', ChangesRequested: 'Changes requested' } as Record<string, string>)[design.approvalStatus]}</span>
            </Box>
            <SectionLabel sx={{ mt: 2 }}>Rooms in this design ({design.rooms.length})</SectionLabel>
            <Stack spacing={0.6}>
              {design.rooms.map((r) => (
                <Stack key={r.id} direction="row" spacing={1} sx={{ fontSize: 12.5, px: 1.2, py: 0.8, borderRadius: '8px', bgcolor: '#faf8f4' }}>
                  <Typography sx={{ fontSize: 12.5, fontWeight: 600, flex: 1 }}>{r.name}</Typography>
                  <Typography sx={{ fontSize: 12, color: brand.muted }}>{[roomLabel(r.roomType), r.configuration.type, r.dimensions.width && r.dimensions.height ? `${r.dimensions.width}×${r.dimensions.height}${r.dimensions.depth ? `×${r.dimensions.depth}` : ''} ${r.dimensions.unit ?? 'ft'}` : null].filter(Boolean).join(' · ')}</Typography>
                </Stack>
              ))}
              {!design.rooms.length && <Typography variant="body2" color="text.secondary">No rooms yet.</Typography>}
            </Stack>
          </Panel>
        </Grid>

        <Grid item xs={12} md={7}>
          <Panel pad={2.2} sx={{ height: '100%' }}>
            {shown ? (
              <Stack alignItems="center" spacing={1.4} sx={{ py: 2, textAlign: 'center' }}>
                <VerifiedIcon sx={{ fontSize: 44, color: gold }} />
                <Typography sx={{ fontSize: 13, color: brand.muted }}>Design code for version {design.version}</Typography>
                <Box sx={{ px: 3, py: 1.5, borderRadius: '12px', bgcolor: goldPale, border: `1.5px dashed ${gold}` }}>
                  <Typography sx={{ fontSize: 30, fontWeight: 800, letterSpacing: 1.5, fontFamily: 'ui-monospace, Menlo, monospace', color: brand.ink }}>{shown}</Typography>
                </Box>
                {code && <Stack direction="row" spacing={1} alignItems="center"><StatusChip label={code.status} /><Typography sx={{ fontSize: 12.5, color: brand.muted }}>Generated by {code.generatedBy} on {fmtDateTime(code.generatedAt)}</Typography></Stack>}
                <Typography sx={{ fontSize: 12.5, color: brand.muted, maxWidth: 420 }}>This code can't change. To change the design, make a new version in Office Discussion and generate a new code for it.</Typography>
                <Stack direction="row" spacing={1}>
                  <Button startIcon={<CopyIcon />} variant="outlined" onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(shown);
                      notify('Code copied', 'success');
                    } catch {
                      notify('Could not copy. Select the code and copy it.', 'warning');
                    }
                  }}>Copy Code</Button>
                  <Button variant="contained" color="secondary" endIcon={<ArrowIcon />} onClick={() => navigate(`/journey-quotations?code=${encodeURIComponent(shown)}`)}>Open Quotation Module</Button>
                </Stack>
              </Stack>
            ) : (
              <Stack spacing={1.6}>
                <Box>
                  <Typography sx={{ fontWeight: 700, fontSize: 15.5 }}>Checklist before the code</Typography>
                  <Typography variant="body2" color="text.secondary">Saving a design never makes a code. Check the design, then generate the code once.</Typography>
                </Box>
                {checks ? (
                  <Stack spacing={0.8}>
                    {checks.map((c) => (
                      <Stack key={c.key} direction="row" spacing={1} alignItems="center" sx={{ px: 1.4, py: 1, borderRadius: '8px', bgcolor: c.ok ? '#f2f9f3' : '#fdf1ef' }}>
                        {c.ok ? <CheckIcon sx={{ color: '#2e8b4b', fontSize: 20 }} /> : <CrossIcon sx={{ color: '#c0412f', fontSize: 20 }} />}
                        <Typography sx={{ fontSize: 13 }}>{c.label}</Typography>
                      </Stack>
                    ))}
                  </Stack>
                ) : (
                  <Box sx={{ p: 2, borderRadius: '10px', bgcolor: goldSoft, fontSize: 13 }}>Press Validate to check the site measurements, rooms, sizes and configuration.</Box>
                )}
                {checks && !ready && <Alert severity="warning">Fix the items in red first. Then validate again.</Alert>}
                <Stack direction="row" spacing={1}>
                  <Button variant="outlined" onClick={validate} disabled={checking || busy} startIcon={checking ? <CircularProgress size={16} /> : undefined}>Validate</Button>
                  <Button variant="contained" color="secondary" disabled={!ready || busy} onClick={() => setConfirm(true)}>Generate Design Code</Button>
                </Stack>
              </Stack>
            )}
          </Panel>
        </Grid>
      </Grid>

      {allCodes.length > 0 && (
        <Panel title="Code history" pad={1.8}>
          <Stack spacing={0.6}>
            {allCodes.map((c) => (
              <Stack key={c.id} direction="row" spacing={1.5} alignItems="center" sx={{ fontSize: 13 }}>
                <Typography sx={{ fontFamily: 'ui-monospace, Menlo, monospace', fontWeight: 700, minWidth: 150 }}>{c.code}</Typography>
                <StatusChip label={c.status} />
                <Typography sx={{ fontSize: 12.5, color: brand.muted, flex: 1 }}>Version {c.version} · {c.generatedBy} · {fmtDateTime(c.generatedAt)}{c.quotationCount ? ` · ${c.quotationCount} quotation${c.quotationCount > 1 ? 's' : ''}` : ''}</Typography>
              </Stack>
            ))}
          </Stack>
        </Panel>
      )}

      <Stack direction="row" spacing={1.2}>
        <Button color="inherit" startIcon={<BackIcon />} onClick={() => onGoTo('office_discussion')}>Back</Button>
        <Box sx={{ flex: 1 }} />
        {shown && <Button variant="outlined" endIcon={<ArrowIcon />} onClick={() => onGoTo('quotation')}>Quotations for this lead</Button>}
      </Stack>

      <Dialog open={confirm} onClose={() => !busy && setConfirm(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Generate the design code?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">This locks version {design.version} for {lead.name} and makes one unique code. The code can't be changed or deleted. Earlier codes for this lead are marked as superseded.</Typography>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" disabled={busy} onClick={() => setConfirm(false)}>Cancel</Button>
          <Button variant="contained" color="secondary" disabled={busy} onClick={generate} startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}>{busy ? 'Generating…' : 'Generate'}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
