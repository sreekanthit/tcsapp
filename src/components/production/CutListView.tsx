/**
 * Cutting list, sheet plan and bought items for any design, plus their PDF and CSV.
 * Used by the kitchen designer and by Draw a unit.
 */
import { useMemo, useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogContent, DialogTitle, IconButton, Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/CloseRounded';
import PdfIcon from '@mui/icons-material/PictureAsPdfOutlined';
import CsvIcon from '@mui/icons-material/TableChartOutlined';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { numberParts, planSheets, SHEET, sheetSummary, sheetSvg, type CutPart, type SheetPlan } from '../../features/production/cutlist';
import { BRAND } from '../../features/brand';
import { saveFile } from '../../utils/download';
import { useNotify } from '../common/Notifier';

export interface CutListInput {
  title: string;
  client?: string;
  parts: CutPart[];
  bought: { name: string; qty: string }[];
}

export function CutListDialog({ open, onClose, input }: { open: boolean; onClose: () => void; input: CutListInput }) {
  const [tab, setTab] = useState(0);
  const notify = useNotify();
  const plans = useMemo(() => planSheets(input.parts), [input.parts]);
  const summary = sheetSummary(plans);
  const labels = useMemo(() => numberParts(input.parts), [input.parts]);
  const boards = input.parts.reduce((a, p) => a + p.qty, 0);
  const fileBase = (input.title || 'design').replace(/[^\w]+/g, '_');

  const pdf = async () => {
    try {
      const doc = cutListPdf(input, plans);
      await saveFile(`${fileBase}_cutting_list.pdf`, doc.output('blob'));
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  const csv = async () => {
    const rows = [['No', 'Unit', 'Unit name', 'Part', 'Board', 'Thickness mm', 'Length mm', 'Width mm', 'Qty', 'Edge band']];
    for (const p of input.parts) rows.push([labels.get(p) ?? '', p.unit, p.unitName, p.name, p.board, String(p.thickness), String(p.length), String(p.width), String(p.qty), p.edges]);
    const text = rows.map((r) => r.map((c) => (/[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n');
    await saveFile(`${fileBase}_cutting_list.csv`, new Blob([text], { type: 'text/csv' }));
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg" data-testid="cutlist-dialog">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ flex: 1 }}>
          Cutting list and sheets
          <Typography variant="body2" color="text.secondary">{`${boards} boards on ${summary.reduce((a, s) => a + s.sheets, 0)} sheets of 8' x 4' (2440 x 1220 mm)`}</Typography>
        </Box>
        <Button startIcon={<CsvIcon />} color="inherit" onClick={csv}>CSV</Button>
        <Button startIcon={<PdfIcon />} variant="contained" onClick={pdf} data-testid="cutlist-pdf">PDF</Button>
        <IconButton onClick={onClose} aria-label="Close"><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1} sx={{ mb: 2 }}>
          {summary.map((s) => (
            <Chip key={s.board} label={`${s.board}: ${s.sheets} sheet${s.sheets === 1 ? '' : 's'} (${Math.round(s.use * 100)}% used)`} sx={{ fontWeight: 600 }} />
          ))}
        </Stack>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 1.5 }}>
          <Tab label="Boards" />
          <Tab label="Sheets" data-testid="tab-sheets" />
          <Tab label="Bought items" />
        </Tabs>
        {tab === 0 && <BoardsTable parts={input.parts} labels={labels} />}
        {tab === 1 && <SheetsView plans={plans} />}
        {tab === 2 && (
          <Table size="small">
            <TableBody>
              {input.bought.map((b) => (
                <TableRow key={b.name}>
                  <TableCell>{b.name}</TableCell>
                  <TableCell align="right">{b.qty}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
          Carcass 18 mm, back 8 mm, shutters 18 mm. Shutters and drawer fronts are 3 mm smaller than the opening. Edge band on the front edge of carcass parts and on all four edges of shutters. Each sheet is trimmed 10 mm all round, with 4 mm for every saw cut. Check the grain of wood-look laminates before turning a part.
        </Typography>
      </DialogContent>
    </Dialog>
  );
}

function BoardsTable({ parts, labels }: { parts: CutPart[]; labels: Map<CutPart, string> }) {
  const groups = new Map<string, CutPart[]>();
  for (const p of parts) {
    const k = `${p.board} · ${p.thickness} mm`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(p);
  }
  return (
    <Box sx={{ overflowX: 'auto' }}>
      {[...groups].map(([k, list]) => (
        <Box key={k} sx={{ mb: 2.5 }}>
          <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{k}</Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>No</TableCell>
                <TableCell>Unit</TableCell>
                <TableCell>Part</TableCell>
                <TableCell align="right">Length</TableCell>
                <TableCell align="right">Width</TableCell>
                <TableCell align="right">Qty</TableCell>
                <TableCell>Edge band</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.map((p) => (
                <TableRow key={labels.get(p)}>
                  <TableCell>{labels.get(p)}</TableCell>
                  <TableCell>{`${p.unit} · ${p.unitName}`}</TableCell>
                  <TableCell>{p.name}</TableCell>
                  <TableCell align="right">{p.length}</TableCell>
                  <TableCell align="right">{p.width}</TableCell>
                  <TableCell align="right">{p.qty}</TableCell>
                  <TableCell>{edgeText(p.edges)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      ))}
    </Box>
  );
}

export const edgeText = (e: string) => (!e ? 'none' : e === 'L1 L2 W1 W2' ? 'all 4 edges' : e === 'L1' ? 'front edge' : e);

function SheetsView({ plans }: { plans: SheetPlan[] }) {
  return (
    <Stack spacing={3}>
      {plans.map((p) => (
        <Box key={p.board}>
          <Typography sx={{ fontWeight: 700, mb: 1 }}>{`${p.board} · ${p.thickness} mm · ${p.sheets.length} sheet${p.sheets.length === 1 ? '' : 's'}`}</Typography>
          {p.tooBig.length > 0 && <Alert severity="warning" sx={{ mb: 1 }}>{`${p.tooBig.length} part(s) are bigger than one sheet and need joining: ${p.tooBig.map((t) => `${t.unit} ${t.name} ${t.length} x ${t.width}`).join(', ')}`}</Alert>}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5 }}>
            {p.sheets.map((s, i) => (
              <Box key={i} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1, bgcolor: '#fff' }}>
                <Typography variant="caption" sx={{ fontWeight: 700 }}>{`Sheet ${i + 1} · ${Math.round(s.used * 100)}% used`}</Typography>
                <Box sx={{ '& svg': { width: '100%', height: 'auto', display: 'block' } }} dangerouslySetInnerHTML={{ __html: sheetSvg(s.placed) }} />
              </Box>
            ))}
          </Box>
        </Box>
      ))}
    </Stack>
  );
}

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

/** Header strip with the company, the document title and the client, on every page. */
export function pdfHeader(doc: jsPDF, title: string, sub: string) {
  const pw = doc.internal.pageSize.getWidth();
  doc.setFillColor(37, 37, 37);
  doc.rect(0, 0, pw, 16, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(BRAND.name, 10, 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(title, pw - 10, 7.5, { align: 'right' });
  doc.setFontSize(8.5);
  doc.text(sub, pw - 10, 12.5, { align: 'right' });
  doc.setTextColor(30, 30, 30);
}

/** "Page n of N" and the date on every page. Call once, after the last page. */
export function pdfFooters(doc: jsPDF) {
  const n = doc.getNumberOfPages();
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const date = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text(`${BRAND.name} · ${date}`, 10, ph - 6);
    doc.text(`Page ${i} of ${n}`, pw - 10, ph - 6, { align: 'right' });
  }
}

/** Adds the cutting list pages (table, sheet plans, bought items) to a PDF. */
export function addCutListPages(doc: jsPDF, input: CutListInput, plans: SheetPlan[], first: boolean) {
  const sub = [input.title, input.client].filter(Boolean).join(' · ');
  const labels = numberParts(input.parts);
  if (!first) doc.addPage('a4', 'landscape');
  pdfHeader(doc, 'Cutting list', sub);
  const summary = sheetSummary(plans);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Sheets to buy (8\' x 4\', 2440 x 1220 mm)', 10, 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  summary.forEach((s, i) => doc.text(`${s.board} · ${s.thickness} mm: ${s.sheets} sheet${s.sheets === 1 ? '' : 's'} (${Math.round(s.use * 100)}% used)`, 12, 30 + i * 5));
  const big = plans.flatMap((p) => p.tooBig);
  if (big.length) {
    doc.setTextColor(170, 60, 30);
    doc.text(`Bigger than one sheet, cut in pieces and join: ${big.map((t) => `${t.unit} ${t.name} ${t.length} x ${t.width}`).join(', ')}`.slice(0, 220), 12, 30 + summary.length * 5);
    doc.setTextColor(0, 0, 0);
  }
  const y0 = 32 + (summary.length + (big.length ? 1 : 0)) * 5;
  autoTable(doc, {
    startY: y0,
    head: [['No', 'Unit', 'Part', 'Board', 'Th', 'Length', 'Width', 'Qty', 'Edge band']],
    body: input.parts.map((p) => [labels.get(p) ?? '', `${p.unit} ${p.unitName}`, p.name, p.board, String(p.thickness), String(p.length), String(p.width), String(p.qty), edgeText(p.edges)]),
    styles: { fontSize: 8, cellPadding: 1.2 },
    headStyles: { fillColor: [198, 167, 123], textColor: 30 },
    margin: { top: 20, bottom: 12, left: 10, right: 10 },
    didDrawPage: () => pdfHeader(doc, 'Cutting list', sub),
  });
  // Sheet plans: two to a page.
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  let slot = 2;
  for (const p of plans) {
    p.sheets.forEach((s, i) => {
      if (slot === 2) {
        doc.addPage('a4', 'landscape');
        pdfHeader(doc, 'Sheet plans', sub);
        slot = 0;
      }
      const boxW = pw - 20;
      const boxH = (ph - 20 - 14) / 2 - 8;
      const scale = Math.min(boxW / SHEET.length, (boxH - 6) / SHEET.width);
      const ox = 10;
      const oy = 22 + slot * (boxH + 8);
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`${p.board} · ${p.thickness} mm · sheet ${i + 1} of ${p.sheets.length} · ${Math.round(s.used * 100)}% used`, ox, oy);
      doc.setFont('helvetica', 'normal');
      const sy = oy + 3;
      doc.setDrawColor(110);
      doc.setFillColor(233, 230, 224);
      doc.rect(ox, sy, SHEET.length * scale, SHEET.width * scale, 'FD');
      for (const pl of s.placed) {
        const x = ox + (SHEET.trim + pl.x) * scale;
        const y = sy + (SHEET.trim + pl.y) * scale;
        doc.setDrawColor(138, 109, 59);
        doc.setFillColor(243, 227, 194);
        doc.rect(x, y, pl.w * scale, pl.h * scale, 'FD');
        const fs = Math.max(4, Math.min(7.5, pl.h * scale * 0.4, pl.w * scale * 0.12));
        doc.setFontSize(fs);
        doc.setTextColor(60, 50, 35);
        const big = pl.w * scale > 22 && pl.h * scale > 8;
        doc.text(big ? `${pl.label} ${pl.part.unit}` : pl.label, x + (pl.w * scale) / 2, y + (pl.h * scale) / 2 - (big ? fs * 0.18 : -fs * 0.12), { align: 'center' });
        if (big) doc.text(`${pl.w} x ${pl.h}`, x + (pl.w * scale) / 2, y + (pl.h * scale) / 2 + fs * 0.42, { align: 'center' });
        doc.setTextColor(30, 30, 30);
      }
      slot++;
    });
  }
  if (input.bought.length) {
    doc.addPage('a4', 'landscape');
    pdfHeader(doc, 'Bought items', sub);
    autoTable(doc, {
      startY: 24,
      head: [['Item', 'Quantity']],
      body: input.bought.map((b) => [b.name, b.qty]),
      styles: { fontSize: 9.5 },
      headStyles: { fillColor: [198, 167, 123], textColor: 30 },
      margin: { left: 10, right: 10 },
    });
  }
}

export function cutListPdf(input: CutListInput, plans = planSheets(input.parts)): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  addCutListPages(doc, input, plans, true);
  pdfFooters(doc);
  return doc;
}
