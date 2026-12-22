/**
 * FRONT VIEW DRAWING panel: the CAD-style elevation of each wall with size
 * lines, shown in place of the 3D view. Download as PNG (one wall) or PDF
 * (every wall, A3 landscape, ready to print for the factory or the customer).
 */
import { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Box, Button, FormControlLabel, Paper, Stack, Switch, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import ImageIcon from '@mui/icons-material/ImageOutlined';
import PdfIcon from '@mui/icons-material/PictureAsPdfOutlined';
import { useAppSelector } from '../../hooks/store';
import { buildElevationSvg, drawableWalls, svgToPng, type ElevationOptions } from '../../features/kitchen/elevation';
import { WALL_NAMES } from '../../features/kitchen/models';
import { setDimUnit, useDimUnit, type DimUnit } from '../../features/kitchen/units';
import { HANDLE_INFO } from '../../features/handles';
import { BRAND } from '../../features/brand';
import { useBrand } from '../layout/BrandedTheme';
import { dataUrlToBlob, saveFile } from '../../utils/download';
import { useNotify } from '../common/Notifier';

export function KitchenDrawing() {
  const k = useAppSelector((s) => s.kitchen);
  const materials = useAppSelector((s) => s.materials.items);
  const unit = useDimUnit();
  useBrand();
  const notify = useNotify();
  const cfg = k.config;
  const walls = useMemo(() => drawableWalls(cfg), [cfg]);
  const [wall, setWall] = useState(walls[0] ?? 0);
  const [hingeMarks, setHingeMarks] = useState(true);
  const [busy, setBusy] = useState(false);
  const current = walls.includes(wall) ? wall : walls[0] ?? 0;

  const opts: ElevationOptions = useMemo(
    () => ({
      unit,
      hingeMarks,
      company: BRAND.name,
      project: k.projectName || cfg.name || 'Kitchen',
      date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      material: (id: string) => {
        const m = materials.find((x) => x.id === id);
        return m ? { name: `${m.name}${m.code ? ` (${m.brand} ${m.code})` : ''}`, color: m.color } : undefined;
      },
      handleLabel: HANDLE_INFO[cfg.handleType]?.label ?? 'Handles',
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [unit, hingeMarks, materials, k.projectName, cfg.name, cfg.handleType, BRAND.name],
  );
  const svg = useMemo(() => (walls.length ? buildElevationSvg(cfg, current, opts) : ''), [cfg, current, opts, walls.length]);
  const fileName = (k.projectName || cfg.name || 'kitchen').replace(/[^\w-]+/g, '_');

  const downloadPng = async () => {
    setBusy(true);
    try {
      const png = await svgToPng(svg, 3000);
      await saveFile(`${fileName}_${(WALL_NAMES[current] ?? 'wall').replace(' ', '_')}_front_view.png`, await dataUrlToBlob(png.url));
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const downloadPdf = async () => {
    setBusy(true);
    try {
      const doc = new jsPDF({ unit: 'mm', format: 'a3', orientation: 'landscape' });
      const pw = doc.internal.pageSize.getWidth();
      const ph = doc.internal.pageSize.getHeight();
      for (let i = 0; i < walls.length; i++) {
        if (i > 0) doc.addPage('a3', 'landscape');
        const png = await svgToPng(buildElevationSvg(cfg, walls[i], opts), 3400, 'image/jpeg');
        const m = 10;
        const s = Math.min((pw - 2 * m) / png.w, (ph - 2 * m) / png.h);
        const w = png.w * s;
        const h = png.h * s;
        doc.addImage(png.url, 'JPEG', (pw - w) / 2, (ph - h) / 2, w, h, undefined, 'FAST');
      }
      await saveFile(`${fileName}_front_views.pdf`, doc.output('blob'));
      notify('Drawing PDF downloaded', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!walls.length) {
    return (
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', bgcolor: '#fff' }}>
        <Typography color="text.secondary">Add some units to see the front view drawing.</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ position: 'absolute', inset: 0, zIndex: 15, bgcolor: '#f4f4f2', display: 'flex', flexDirection: 'column' }} data-testid="kitchen-drawing">
      <Paper elevation={0} square sx={{ px: 2, pt: 7.5, pb: 1, borderBottom: 1, borderColor: 'divider', bgcolor: '#fff' }}>
        <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap" useFlexGap>
          {walls.length > 1 && (
            <ToggleButtonGroup size="small" exclusive value={current} onChange={(_, v: number | null) => v !== null && setWall(v)}>
              {walls.map((w) => (
                <ToggleButton key={w} value={w} sx={{ px: 1.5, py: 0.3, textTransform: 'none' }}>{WALL_NAMES[w]}</ToggleButton>
              ))}
            </ToggleButtonGroup>
          )}
          <ToggleButtonGroup size="small" exclusive value={unit} onChange={(_, v: DimUnit | null) => v && setDimUnit(v)} aria-label="Size unit">
            <ToggleButton value="mm" sx={{ px: 1.5, py: 0.3, textTransform: 'none' }} data-testid="unit-mm">mm</ToggleButton>
            <ToggleButton value="ft-in" sx={{ px: 1.5, py: 0.3, textTransform: 'none' }} data-testid="unit-ft">ft and in</ToggleButton>
          </ToggleButtonGroup>
          <FormControlLabel control={<Switch size="small" checked={hingeMarks} onChange={(e) => setHingeMarks(e.target.checked)} />} label={<Typography sx={{ fontSize: 13 }}>Hinge marks</Typography>} />
          <Box sx={{ flex: 1 }} />
          <Button size="small" variant="outlined" color="inherit" startIcon={<ImageIcon />} disabled={busy} onClick={downloadPng}>PNG</Button>
          <Button size="small" variant="contained" startIcon={<PdfIcon />} disabled={busy} onClick={downloadPdf} data-testid="drawing-pdf">{walls.length > 1 ? 'PDF, all walls' : 'PDF'}</Button>
        </Stack>
      </Paper>
      <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', p: 2, display: 'grid', placeItems: 'center' }}>
        <Box
          sx={{ maxWidth: '100%', bgcolor: '#fff', boxShadow: '0 4px 18px rgba(0,0,0,0.08)', '& svg': { width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: 'calc(100vh - 210px)', display: 'block' } }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </Box>
    </Box>
  );
}
