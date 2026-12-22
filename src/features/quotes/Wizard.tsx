/**
 * Creating or editing one quotation in five steps: customer, project type,
 * room-wise items, pricing and preview. The form sits on the left and the
 * quotation updates live on the right (a Preview tab on phones). Drafts
 * save themselves; a quotation that has gone to the customer only changes
 * through a revision, so the earlier version stays on record.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Autocomplete, Box, Button, ButtonBase, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, IconButton, InputAdornment, Link, ListItemIcon, Menu, MenuItem, Skeleton, Stack, Switch, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography, useMediaQuery,
} from '@mui/material';
import BackIcon from '@mui/icons-material/ArrowBackRounded';
import NextIcon from '@mui/icons-material/ArrowForwardRounded';
import CheckIcon from '@mui/icons-material/CheckRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import MoreIcon from '@mui/icons-material/MoreVertRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import CopyIcon from '@mui/icons-material/ContentCopyRounded';
import UpIcon from '@mui/icons-material/ArrowUpwardRounded';
import DownIcon from '@mui/icons-material/ArrowDownwardRounded';
import BookmarkIcon from '@mui/icons-material/BookmarkAddOutlined';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import HomeIcon from '@mui/icons-material/HomeWorkOutlined';
import KitchenIcon from '@mui/icons-material/KitchenOutlined';
import WardrobeIcon from '@mui/icons-material/DoorSlidingOutlined';
import CustomIcon from '@mui/icons-material/DesignServicesOutlined';
import PdfIcon from '@mui/icons-material/PictureAsPdfOutlined';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import ShareIcon from '@mui/icons-material/IosShareRounded';
import SaveIcon from '@mui/icons-material/SaveOutlined';
import BranchIcon from '@mui/icons-material/CallSplitRounded';
import TableIcon from '@mui/icons-material/TableChartOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import PersonIcon from '@mui/icons-material/PersonOutlineRounded';
import { journeyApi } from '../journey/api';
import type { CodeQuotation, ProjectType, QuoteCustomer, QuoteItem, QuotePackage, QuotePreset, QuoteTemplate } from '../journey/types';
import { StatusChip, fmtDate, fmtDateTime, inr } from '../journey/ui';
import { useNotify } from '../../components/common/Notifier';
import { useAppSelector } from '../../hooks/store';
import { buildCodeQuotationPdf } from '../../services/codeQuotationPdf';
import { QuotePreview } from './QuotePreview';
import LayoutIcon from '@mui/icons-material/DashboardCustomizeOutlined';
import { useNavigate } from 'react-router-dom';
import { clearQuoteHandoff, peekQuoteHandoff } from '../agent/agentApi';
import { BHK_OPTIONS, OPEN, PALETTE as P, PROJECT_TYPES, ROOMS, UNITS, blankItem, byRoom, isoDay, liveTotals, projectTypeLabel, qtyFromDims, roomsFor, whatsappLink } from './model';

const STEPS = ['Customer', 'Project type', 'Rooms and items', 'Pricing', 'Preview and share'];
const TYPE_ICON: Record<ProjectType, ReactNode> = { full_home: <HomeIcon />, kitchen: <KitchenIcon />, wardrobe: <WardrobeIcon />, custom: <CustomIcon /> };
const PACKAGE_NAMES = ['Basic', 'Premium', 'Luxury'];

type Customer = { leadId?: string; customerId?: string };

function emptyQuote(): CodeQuotation {
  const now = new Date().toISOString();
  return {
    id: '', number: 'New quotation', version: 1, designCodeId: null, leadId: '', status: 'Draft',
    customerName: '', customerPhone: '', customerEmail: '', projectName: '', projectLocation: '', projectType: 'full_home', bhk: '3BHK', gstMode: 'exclusive',
    materials: {}, packages: [], viewedAt: null, approvedAt: null, lastFollowUpAt: null, nextFollowUpAt: null, followUpNote: '',
    items: [], labour: 0, installation: 0, transport: 0, discount: 0, taxPercent: 18, subtotal: 0, tax: 0, grandTotal: 0,
    inclusions: 'Design, manufacturing, delivery and installation as listed.', exclusions: 'Civil, electrical and plumbing work unless listed. Appliances.', assumptions: '',
    milestones: [{ label: 'Booking advance', percent: 10 }, { label: 'Design sign-off', percent: 40 }, { label: 'Material delivery', percent: 40 }, { label: 'Handover', percent: 10 }],
    validUntil: new Date(Date.now() + 15 * 864e5).toISOString(), deliveryTimeline: '45 working days from design sign-off', sharedAt: null, createdBy: null, createdAt: now, updatedAt: now,
  };
}

/** The fields a draft saves. */
const payload = (q: CodeQuotation) => ({
  items: q.items.map(({ amount: _a, ...i }) => ({ ...i, quantity: Number(i.quantity) || 0, rate: Number(i.rate) || 0 })),
  labour: +q.labour || 0, installation: +q.installation || 0, transport: +q.transport || 0, discount: +q.discount || 0, taxPercent: +q.taxPercent || 0, gstMode: q.gstMode,
  inclusions: q.inclusions, exclusions: q.exclusions, assumptions: q.assumptions, milestones: q.milestones, validUntil: q.validUntil, deliveryTimeline: q.deliveryTimeline,
  customerName: q.customerName, customerPhone: q.customerPhone, customerEmail: q.customerEmail, projectName: q.projectName, projectLocation: q.projectLocation, projectType: q.projectType, bhk: q.bhk,
  materials: q.materials ?? {}, packages: q.packages ?? [],
});

