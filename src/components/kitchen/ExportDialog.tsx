/**
 * EXPORT: one PDF package for the client and the workshop, in one click:
 * a cover with the 3D view, the front view drawings of every wall, the project check,
 * the cutting list with the sheet plans and the bought items. Every page carries the
 * company name, the project and "Page n of N".
 */
import { useState } from 'react';
import { jsPDF } from 'jspdf';
import { Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, Typography } from '@mui/material';
import PdfIcon from '@mui/icons-material/PictureAsPdfOutlined';
import { useAppSelector } from '../../hooks/store';
import { buildElevationSvg, drawableWalls, svgToPng, type ElevationOptions } from '../../features/kitchen/elevation';
import { HANDLE_INFO } from '../../features/handles';
import { BRAND } from '../../features/brand';
import { viewerApi } from '../../three/controls/viewerApi';
import { planSheets, sheetSummary } from '../../features/production/cutlist';
import { kitchenChecks } from '../../features/kitchen/checks';
import { inchesText } from '../../utils/format';
import { saveFile } from '../../utils/download';
import { useNotify } from '../common/Notifier';
import { addCutListPages, pdfFooters, pdfHeader, type CutListInput } from '../production/CutListView';
import { SHAPE_LABELS, kindLabel } from '../../features/kitchen/models';

type Part = 'cover' | 'drawings' | 'check' | 'cutlist';
const PARTS: { id: Part; label: string; hint: string }[] = [
  { id: 'cover', label: 'Cover with the 3D view', hint: 'Client, project, room size, shape and finishes' },
  { id: 'drawings', label: 'Front view drawings', hint: 'Every wall with size lines' },
  { id: 'check', label: 'Project check', hint: 'Problems and tips found by Check' },
  { id: 'cutlist', label: 'Cutting list and sheet plans', hint: 'Boards, 8\' x 4\' sheets to buy, edge band and bought items' },
];

