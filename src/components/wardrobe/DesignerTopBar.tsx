/**
 * TOP NAVIGATION of the designer:
 * logo · editable project name · customer · undo/redo · Save design ·
 * Customer presentation · Generate quotation.
 */
import { takeReturnTo } from '../../utils/returnTo';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Chip, CircularProgress, IconButton, InputBase, Stack, Tooltip, useMediaQuery } from '@mui/material';
import UndoIcon from '@mui/icons-material/UndoRounded';
import RedoIcon from '@mui/icons-material/RedoRounded';
import SaveIcon from '@mui/icons-material/SaveOutlined';
import PresentIcon from '@mui/icons-material/SlideshowOutlined';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import PersonIcon from '@mui/icons-material/PersonOutlineRounded';
import TuneIcon from '@mui/icons-material/TuneRounded';
import LayersIcon from '@mui/icons-material/LayersOutlined';
import BackIcon from '@mui/icons-material/ArrowBackRounded';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { designerActions } from '../../features/wardrobe/designerSlice';
import { useSaveDesign } from '../../hooks/useSaveDesign';
import { CustomerPicker } from '../customers/CustomerPicker';
import { QuotationDialog } from '../quotation/QuotationDialog';
import { Logo } from '../layout/Logo';
import { useNotify } from '../common/Notifier';
import { useShowDesignPrices } from '../../features/app/designPrices';

interface Props {
  tablet: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

export function DesignerTopBar({ tablet, onToggleLeft, onToggleRight }: Props) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const notify = useNotify();
  const save = useSaveDesign();
  const small = useMediaQuery('(max-width:900px)');
  const d = useAppSelector((s) => s.designer);
  const customer = useAppSelector((s) => s.customers.items.find((c) => c.id === d.customerId));
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<null | 'save' | 'assign'>(null);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const showPrices = useShowDesignPrices();

  const doSave = async (customerId?: string) => {
    setSaving(true);
    try {
      const p = await save(customerId);
      notify('Design saved', 'success');
      if (window.location.hash !== `#/designer/${p.id}`) navigate(`/designer/${p.id}`, { replace: true });
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const onSave = () => (d.customerId ? doSave() : setPicker('save'));

  return (
    <Box component="header" sx={{ height: 62, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1.5, px: 2, borderBottom: 1, borderColor: 'divider', bgcolor: '#fff' }}>
      <Tooltip title="Back to dashboard">
        <IconButton onClick={() => navigate(takeReturnTo())} size="small" aria-label="Back">
          <BackIcon />
        </IconButton>
      </Tooltip>
      <Box sx={{ cursor: 'pointer' }} onClick={() => navigate('/')}>
        <Logo compact={small} />
      </Box>
      {tablet && (
        <Tooltip title="Designs, sections, materials">
          <IconButton onClick={onToggleLeft} aria-label="Open design panel"><LayersIcon /></IconButton>
        </Tooltip>
      )}

      <Box sx={{ width: '1px', height: 28, bgcolor: 'divider', mx: 0.5, display: { xs: 'none', sm: 'block' } }} />
      <Stack sx={{ flex: 1, minWidth: 0 }}>
        <InputBase
          value={d.projectName}
          onChange={(e) => dispatch(designerActions.setProjectName(e.target.value))}
          inputProps={{ 'aria-label': 'Project name', maxLength: 120 }}
          sx={{ fontWeight: 600, fontSize: 15, '& input': { textOverflow: 'ellipsis', py: 0.2, borderRadius: 1, px: 0.5, '&:hover, &:focus': { bgcolor: '#f6f2ea' } } }}
        />
        <Stack direction="row" spacing={0.8} alignItems="center">
          <Chip
            size="small"
            icon={<PersonIcon />}
            label={customer?.name ?? 'Assign customer'}
            onClick={() => setPicker('assign')}
            variant={customer ? 'filled' : 'outlined'}
            sx={{ height: 20, fontSize: 11, maxWidth: 200 }}
          />
          {d.dirty && <Chip size="small" label="Unsaved" sx={{ height: 20, fontSize: 11, bgcolor: '#f6ecd9', color: '#8a6d3b' }} />}
        </Stack>
      </Stack>

      <Tooltip title="Undo (Ctrl+Z)">
        <span>
          <IconButton size="small" disabled={!d.past.length} onClick={() => dispatch(designerActions.undo())} aria-label="Undo"><UndoIcon /></IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Redo (Ctrl+Y)">
        <span>
          <IconButton size="small" disabled={!d.future.length} onClick={() => dispatch(designerActions.redo())} aria-label="Redo"><RedoIcon /></IconButton>
        </span>
      </Tooltip>

      <Button variant="outlined" color="inherit" startIcon={saving ? <CircularProgress size={16} /> : <SaveIcon />} onClick={onSave} disabled={saving || d.emptyRoom} sx={{ borderColor: 'divider', minWidth: small ? 0 : undefined }}>
        {small ? '' : 'Save design'}
      </Button>
      <Button variant="outlined" color="inherit" startIcon={<PresentIcon />} onClick={() => dispatch(designerActions.setMode('presentation'))} disabled={d.emptyRoom} sx={{ borderColor: 'divider', minWidth: small ? 0 : undefined }}>
        {small ? '' : 'Customer presentation'}
      </Button>
      {showPrices && (
        <Button variant="contained" startIcon={<QuoteIcon />} onClick={() => setQuoteOpen(true)} disabled={d.emptyRoom} sx={{ minWidth: small ? 0 : undefined }}>
        {small ? '' : 'Generate quotation'}
      </Button>
      )}
      {tablet && (
        <Tooltip title="Dimensions, shutters, price">
          <IconButton onClick={onToggleRight} aria-label="Open settings panel"><TuneIcon /></IconButton>
        </Tooltip>
      )}

      <CustomerPicker
        open={!!picker}
        title={picker === 'save' ? 'Choose the customer for this design' : 'Assign customer'}
        onClose={() => setPicker(null)}
        onPicked={(c) => {
          const wasSave = picker === 'save';
          setPicker(null);
          if (wasSave) doSave(c.id);
          else dispatch(designerActions.setCustomer(c.id));
        }}
      />
      <QuotationDialog open={quoteOpen} onClose={() => setQuoteOpen(false)} />
    </Box>
  );
}
