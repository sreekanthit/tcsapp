/**
 * Quotations. One screen with four parts, chosen by the address:
 *  - no parameters: the quotations home (dashboard, list, follow-ups, templates)
 *  - ?new=1 (&template=, &lead=): the five step builder for a new quotation
 *  - ?id= (&step=): the builder for that quotation
 *  - ?id=&view=table: the detailed table editor kept from earlier versions
 *  - ?code=: starts a quotation from a design code and opens it
 *  - ?quick=1: the quick quotation dialog over the home
 * Everything uses the same CodeQuotation records, numbers and versions.
 */
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { journeyApi } from '../../features/journey/api';
import { JourneyHeader, useLoad } from '../../features/journey/ui';
import { NeedsServer } from './LeadManagementPage';
import { getMode } from '../../services/api';
import { useNotify } from '../../components/common/Notifier';
import { QuoteWizard } from '../../features/quotes/Wizard';
import { ClassicQuoteEditor } from '../../features/quotes/ClassicQuoteEditor';
import { QuotesHome, type HomeTab } from '../../features/quotes/QuotesHome';
import { QuickQuote } from '../../features/quotes/QuickQuote';
import { PALETTE as P } from '../../features/quotes/model';

export default function QuotationBuilderPage() {
  if (getMode() !== 'server')
    return (
      <Box>
        <JourneyHeader title="Quotations" subtitle="Quotations need the shared server" current="quotation" />
        <NeedsServer />
      </Box>
    );
  return <Quotes />;
}

const TABS: HomeTab[] = ['dashboard', 'list', 'followups', 'library'];

function Quotes() {
  const [params, setParams] = useSearchParams();
  const id = params.get('id');
  const code = params.get('code');
  const isNew = params.get('new') === '1';
  const stepRaw = params.get('step');
  const step = stepRaw !== null && /^\d$/.test(stepRaw) ? Math.min(4, Number(stepRaw)) : undefined;
  const tabRaw = params.get('tab') as HomeTab | null;
  const tab: HomeTab = tabRaw && TABS.includes(tabRaw) ? tabRaw : 'dashboard';
  const [codeOpen, setCodeOpen] = useState(false);

  const home = (t: HomeTab = tab) => setParams(t === 'dashboard' ? {} : { tab: t });
  const open = (qid: string, s?: number) => setParams(s === undefined ? { id: qid } : { id: qid, step: String(s) }, { replace: !!id || isNew });

  const page = (() => {
    if (code) return <FromCode code={code} onDone={(qid) => setParams({ id: qid }, { replace: true })} onCancel={() => home()} />;
    if (id && params.get('view') === 'table')
      return <ClassicQuoteEditor key={id} id={id} onBack={() => setParams({ id })} onOpen={(nid) => setParams({ id: nid, view: 'table' })} onChanged={() => undefined} />;
    if (id || isNew)
      return <QuoteWizard id={id} templateId={params.get('template')} leadId={params.get('lead')} fromAgent={params.get('from') === 'agent'} step={step} onExit={() => home()} onOpen={open} onTable={(qid) => setParams({ id: qid, view: 'table' })} />;
    return (
      <QuotesHome
        tab={tab}
        onTab={home}
        onNew={() => setParams({ new: '1' })}
        onQuick={() => setParams(tab === 'dashboard' ? { quick: '1' } : { tab, quick: '1' })}
        onOpen={open}
        onUseTemplate={(t) => setParams({ new: '1', template: t })}
      />
    );
  })();

  return (
    <Box sx={{ bgcolor: P.offWhite, mx: { xs: -2, md: -3 }, mt: { xs: -2, md: -3 }, px: { xs: 2, md: 3 }, pt: { xs: 2, md: 3 }, pb: 4, minHeight: '100%', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {page}
      {!id && !isNew && !code && (
        <Stack direction="row" justifyContent="center" sx={{ mt: 3 }}>
          <Button size="small" onClick={() => setCodeOpen(true)} sx={{ color: P.grey }}>Start from a design code instead</Button>
        </Stack>
      )}
      <QuickQuote open={params.get('quick') === '1'} onClose={() => home()} onCreated={(qid) => setParams({ id: qid, step: '4' })} />
      <CodeDialog open={codeOpen} onClose={() => setCodeOpen(false)} onPick={(c) => { setCodeOpen(false); setParams({ code: c }); }} />
    </Box>
  );
}

/** Starts the quotation for a design code once, then opens it. */
function FromCode({ code, onDone, onCancel }: { code: string; onDone: (id: string) => void; onCancel: () => void }) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    journeyApi.createQuotation(code).then(
      (q) => {
        notify(`Quotation ${q.number} started from ${code}`, 'success');
        onDone(q.id);
      },
      (e) => setError((e as Error).message),
    );
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error)
    return (
      <Stack spacing={1.5} sx={{ maxWidth: 520 }}>
        <Alert severity="error">{error}</Alert>
        <Button onClick={onCancel} sx={{ alignSelf: 'flex-start' }}>Back to quotations</Button>
      </Stack>
    );
  return <Typography sx={{ color: P.grey, py: 6, textAlign: 'center' }}>Starting the quotation for {code}…</Typography>;
}

function CodeDialog({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (code: string) => void }) {
  const [q, setQ] = useState('');
  const codes = useLoad(() => (open ? journeyApi.codes({ q: q.trim() || undefined }) : Promise.resolve([])), [q, open]);
  const rows = (codes.data ?? []).slice(0, 8);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Start from a design code</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 13, color: P.grey, mb: 1.5 }}>The rooms and items of the approved design are copied in. You add the rates.</Typography>
        <TextField size="small" fullWidth autoFocus placeholder="CUB-2026-000123 or customer name" value={q} onChange={(e) => setQ(e.target.value.toUpperCase())} sx={{ mb: 1 }} />
        <Stack spacing={0.5}>
          {rows.map((c) => (
            <Stack key={c.id} direction="row" spacing={1} alignItems="center" sx={{ p: 1, borderRadius: '10px', border: `1px solid ${P.line}` }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontFamily: 'ui-monospace, Menlo, monospace', fontWeight: 700, fontSize: 13 }}>{c.code}</Typography>
                <Typography noWrap sx={{ fontSize: 12, color: P.grey }}>{c.design.lead.name} · {c.status}{c._count.quotations ? ` · ${c._count.quotations} quotation(s) already` : ''}</Typography>
              </Box>
              <Button size="small" variant="contained" disabled={c.status !== 'Generated'} onClick={() => onPick(c.code)} sx={{ bgcolor: P.charcoal }}>Use</Button>
            </Stack>
          ))}
          {codes.data && !rows.length && <Typography sx={{ py: 3, textAlign: 'center', color: P.grey, fontSize: 13 }}>No design code found</Typography>}
        </Stack>
      </DialogContent>
      <DialogActions><Button color="inherit" onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}
