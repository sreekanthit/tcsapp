/**
 * Screen 6, Quotation Builder: the only place with prices. A quotation starts
 * from a design code, gets rates, charges, discount and tax (totals worked out
 * by the server), inclusions, exclusions and milestones, then is shared,
 * revised (old versions kept), accepted or rejected, with a branded PDF.
 */
import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, IconButton, InputAdornment, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/SearchRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import PdfIcon from '@mui/icons-material/PictureAsPdfOutlined';
import ShareIcon from '@mui/icons-material/IosShareRounded';
import ReviseIcon from '@mui/icons-material/ContentCopyRounded';
import BackIcon from '@mui/icons-material/ChevronLeftRounded';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { journeyApi } from '../../features/journey/api';
import type { CodeQuotation, QuoteItem } from '../../features/journey/types';
import { Empty, JourneyHeader, Panel, SectionLabel, StatusChip, fmtDate, fmtDateTime, gold, goldPale, goldSoft, inr, useLoad } from '../../features/journey/ui';
import { NeedsServer } from './LeadManagementPage';
import { buildCodeQuotationPdf } from '../../services/codeQuotationPdf';
import { useAppSelector } from '../../hooks/store';
import { useNotify } from '../../components/common/Notifier';
import { getMode } from '../../services/api';
import { brand } from '../../theme';

export default function QuotationBuilderPage() {
  if (getMode() !== 'server')
    return (
      <Box>
        <JourneyHeader title="Quotations" subtitle="Built separately from an approved design code" current="quotation" />
        <NeedsServer />
      </Box>
    );
  return <Builder />;
}

