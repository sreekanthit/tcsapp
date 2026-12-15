/**
 * Screen 6, Quotation Builder: the only place with prices. A quotation starts
 * from a design code, gets rates, charges, discount and tax (totals worked out
 * by the server), inclusions, exclusions and milestones, then is shared,
 * revised (old versions kept), accepted or rejected. An open quotation shows
 * as a "Pricing Quotation" document with a toolbar ribbon (undo, redo, move,
 * hide columns, discount, PDF, CSV, Excel), one row per item.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Box, Button, ButtonBase, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, IconButton, InputAdornment, Menu, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/SearchRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import PdfIcon from '@mui/icons-material/PictureAsPdfOutlined';
import ShareIcon from '@mui/icons-material/IosShareRounded';
import BranchIcon from '@mui/icons-material/CallSplitRounded';
import UndoIcon from '@mui/icons-material/UndoRounded';
import RedoIcon from '@mui/icons-material/RedoRounded';
import MoveUpIcon from '@mui/icons-material/ArrowUpwardRounded';
import MoveDownIcon from '@mui/icons-material/ArrowDownwardRounded';
import HideIcon from '@mui/icons-material/VisibilityOffOutlined';
import RestoreIcon from '@mui/icons-material/SettingsBackupRestoreRounded';
import DetailsIcon from '@mui/icons-material/ArticleOutlined';
import DiscountIcon from '@mui/icons-material/PercentRounded';
import CsvIcon from '@mui/icons-material/DescriptionOutlined';
import XlsxIcon from '@mui/icons-material/GridOnOutlined';
import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import BackIcon from '@mui/icons-material/ChevronLeftRounded';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { journeyApi } from '../../features/journey/api';
import type { CodeQuotation, QuoteItem } from '../../features/journey/types';
import { Empty, JourneyHeader, Panel, SectionLabel, StatusChip, fmtDate, fmtDateTime, gold, goldPale, goldSoft, inr, useLoad } from '../../features/journey/ui';
import { NeedsServer } from './LeadManagementPage';
import { buildCodeQuotationPdf } from '../../services/codeQuotationPdf';
import { buildCsv, buildXlsx, downloadBlob } from '../../services/xlsx';
import { QUOTE_COLUMNS, QUOTE_COLUMN_LABEL, categoryLabel, joinSize, parseSize, quoteRows, quoteTable, type QuoteColumn } from '../../features/journey/quoteRows';
import { QuoteThumb } from '../../features/journey/QuoteThumb';
import { Logo } from '../../components/layout/Logo';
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
  if (id)
    return (
      <Box>
        <JourneyHeader title="Quotations" subtitle="Built separately from an approved design code" current="quotation" />
        <Editor key={id} id={id} onBack={() => setParams({})} onOpen={(nid) => setParams({ id: nid })} onChanged={() => void list.reload()} />
      </Box>
    );
  return (
    <Box>
      <JourneyHeader title="Quotations" subtitle="Built separately from an approved design code" current="quotation" />
      <Grid container spacing={2}>
        <Grid item xs={12} md={4} lg={3.4}>
          <NewFromCode initial={params.get('code') ?? ''} onCreated={(nid) => { setParams({ id: nid }); void list.reload(); }} />
        </Grid>
        <Grid item xs={12} md={8} lg={8.6}>
          <Panel title="All quotations" pad={1.8}>
            <TextField size="small" fullWidth placeholder="Search number, code, customer…" value={q} onChange={(e) => setQ(e.target.value)} sx={{ mb: 1 }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
            {list.data && !list.data.length ? (
              <Empty icon={<QuoteIcon />} title="No quotations yet" text="Start one from a generated design code on the left." />
            ) : (
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small" sx={{ minWidth: 640 }}>
                  <TableHead>
                    <TableRow sx={{ '& th': { bgcolor: '#f6f2ec', fontWeight: 700, fontSize: 12.5 } }}>
                      <TableCell>Number</TableCell><TableCell>Customer</TableCell><TableCell>Design ID</TableCell><TableCell>Status</TableCell><TableCell align="right">Total amount</TableCell><TableCell>Updated</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(list.data ?? []).map((x) => (
                      <TableRow key={x.id} hover sx={{ cursor: 'pointer' }} onClick={() => setParams({ id: x.id })}>
                        <TableCell sx={{ fontWeight: 650 }}>{x.number} <Box component="span" sx={{ color: brand.muted, fontWeight: 500 }}>v{x.version}</Box></TableCell>
                        <TableCell>{x.designCode?.design.lead.name ?? '—'}</TableCell>
                        <TableCell sx={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12.5 }}>{x.designCode?.code}</TableCell>
                        <TableCell><StatusChip label={x.status} /></TableCell>
                        <TableCell align="right" sx={{ fontWeight: 650 }}>{inr(x.grandTotal)}</TableCell>
                        <TableCell sx={{ color: brand.muted, fontSize: 12.5 }}>{fmtDate(x.updatedAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </Panel>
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

const HIDDEN_KEY = 'tcs.quote.hiddenCols';
const loadHidden = (): QuoteColumn[] => {
  try {
    const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is QuoteColumn => (QUOTE_COLUMNS as readonly string[]).includes(x)) : [];
  } catch {
    return [];
  }
};
const newLine = (): QuoteItem => ({ room: 'Extra', description: '', size: '', material: '', hardware: '', finish: '', scope: '', quantity: 1, unit: 'nos', rate: 0 });

function Editor({ id, onBack, onOpen, onChanged }: { id: string; onBack: () => void; onOpen: (id: string) => void; onChanged: () => void }) {
  const notify = useNotify();
  const navigate = useNavigate();
  const rules = useAppSelector((s) => s.pricing.rules);
  const { data: q, error, reload, setData } = useLoad(() => journeyApi.quotation(id), [id]);
  const [d, setD] = useState<Draft | null>(null);
  const [past, setPast] = useState<Draft[]>([]);
  const [future, setFuture] = useState<Draft[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [hidden, setHidden] = useState<QuoteColumn[]>(loadHidden);
  const [colMenu, setColMenu] = useState<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | 'share' | 'Accepted' | 'Rejected'>(null);
  const termsRef = useRef<HTMLDivElement>(null);
  const pricingRef = useRef<HTMLDivElement>(null);
  const discountRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (q) {
      setD(toDraft(q));
      setPast([]);
      setFuture([]);
    }
  }, [q]);
  useEffect(() => { localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden)); }, [hidden]);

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
  const rows = useMemo(() => (d ? quoteRows(d.items) : []), [d]);

  if (error) return <Panel><Alert severity="error">{error}</Alert></Panel>;
  if (!q || !d || !preview) return <Panel><Typography color="text.secondary">Loading…</Typography></Panel>;
  const lead = q.designCode?.design.lead;
  const show = (c: QuoteColumn) => !hidden.includes(c);

  const change = (nd: Draft) => {
    setPast((p) => [...p, d].slice(-50));
    setFuture([]);
    setD(nd);
  };
  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [d, ...f]);
    setD(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
  };
  const redo = () => {
    if (!future.length) return;
    setPast((p) => [...p, d]);
    setD(future[0]);
    setFuture((f) => f.slice(1));
  };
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
  const setItem = (i: number, patch: Partial<QuoteItem>) => change({ ...d, items: d.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });
  const move = (dir: -1 | 1) => {
    if (sel === null) return;
    const to = sel + dir;
    if (to < 0 || to >= d.items.length) return;
    const items = [...d.items];
    [items[sel], items[to]] = [items[to], items[sel]];
    change({ ...d, items });
    setSel(to);
  };
  const num = (v: string) => (v === '' ? 0 : Number(v));
  const current = () => ({ ...q, ...d, subtotal: dirty ? preview.sub : q.subtotal, tax: dirty ? preview.tax : q.tax, grandTotal: dirty ? preview.total : q.grandTotal });
  const fileName = `${q.number}-v${q.version}`;
  const pdf = () => buildCodeQuotationPdf(current(), rules.company, rules.quotationTerms).save(`${fileName}.pdf`);
  const sheet = () => [...quoteTable(d.items), [], ['', '', 'Items total', '', '', '', '', '', '', '', '', '', '', '', '', preview.items], ['', '', 'Labour, installation, transport', '', '', '', '', '', '', '', '', '', '', '', '', (+d.labour || 0) + (+d.installation || 0) + (+d.transport || 0)], ['', '', 'Discount', '', '', '', '', '', '', '', '', '', '', '', '', -(+d.discount || 0)], ['', '', `GST ${d.taxPercent}%`, '', '', '', '', '', '', '', '', '', '', '', '', preview.tax], ['', '', 'Grand total', '', '', '', '', '', '', '', '', '', '', '', '', preview.total]];
  const milestoneSum = d.milestones.reduce((s, m) => s + (Number(m.percent) || 0), 0);
  const it = sel !== null ? d.items[sel] : null;
  const selRow = sel !== null ? rows[sel] : null;
  const size = it ? parseSize(it.size) : null;
  const setSize = (patch: Partial<ReturnType<typeof parseSize>>) => sel !== null && size && setItem(sel, { size: joinSize({ ...size, ...patch }) });

  const infoCell = { border: '1px solid #e6ddcf', px: 1.4, py: 0.9, fontSize: 12.5 } as const;
  const labelCell = { ...infoCell, bgcolor: '#f7f2ea', color: brand.muted, fontWeight: 600, width: '17%' } as const;
  const sub = (k: string, v: string) => v ? <Box sx={{ fontSize: 12, lineHeight: 1.55 }}><Box component="span" sx={{ color: brand.muted }}>{k}: </Box>{v}</Box> : null;

  return (
    <Stack spacing={2}>
      {/* Ribbon, as in the picture */}
      <Box sx={{ bgcolor: '#fff', border: '1px solid #ebe5da', borderRadius: '12px', px: 1, py: 0.8, display: 'flex', alignItems: 'stretch', overflowX: 'auto', gap: 0.2 }}>
        <RibbonBtn icon={<BackIcon />} label="All" onClick={onBack} />
        <RibbonSep />
        <RibbonBtn icon={<BranchIcon />} label="Revise" disabled={busy || q.status !== 'Shared'} onClick={async () => { const n = await run(() => journeyApi.reviseQuotation(q.id), 'New revision made. The shared version is kept.'); if (n) onOpen(n.id); }} />
        <RibbonBtn icon={<UndoIcon />} label="Undo" disabled={!editable || !past.length} onClick={undo} />
        <RibbonBtn icon={<RedoIcon />} label="Redo" disabled={!editable || !future.length} onClick={redo} />
        <RibbonSep />
        <RibbonBtn icon={<AddIcon />} label="Add" disabled={!editable} onClick={() => { change({ ...d, items: [...d.items, newLine()] }); setSel(d.items.length); }} />
        <RibbonBtn icon={<MoveUpIcon />} label="Move up" disabled={!editable || sel === null || sel === 0} onClick={() => move(-1)} />
        <RibbonBtn icon={<MoveDownIcon />} label="Move down" disabled={!editable || sel === null || sel === d.items.length - 1} onClick={() => move(1)} />
        <RibbonBtn icon={<DeleteIcon />} label="Delete" disabled={!editable || sel === null} onClick={() => { if (sel === null) return; change({ ...d, items: d.items.filter((_, j) => j !== sel) }); setSel(null); }} />
        <RibbonSep />
        <RibbonBtn icon={<HideIcon />} label="Hide" onClick={(e) => setColMenu(e.currentTarget)} />
        <RibbonBtn icon={<RestoreIcon />} label="Restore" disabled={!hidden.length} onClick={() => setHidden([])} />
        <RibbonBtn icon={<DetailsIcon />} label="Details" onClick={() => termsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
        <RibbonBtn icon={<DiscountIcon />} label="Discount" onClick={() => { pricingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => discountRef.current?.focus(), 450); }} />
        <RibbonSep />
        <RibbonBtn icon={<PdfIcon />} label="PDF" onClick={pdf} />
        <RibbonBtn icon={<CsvIcon />} label="CSV" onClick={() => downloadBlob(buildCsv(sheet()), `${fileName}.csv`)} />
        <RibbonBtn icon={<XlsxIcon />} label="XLSX" onClick={() => downloadBlob(buildXlsx(sheet(), { sheet: q.number, widths: [7, 9, 22, 16, 30, 8, 8, 8, 6, 18, 18, 26, 9, 8, 14, 14, 16] }), `${fileName}.xlsx`)} />
        <RibbonBtn icon={<SettingsIcon />} label="Setting" onClick={() => navigate('/settings')} />
        <Box sx={{ flex: 1, minWidth: 12 }} />
        <Stack direction="row" spacing={0.8} alignItems="center" sx={{ pl: 1, flexShrink: 0 }}>
          {lead?.id && <Button size="small" color="inherit" onClick={() => navigate(`/leads?lead=${lead.id}`)}>Lead</Button>}
          {editable && <Button size="small" variant="contained" disabled={busy || !dirty} onClick={save}>Save</Button>}
          {editable && <Button size="small" variant="contained" color="secondary" startIcon={<ShareIcon />} disabled={busy} onClick={() => setConfirm('share')}>Share</Button>}
          {q.status === 'Shared' && <Button size="small" variant="outlined" color="success" disabled={busy} onClick={() => setConfirm('Accepted')}>Accepted</Button>}
          {q.status === 'Shared' && <Button size="small" variant="outlined" color="error" disabled={busy} onClick={() => setConfirm('Rejected')}>Rejected</Button>}
        </Stack>
      </Box>
      <Menu anchorEl={colMenu} open={!!colMenu} onClose={() => setColMenu(null)}>
        <Typography sx={{ px: 2, pt: 0.5, pb: 0.5, fontSize: 12, color: brand.muted, fontWeight: 600 }}>Columns to show</Typography>
        {QUOTE_COLUMNS.map((c) => (
          <MenuItem key={c} dense onClick={() => setHidden((h) => (h.includes(c) ? h.filter((x) => x !== c) : [...h, c]))}>
            <Checkbox size="small" checked={show(c)} sx={{ p: 0.4, mr: 1 }} />{QUOTE_COLUMN_LABEL[c]}
          </MenuItem>
        ))}
      </Menu>
      {!editable && <Alert severity="info">Version {q.version} is {q.status.toLowerCase()} and can't be edited.{q.status === 'Shared' ? ' Press Revise to make a new version; this one stays on record.' : ''}</Alert>}

      {/* The quotation document */}
      <Box sx={{ bgcolor: '#fff', border: '1px solid #e6ddcf', borderRadius: '12px', p: { xs: 2, md: 3 }, boxShadow: '0 2px 10px rgba(43,42,40,0.05)' }}>
        <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2 }} flexWrap="wrap" useFlexGap>
          <Logo />
          <Box sx={{ flex: 1 }} />
          <Box sx={{ textAlign: 'right' }}>
            <Typography sx={{ fontSize: 22, fontWeight: 750, letterSpacing: 0.2 }}>Pricing Quotation</Typography>
            <Stack direction="row" spacing={0.8} alignItems="center" justifyContent="flex-end">
              <Typography sx={{ fontSize: 12.5, color: brand.muted }}>{q.number}</Typography>
              <Chip size="small" label={`v${q.version}`} sx={{ bgcolor: goldSoft, fontWeight: 700, height: 20 }} />
              <StatusChip label={q.status} />
            </Stack>
          </Box>
        </Stack>
        <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', mb: 2.5 }}>
          <tbody>
            {[
              ['Project ID', lead?.leadCode ?? '—', 'Quotation Date', fmtDate(q.sharedAt ?? q.createdAt)],
              ['Customer', [lead?.name, lead?.location].filter(Boolean).join(', ') || '—', 'Price Expiry Date', d.validUntil ? fmtDate(d.validUntil) : '—'],
              ['Design ID', q.designCode?.code ?? '—', 'Total No. of Items', String(d.items.length)],
              ['Designer', q.createdBy ?? '—', 'Total Amount', inr(preview.total)],
            ].map(([a, b, c, e]) => (
              <tr key={a}>
                <Box component="td" sx={labelCell}>{a}</Box>
                <Box component="td" sx={{ ...infoCell, fontWeight: 600 }}>{b}</Box>
                <Box component="td" sx={labelCell}>{c}</Box>
                <Box component="td" sx={{ ...infoCell, fontWeight: 600 }}>{e}</Box>
              </tr>
            ))}
          </tbody>
        </Box>

        <Box sx={{ overflowX: 'auto', border: '1px solid #e6ddcf', borderRadius: '8px' }}>
          <Table size="small" sx={{ minWidth: 1060, '& td, & th': { borderRight: '1px solid #eee6d9', verticalAlign: 'top', px: 1.1, py: 1 }, '& th': { bgcolor: '#f3eee6', fontWeight: 700, fontSize: 12.5, whiteSpace: 'nowrap', py: 1.2 } }}>
            <TableHead>
              <TableRow>
                <TableCell width={56}>Sr. No</TableCell>
                {show('ref') && <TableCell width={80}>Reference</TableCell>}
                {show('item') && <TableCell>Item</TableCell>}
                {show('dimensions') && <TableCell width={120}>Dimensions</TableCell>}
                {show('finishes') && <TableCell>Finishes</TableCell>}
                {show('accessories') && <TableCell>Accessories</TableCell>}
                {show('quantity') && <TableCell width={80}>Quantity</TableCell>}
                {show('price') && <TableCell width={110} align="right">Price (INR)</TableCell>}
                {show('category') && <TableCell width={120}>Category</TableCell>}
                {show('unitPrice') && <TableCell width={120} align="right">Unit Price (INR)</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r, i) => {
                const on = sel === i;
                return (
                  <TableRow key={i} onClick={() => setSel(on ? null : i)} sx={{ cursor: 'pointer', bgcolor: on ? '#e3f3df' : undefined, boxShadow: on ? 'inset 3px 0 0 #3f9a4d' : undefined, '&:hover': { bgcolor: on ? '#e3f3df' : '#fbf8f2' } }}>
                    <TableCell sx={{ fontWeight: 600 }}>{r.index}</TableCell>
                    {show('ref') && <TableCell sx={{ fontWeight: 700, color: '#6b5530' }}>{r.ref}</TableCell>}
                    {show('item') && (
                      <TableCell>
                        <Stack direction="row" spacing={1.2}>
                          <QuoteThumb kind={r.kind} />
                          <Box sx={{ minWidth: 0 }}>
                            <Typography sx={{ fontSize: 13, fontWeight: 650 }}>{r.name}</Typography>
                            {sub('Group', r.group)}
                            {sub('Model', r.model)}
                          </Box>
                        </Stack>
                      </TableCell>
                    )}
                    {show('dimensions') && <TableCell>{sub('Width', r.w)}{sub('Depth', r.d)}{sub('Height', r.h)}{r.unit && <Box sx={{ fontSize: 11, color: brand.muted }}>in {r.unit}</Box>}{!r.w && !r.h && !r.d && '—'}</TableCell>}
                    {show('finishes') && <TableCell>{sub('Shutter finish', r.shutter)}{sub('Carcass material', r.carcass)}{!r.shutter && !r.carcass && '—'}</TableCell>}
                    {show('accessories') && <TableCell sx={{ fontSize: 12 }}>{r.accessories ? r.accessories.split(',').map((a) => a.trim()).filter(Boolean).map((a) => <Box key={a}>• {a}</Box>) : '—'}</TableCell>}
                    {show('quantity') && <TableCell sx={{ fontSize: 12.5 }}>{r.quantity} {r.qtyUnit}</TableCell>}
                    {show('price') && <TableCell align="right" sx={{ fontWeight: 650 }}>{inr(r.price)}</TableCell>}
                    {show('category') && <TableCell sx={{ fontSize: 12.5 }}>{r.category}</TableCell>}
                    {show('unitPrice') && <TableCell align="right" sx={{ fontSize: 12.5 }}>{inr(r.unitPrice)}</TableCell>}
                  </TableRow>
                );
              })}
              {!rows.length && <TableRow><TableCell colSpan={10} sx={{ textAlign: 'center', color: brand.muted, py: 3 }}>No items. {editable ? 'Press Add to add a line.' : ''}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Box>

        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mt: 2 }} alignItems={{ md: 'flex-start' }}>
          <Typography sx={{ flex: 1, fontSize: 12, color: brand.muted }}>{editable ? 'Click a row to edit it below. Rates and charges stay on this screen only; the design never shows prices.' : ''}</Typography>
          <Box sx={{ width: { xs: '100%', md: 320 } }}>
            <Row k="Items" v={inr(preview.items)} />
            {(+d.labour || 0) + (+d.installation || 0) + (+d.transport || 0) > 0 && <Row k="Labour, installation, transport" v={inr((+d.labour || 0) + (+d.installation || 0) + (+d.transport || 0))} />}
            {+d.discount > 0 && <Row k="Discount" v={`- ${inr(+d.discount)}`} />}
            <Row k={`GST ${d.taxPercent}%`} v={inr(preview.tax)} />
            <Box sx={{ mt: 1, p: 1.3, borderRadius: '8px', bgcolor: gold, color: '#fff', display: 'flex', alignItems: 'center' }}>
              <Typography sx={{ flex: 1, fontWeight: 700 }}>Total amount</Typography>
              <Typography sx={{ fontSize: 18, fontWeight: 800 }}>{inr(preview.total)}</Typography>
            </Box>
          </Box>
        </Stack>
      </Box>

      {editable && it && selRow && size && sel !== null && (
        <Panel title={`Edit ${selRow.ref} · ${selRow.name}`} pad={1.8} actions={<Button size="small" color="inherit" onClick={() => setSel(null)}>Done</Button>}>
          <Grid container spacing={1.4}>
            <Grid item xs={12} sm={6} md={3}><TextField size="small" fullWidth label="Item" value={it.room} onChange={(e) => setItem(sel, { room: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6} md={5}><TextField size="small" fullWidth label="Model / description" value={it.description} onChange={(e) => setItem(sel, { description: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6} md={4}><TextField size="small" fullWidth label="Category" placeholder={categoryLabel(selRow.kind)} value={it.scope} onChange={(e) => setItem(sel, { scope: e.target.value })} /></Grid>
            <Grid item xs={4} sm={3} md={1.5}><TextField size="small" fullWidth label="Width" value={size.w} onChange={(e) => setSize({ w: e.target.value })} /></Grid>
            <Grid item xs={4} sm={3} md={1.5}><TextField size="small" fullWidth label="Depth" value={size.d} onChange={(e) => setSize({ d: e.target.value })} /></Grid>
            <Grid item xs={4} sm={3} md={1.5}><TextField size="small" fullWidth label="Height" value={size.h} onChange={(e) => setSize({ h: e.target.value })} /></Grid>
            <Grid item xs={6} sm={3} md={1.5}><TextField size="small" fullWidth select label="Unit" value={size.unit} onChange={(e) => setSize({ unit: e.target.value })}>{['', 'mm', 'in', 'ft'].map((u) => <MenuItem key={u} value={u}>{u || '—'}</MenuItem>)}</TextField></Grid>
            <Grid item xs={12} sm={6} md={3}><TextField size="small" fullWidth label="Shutter finish" value={it.finish} onChange={(e) => setItem(sel, { finish: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6} md={3}><TextField size="small" fullWidth label="Carcass material" value={it.material} onChange={(e) => setItem(sel, { material: e.target.value })} /></Grid>
            <Grid item xs={12} md={6}><TextField size="small" fullWidth label="Accessories (comma separated)" value={it.hardware} onChange={(e) => setItem(sel, { hardware: e.target.value })} /></Grid>
            <Grid item xs={4} md={2}><TextField size="small" fullWidth type="number" label="Quantity" value={it.quantity} onChange={(e) => setItem(sel, { quantity: num(e.target.value) })} inputProps={{ min: 0, step: 0.5 }} /></Grid>
            <Grid item xs={4} md={2}><TextField size="small" fullWidth select label="Qty unit" value={it.unit} onChange={(e) => setItem(sel, { unit: e.target.value })}>{Array.from(new Set(['unit', 'sqft', 'rft', 'nos', 'set', 'lot', it.unit])).map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}</TextField></Grid>
            <Grid item xs={4} md={2}><TextField size="small" fullWidth type="number" label="Unit price (₹)" value={it.rate} onChange={(e) => setItem(sel, { rate: num(e.target.value) })} inputProps={{ min: 0 }} /></Grid>
          </Grid>
        </Panel>
      )}

      <Grid container spacing={2}>
        <Grid item xs={12} md={7}>
          <Box ref={termsRef} sx={{ height: '100%', scrollMarginTop: 80 }}>
          <Panel title="Details" pad={1.8} sx={{ height: '100%' }}>
            <Stack spacing={1.3}>
              <TextField multiline minRows={3} label="Inclusions" disabled={!editable} value={d.inclusions} onChange={(e) => change({ ...d, inclusions: e.target.value })} />
              <TextField multiline minRows={2} label="Exclusions" disabled={!editable} value={d.exclusions} onChange={(e) => change({ ...d, exclusions: e.target.value })} />
              <TextField multiline minRows={2} label="Assumptions" disabled={!editable} value={d.assumptions} onChange={(e) => change({ ...d, assumptions: e.target.value })} />
              <Stack direction="row" spacing={1.2}>
                <TextField fullWidth type="date" label="Price expiry date" InputLabelProps={{ shrink: true }} disabled={!editable} value={d.validUntil ? d.validUntil.slice(0, 10) : ''} onChange={(e) => change({ ...d, validUntil: e.target.value ? new Date(`${e.target.value}T18:29:59.000Z`).toISOString() : null })} />
                <TextField fullWidth label="Delivery timeline" placeholder="45 working days" disabled={!editable} value={d.deliveryTimeline} onChange={(e) => change({ ...d, deliveryTimeline: e.target.value })} />
              </Stack>
              <Box>
                <SectionLabel>Payment milestones {milestoneSum !== 100 && <Box component="span" sx={{ color: '#b0392b', fontWeight: 500 }}>(add up to {milestoneSum}%, not 100%)</Box>}</SectionLabel>
                <Stack spacing={0.8}>
                  {d.milestones.map((m, i) => (
                    <Stack key={i} direction="row" spacing={1} alignItems="center">
                      <TextField size="small" fullWidth disabled={!editable} value={m.label} onChange={(e) => change({ ...d, milestones: d.milestones.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                      <TextField size="small" type="number" disabled={!editable} value={m.percent} sx={{ width: 100, flexShrink: 0 }} InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }} onChange={(e) => change({ ...d, milestones: d.milestones.map((x, j) => (j === i ? { ...x, percent: num(e.target.value) } : x)) })} />
                      <Typography sx={{ fontSize: 12, color: brand.muted, width: 90, flexShrink: 0, textAlign: 'right' }}>{inr((preview.total * (Number(m.percent) || 0)) / 100)}</Typography>
                      {editable && <IconButton size="small" onClick={() => change({ ...d, milestones: d.milestones.filter((_, j) => j !== i) })}><DeleteIcon sx={{ fontSize: 16 }} /></IconButton>}
                    </Stack>
                  ))}
                  {editable && <Button size="small" startIcon={<AddIcon />} sx={{ alignSelf: 'flex-start' }} onClick={() => change({ ...d, milestones: [...d.milestones, { label: 'Milestone', percent: 0 }] })}>Add milestone</Button>}
                </Stack>
              </Box>
            </Stack>
          </Panel>
          </Box>
        </Grid>
        <Grid item xs={12} md={5}>
          <Box ref={pricingRef} sx={{ height: '100%' }}>
          <Panel title="Charges, discount and GST" pad={1.8} sx={{ height: '100%' }}>
            <Stack spacing={1.1}>
              <Row k="Items" v={inr(preview.items)} />
              {(['labour', 'installation', 'transport', 'discount', 'taxPercent'] as const).map((k) => (
                <Stack key={k} direction="row" alignItems="center" spacing={1}>
                  <Typography sx={{ flex: 1, fontSize: 13, color: brand.muted }}>{{ labour: 'Labour', installation: 'Installation', transport: 'Transport', discount: 'Discount', taxPercent: 'GST %' }[k]}</Typography>
                  <TextField size="small" type="number" disabled={!editable} value={d[k]} inputRef={k === 'discount' ? discountRef : undefined} onChange={(e) => change({ ...d, [k]: num(e.target.value) })} sx={{ width: 130 }} inputProps={{ min: 0, style: { textAlign: 'right' } }} />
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
          </Box>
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


function RibbonBtn({ icon, label, onClick, disabled }: { icon: ReactNode; label: string; onClick: (e: React.MouseEvent<HTMLElement>) => void; disabled?: boolean }) {
  return (
    <ButtonBase onClick={onClick} disabled={disabled} sx={{ flexDirection: 'column', gap: 0.3, px: 0.9, py: 0.6, minWidth: 54, borderRadius: '8px', color: disabled ? '#c4bcb0' : brand.ink, flexShrink: 0, '& svg': { fontSize: 21, color: disabled ? '#cfc7bb' : '#6b5530' }, '&:hover': { bgcolor: goldPale } }}>
      {icon}
      <Typography sx={{ fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap', color: 'inherit' }}>{label}</Typography>
    </ButtonBase>
  );
}

function RibbonSep() {
  return <Box sx={{ width: '1px', bgcolor: '#ebe5da', my: 0.6, mx: 0.4, flexShrink: 0 }} />;
}