export function QuoteWizard({ id, templateId, leadId, fromAgent, step: initialStep, onExit, onOpen, onTable }: { id?: string | null; templateId?: string | null; leadId?: string | null; fromAgent?: boolean; step?: number; onExit: () => void; onOpen: (id: string, step?: number) => void; onTable: (id: string) => void }) {
  const notify = useNotify();
  const rules = useAppSelector((s) => s.pricing.rules);
  const wide = useMediaQuery('(min-width:1100px)');
  const navigate = useNavigate();
  // Lines sent from the Design Agent (rates left blank to fill in here).
  const [agent] = useState(() => (fromAgent && !id ? peekQuoteHandoff() : null));
  const [d, setD] = useState<CodeQuotation | null>(id ? null : agent ? { ...emptyQuote(), customerName: agent.customerName, projectName: agent.projectName, projectType: agent.projectType } : emptyQuote());
  const [cust, setCust] = useState<Customer>({});
  const [step, setStep] = useState(initialStep ?? 0);
  const [saved, setSaved] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mobileTab, setMobileTab] = useState(0);
  const [templates, setTemplates] = useState<QuoteTemplate[]>([]);
  const [templatePick, setTemplatePick] = useState<string | null>(templateId ?? null);
  const [presets, setPresets] = useState<QuotePreset[]>([]);
  const [confirmRevise, setConfirmRevise] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [statusAsk, setStatusAsk] = useState<null | 'Approved' | 'Rejected'>(null);
  const saveTimer = useRef<number>();

  // Load an existing quotation; ignore the id once it is the one on screen.
  useEffect(() => {
    if (!id || d?.id === id) return;
    let live = true;
    journeyApi.quotation(id).then(
      (q) => {
        if (!live) return;
        setD(q);
        setSaved(JSON.stringify(payload(q)));
        if (initialStep === undefined) setStep(q.status === 'Draft' ? 2 : 4);
      },
      (e) => live && setError((e as Error).message),
    );
    return () => {
      live = false;
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    journeyApi.quoteTemplates().then(setTemplates, () => undefined);
    journeyApi.quotePresets().then(setPresets, () => undefined);
  }, []);

  // A template or a lead picked before the quotation exists.
  useEffect(() => {
    if (id || !templateId || !templates.length) return;
    const t = templates.find((x) => x.id === templateId);
    if (t) setD((q) => (q ? { ...q, projectType: t.projectType, bhk: t.bhk || q.bhk } : q));
  }, [templates, templateId, id]);
  useEffect(() => {
    if (id || !leadId) return;
    journeyApi.lead(leadId).then((l) => {
      setCust({ leadId: l.id });
      setD((q) => (q ? { ...q, customerName: l.name, customerPhone: l.phone ?? '', customerEmail: l.email ?? '', projectLocation: l.location ?? '', bhk: l.bhk || q.bhk } : q));
    }, () => undefined);
  }, [leadId, id]);

  const editable = !!d && d.status === 'Draft';
  const created = !!d?.id;
  const current = d ? JSON.stringify(payload(d)) : '';
  const dirty = created && editable && current !== saved;

  const save = useCallback(async (quiet = true) => {
    if (!d || !d.id || d.status !== 'Draft') return true;
    const body = payload(d);
    const text = JSON.stringify(body);
    if (text === saved) return true;
    setSaving(true);
    try {
      const r = await journeyApi.updateQuotation(d.id, body as Partial<CodeQuotation>);
      setSaved(text);
      setD((q) => (q ? { ...q, subtotal: r.subtotal, tax: r.tax, grandTotal: r.grandTotal, updatedAt: r.updatedAt, versions: r.versions } : q));
      if (!quiet) notify('Draft saved', 'success');
      return true;
    } catch (e) {
      notify((e as Error).message, 'error');
      return false;
    } finally {
      setSaving(false);
    }
  }, [d, saved, notify]);

  // Drafts save themselves a moment after the last change.
  useEffect(() => {
    if (!dirty) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void save(), 1200);
    return () => window.clearTimeout(saveTimer.current);
  }, [current, dirty, save]);

  // Warn before leaving with changes not yet saved.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty || (!created && d && (d.customerName || d.items.length))) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, created, d]);

  const totals = useMemo(() => (d ? liveTotals(d) : null), [d]);
  if (error) return <Alert severity="error" action={<Button color="inherit" onClick={onExit}>Back</Button>}>{error}</Alert>;
  if (!d || !totals) return <WizardSkeleton />;

  const set = (patch: Partial<CodeQuotation>) => setD((q) => (q ? { ...q, ...patch } : q));
  const run = async <T,>(fn: () => Promise<T>, ok?: string) => {
    setBusy(true);
    try {
      const r = await fn();
      if (ok) notify(ok, 'success');
      return r;
    } catch (e) {
      notify((e as Error).message, 'error');
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  const phoneOk = /^\d{10}$/.test(d.customerPhone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''));
  const step0Ok = !!d.customerName.trim() && (phoneOk || !!cust.leadId || !!cust.customerId || created);
  const canGo = (to: number) => to <= step || (to >= 1 && step0Ok && (to <= 1 || created));

  /** Makes the draft once the customer and project type are known. */
  const createDraft = async () => {
    const t = templates.find((x) => x.id === templatePick);
    const rooms = roomsFor(d.projectType, d.bhk);
    const items: QuoteItem[] = agent?.items.length ? agent.items.map((i) => ({ ...blankItem(i.room, i.unit), ...i, rate: Number(i.rate) || 0 })) : t && t.items.length ? t.items.map((i) => ({ ...blankItem(i.room, i.unit), ...i, rate: Number(i.rate) || 0 })) : rooms.map((r) => blankItem(r, r === 'Kitchen' ? 'rft' : 'sqft'));
    const r = await run(() => journeyApi.createManualQuotation({ customer: { ...cust, name: d.customerName.trim(), phone: d.customerPhone, email: d.customerEmail }, projectName: d.projectName, projectLocation: d.projectLocation, projectType: d.projectType, bhk: d.projectType === 'full_home' ? d.bhk : '', items, gstMode: d.gstMode, taxPercent: d.taxPercent }), 'Draft quotation started');
    if (!r) return false;
    if (agent) clearQuoteHandoff();
    setD(r);
    setSaved(JSON.stringify(payload(r)));
    onOpen(r.id, 2);
    return true;
  };

  const go = async (to: number) => {
    if (to === step) return;
    if (to > step && step === 0 && !step0Ok) {
      notify(d.customerName.trim() ? 'Please enter a valid 10 digit mobile number' : 'Please enter the customer name', 'error');
      return;
    }
    if (to >= 2 && !created) {
      if (!(await createDraft())) return;
    } else if (dirty) await save();
    setStep(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const fileName = `${d.number}${d.version > 1 ? `-v${d.version}` : ''}-${(d.customerName || 'quotation').replace(/[^\w]+/g, '-')}`;
  const pdfDoc = () => buildCodeQuotationPdf({ ...d, subtotal: totals.subtotal, tax: totals.tax, grandTotal: totals.grandTotal }, rules.company, rules.quotationTerms);
  const downloadPdf = () => pdfDoc().save(`${fileName}.pdf`);
  const generatePdf = async () => {
    const blob = pdfDoc().output('blob');
    window.open(URL.createObjectURL(blob), '_blank', 'noopener');
    if (created) await run(() => journeyApi.uploadQuotationPdf(d.id, new File([blob], `${fileName}.pdf`, { type: 'application/pdf' })), 'PDF made and kept with the quotation');
  };
  const revise = async () => {
    setConfirmRevise(false);
    const r = await run(() => journeyApi.reviseQuotation(d.id), `Revision ${d.version + 1} started. Version ${d.version} stays on record.`);
    if (r) {
      setD(r);
      setSaved(JSON.stringify(payload(r)));
      onOpen(r.id, 2);
      setStep(2);
    }
  };
  const setStatus = async (status: 'Viewed' | 'Negotiation' | 'Approved' | 'Rejected') => {
    setStatusAsk(null);
    const r = await run(() => journeyApi.setQuotationStatus(d.id, status), `Marked as ${status.toLowerCase()}`);
    if (r) setD(r);
  };

  const steps = [
    <CustomerStep key="c" d={d} set={set} cust={cust} setCust={setCust} created={created} editable={editable} />,
    <ProjectStep key="p" d={d} set={set} editable={editable && !created} created={created} templates={templates} pick={templatePick} setPick={setTemplatePick} />,
    <RoomsStep key="r" d={d} set={set} editable={editable} presets={presets} onPreset={(p) => setPresets((x) => [...x, p].sort((a, b) => a.name.localeCompare(b.name)))} />,
    <PricingStep key="m" d={d} set={set} editable={editable} />,
    <PreviewStep key="v" d={d} busy={busy} onOpen={(vid) => onOpen(vid, 4)} />,
  ];
  const form = (
    <Stack spacing={2}>
      {!editable && (
        <Alert severity={d.status === 'Approved' ? 'success' : 'info'} action={<Button color="inherit" size="small" startIcon={<BranchIcon />} onClick={() => setConfirmRevise(true)} disabled={busy}>Create revision</Button>}>
          This quotation is {d.status.toLowerCase()}, so it stays as it was sent. Create a revision to change it.
        </Alert>
      )}
      {steps[step]}
    </Stack>
  );

  return (
    <Box sx={{ pb: { xs: 10, md: 4 } }}>
      {/* Top bar */}
      <Stack direction="row" alignItems="center" spacing={1.2} sx={{ mb: 2 }} flexWrap="wrap" useFlexGap>
        <IconButton onClick={async () => { if (dirty) await save(); onExit(); }} aria-label="Back to quotations" sx={{ border: `1px solid ${P.line}`, bgcolor: P.surface }}><BackIcon /></IconButton>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <Typography sx={{ fontSize: 20, fontWeight: 750, color: P.charcoal }} noWrap>{created ? d.number : 'New quotation'}</Typography>
            {created && d.version > 1 && <Chip size="small" label={`Revision ${d.version}`} sx={{ bgcolor: P.beigeSoft, fontWeight: 600, height: 22 }} />}
            {created && <StatusChip label={d.status} />}
          </Stack>
          <Typography sx={{ fontSize: 12.5, color: P.grey }} noWrap>{[d.customerName, d.projectName || projectTypeLabel(d.projectType)].filter(Boolean).join(' · ') || 'Fill in the steps below'}</Typography>
        </Box>
        <SaveState created={created} editable={editable} saving={saving} dirty={dirty} />
        {created && (
          <Tooltip title="2D furniture layout of this quotation on a floor plan">
            <Button size="small" color="inherit" startIcon={<LayoutIcon />} onClick={async () => { if (dirty) await save(); navigate(`/quote-layout?quote=${d.id}`); }} data-testid="quote-2d">2D layout</Button>
          </Tooltip>
        )}
        {created && (
          <Tooltip title="Table view with column options, CSV and Excel">
            <Button size="small" color="inherit" startIcon={<TableIcon />} onClick={async () => { if (dirty) await save(); onTable(d.id); }} sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>Table view</Button>
          </Tooltip>
        )}
      </Stack>

      <Stepper step={step} canGo={canGo} onGo={go} />

      {wide ? (
        <Grid container spacing={2.5} sx={{ mt: 0.5 }}>
          <Grid item xs={step === 4 ? 12 : 7}>{form}</Grid>
          {step !== 4 && (
            <Grid item xs={5}>
              <Box sx={{ position: 'sticky', top: 76 }}>
                <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, color: P.grey, letterSpacing: 0.6, flex: 1 }}>LIVE PREVIEW</Typography>
                  <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{inr(totals.grandTotal)}</Typography>
                </Stack>
                <Box sx={{ maxHeight: 'calc(100vh - 140px)', overflowY: 'auto', pr: 0.5 }}><QuotePreview q={d} compact /></Box>
              </Box>
            </Grid>
          )}
        </Grid>
      ) : (
        <Box sx={{ mt: 1.5 }}>
          {step !== 4 && (
            <Tabs value={mobileTab} onChange={(_, v) => setMobileTab(v)} sx={{ mb: 1.5, minHeight: 38, '& .MuiTab-root': { minHeight: 38, textTransform: 'none', fontWeight: 600 } }}>
              <Tab label="Form" />
              <Tab label={`Preview · ${inr(totals.grandTotal)}`} />
            </Tabs>
          )}
          {mobileTab === 1 && step !== 4 ? <QuotePreview q={d} compact /> : form}
        </Box>
      )}

      {/* Step actions */}
      <Box sx={{ position: { xs: 'fixed', md: 'static' }, left: 0, right: 0, bottom: 0, zIndex: 5, bgcolor: { xs: P.surface, md: 'transparent' }, borderTop: { xs: `1px solid ${P.line}`, md: 'none' }, px: { xs: 2, md: 0 }, py: { xs: 1.2, md: 0 }, mt: { md: 3 } }}>
        <Stack direction="row" spacing={1} alignItems="center">
          {step > 0 && <Button color="inherit" startIcon={<BackIcon />} onClick={() => void go(step - 1)}>Back</Button>}
          <Box sx={{ flex: 1 }} />
          {step === 3 && <Typography sx={{ display: { xs: 'none', sm: 'block' }, fontSize: 13, color: P.grey, mr: 1 }}>Grand total <b style={{ color: P.charcoal }}>{inr(totals.grandTotal)}</b></Typography>}
          {step < 4 && (
            <Button variant="contained" endIcon={busy ? <CircularProgress size={16} color="inherit" /> : <NextIcon />} disabled={busy} onClick={() => void go(step + 1)} sx={{ bgcolor: P.charcoal, '&:hover': { bgcolor: '#000' }, px: 2.5 }} data-testid="wizard-next">
              {step === 1 && !created ? 'Start quotation' : `Next: ${STEPS[step + 1]}`}
            </Button>
          )}
          {step === 4 && (
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap justifyContent="flex-end">
              {editable && <Button variant="outlined" color="inherit" startIcon={<SaveIcon />} disabled={busy || saving} onClick={() => void save(false)}>Save draft</Button>}
              <Button variant="outlined" color="inherit" startIcon={<PdfIcon />} disabled={busy} onClick={() => void generatePdf()}>Generate PDF</Button>
              <Button variant="outlined" color="inherit" startIcon={<DownloadIcon />} onClick={downloadPdf}>Download PDF</Button>
              <Button variant="contained" startIcon={<ShareIcon />} disabled={busy} onClick={async () => { if (dirty) await save(); setShareOpen(true); }} sx={{ bgcolor: P.charcoal, '&:hover': { bgcolor: '#000' } }} data-testid="share-open">Share with customer</Button>
            </Stack>
          )}
        </Stack>
        {step === 4 && OPEN.includes(d.status) && (
          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }} flexWrap="wrap" useFlexGap alignItems="center">
            <Typography sx={{ fontSize: 12.5, color: P.grey, mr: 0.5 }}>Customer response:</Typography>
            {d.status !== 'Viewed' && <Button size="small" variant="outlined" color="inherit" onClick={() => void setStatus('Viewed')} disabled={busy}>Viewed</Button>}
            {d.status !== 'Negotiation' && <Button size="small" variant="outlined" color="inherit" onClick={() => void setStatus('Negotiation')} disabled={busy}>In negotiation</Button>}
            <Button size="small" variant="outlined" color="success" onClick={() => setStatusAsk('Approved')} disabled={busy}>Approved</Button>
            <Button size="small" variant="outlined" color="error" onClick={() => setStatusAsk('Rejected')} disabled={busy}>Rejected</Button>
          </Stack>
        )}
      </Box>

      <ShareDialog open={shareOpen} d={d} total={totals.grandTotal} busy={busy} onClose={() => setShareOpen(false)} onDownload={downloadPdf} pdfBlob={() => pdfDoc().output('blob')} fileName={fileName}
        onMarkSent={async () => {
          const r = await run(() => journeyApi.shareQuotation(d.id), 'Marked as sent. Follow-up added for two days from now.');
          if (r) setD(r);
          return !!r;
        }} />

      <Dialog open={confirmRevise} onClose={() => setConfirmRevise(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Create revision {d.version + 1}?</DialogTitle>
        <DialogContent><Typography variant="body2">Version {d.version} ({d.status.toLowerCase()}, {inr(d.grandTotal)}) stays on record exactly as it is. The revision starts as a draft you can change.</Typography></DialogContent>
        <DialogActions><Button color="inherit" onClick={() => setConfirmRevise(false)}>Cancel</Button><Button variant="contained" onClick={() => void revise()} sx={{ bgcolor: P.charcoal }}>Create revision</Button></DialogActions>
      </Dialog>
      <Dialog open={!!statusAsk} onClose={() => setStatusAsk(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Mark as {statusAsk?.toLowerCase()}?</DialogTitle>
        <DialogContent><Typography variant="body2">{statusAsk === 'Approved' ? `The customer approved ${d.number} for ${inr(d.grandTotal)}. It is locked after this; changes need a revision.` : `The customer rejected ${d.number}. You can still create a revision later.`}</Typography></DialogContent>
        <DialogActions><Button color="inherit" onClick={() => setStatusAsk(null)}>Cancel</Button><Button variant="contained" color={statusAsk === 'Rejected' ? 'error' : 'success'} onClick={() => statusAsk && void setStatus(statusAsk)}>Confirm</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

function SaveState({ created, editable, saving, dirty }: { created: boolean; editable: boolean; saving: boolean; dirty: boolean }) {
  if (!created || !editable) return null;
  return (
    <Stack direction="row" spacing={0.6} alignItems="center" sx={{ fontSize: 12.5, color: P.grey }} data-testid="save-state">
      {saving ? <CircularProgress size={12} color="inherit" /> : dirty ? <Box sx={{ width: 7, height: 7, borderRadius: 9, bgcolor: P.amber }} /> : <CheckIcon sx={{ fontSize: 15, color: P.green }} />}
      <span>{saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'All changes saved'}</span>
    </Stack>
  );
}

function WizardSkeleton() {
  return (
    <Stack spacing={2}>
      <Skeleton variant="rounded" height={48} />
      <Skeleton variant="rounded" height={56} />
      <Grid container spacing={2}>
        <Grid item xs={12} md={7}><Skeleton variant="rounded" height={360} /></Grid>
        <Grid item xs={12} md={5}><Skeleton variant="rounded" height={360} /></Grid>
      </Grid>
    </Stack>
  );
}

function Stepper({ step, canGo, onGo }: { step: number; canGo: (to: number) => boolean; onGo: (to: number) => void }) {
  return (
    <Box sx={{ bgcolor: P.surface, border: `1px solid ${P.line}`, borderRadius: '14px', px: { xs: 1, md: 2 }, py: 1.4 }} role="tablist" aria-label="Quotation steps">
      <Stack direction="row" alignItems="center">
        {STEPS.map((label, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <Stack key={label} direction="row" alignItems="center" sx={{ flex: i < STEPS.length - 1 ? 1 : '0 0 auto', minWidth: 0 }}>
              <ButtonBase role="tab" aria-selected={active} disabled={!canGo(i)} onClick={() => onGo(i)} sx={{ borderRadius: '10px', px: 0.6, py: 0.4, gap: 1, '&:focus-visible': { outline: `2px solid ${P.beige}` } }}>
                <Box sx={{ width: 28, height: 28, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700, bgcolor: active ? P.charcoal : done ? P.beige : P.offWhite, color: active || done ? '#fff' : P.grey, border: active || done ? 'none' : `1px solid ${P.line}` }}>
                  {done ? <CheckIcon sx={{ fontSize: 16 }} /> : i + 1}
                </Box>
                <Typography sx={{ display: { xs: 'none', md: 'block' }, fontSize: 13, fontWeight: active ? 700 : 500, color: active ? P.charcoal : P.grey, whiteSpace: 'nowrap' }}>{label}</Typography>
              </ButtonBase>
              {i < STEPS.length - 1 && <Box sx={{ flex: 1, height: 2, mx: 1, borderRadius: 2, bgcolor: done ? P.beige : P.line, minWidth: 12 }} />}
            </Stack>
          );
        })}
      </Stack>
      <Typography sx={{ display: { xs: 'block', md: 'none' }, fontSize: 12.5, color: P.grey, mt: 0.8, px: 0.6 }}>
        Step {step + 1} of {STEPS.length}: <b style={{ color: P.charcoal }}>{STEPS[step]}</b>
      </Typography>
    </Box>
  );
}

export function Card({ title, sub, children, actions }: { title?: ReactNode; sub?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <Box sx={{ bgcolor: P.surface, border: `1px solid ${P.line}`, borderRadius: '14px', boxShadow: '0 1px 2px rgba(37,37,37,0.03)', p: { xs: 2, md: 2.5 } }}>
      {(title || actions) && (
        <Stack direction="row" alignItems="flex-start" spacing={1} sx={{ mb: 2 }}>
          <Box sx={{ flex: 1 }}>
            {title && <Typography sx={{ fontSize: 16, fontWeight: 700, color: P.charcoal }}>{title}</Typography>}
            {sub && <Typography sx={{ fontSize: 12.5, color: P.grey, mt: 0.3 }}>{sub}</Typography>}
          </Box>
          {actions}
        </Stack>
      )}
      {children}
    </Box>
  );
}

/* ---------------------------- Step 1 ---------------------------- */

function CustomerStep({ d, set, cust, setCust, created, editable }: { d: CodeQuotation; set: (p: Partial<CodeQuotation>) => void; cust: Customer; setCust: (c: Customer) => void; created: boolean; editable: boolean }) {
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState<QuoteCustomer[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (created) return;
    setLoading(true);
    const t = window.setTimeout(() => journeyApi.quoteCustomers(q.trim() || undefined).then(setOpts, () => setOpts([])).finally(() => setLoading(false)), 220);
    return () => window.clearTimeout(t);
  }, [q, created]);
  const phoneDigits = d.customerPhone.replace(/\D/g, '');
  const phoneBad = !!phoneDigits && !/^(91)?\d{10}$/.test(phoneDigits);
  return (
    <Card title="Who is this quotation for?" sub={created ? 'The customer is linked to this quotation. Changes here only change what the quotation shows.' : 'Pick a customer you already have, or type a new one.'}>
      <Stack spacing={2}>
        {!created && (
          <Autocomplete
            options={opts}
            loading={loading}
            filterOptions={(x) => x}
            getOptionLabel={(o) => o.name}
            isOptionEqualToValue={(a, b) => a.leadId === b.leadId && a.customerId === b.customerId}
            onInputChange={(_, v, reason) => reason === 'input' && setQ(v)}
            onChange={(_, o) => {
              if (!o) return setCust({});
              setCust({ leadId: o.leadId ?? undefined, customerId: o.customerId ?? undefined });
              set({ customerName: o.name, customerPhone: o.phone, customerEmail: o.email, projectLocation: o.location || d.projectLocation, bhk: o.bhk || d.bhk });
            }}
            renderOption={(props, o) => (
              <li {...props} key={(o.leadId ?? '') + (o.customerId ?? '')}>
                <Stack direction="row" spacing={1.2} alignItems="center" sx={{ width: '100%' }}>
                  <Box sx={{ width: 30, height: 30, borderRadius: '50%', bgcolor: P.beigeSoft, display: 'grid', placeItems: 'center', color: P.charcoal, fontSize: 13, fontWeight: 700 }}>{o.name.slice(0, 1).toUpperCase()}</Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 600 }} noWrap>{o.name}</Typography>
                    <Typography sx={{ fontSize: 12, color: P.grey }} noWrap>{[o.phone, o.location, o.code].filter(Boolean).join(' · ')}</Typography>
                  </Box>
                </Stack>
              </li>
            )}
            renderInput={(p) => <TextField {...p} label="Search existing customers" placeholder="Name, mobile or lead ID" InputProps={{ ...p.InputProps, startAdornment: <><InputAdornment position="start"><PersonIcon fontSize="small" /></InputAdornment>{p.InputProps.startAdornment}</> }} />}
            noOptionsText={q ? 'No match. Type the new customer below.' : 'No customers yet'}
          />
        )}
        {(cust.leadId || cust.customerId) && !created && <Alert severity="success" sx={{ py: 0.2 }}>Details filled from the customer's record. You can still change them.</Alert>}
        <Grid container spacing={1.6}>
          <Grid item xs={12} sm={6}><TextField fullWidth required label="Customer name" value={d.customerName} disabled={!editable} onChange={(e) => set({ customerName: e.target.value })} autoFocus={!created} inputProps={{ 'data-testid': 'cust-name' }} /></Grid>
          <Grid item xs={12} sm={6}><TextField fullWidth required={!created} label="Mobile number" value={d.customerPhone} disabled={!editable} error={phoneBad} helperText={phoneBad ? 'Enter a 10 digit mobile number' : ' '} onChange={(e) => set({ customerPhone: e.target.value.replace(/[^\d+ ]/g, '') })} inputProps={{ inputMode: 'tel', 'data-testid': 'cust-phone' }} /></Grid>
          <Grid item xs={12} sm={6}><TextField fullWidth label="Email" type="email" value={d.customerEmail} disabled={!editable} onChange={(e) => set({ customerEmail: e.target.value })} /></Grid>
          <Grid item xs={12} sm={6}><TextField fullWidth label="Project name" placeholder="For example, Ravi's 3BHK at My Home Avatar" value={d.projectName} disabled={!editable} onChange={(e) => set({ projectName: e.target.value })} /></Grid>
          <Grid item xs={12}><TextField fullWidth label="Location" placeholder="Area or community" value={d.projectLocation} disabled={!editable} onChange={(e) => set({ projectLocation: e.target.value })} /></Grid>
        </Grid>
      </Stack>
    </Card>
  );
}

/* ---------------------------- Step 2 ---------------------------- */

function ProjectStep({ d, set, editable, created, templates, pick, setPick }: { d: CodeQuotation; set: (p: Partial<CodeQuotation>) => void; editable: boolean; created: boolean; templates: QuoteTemplate[]; pick: string | null; setPick: (id: string | null) => void }) {
  const fitting = templates.filter((t) => t.projectType === d.projectType && t.id !== 'builtin-custom');
  return (
    <Stack spacing={2}>
      <Card title="What kind of project is it?" sub={created ? 'The rooms were set up when the quotation started. Add or remove rooms in the next step.' : 'This sets up the rooms for you. You can change everything later.'}>
        <Grid container spacing={1.4}>
          {PROJECT_TYPES.map((t) => {
            const on = d.projectType === t.id;
            return (
              <Grid item xs={6} md={3} key={t.id}>
                <ButtonBase disabled={!editable} onClick={() => { set({ projectType: t.id }); setPick(null); }} data-testid={`ptype-${t.id}`}
                  sx={{ width: '100%', height: '100%', textAlign: 'left', alignItems: 'flex-start', flexDirection: 'column', gap: 1, p: 1.8, borderRadius: '12px', border: `1.5px solid ${on ? P.charcoal : P.line}`, bgcolor: on ? P.beigePale : P.surface, transition: 'all .15s', '&:hover': { borderColor: on ? P.charcoal : P.beige }, opacity: !editable && !on ? 0.55 : 1 }}>
                  <Box sx={{ width: 38, height: 38, borderRadius: '10px', display: 'grid', placeItems: 'center', bgcolor: on ? P.charcoal : P.beigeSoft, color: on ? '#fff' : P.charcoal }}>{TYPE_ICON[t.id]}</Box>
                  <Typography sx={{ fontWeight: 700, fontSize: 14, color: P.charcoal }}>{t.label}</Typography>
                  <Typography sx={{ fontSize: 12, color: P.grey }}>{t.text}</Typography>
                </ButtonBase>
              </Grid>
            );
          })}
        </Grid>
        {d.projectType === 'full_home' && (
          <Box sx={{ mt: 2.2 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 1 }}>Home size</Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {BHK_OPTIONS.map((b) => <Chip key={b} label={b} clickable={editable} disabled={!editable && d.bhk !== b} onClick={() => editable && set({ bhk: b })} sx={{ fontWeight: 600, bgcolor: d.bhk === b ? P.charcoal : P.offWhite, color: d.bhk === b ? '#fff' : P.charcoal, border: `1px solid ${d.bhk === b ? P.charcoal : P.line}`, '&:hover': { bgcolor: d.bhk === b ? P.charcoal : P.beigeSoft } }} />)}
            </Stack>
          </Box>
        )}
      </Card>
      {!created && fitting.length > 0 && (
        <Card title="Start from a template" sub="Optional. A template adds the usual rooms and items without any prices.">
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip label="No template" onClick={() => setPick(null)} sx={{ fontWeight: 600, bgcolor: !pick ? P.charcoal : P.offWhite, color: !pick ? '#fff' : P.charcoal }} />
            {fitting.map((t) => <Chip key={t.id} label={`${t.name} · ${t.items.length} items`} onClick={() => setPick(t.id)} sx={{ fontWeight: 600, bgcolor: pick === t.id ? P.charcoal : P.offWhite, color: pick === t.id ? '#fff' : P.charcoal, border: `1px solid ${P.line}` }} />)}
          </Stack>
        </Card>
      )}
    </Stack>
  );
}

/* ---------------------------- Step 3 ---------------------------- */

const numIn = (v: string) => (v === '' ? null : Math.max(0, Number(v)));

function RoomsStep({ d, set, editable, presets, onPreset }: { d: CodeQuotation; set: (p: Partial<CodeQuotation>) => void; editable: boolean; presets: QuotePreset[]; onPreset: (p: QuotePreset) => void }) {
  const notify = useNotify();
  const [addAnchor, setAddAnchor] = useState<HTMLElement | null>(null);
  const [custom, setCustom] = useState('');
  const [delRoom, setDelRoom] = useState<string | null>(null);
  const [rowMenu, setRowMenu] = useState<{ el: HTMLElement; index: number } | null>(null);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const focusNext = useRef<number | null>(null);
  const groups = byRoom(d.items);
  const names = useMemo(() => {
    const s = new Set<string>();
    presets.forEach((p) => s.add(p.name));
    d.items.forEach((i) => i.name && s.add(i.name));
    return [...s];
  }, [presets, d.items]);

  useEffect(() => {
    if (focusNext.current === null) return;
    const el = document.querySelector<HTMLInputElement>(`[data-item-name="${focusNext.current}"] input`);
    el?.focus();
    focusNext.current = null;
  });

  const items = d.items;
  const setItems = (next: QuoteItem[]) => set({ items: next });
  const setItem = (i: number, patch: Partial<QuoteItem>) => {
    setItems(items.map((it, j) => {
      if (j !== i) return it;
      const n = { ...it, ...patch };
      const auto = qtyFromDims(n);
      return auto !== null && ('length' in patch || 'width' in patch || 'height' in patch || 'unit' in patch) ? { ...n, quantity: auto } : n;
    }));
  };
  const addItem = (room: string, after?: number) => {
    const unit = room === 'Kitchen' ? 'rft' : 'sqft';
    const at = after ?? (() => { let last = -1; items.forEach((it, j) => { if ((it.room || 'Other') === room) last = j; }); return last === -1 ? items.length - 1 : last; })();
    const next = [...items];
    next.splice(at + 1, 0, blankItem(room, unit));
    focusNext.current = at + 1;
    setItems(next);
  };
  const addRoom = (name: string) => {
    const n = name.trim();
    if (!n) return;
    setAddAnchor(null);
    setCustom('');
    if (groups.some((g) => g.room.toLowerCase() === n.toLowerCase())) return notify(`${n} is already in the list`, 'info');
    focusNext.current = items.length;
    setItems([...items, blankItem(n, n === 'Kitchen' ? 'rft' : 'sqft')]);
  };
  const renameRoom = (from: string, to: string) => setItems(items.map((it) => ((it.room || 'Other') === from ? { ...it, room: to } : it)));
  const move = (i: number, dir: -1 | 1) => {
    const room = items[i].room;
    let j = i + dir;
    while (j >= 0 && j < items.length && items[j].room !== room) j += dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
  };
  const savePreset = async (it: QuoteItem) => {
    if (!it.name?.trim()) return notify('Give the item a name first', 'info');
    try {
      const p = await journeyApi.createQuotePreset({ name: (it.name ?? '').trim(), description: it.description, unit: it.unit, rate: Number(it.rate) || 0 });
      onPreset(p);
      notify(`${p.name} saved for next time`, 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const small = { '& .MuiInputBase-input': { py: 0.85, px: 1, fontSize: 13 }, '& .MuiInputBase-root': { bgcolor: editable ? P.surface : P.offWhite } } as const;

  return (
    <Stack spacing={2}>
      <Card title="Rooms and items" sub="Add what goes in each room. SFT and RFT work out the quantity from the sizes in feet. Press Enter in a rate to add the next item."
        actions={editable ? <Button variant="outlined" color="inherit" startIcon={<AddIcon />} onClick={(e) => setAddAnchor(e.currentTarget)} data-testid="add-room">Add room</Button> : undefined}>
        {groups.length === 0 && (
          <Box sx={{ textAlign: 'center', py: 5, color: P.grey }}>
            <Typography sx={{ fontWeight: 700, color: P.charcoal }}>No rooms yet</Typography>
            <Typography sx={{ fontSize: 13, mb: 1.5 }}>Add a room to start listing items.</Typography>
            {editable && <Button variant="contained" startIcon={<AddIcon />} onClick={(e) => setAddAnchor(e.currentTarget)} sx={{ bgcolor: P.charcoal }}>Add room</Button>}
          </Box>
        )}
        <Stack spacing={2}>
          {groups.map((g) => {
            const sum = g.rows.reduce((s, r) => s + (Number(r.item.quantity) || 0) * (Number(r.item.rate) || 0), 0);
            return (
              <Box key={g.room} sx={{ border: `1px solid ${P.line}`, borderRadius: '12px', overflow: 'hidden' }} data-testid={`room-${g.room}`}>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 1.5, py: 1, bgcolor: P.beigePale, borderBottom: `1px solid ${P.line}` }}>
                  {editable ? (
                    <TextField variant="standard" defaultValue={g.room} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== g.room && renameRoom(g.room, e.target.value.trim())} InputProps={{ disableUnderline: true, sx: { fontWeight: 700, fontSize: 14.5 } }} sx={{ flex: 1 }} inputProps={{ 'aria-label': 'Room name' }} />
                  ) : (
                    <Typography sx={{ fontWeight: 700, fontSize: 14.5, flex: 1 }}>{g.room}</Typography>
                  )}
                  <Typography sx={{ fontSize: 12, color: P.grey }}>{g.rows.length} item{g.rows.length === 1 ? '' : 's'}</Typography>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 700, minWidth: 80, textAlign: 'right' }}>{inr(sum)}</Typography>
                  {editable && <Tooltip title="Remove room"><IconButton size="small" onClick={() => (g.rows.some((r) => r.item.name || r.item.rate) ? setDelRoom(g.room) : setItems(items.filter((it) => (it.room || 'Other') !== g.room)))}><DeleteIcon fontSize="small" /></IconButton></Tooltip>}
                </Stack>
                <Stack divider={<Divider flexItem sx={{ borderColor: P.line }} />}>
                  {g.rows.map(({ item: it, index: i }) => {
                    const auto = qtyFromDims(it) !== null;
                    return (
                      <Box key={i} sx={{ px: 1.5, py: 1.2, '&:hover': { bgcolor: '#FCFBF9' } }} data-item-row={i}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
                          <Box sx={{ flex: 1.1, minWidth: 0 }} data-item-name={i}>
                            <Autocomplete freeSolo size="small" disabled={!editable} options={names} value={it.name ?? ''} disableClearable
                              onInputChange={(_, v, reason) => reason !== 'reset' && setItem(i, { name: v })}
                              onChange={(_, v) => {
                                const p = presets.find((x) => x.name === v);
                                if (p) setItem(i, { name: p.name, description: it.description || p.description, unit: p.unit, rate: it.rate || p.rate });
                                else if (typeof v === 'string') setItem(i, { name: v });
                              }}
                              renderInput={(p) => <TextField {...p} placeholder="Item name, e.g. Wardrobe" sx={{ ...small, '& input': { fontWeight: 600 } }} />} />
                          </Box>
                          <TextField size="small" disabled={!editable} placeholder="Description: shutter, carcass, details" value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} sx={{ ...small, flex: 1.6 }} />
                          <Stack direction="row" alignItems="center" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
                            <Typography sx={{ fontWeight: 700, fontSize: 14, minWidth: 92, textAlign: 'right', whiteSpace: 'nowrap' }} data-testid={`amount-${i}`}>{inr((Number(it.quantity) || 0) * (Number(it.rate) || 0))}</Typography>
                            {editable && <IconButton size="small" aria-label="Item actions" onClick={(e) => setRowMenu({ el: e.currentTarget, index: i })}><MoreIcon fontSize="small" /></IconButton>}
                          </Stack>
                        </Stack>
                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(3, 1fr)', sm: 'repeat(4, minmax(56px, 1fr)) minmax(80px, 1.1fr) minmax(96px, 1.4fr)' }, gap: 1, mt: 1.6, pr: { sm: 5 } }}>
                          {(['length', 'width', 'height'] as const).map((k) => (
                            <TextField key={k} size="small" type="number" label={`${k[0].toUpperCase()} (ft)`} disabled={!editable} value={it[k] ?? ''} onChange={(e) => setItem(i, { [k]: numIn(e.target.value) })} inputProps={{ min: 0, step: 0.25 }} InputLabelProps={{ shrink: true }} sx={small} />
                          ))}
                          <TextField size="small" type="number" label={auto ? 'Qty (auto)' : 'Qty'} disabled={!editable} value={it.quantity} onChange={(e) => setItem(i, { quantity: numIn(e.target.value) ?? 0 })} inputProps={{ min: 0, readOnly: auto }} InputLabelProps={{ shrink: true }} sx={{ ...small, '& .MuiInputBase-root': { bgcolor: auto ? P.offWhite : P.surface } }} title={auto ? 'Worked out from the sizes' : undefined} />
                          <TextField select size="small" label="Unit" disabled={!editable} value={UNITS.some((u) => u.id === it.unit.toLowerCase()) ? it.unit.toLowerCase() : 'nos'} onChange={(e) => setItem(i, { unit: e.target.value })} InputLabelProps={{ shrink: true }} sx={small}>
                            {UNITS.map((u) => <MenuItem key={u.id} value={u.id}>{u.label}</MenuItem>)}
                          </TextField>
                          <TextField size="small" type="number" label="Rate (₹)" disabled={!editable} value={it.rate || ''} placeholder="0" onChange={(e) => setItem(i, { rate: numIn(e.target.value) ?? 0 })}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(it.room || 'Other', i); } }} inputProps={{ min: 0, 'data-testid': `rate-${i}` }} InputLabelProps={{ shrink: true }} sx={small} />
                        </Box>
                        <Box sx={{ mt: 0.6 }}>
                          {open[i] ? (
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 0.6 }}>
                              <TextField size="small" disabled={!editable} label="Material" value={it.material} onChange={(e) => setItem(i, { material: e.target.value })} sx={{ ...small, flex: 1 }} />
                              <TextField size="small" disabled={!editable} label="Finish" value={it.finish} onChange={(e) => setItem(i, { finish: e.target.value })} sx={{ ...small, flex: 1 }} />
                              <TextField size="small" disabled={!editable} label="Hardware" value={it.hardware} onChange={(e) => setItem(i, { hardware: e.target.value })} sx={{ ...small, flex: 1 }} />
                            </Stack>
                          ) : (
                            <Link component="button" type="button" underline="hover" onClick={() => setOpen((o) => ({ ...o, [i]: true }))} sx={{ fontSize: 11.5, color: P.grey }}>
                              {it.material || it.finish ? [it.material, it.finish].filter(Boolean).join(' · ') : '+ Material and finish (optional)'}
                            </Link>
                          )}
                        </Box>
                      </Box>
                    );
                  })}
                </Stack>
                {editable && <Box sx={{ px: 1.2, py: 0.8, borderTop: `1px solid ${P.line}` }}><Button size="small" startIcon={<AddIcon />} onClick={() => addItem(g.room)} sx={{ color: P.charcoal }} data-testid={`add-item-${g.room}`}>Add item</Button></Box>}
              </Box>
            );
          })}
        </Stack>
      </Card>

      <Menu anchorEl={addAnchor} open={!!addAnchor} onClose={() => setAddAnchor(null)}>
        {ROOMS.filter((r) => !groups.some((g) => g.room === r)).map((r) => <MenuItem key={r} onClick={() => addRoom(r)}>{r}</MenuItem>)}
        <Divider />
        <Box sx={{ px: 1.5, py: 1, display: 'flex', gap: 1 }} onKeyDown={(e) => e.stopPropagation()}>
          <TextField size="small" placeholder="Other room name" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addRoom(custom)} />
          <Button size="small" onClick={() => addRoom(custom)} disabled={!custom.trim()}>Add</Button>
        </Box>
      </Menu>
      <Menu anchorEl={rowMenu?.el} open={!!rowMenu} onClose={() => setRowMenu(null)}>
        {rowMenu && [
          <MenuItem key="dup" onClick={() => { const it = items[rowMenu.index]; const next = [...items]; next.splice(rowMenu.index + 1, 0, { ...it }); setItems(next); setRowMenu(null); }}><ListItemIcon><CopyIcon fontSize="small" /></ListItemIcon>Duplicate</MenuItem>,
          <MenuItem key="up" onClick={() => { move(rowMenu.index, -1); setRowMenu(null); }}><ListItemIcon><UpIcon fontSize="small" /></ListItemIcon>Move up</MenuItem>,
          <MenuItem key="down" onClick={() => { move(rowMenu.index, 1); setRowMenu(null); }}><ListItemIcon><DownIcon fontSize="small" /></ListItemIcon>Move down</MenuItem>,
          <MenuItem key="preset" onClick={() => { void savePreset(items[rowMenu.index]); setRowMenu(null); }}><ListItemIcon><BookmarkIcon fontSize="small" /></ListItemIcon>Save as reusable item</MenuItem>,
          <Divider key="d" />,
          <MenuItem key="del" onClick={() => { setItems(items.filter((_, j) => j !== rowMenu.index)); setRowMenu(null); }} sx={{ color: P.red }}><ListItemIcon><DeleteIcon fontSize="small" sx={{ color: P.red }} /></ListItemIcon>Delete item</MenuItem>,
        ]}
      </Menu>
      <Dialog open={!!delRoom} onClose={() => setDelRoom(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Remove {delRoom}?</DialogTitle>
        <DialogContent><Typography variant="body2">All items in {delRoom} come off this quotation.</Typography></DialogContent>
        <DialogActions><Button color="inherit" onClick={() => setDelRoom(null)}>Cancel</Button><Button color="error" variant="contained" onClick={() => { setItems(items.filter((it) => (it.room || 'Other') !== delRoom)); setDelRoom(null); }}>Remove room</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}

/* ---------------------------- Step 4 ---------------------------- */

function PricingStep({ d, set, editable }: { d: CodeQuotation; set: (p: Partial<CodeQuotation>) => void; editable: boolean }) {
  const t = liveTotals(d);
  const [pct, setPct] = useState(false);
  const [compare, setCompare] = useState(false);
  const discPct = t.subtotal ? Math.round(((+d.discount || 0) / t.subtotal) * 1000) / 10 : 0;
  const msSum = d.milestones.reduce((s, m) => s + (Number(m.percent) || 0), 0);
  const m = d.materials ?? {};
  const setM = (patch: Partial<typeof m>) => set({ materials: { ...m, ...patch } });
  const pk = d.packages ?? [];
  const setPk = (i: number, patch: Partial<QuotePackage>) => set({ packages: pk.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const line = (label: string, value: string, opts: { bold?: boolean; color?: string; top?: boolean } = {}) => (
    <Stack direction="row" sx={{ py: 0.7, borderTop: opts.top ? `1px solid ${P.line}` : 'none' }}>
      <Typography sx={{ flex: 1, fontSize: opts.bold ? 15 : 13.5, fontWeight: opts.bold ? 800 : 500, color: opts.color ?? P.charcoal }}>{label}</Typography>
      <Typography sx={{ fontSize: opts.bold ? 18 : 13.5, fontWeight: opts.bold ? 800 : 600, color: opts.color ?? P.charcoal }}>{value}</Typography>
    </Stack>
  );
  const acc = { border: `1px solid ${P.line}`, borderRadius: '14px !important', boxShadow: 'none', '&:before': { display: 'none' }, overflow: 'hidden' } as const;
  return (
    <Stack spacing={2}>
      <Card title="Pricing" sub="Every figure is worked out from the items. Nothing changes the rates you typed.">
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <Stack spacing={1.6}>
              <TextField label={pct ? 'Discount (%)' : 'Discount (₹)'} type="number" disabled={!editable} value={pct ? discPct || '' : d.discount || ''} placeholder="0"
                onChange={(e) => { const v = Math.max(0, Number(e.target.value) || 0); set({ discount: pct ? Math.round((t.subtotal * Math.min(v, 100)) / 100) : v }); }}
                InputProps={{ endAdornment: <InputAdornment position="end"><ToggleButtonGroup size="small" exclusive value={pct ? 'p' : 'r'} onChange={(_, v) => v && setPct(v === 'p')}><ToggleButton value="r" sx={{ py: 0.2, px: 1 }}>₹</ToggleButton><ToggleButton value="p" sx={{ py: 0.2, px: 1 }}>%</ToggleButton></ToggleButtonGroup></InputAdornment> }} data-testid="discount" />
              <TextField select label="GST" disabled={!editable} value={[0, 5, 12, 18, 28].includes(+d.taxPercent) ? +d.taxPercent : 18} onChange={(e) => set({ taxPercent: Number(e.target.value) })}>
                {[0, 5, 12, 18, 28].map((g) => <MenuItem key={g} value={g}>{g}%</MenuItem>)}
              </TextField>
              <Box>
                <Typography sx={{ fontSize: 12.5, color: P.grey, mb: 0.6 }}>Rates are</Typography>
                <ToggleButtonGroup fullWidth size="small" exclusive disabled={!editable} value={d.gstMode} onChange={(_, v) => v && set({ gstMode: v })}>
                  <ToggleButton value="exclusive" sx={{ textTransform: 'none' }}>Plus GST</ToggleButton>
                  <ToggleButton value="inclusive" sx={{ textTransform: 'none' }}>GST included</ToggleButton>
                </ToggleButtonGroup>
              </Box>
            </Stack>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Box sx={{ bgcolor: P.beigePale, borderRadius: '12px', p: 2 }} data-testid="calc">
              {line('Items', inr(t.itemsTotal))}
              {t.charges > 0 && line('Labour, installation, transport', inr(t.charges))}
              {line('Subtotal', inr(t.subtotal), { top: true })}
              {+d.discount > 0 && line(`Discount${discPct ? ` (${discPct}%)` : ''}`, `− ${inr(d.discount)}`, { color: P.green })}
              {line('Taxable amount', inr(t.taxable))}
              {line(d.gstMode === 'inclusive' ? `GST ${d.taxPercent}% (included)` : `GST ${d.taxPercent}%`, inr(t.tax))}
              {line('Grand total', inr(t.grandTotal), { bold: true, top: true })}
            </Box>
          </Grid>
        </Grid>
      </Card>

      <Accordion disableGutters sx={acc}>
        <AccordionSummary expandIcon={<ExpandIcon />}><Box><Typography sx={{ fontWeight: 700 }}>More settings</Typography><Typography sx={{ fontSize: 12.5, color: P.grey }}>Labour, installation, transport, validity, payment schedule, inclusions and exclusions</Typography></Box></AccordionSummary>
        <AccordionDetails>
          <Grid container spacing={1.6}>
            {(['labour', 'installation', 'transport'] as const).map((k) => (
              <Grid item xs={12} sm={4} key={k}><TextField fullWidth type="number" label={`${k[0].toUpperCase()}${k.slice(1)} (₹)`} disabled={!editable} value={d[k] || ''} placeholder="0" onChange={(e) => set({ [k]: Math.max(0, Number(e.target.value) || 0) })} /></Grid>
            ))}
            <Grid item xs={12} sm={6}><TextField fullWidth type="date" label="Valid until" InputLabelProps={{ shrink: true }} disabled={!editable} value={d.validUntil ? isoDay(new Date(d.validUntil)) : ''} onChange={(e) => set({ validUntil: e.target.value ? new Date(`${e.target.value}T18:00:00+05:30`).toISOString() : null })} /></Grid>
            <Grid item xs={12} sm={6}><TextField fullWidth label="Delivery timeline" disabled={!editable} value={d.deliveryTimeline} onChange={(e) => set({ deliveryTimeline: e.target.value })} /></Grid>
            <Grid item xs={12}>
              <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
                <Typography sx={{ fontSize: 13, fontWeight: 700, flex: 1 }}>Payment schedule</Typography>
                <Typography sx={{ fontSize: 12.5, color: msSum === 100 ? P.green : P.red, fontWeight: 600 }}>{msSum}% of 100%</Typography>
              </Stack>
              <Stack spacing={1}>
                {d.milestones.map((ms, i) => (
                  <Stack key={i} direction="row" spacing={1} alignItems="center">
                    <TextField size="small" fullWidth disabled={!editable} value={ms.label} onChange={(e) => set({ milestones: d.milestones.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                    <TextField size="small" type="number" disabled={!editable} value={ms.percent} onChange={(e) => set({ milestones: d.milestones.map((x, j) => (j === i ? { ...x, percent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) } : x)) })} sx={{ width: 100 }} InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }} />
                    <Typography sx={{ width: 96, textAlign: 'right', fontSize: 13, fontWeight: 600 }}>{inr((t.grandTotal * (Number(ms.percent) || 0)) / 100)}</Typography>
                    {editable && <IconButton size="small" onClick={() => set({ milestones: d.milestones.filter((_, j) => j !== i) })}><DeleteIcon fontSize="small" /></IconButton>}
                  </Stack>
                ))}
                {editable && d.milestones.length < 12 && <Box><Button size="small" startIcon={<AddIcon />} onClick={() => set({ milestones: [...d.milestones, { label: 'Next payment', percent: 0 }] })} sx={{ color: P.charcoal }}>Add payment stage</Button></Box>}
              </Stack>
            </Grid>
            <Grid item xs={12} sm={6}><TextField fullWidth multiline minRows={3} label="Inclusions (one per line)" disabled={!editable} value={d.inclusions} onChange={(e) => set({ inclusions: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6}><TextField fullWidth multiline minRows={3} label="Exclusions (one per line)" disabled={!editable} value={d.exclusions} onChange={(e) => set({ exclusions: e.target.value })} /></Grid>
          </Grid>
        </AccordionDetails>
      </Accordion>

      <Accordion disableGutters sx={acc} defaultExpanded={!!m.include}>
        <AccordionSummary expandIcon={<ExpandIcon />}><Box><Typography sx={{ fontWeight: 700 }}>Material details <Box component="span" sx={{ fontWeight: 500, color: P.grey, fontSize: 12.5 }}>(optional)</Box></Typography><Typography sx={{ fontSize: 12.5, color: P.grey }}>Plywood, laminate, hardware and finish, shown on the quotation only if you switch it on</Typography></Box></AccordionSummary>
        <AccordionDetails>
          <Stack direction="row" alignItems="center" sx={{ mb: 1.5 }}><Switch checked={!!m.include} disabled={!editable} onChange={(e) => setM({ include: e.target.checked })} /><Typography sx={{ fontSize: 13.5 }}>Show material details on the quotation</Typography></Stack>
          <Grid container spacing={1.4} sx={{ opacity: m.include ? 1 : 0.5 }}>
            {([['plywood', 'Plywood grade', 'BWP 710'], ['laminateBrand', 'Laminate brand', 'Merino, Greenlam…'], ['laminateThickness', 'Laminate thickness', '1 mm'], ['hardwareBrand', 'Hardware brand', 'Hettich, Hafele…'], ['finish', 'Finish type', 'Matte, gloss, acrylic…'], ['accessories', 'Accessories', 'Tandem baskets, cutlery tray…'], ['labourNote', 'Labour', 'Included'], ['installationNote', 'Installation', 'Included']] as const).map(([k, label, ph]) => (
              <Grid item xs={12} sm={6} key={k}><TextField fullWidth size="small" label={label} placeholder={ph} disabled={!editable || !m.include} value={m[k] ?? ''} onChange={(e) => setM({ [k]: e.target.value })} /></Grid>
            ))}
          </Grid>
        </AccordionDetails>
      </Accordion>

      <Accordion disableGutters sx={acc} defaultExpanded={pk.length > 0}>
        <AccordionSummary expandIcon={<ExpandIcon />}><Box><Typography sx={{ fontWeight: 700 }}>Basic, Premium and Luxury options <Box component="span" sx={{ fontWeight: 500, color: P.grey, fontSize: 12.5 }}>(optional)</Box></Typography><Typography sx={{ fontSize: 12.5, color: P.grey }}>Offer the customer up to three packages to compare</Typography></Box></AccordionSummary>
        <AccordionDetails>
          <Stack direction="row" alignItems="center" sx={{ mb: 1.5 }}>
            <Switch checked={pk.length > 0} disabled={!editable} onChange={(e) => set({ packages: e.target.checked ? PACKAGE_NAMES.map((name, i) => ({ name, materials: '', work: '', services: '', price: Math.round(t.grandTotal * [1, 1.25, 1.6][i]) })) : [] })} data-testid="packages-toggle" />
            <Typography sx={{ fontSize: 13.5, flex: 1 }}>Offer package options</Typography>
            {pk.length > 0 && <ToggleButtonGroup size="small" exclusive value={compare ? 'c' : 'e'} onChange={(_, v) => v && setCompare(v === 'c')}><ToggleButton value="e" sx={{ textTransform: 'none' }}>Edit</ToggleButton><ToggleButton value="c" sx={{ textTransform: 'none' }}>Compare</ToggleButton></ToggleButtonGroup>}
          </Stack>
          {pk.length > 0 && !compare && (
            <Grid container spacing={1.4}>
              {pk.map((p, i) => (
                <Grid item xs={12} md={4} key={i}>
                  <Box sx={{ border: `1px solid ${i === 1 ? P.beige : P.line}`, borderRadius: '12px', p: 1.5 }}>
                    <Stack spacing={1}>
                      <TextField size="small" label="Name" disabled={!editable} value={p.name} onChange={(e) => setPk(i, { name: e.target.value })} />
                      <TextField size="small" type="number" label="Price (₹)" disabled={!editable} value={p.price || ''} onChange={(e) => setPk(i, { price: Math.max(0, Number(e.target.value) || 0) })} />
                      <TextField size="small" multiline minRows={2} label="Materials" disabled={!editable} value={p.materials} onChange={(e) => setPk(i, { materials: e.target.value })} />
                      <TextField size="small" multiline minRows={2} label="Work included" disabled={!editable} value={p.work} onChange={(e) => setPk(i, { work: e.target.value })} />
                      <TextField size="small" multiline minRows={2} label="Services" disabled={!editable} value={p.services} onChange={(e) => setPk(i, { services: e.target.value })} />
                    </Stack>
                  </Box>
                </Grid>
              ))}
            </Grid>
          )}
          {pk.length > 0 && compare && (
            <Box sx={{ overflowX: 'auto' }}>
              <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { border: `1px solid ${P.line}`, p: 1, fontSize: 13, verticalAlign: 'top' }, '& th': { bgcolor: P.beigePale, textAlign: 'left' } }}>
                <thead><tr><th />{pk.map((p) => <th key={p.name}>{p.name}</th>)}</tr></thead>
                <tbody>
                  {(['materials', 'work', 'services'] as const).map((k) => <tr key={k}><td style={{ color: P.grey }}>{k === 'work' ? 'Work included' : k[0].toUpperCase() + k.slice(1)}</td>{pk.map((p) => <td key={p.name} style={{ whiteSpace: 'pre-wrap' }}>{p[k] || '—'}</td>)}</tr>)}
                  <tr><td style={{ color: P.grey }}>Price</td>{pk.map((p) => <td key={p.name} style={{ fontWeight: 800 }}>{inr(p.price)}</td>)}</tr>
                </tbody>
              </Box>
            </Box>
          )}
        </AccordionDetails>
      </Accordion>
    </Stack>
  );
}

/* ---------------------------- Step 5 ---------------------------- */

function PreviewStep({ d, busy, onOpen }: { d: CodeQuotation; busy: boolean; onOpen: (id: string) => void }) {
  const unpriced = d.items.filter((i) => (i.name || i.description) && !(Number(i.rate) > 0)).length;
  return (
    <Grid container spacing={2.5}>
      <Grid item xs={12} lg={8.4}>
        {unpriced > 0 && d.status === 'Draft' && <Alert severity="warning" sx={{ mb: 2 }}>{unpriced} item{unpriced === 1 ? ' has' : 's have'} no rate yet. Go back to Rooms and items to add {unpriced === 1 ? 'it' : 'them'}.</Alert>}
        <QuotePreview q={d} />
      </Grid>
      <Grid item xs={12} lg={3.6}>
        <Stack spacing={2} sx={{ position: { lg: 'sticky' }, top: 76 }}>
          <Card title="Summary">
            <Stack spacing={0.8} sx={{ fontSize: 13 }}>
              {[['Customer', d.customerName], ['Mobile', d.customerPhone], ['Project', d.projectName || projectTypeLabel(d.projectType)], ['Items', String(d.items.filter((x) => (x.name || x.description).trim() || x.rate).length)], ['Valid until', fmtDate(d.validUntil)], ['Sent', d.sharedAt ? fmtDateTime(d.sharedAt) : 'Not yet'], ...(d.nextFollowUpAt ? [['Next follow-up', fmtDate(d.nextFollowUpAt)]] : [])].map(([k, v]) => (
                <Stack direction="row" key={k}><Box sx={{ flex: 1, color: P.grey }}>{k}</Box><Box sx={{ fontWeight: 600, textAlign: 'right' }}>{v || '—'}</Box></Stack>
              ))}
            </Stack>
          </Card>
          {d.versions && d.versions.length > 0 && (
            <Card title="Version history">
              <Stack spacing={0.6}>
                {d.versions.map((v) => (
                  <Stack key={v.id} direction="row" spacing={1} alignItems="center" sx={{ p: 0.8, borderRadius: '8px', bgcolor: v.id === d.id ? P.beigePale : 'transparent' }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 13, width: 28 }}>v{v.version}</Typography>
                    <StatusChip label={v.status} />
                    <Box sx={{ flex: 1, fontSize: 12, color: P.grey }}>{fmtDate(v.createdAt)}</Box>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>{inr(v.grandTotal)}</Typography>
                    {v.id !== d.id && <Button size="small" disabled={busy} onClick={() => onOpen(v.id)} sx={{ minWidth: 0 }}>Open</Button>}
                  </Stack>
                ))}
              </Stack>
            </Card>
          )}
        </Stack>
      </Grid>
    </Grid>
  );
}

/** Sharing is done by the person: this marks it as sent and opens WhatsApp or the share sheet only when they press. */
function ShareDialog({ open, d, total, busy, onClose, onDownload, onMarkSent, pdfBlob, fileName }: { open: boolean; d: CodeQuotation; total: number; busy: boolean; onClose: () => void; onDownload: () => void; onMarkSent: () => Promise<boolean>; pdfBlob: () => Blob; fileName: string }) {
  const rules = useAppSelector((s) => s.pricing.rules);
  const notify = useNotify();
  const sent = d.status !== 'Draft';
  const unpriced = !d.items.some((i) => Number(i.rate) > 0);
  const text = `Hello ${d.customerName || ''}, thank you for choosing ${rules.company.name}. Please find quotation ${d.number} for ${d.projectName || projectTypeLabel(d.projectType)}: ${inr(total)}${d.validUntil ? `, valid until ${fmtDate(d.validUntil)}` : ''}. I am sending the PDF with this message.`;
  const file = () => new File([pdfBlob()], `${fileName}.pdf`, { type: 'application/pdf' });
  const canShareFile = typeof navigator !== 'undefined' && !!navigator.canShare && (() => { try { return navigator.canShare({ files: [file()] }); } catch { return false; } })();
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Share with {d.customerName || 'the customer'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2" sx={{ color: P.grey }}>Nothing is sent from the app on its own. You send the quotation yourself from WhatsApp, email or your phone's share menu.</Typography>
          <Stack spacing={1.2}>
            <ShareRow n={1} done={sent} title={sent ? `Marked as sent${d.sharedAt ? ` on ${fmtDate(d.sharedAt)}` : ''}` : 'Mark as sent'} text={sent ? 'Changes now need a revision.' : 'Locks this version and adds a follow-up for two days from now.'}
              action={!sent ? <Button variant="contained" size="small" disabled={busy || unpriced} onClick={() => void onMarkSent()} sx={{ bgcolor: P.charcoal }} data-testid="mark-sent">Mark as sent</Button> : undefined} />
            {unpriced && !sent && <Alert severity="warning" sx={{ py: 0.2 }}>Add rates to the items before sharing.</Alert>}
            <ShareRow n={2} title="Download the PDF" text="Then attach it in WhatsApp or email." action={<Button size="small" variant="outlined" color="inherit" startIcon={<DownloadIcon />} onClick={onDownload}>Download</Button>} />
            <ShareRow n={3} title="Send it to the customer" text={d.customerPhone ? `WhatsApp opens with a message to ${d.customerPhone} ready. You press send there.` : 'Add a mobile number to open WhatsApp.'}
              action={
                <Stack direction="row" spacing={1}>
                  {canShareFile && <Button size="small" variant="outlined" color="inherit" startIcon={<ShareIcon />} onClick={async () => { try { await navigator.share({ files: [file()], title: d.number, text }); } catch { /* closed */ } }}>Share PDF</Button>}
                  <Button size="small" variant="outlined" startIcon={<WhatsAppIcon />} disabled={!d.customerPhone} component="a" href={d.customerPhone ? whatsappLink(d.customerPhone, text) : undefined} target="_blank" rel="noopener noreferrer" sx={{ color: '#1f7a47', borderColor: '#9fd5b5' }}>WhatsApp</Button>
                </Stack>
              } />
          </Stack>
          <Box sx={{ p: 1.4, bgcolor: P.offWhite, borderRadius: '10px', fontSize: 12.5, color: P.grey }}>
            <b style={{ color: P.charcoal }}>Message</b><br />{text}
            <Box><Link component="button" type="button" onClick={() => { void navigator.clipboard?.writeText(text); notify('Message copied', 'success'); }} sx={{ fontSize: 12 }}>Copy message</Link></Box>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose} color="inherit">Done</Button></DialogActions>
    </Dialog>
  );
}

function ShareRow({ n, title, text, action, done }: { n: number; title: string; text: string; action?: ReactNode; done?: boolean }) {
  return (
    <Stack direction="row" spacing={1.4} alignItems="center" sx={{ p: 1.3, border: `1px solid ${P.line}`, borderRadius: '12px' }}>
      <Box sx={{ width: 26, height: 26, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: done ? P.green : P.beigeSoft, color: done ? '#fff' : P.charcoal, fontSize: 12.5, fontWeight: 700, flexShrink: 0 }}>{done ? <CheckIcon sx={{ fontSize: 16 }} /> : n}</Box>
      <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontWeight: 650, fontSize: 13.5 }}>{title}</Typography><Typography sx={{ fontSize: 12, color: P.grey }}>{text}</Typography></Box>
      {action}
    </Stack>
  );
}