export function ExportDialog({ open, onClose, cut }: { open: boolean; onClose: () => void; cut: CutListInput }) {
  const k = useAppSelector((s) => s.kitchen);
  const materials = useAppSelector((s) => s.materials.items);
  const customer = useAppSelector((s) => s.customers.items.find((c) => c.id === k.customerId));
  const notify = useNotify();
  const [on, setOn] = useState<Record<Part, boolean>>({ cover: true, drawings: true, check: true, cutlist: true });
  const [busy, setBusy] = useState(false);
  const cfg = k.config;
  const project = k.projectName || cfg.name || kindLabel(cfg);
  const client = customer?.name ?? '';

  const make = async () => {
    setBusy(true);
    try {
      const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
      const pw = doc.internal.pageSize.getWidth();
      const ph = doc.internal.pageSize.getHeight();
      const sub = [project, client].filter(Boolean).join(' · ');
      let first = true;
      const page = (title: string) => {
        if (!first) doc.addPage('a4', 'landscape');
        first = false;
        pdfHeader(doc, title, sub);
      };
      const matName = (id: string) => {
        const m = materials.find((x) => x.id === id);
        return m ? `${m.name}${m.code ? ` (${m.brand} ${m.code})` : ''}` : '';
      };

      if (on.cover) {
        page('Design package');
        doc.setFontSize(20);
        doc.setFont('helvetica', 'bold');
        doc.text(project, 10, 30);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10.5);
        const facts = [
          client && `Client: ${client}`,
          `Shape: ${SHAPE_LABELS[cfg.shape]}${cfg.corner === 'right' && (cfg.shape === 'l-shape' || cfg.shape === 'u-shape') ? ' (from the right corner)' : ''}`,
          cfg.room ? `Room: ${inchesText(cfg.room.length)} x ${inchesText(cfg.room.width)}` : '',
          `Walls: ${cfg.walls.map((w, i) => `${'ABC'[i]} ${inchesText(w)}`).join(', ')}`,
          `Bottom shutters: ${matName(cfg.baseMaterialId)}`,
          `Overhead shutters: ${matName(cfg.wallMaterialId)}`,
          cfg.loft.height ? `Loft shutters: ${matName(cfg.loftMaterialId)}` : '',
          `Handles: ${HANDLE_INFO[cfg.handleType]?.label ?? cfg.handleType}`,
        ].filter(Boolean) as string[];
        facts.forEach((f, i) => doc.text(f, 10, 40 + i * 6));
        const shot = viewerApi.screenshot({ width: 1800, type: 'image/jpeg', quality: 0.9 });
        if (shot) {
          const img = await new Promise<HTMLImageElement>((ok, bad) => {
            const im = new Image();
            im.onload = () => ok(im);
            im.onerror = () => bad(new Error('The 3D picture could not be made.'));
            im.src = shot;
          });
          const maxW = pw - 110;
          const maxH = ph - 40;
          const s = Math.min(maxW / img.width, maxH / img.height);
          doc.addImage(shot, 'JPEG', pw - 10 - img.width * s, 24, img.width * s, img.height * s, undefined, 'FAST');
        }
        const sheets = sheetSummary(planSheets(cut.parts));
        doc.setFont('helvetica', 'bold');
        doc.text('Sheets to buy', 10, 40 + facts.length * 6 + 6);
        doc.setFont('helvetica', 'normal');
        sheets.forEach((s, i) => doc.text(`${s.board}: ${s.sheets}`, 10, 40 + facts.length * 6 + 12 + i * 5.5));
      }

      if (on.drawings) {
        const opts: ElevationOptions = {
          unit: 'ft-in',
          hingeMarks: true,
          company: BRAND.name,
          project,
          date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          material: (id: string) => {
            const m = materials.find((x) => x.id === id);
            return m ? { name: matName(id), color: m.color } : undefined;
          },
          handleLabel: HANDLE_INFO[cfg.handleType]?.label ?? 'Handles',
        };
        for (const w of drawableWalls(cfg)) {
          page(`Front view, wall ${'ABC'[w]}`);
          const png = await svgToPng(buildElevationSvg(cfg, w, opts), 3000, 'image/jpeg');
          const s = Math.min((pw - 20) / png.w, (ph - 34) / png.h);
          doc.addImage(png.url, 'JPEG', (pw - png.w * s) / 2, 20, png.w * s, png.h * s, undefined, 'FAST');
        }
      }

      if (on.check) {
        page('Project check');
        const items = kitchenChecks(cfg);
        let y = 26;
        doc.setFontSize(10);
        if (!items.length) doc.text('No problems found.', 10, y);
        for (const it of items) {
          const lines = doc.splitTextToSize(`${it.level === 'problem' ? 'PROBLEM' : it.level === 'warning' ? 'CHECK' : 'TIP'}: ${it.text}`, pw - 20) as string[];
          if (y + lines.length * 5 > ph - 14) {
            page('Project check');
            y = 26;
          }
          doc.setTextColor(it.level === 'problem' ? 170 : 40, it.level === 'problem' ? 40 : 40, 40);
          doc.text(lines, 10, y);
          y += lines.length * 5 + 2;
        }
        doc.setTextColor(30, 30, 30);
      }

      if (on.cutlist) addCutListPages(doc, { ...cut, title: project, client }, planSheets(cut.parts), first);

      pdfFooters(doc);
      await saveFile(`${project.replace(/[^\w]+/g, '_')}_package.pdf`, doc.output('blob'));
      notify('Package PDF downloaded', 'success');
      onClose();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" data-testid="export-dialog">
      <DialogTitle>
        Export package
        <Typography variant="body2" color="text.secondary">One PDF for the client and the workshop</Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={0.5}>
          {PARTS.map((p) => (
            <FormControlLabel
              key={p.id}
              control={<Checkbox checked={on[p.id]} onChange={(e) => setOn((o) => ({ ...o, [p.id]: e.target.checked }))} />}
              label={
                <Box>
                  <Typography sx={{ fontSize: 14 }}>{p.label}</Typography>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{p.hint}</Typography>
                </Box>
              }
            />
          ))}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>The quotation comes from Generate quotation, as before.</Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit" disabled={busy}>Cancel</Button>
        <Button variant="contained" startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <PdfIcon />} disabled={busy || !Object.values(on).some(Boolean)} onClick={make} data-testid="export-pdf">
          Download PDF
        </Button>
      </DialogActions>
    </Dialog>
  );
}
