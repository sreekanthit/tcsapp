/**
 * "Generate quotation" from the designer:
 *  1. makes sure the design is saved as a project (asks for a customer if needed),
 *  2. captures a clean 3D screenshot,
 *  3. creates an ESTIMATED quotation record, and
 *  4. downloads the PDF (and uploads it to storage when the server is running).
 */
import { useState } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Stack, Typography } from '@mui/material';
import PdfIcon from '@mui/icons-material/PictureAsPdfOutlined';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { usePrice } from '../../hooks/usePrice';
import { useSaveDesign } from '../../hooks/useSaveDesign';
import { saveQuotation, saveProject } from '../../features/projects/projectsSlice';
import { designerActions } from '../../features/wardrobe/designerSlice';
import { kitchenActions } from '../../features/kitchen/kitchenSlice';
import { kitchenSummary } from '../../features/kitchen/pricing';
import { useKitchenPrice, useSaveKitchen } from '../../hooks/useKitchen';
import { viewerApi } from '../../three/controls/viewerApi';
import { CustomerPicker } from '../customers/CustomerPicker';
import { createQuotation, downloadQuotationPdf } from './quotationActions';
import { formatINR, ftIn } from '../../utils/format';
import type { Customer } from '../../types';
import { useNotify } from '../common/Notifier';

export function QuotationDialog({ open, onClose, kitchen = false }: { open: boolean; onClose: () => void; kitchen?: boolean }) {
  const dispatch = useAppDispatch();
  const notify = useNotify();
  const saveWardrobe = useSaveDesign();
  const saveKitchen = useSaveKitchen();
  const save = kitchen ? saveKitchen : saveWardrobe;
  const wardrobePrice = usePrice();
  const kitchenPrice = useKitchenPrice();
  const price = kitchen ? kitchenPrice : wardrobePrice;
  const wd = useAppSelector((s) => s.designer);
  const kd = useAppSelector((s) => s.kitchen);
  const d = kitchen ? kd : wd;
  const customers = useAppSelector((s) => s.customers.items);
  const quotations = useAppSelector((s) => s.projects.quotations);
  const materials = useAppSelector((s) => s.materials.items);
  const rules = useAppSelector((s) => s.pricing.rules);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickCustomer, setPickCustomer] = useState(false);
  const customer = customers.find((c) => c.id === d.customerId);

  const generate = async (picked?: Customer) => {
    const customerId = picked?.id;
    setBusy(true);
    setError(null);
    try {
      // Clean screenshot: standard 3D view, no dimension lines.
      const hadDims = d.showDimensions;
      if (kitchen) {
        if (hadDims) dispatch(kitchenActions.toggleDimensions());
        dispatch(kitchenActions.setView('perspective'));
      } else {
        if (hadDims) dispatch(designerActions.setShowDimensions(false));
        dispatch(designerActions.setAutoRotate(false));
        dispatch(designerActions.setView('perspective'));
      }
      await new Promise((r) => setTimeout(r, 1400)); // let the camera settle
      const shot = viewerApi.screenshot({ width: 1400, type: 'image/jpeg', quality: 0.88 }) ?? undefined;
      if (hadDims) dispatch(kitchen ? kitchenActions.toggleDimensions() : designerActions.setShowDimensions(true));

      const project = await save(customerId);
      const q = createQuotation(project, rules, materials, quotations, shot);
      const res = await dispatch(saveQuotation({ quotation: q, isNew: true }));
      if (saveQuotation.rejected.match(res)) throw new Error(res.error.message ?? 'Could not save quotation');
      const cust = picked ?? customers.find((c) => c.id === project.customerId);
      const url = await downloadQuotationPdf(res.payload, project, cust, materials, rules);
      if (url) await dispatch(saveQuotation({ quotation: { ...res.payload, pdfUrl: url }, isNew: false }));
      if (project.status === 'Draft' || project.status === 'In Discussion') {
        await dispatch(saveProject({ project: { ...project, status: 'Quoted' }, isNew: false }));
      }
      notify(`Quotation ${q.number} created and downloaded`, 'success');
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const onGenerate = () => (d.customerId ? generate() : setPickCustomer(true));

  return (
    <>
      <Dialog open={open && !pickCustomer} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
        <DialogTitle>Generate quotation</DialogTitle>
        <DialogContent>
          <Stack spacing={1.2}>
            {error && <Alert severity="error">{error}</Alert>}
            <Row label="Project" value={d.projectName} />
            <Row label="Customer" value={customer?.name ?? 'Not selected – you will be asked'} />
            <Row label="Design" value={kitchen ? kitchenSummary(kd.config) : `${ftIn(wd.config.width)} × ${ftIn(wd.config.height)} × ${ftIn(wd.config.depth)} (W × H × D)`} />
            <Row label="Discount" value={`${d.discountPercent}%`} />
            <Divider />
            <Stack direction="row" justifyContent="space-between" alignItems="baseline">
              <Typography sx={{ fontWeight: 600 }}>Estimated amount</Typography>
              <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 28, fontWeight: 700 }}>{formatINR(price.total)}</Typography>
            </Stack>
            <Alert severity="info" sx={{ fontSize: 13 }}>
              The quotation is created as <b>Estimated</b>. Mark it <b>Approved</b> from Customer Quotations once the client confirms.
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="contained" startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <PdfIcon />} onClick={onGenerate} disabled={busy}>
            {busy ? 'Generating…' : 'Create & download PDF'}
          </Button>
        </DialogActions>
      </Dialog>
      <CustomerPicker
        open={pickCustomer}
        title="Who is this quotation for?"
        onClose={() => setPickCustomer(false)}
        onPicked={(c) => {
          setPickCustomer(false);
          generate(c);
        }}
      />
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 500, textAlign: 'right' }}>{value}</Typography>
    </Box>
  );
}
