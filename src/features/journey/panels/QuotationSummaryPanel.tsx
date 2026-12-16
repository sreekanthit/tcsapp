/**
 * Stage 6 inside a lead: the quotations made from this lead's design codes.
 * Building and pricing happen in the separate Quotation Module.
 */
import { useState } from 'react';
import { Box, Button, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import ArrowIcon from '@mui/icons-material/ArrowForwardRounded';
import BackIcon from '@mui/icons-material/ChevronLeftRounded';
import { useNavigate } from 'react-router-dom';
import { journeyApi } from '../api';
import type { JLeadFull } from '../types';
import { Empty, Panel, StatusChip, fmtDate, goldSoft, inr } from '../ui';
import { useNotify } from '../../../components/common/Notifier';
import { brand } from '../../../theme';

export function QuotationSummaryPanel({ lead, onGoTo }: { lead: JLeadFull; onChange: () => void; onGoTo: (s: 'design_code' | 'follow_up') => void }) {
  const navigate = useNavigate();
  const notify = useNotify();
  const codes = lead.designs.flatMap((d) => d.codes.filter((c) => c.status === 'Generated'));
  const [code, setCode] = useState(codes[0]?.code ?? '');
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    try {
      const q = await journeyApi.createQuotation(code);
      navigate(`/journey-quotations?id=${q.id}`);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack spacing={1.6}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography sx={{ fontSize: 18, fontWeight: 700, flex: 1 }}>Quotations</Typography>
        <Typography sx={{ fontSize: 12.5, color: brand.muted }}>From a design code, or typed in directly</Typography>
      </Stack>

      <Panel pad={1.8}>
        {codes.length ? (
          <Stack direction="row" spacing={1.2} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography sx={{ fontSize: 13, fontWeight: 600 }}>New quotation from code</Typography>
            <TextField select size="small" value={code} onChange={(e) => setCode(e.target.value)} sx={{ minWidth: 200 }}>
              {codes.map((c) => <MenuItem key={c.id} value={c.code}>{c.code} (version {c.designVersion})</MenuItem>)}
            </TextField>
            <Button variant="contained" color="secondary" disabled={busy || !code} onClick={create}>Create Quotation</Button>
            <Button variant="outlined" onClick={() => navigate(`/journey-quotations?new=1&lead=${lead.id}`)}>New quotation without a code</Button>
          </Stack>
        ) : (
          <Box sx={{ p: 1.5, borderRadius: '10px', bgcolor: goldSoft, fontSize: 13 }}>
            No design code yet. You can generate one, or type a quotation in directly.{' '}
            <Button size="small" onClick={() => onGoTo('design_code')}>Go to Generate Code</Button>
            <Button size="small" variant="contained" color="secondary" onClick={() => navigate(`/journey-quotations?new=1&lead=${lead.id}`)} sx={{ ml: 1 }}>New quotation</Button>
          </Box>
        )}
      </Panel>

      <Panel title="Quotations for this lead" pad={1.8}>
        {lead.quotations.length ? (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Number</TableCell>
                <TableCell>Code</TableCell>
                <TableCell>Version</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Grand total</TableCell>
                <TableCell>Updated</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {lead.quotations.map((q) => (
                <TableRow key={q.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{q.number}</TableCell>
                  <TableCell sx={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }}>{q.code ?? q.designCode?.code ?? '—'}</TableCell>
                  <TableCell>v{q.version}</TableCell>
                  <TableCell><StatusChip label={q.status} /></TableCell>
                  <TableCell align="right">{inr(q.grandTotal)}</TableCell>
                  <TableCell>{fmtDate(q.updatedAt)}</TableCell>
                  <TableCell align="right"><Button size="small" onClick={() => navigate(`/journey-quotations?id=${q.id}`)}>Open</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty icon={<QuoteIcon />} title="No quotations yet" text="Quotations made from this lead's design codes show here with their versions." />
        )}
      </Panel>

      <Stack direction="row">
        <Button color="inherit" startIcon={<BackIcon />} onClick={() => onGoTo('design_code')}>Back</Button>
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" endIcon={<ArrowIcon />} onClick={() => onGoTo('follow_up')}>Follow Up</Button>
      </Stack>
    </Stack>
  );
}