function Builder() {
  const [params, setParams] = useSearchParams();
  const id = params.get('id');
  const [q, setQ] = useState('');
  const list = useLoad(() => journeyApi.quotations(q.trim() || undefined), [q]);
  return (
    <Box>
      <JourneyHeader title="Quotations" subtitle="Built separately from an approved design code" current="quotation" />
      <Grid container spacing={2}>
        <Grid item xs={12} md={4} lg={3.4}>
          <NewFromCode initial={params.get('code') ?? ''} onCreated={(nid) => { setParams({ id: nid }); void list.reload(); }} />
          <Panel title="All quotations" pad={1.8} sx={{ mt: 2 }}>
            <TextField size="small" fullWidth placeholder="Search number, code, customer…" value={q} onChange={(e) => setQ(e.target.value)} sx={{ mb: 1 }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
            <Stack spacing={0.4} sx={{ maxHeight: { md: 'calc(100vh - 470px)' }, minHeight: 160, overflowY: 'auto' }}>
              {(list.data ?? []).map((x) => (
                <Stack key={x.id} direction="row" spacing={1} alignItems="center" role="button" tabIndex={0} onClick={() => setParams({ id: x.id })}
                  sx={{ px: 1.2, py: 0.9, borderRadius: '10px', cursor: 'pointer', bgcolor: x.id === id || x.versions?.some((v) => v.id === id) ? goldSoft : 'transparent', '&:hover': { bgcolor: goldPale } }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography noWrap sx={{ fontSize: 13, fontWeight: 650 }}>{x.designCode?.design.lead.name ?? '—'}</Typography>
                    <Typography noWrap sx={{ fontSize: 11.5, color: brand.muted }}>{x.number} v{x.version} · {x.designCode?.code}</Typography>
                  </Box>
                  <Stack alignItems="flex-end" spacing={0.3}>
                    <StatusChip label={x.status} />
                    <Typography sx={{ fontSize: 11.5, fontWeight: 600 }}>{inr(x.grandTotal)}</Typography>
                  </Stack>
                </Stack>
              ))}
              {list.data && !list.data.length && <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>No quotations yet.</Typography>}
            </Stack>
          </Panel>
        </Grid>
        <Grid item xs={12} md={8} lg={8.6}>
          {id ? <Editor key={id} id={id} onOpen={(nid) => setParams({ id: nid })} onChanged={() => void list.reload()} /> : <Panel><Empty icon={<QuoteIcon />} title="Choose or start a quotation" text="Start from a generated design code on the left, or open one from the list." /></Panel>}
        </Grid>
      </Grid>
    </Box>
  );
}

function NewFromCode({ initial, onCreated }: { initial: string; onCreated: (id: string) => void }) {
  const notify = useNotify();
  const [code, setCode] = useState(initial);
  const [busy, setBusy] = useState(false);
  const codes = useLoad(() => journeyApi.codes({ q: code.trim() || undefined }), [code]);
  const exact = codes.data?.find((c) => c.code === code.trim().toUpperCase());
  return (
    <Panel title="New quotation" pad={1.8}>
      <Stack spacing={1.2}>
        <TextField size="small" label="Design code" placeholder="CUB-2026-000123" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        {code.trim() && !exact && (codes.data ?? []).slice(0, 5).map((c) => (
          <Stack key={c.id} direction="row" spacing={1} alignItems="center" role="button" tabIndex={0} onClick={() => setCode(c.code)} sx={{ px: 1, py: 0.5, borderRadius: '8px', cursor: 'pointer', '&:hover': { bgcolor: goldPale } }}>
            <Typography sx={{ fontSize: 12.5, fontFamily: 'ui-monospace, Menlo, monospace', fontWeight: 700 }}>{c.code}</Typography>
            <Typography noWrap sx={{ fontSize: 12, color: brand.muted, flex: 1 }}>{c.design.lead.name}</Typography>
          </Stack>
        ))}
        {exact && (
          <Box sx={{ p: 1.2, borderRadius: '8px', bgcolor: goldPale, fontSize: 12.5 }}>
            <b>{exact.design.lead.name}</b> · design version {exact.designVersion} · {exact.status}{exact._count.quotations ? ` · ${exact._count.quotations} quotation(s) already` : ''}
          </Box>
        )}
        <Button variant="contained" color="secondary" startIcon={<AddIcon />} disabled={busy || !exact || exact.status !== 'Generated'} onClick={async () => {
          setBusy(true);
          try {
            const q = await journeyApi.createQuotation(exact!.code);
            notify(`Quotation ${q.number} started`, 'success');
            onCreated(q.id);
          } catch (e) {
            notify((e as Error).message, 'error');
          } finally {
            setBusy(false);
          }
        }}>Create from this code</Button>
        {exact?.status === 'Superseded' && <Typography variant="caption" color="error">This code is superseded by a newer design version. Use the newest code.</Typography>}
      </Stack>
    </Panel>
  );
}

type Draft = Pick<CodeQuotation, 'items' | 'labour' | 'installation' | 'transport' | 'discount' | 'taxPercent' | 'inclusions' | 'exclusions' | 'assumptions' | 'milestones' | 'validUntil' | 'deliveryTimeline'>;
const toDraft = (q: CodeQuotation): Draft => ({ items: q.items, labour: q.labour, installation: q.installation, transport: q.transport, discount: q.discount, taxPercent: q.taxPercent, inclusions: q.inclusions, exclusions: q.exclusions, assumptions: q.assumptions, milestones: q.milestones, validUntil: q.validUntil, deliveryTimeline: q.deliveryTimeline });

function Editor({ id, onOpen, onChanged }: { id: string; onOpen: (id: string) => void; onChanged: () => void }) {
  const notify = useNotify();
  const navigate = useNavigate();
  const rules = useAppSelector((s) => s.pricing.rules);
  const { data: q, error, reload, setData } = useLoad(() => journeyApi.quotation(id), [id]);
  const [d, setD] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | 'share' | 'Accepted' | 'Rejected'>(null);
  useEffect(() => { if (q) setD(toDraft(q)); }, [q]);

  const editable = q?.status === 'Draft' || q?.status === 'Revised';
  const dirty = useMemo(() => !!q && !!d && JSON.stringify(toDraft(q)) !== JSON.stringify(d), [q, d]);
  // Live preview of the totals; the saved numbers always come from the server.
  const preview = useMemo(() => {
    if (!d) return null;
    const items = d.items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.rate) || 0), 0);
    const sub = Math.max(0, items + (+d.labour || 0) + (+d.installation || 0) + (+d.transport || 0) - (+d.discount || 0));
    const tax = Math.round((sub * (+d.taxPercent || 0)) / 100);
    return { items, sub, tax, total: sub + tax };
  }, [d]);

  if (error) return <Panel><Alert severity="error">{error}</Alert></Panel>;
  if (!q || !d || !preview) return <Panel><Typography color="text.secondary">Loading…</Typography></Panel>;
  const lead = q.designCode?.design.lead;

  const run = async <T,>(fn: () => Promise<T>, ok: string) => {
    setBusy(true);
    try {
      const r = await fn();
      notify(ok, 'success');
      onChanged();
      return r;
    } catch (e) {
      notify((e as Error).message, 'error');
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    const r = await run(() => journeyApi.updateQuotation(q.id, d), 'Quotation saved');
    if (r) await reload();
  };
  const setItem = (i: number, patch: Partial<QuoteItem>) => setD({ ...d, items: d.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });
  const num = (v: string) => (v === '' ? 0 : Number(v));
  const pdf = () => {
    const doc = buildCodeQuotationPdf({ ...q, ...d, subtotal: dirty ? preview.sub : q.subtotal, tax: dirty ? preview.tax : q.tax, grandTotal: dirty ? preview.total : q.grandTotal }, rules.company, rules.quotationTerms);
    doc.save(`${q.number}-v${q.version}.pdf`);
  };
  const milestoneSum = d.milestones.reduce((s, m) => s + (Number(m.percent) || 0), 0);

  return (
    <Stack spacing={2}>
      <Panel pad={2}>
        <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
          <Box sx={{ flex: 1, minWidth: 220 }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography sx={{ fontSize: 20, fontWeight: 700 }}>{q.number}</Typography>
              <Chip size="small" label={`v${q.version}`} sx={{ bgcolor: goldSoft, fontWeight: 700 }} />
              <StatusChip label={q.status} />
            </Stack>
            <Typography sx={{ fontSize: 13, color: brand.muted }}>{lead?.name} · {[lead?.bhk, lead?.location].filter(Boolean).join(', ')} · code <b style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}>{q.designCode?.code}</b></Typography>
          </Box>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button size="small" color="inherit" startIcon={<BackIcon />} onClick={() => lead?.id && navigate(`/leads?lead=${lead.id}`)}>Lead</Button>
            <Button size="small" variant="outlined" startIcon={<PdfIcon />} onClick={pdf}>PDF</Button>
            {editable && <Button size="small" variant="contained" disabled={busy || !dirty} onClick={save}>Save</Button>}
            {editable && <Button size="small" variant="contained" color="secondary" startIcon={<ShareIcon />} disabled={busy} onClick={() => setConfirm('share')}>Share</Button>}
            {q.status === 'Shared' && <Button size="small" variant="outlined" startIcon={<ReviseIcon />} disabled={busy} onClick={async () => { const n = await run(() => journeyApi.reviseQuotation(q.id), 'New revision made. The shared version is kept.'); if (n) onOpen(n.id); }}>Revise</Button>}
            {q.status === 'Shared' && <Button size="small" variant="outlined" color="success" disabled={busy} onClick={() => setConfirm('Accepted')}>Accepted</Button>}
            {q.status === 'Shared' && <Button size="small" variant="outlined" color="error" disabled={busy} onClick={() => setConfirm('Rejected')}>Rejected</Button>}
          </Stack>
        </Stack>
        {!editable && <Alert severity="info" sx={{ mt: 1.5 }}>Version {q.version} is {q.status.toLowerCase()} and can't be edited.{q.status === 'Shared' ? ' Press Revise to make a new version; this one stays on record.' : ''}</Alert>}
      </Panel>

      <Panel title="Line items" pad={1.8} actions={editable ? <Button size="small" startIcon={<AddIcon />} onClick={() => setD({ ...d, items: [...d.items, { room: 'Extra', description: '', size: '', material: '', hardware: '', finish: '', scope: '', quantity: 1, unit: 'nos', rate: 0 }] })}>Add line</Button> : undefined}>
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: 760, '& td, & th': { px: 0.8 } }}>
            <TableHead>
              <TableRow>
                <TableCell>Room / item</TableCell>
                <TableCell>Size</TableCell>
                <TableCell>Material & finish</TableCell>
                <TableCell width={70}>Qty</TableCell>
                <TableCell width={80}>Unit</TableCell>
                <TableCell width={110}>Rate (₹)</TableCell>
                <TableCell width={110} align="right">Amount</TableCell>
                {editable && <TableCell width={36} />}
              </TableRow>
            </TableHead>
            <TableBody>
              {d.items.map((it, i) => (
                <TableRow key={i}>
                  <TableCell>
                    {editable ? <TextField variant="standard" fullWidth value={it.room} onChange={(e) => setItem(i, { room: e.target.value })} InputProps={{ sx: { fontSize: 13, fontWeight: 600 } }} /> : <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{it.room}</Typography>}
                    {editable ? <TextField variant="standard" fullWidth placeholder="Description / scope" value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} InputProps={{ sx: { fontSize: 12 } }} /> : <Typography sx={{ fontSize: 12, color: brand.muted }}>{it.description}</Typography>}
                  </TableCell>
                  <TableCell>{editable ? <TextField variant="standard" value={it.size} onChange={(e) => setItem(i, { size: e.target.value })} InputProps={{ sx: { fontSize: 12.5 } }} /> : it.size}</TableCell>
                  <TableCell>{editable ? <TextField variant="standard" fullWidth value={[it.material, it.finish].filter(Boolean).join(', ')} onChange={(e) => { const [m, ...f] = e.target.value.split(','); setItem(i, { material: m.trim(), finish: f.join(',').trim() }); }} InputProps={{ sx: { fontSize: 12.5 } }} /> : [it.material, it.finish].filter(Boolean).join(', ')}</TableCell>
                  <TableCell>{editable ? <TextField variant="standard" type="number" value={it.quantity} onChange={(e) => setItem(i, { quantity: num(e.target.value) })} inputProps={{ min: 0, step: 0.5 }} /> : it.quantity}</TableCell>
                  <TableCell>{editable ? <TextField variant="standard" select value={it.unit} onChange={(e) => setItem(i, { unit: e.target.value })}>{['sqft', 'rft', 'nos', 'set', 'lot'].map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}</TextField> : it.unit}</TableCell>
                  <TableCell>{editable ? <TextField variant="standard" type="number" value={it.rate} onChange={(e) => setItem(i, { rate: num(e.target.value) })} inputProps={{ min: 0 }} /> : inr(it.rate)}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600 }}>{inr((Number(it.quantity) || 0) * (Number(it.rate) || 0))}</TableCell>
                  {editable && <TableCell><IconButton size="small" aria-label="Remove line" onClick={() => setD({ ...d, items: d.items.filter((_, j) => j !== i) })}><DeleteIcon sx={{ fontSize: 17 }} /></IconButton></TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Panel>

      <Grid container spacing={2}>
        <Grid item xs={12} md={7}>
          <Panel title="Terms" pad={1.8} sx={{ height: '100%' }}>
            <Stack spacing={1.3}>
              <TextField multiline minRows={3} label="Inclusions" disabled={!editable} value={d.inclusions} onChange={(e) => setD({ ...d, inclusions: e.target.value })} />
              <TextField multiline minRows={2} label="Exclusions" disabled={!editable} value={d.exclusions} onChange={(e) => setD({ ...d, exclusions: e.target.value })} />
              <TextField multiline minRows={2} label="Assumptions" disabled={!editable} value={d.assumptions} onChange={(e) => setD({ ...d, assumptions: e.target.value })} />
              <Stack direction="row" spacing={1.2}>
                <TextField fullWidth type="date" label="Valid until" InputLabelProps={{ shrink: true }} disabled={!editable} value={d.validUntil ? d.validUntil.slice(0, 10) : ''} onChange={(e) => setD({ ...d, validUntil: e.target.value ? new Date(`${e.target.value}T18:29:59.000Z`).toISOString() : null })} />
                <TextField fullWidth label="Delivery timeline" placeholder="45 working days" disabled={!editable} value={d.deliveryTimeline} onChange={(e) => setD({ ...d, deliveryTimeline: e.target.value })} />
              </Stack>
              <Box>
                <SectionLabel>Payment milestones {milestoneSum !== 100 && <Box component="span" sx={{ color: '#b0392b', fontWeight: 500 }}>(add up to {milestoneSum}%, not 100%)</Box>}</SectionLabel>
                <Stack spacing={0.8}>
                  {d.milestones.map((m, i) => (
                    <Stack key={i} direction="row" spacing={1} alignItems="center">
                      <TextField size="small" fullWidth disabled={!editable} value={m.label} onChange={(e) => setD({ ...d, milestones: d.milestones.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                      <TextField size="small" type="number" disabled={!editable} value={m.percent} sx={{ width: 100, flexShrink: 0 }} InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }} onChange={(e) => setD({ ...d, milestones: d.milestones.map((x, j) => (j === i ? { ...x, percent: num(e.target.value) } : x)) })} />
                      <Typography sx={{ fontSize: 12, color: brand.muted, width: 90, flexShrink: 0, textAlign: 'right' }}>{inr((preview.total * (Number(m.percent) || 0)) / 100)}</Typography>
                      {editable && <IconButton size="small" onClick={() => setD({ ...d, milestones: d.milestones.filter((_, j) => j !== i) })}><DeleteIcon sx={{ fontSize: 16 }} /></IconButton>}
                    </Stack>
                  ))}
                  {editable && <Button size="small" startIcon={<AddIcon />} sx={{ alignSelf: 'flex-start' }} onClick={() => setD({ ...d, milestones: [...d.milestones, { label: 'Milestone', percent: 0 }] })}>Add milestone</Button>}
                </Stack>
              </Box>
            </Stack>
          </Panel>
        </Grid>
        <Grid item xs={12} md={5}>
          <Panel title="Pricing" pad={1.8} sx={{ height: '100%' }}>
            <Stack spacing={1.1}>
              <Row k="Items" v={inr(preview.items)} />
              {(['labour', 'installation', 'transport', 'discount', 'taxPercent'] as const).map((k) => (
                <Stack key={k} direction="row" alignItems="center" spacing={1}>
                  <Typography sx={{ flex: 1, fontSize: 13, color: brand.muted }}>{{ labour: 'Labour', installation: 'Installation', transport: 'Transport', discount: 'Discount', taxPercent: 'GST %' }[k]}</Typography>
                  <TextField size="small" type="number" disabled={!editable} value={d[k]} onChange={(e) => setD({ ...d, [k]: num(e.target.value) })} sx={{ width: 130 }} inputProps={{ min: 0, style: { textAlign: 'right' } }} />
                </Stack>
              ))}
              <Divider />
              <Row k="Subtotal" v={inr(preview.sub)} />
              <Row k={`GST ${d.taxPercent}%`} v={inr(preview.tax)} />
              <Box sx={{ mt: 0.5, p: 1.5, borderRadius: '10px', bgcolor: gold, color: '#fff', display: 'flex', alignItems: 'center' }}>
                <Typography sx={{ flex: 1, fontWeight: 700 }}>Grand total</Typography>
                <Typography sx={{ fontSize: 20, fontWeight: 800 }}>{inr(preview.total)}</Typography>
              </Box>
              {dirty && <Typography variant="caption" color="text.secondary">Not saved yet. The server works out the saved totals when you press Save.</Typography>}
            </Stack>
          </Panel>
        </Grid>
      </Grid>

      {q.versions && q.versions.length > 0 && (
        <Panel title="Versions" pad={1.8}>
          <Table size="small">
            <TableHead><TableRow><TableCell>Version</TableCell><TableCell>Status</TableCell><TableCell align="right">Grand total</TableCell><TableCell>Made</TableCell><TableCell>Shared</TableCell><TableCell>By</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {q.versions.map((v) => (
                <TableRow key={v.id} selected={v.id === q.id}>
                  <TableCell>v{v.version}</TableCell>
                  <TableCell><StatusChip label={v.status} /></TableCell>
                  <TableCell align="right">{inr(v.grandTotal)}</TableCell>
                  <TableCell>{fmtDate(v.createdAt)}</TableCell>
                  <TableCell>{v.sharedAt ? fmtDateTime(v.sharedAt) : '—'}</TableCell>
                  <TableCell>{v.createdBy ?? '—'}</TableCell>
                  <TableCell align="right">{v.id !== q.id && <Button size="small" onClick={() => onOpen(v.id)}>Open</Button>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      )}

      <Dialog open={!!confirm} onClose={() => setConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{confirm === 'share' ? 'Mark this quotation as shared?' : `Mark as ${confirm?.toLowerCase()}?`}</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            {confirm === 'share' ? `Version ${q.version} for ${inr(preview.total)} gets locked and the lead moves to follow-up. Send the PDF to the customer yourself; nothing is sent from here.` : confirm === 'Accepted' ? `The customer accepted version ${q.version} for ${inr(q.grandTotal)}.` : `The customer rejected version ${q.version}. You can still revise it later.`}
          </Typography>
          {confirm === 'share' && dirty && <Alert severity="info" sx={{ mt: 1.5 }}>Your changes are saved first.</Alert>}
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant="contained" color={confirm === 'Rejected' ? 'error' : 'secondary'} disabled={busy} onClick={async () => {
            const c = confirm;
            setConfirm(null);
            if (c === 'share') {
              if (dirty) {
                const saved = await run(() => journeyApi.updateQuotation(q.id, d), 'Quotation saved');
                if (!saved) return;
              }
              const r = await run(() => journeyApi.shareQuotation(q.id), 'Quotation marked as shared');
              if (r) await reload();
            } else if (c) {
              const r = await run(() => journeyApi.setQuotationStatus(q.id, c), `Quotation marked as ${c.toLowerCase()}`);
              if (r) setData({ ...q, status: r.status });
            }
          }}>{confirm === 'share' ? 'Share' : 'Confirm'}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <Stack direction="row">
      <Typography sx={{ flex: 1, fontSize: 13, color: brand.muted }}>{k}</Typography>
      <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{v}</Typography>
    </Stack>
  );
}

