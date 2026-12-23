/** Top bar of the kitchen designer: name, customer, undo/redo, save, present, quotation. */
import { takeReturnTo } from '../../utils/returnTo';
import { KIND_INFO } from '../../features/kitchen/models';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Box, Button, Chip, CircularProgress, Divider, IconButton, InputBase, ListItemIcon, ListItemText, Menu, MenuItem, Stack, Tooltip, useMediaQuery } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import CheckIcon from '@mui/icons-material/FactCheckOutlined';
import ExportIcon from '@mui/icons-material/IosShareRounded';
import CutIcon from '@mui/icons-material/ContentCutRounded';
import PackageIcon from '@mui/icons-material/PictureAsPdfOutlined';
import DrawIcon from '@mui/icons-material/DrawOutlined';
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
import { kitchenActions } from '../../features/kitchen/kitchenSlice';
import { useSaveKitchen } from '../../hooks/useKitchen';
import { kindLabel } from '../../features/kitchen/models';
import { CustomerPicker } from '../customers/CustomerPicker';
import { QuotationDialog } from '../quotation/QuotationDialog';
import { Logo } from '../layout/Logo';
import { useNotify } from '../common/Notifier';
import { useShowDesignPrices } from '../../features/app/designPrices';
import { kitchenChecks } from '../../features/kitchen/checks';
import { kitchenBoughtItems, kitchenCutList } from '../../features/production/cutlist';
import { CheckDialog } from './CheckDialog';
import { ExportDialog } from './ExportDialog';
import { CutListDialog, type CutListInput } from '../production/CutListView';

export function KitchenTopBar({ tablet, onToggleLeft, onToggleRight }: { tablet: boolean; onToggleLeft: () => void; onToggleRight: () => void }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const notify = useNotify();
  const save = useSaveKitchen();
  const small = useMediaQuery('(max-width:900px)');
  const k = useAppSelector((s) => s.kitchen);
  const customer = useAppSelector((s) => s.customers.items.find((c) => c.id === k.customerId));
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<null | 'save' | 'assign'>(null);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const showPrices = useShowDesignPrices();
  const materials = useAppSelector((s) => s.materials.items);
  const [checkOpen, setCheckOpen] = useState(false);
  const [cutOpen, setCutOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [addMenu, setAddMenu] = useState<HTMLElement | null>(null);
  const [exportMenu, setExportMenu] = useState<HTMLElement | null>(null);
  const checks = useMemo(() => kitchenChecks(k.config), [k.config]);
  const problems = checks.filter((c) => c.level === 'problem').length;
  const cut: CutListInput = useMemo(() => {
    const cfg = k.config;
    const mat = (id: string) => materials.find((m) => m.id === id)?.name;
    const inside = mat(cfg.internalMaterialId);
    return {
      title: k.projectName || cfg.name,
      client: customer?.name,
      parts: kitchenCutList(cfg, {
        carcass: `Carcass 18 mm ply${inside ? ` (${inside} inside)` : ''}`,
        shutter: {
          base: `Shutter 18 mm · ${mat(cfg.baseMaterialId) ?? 'bottom'}`,
          wall: `Shutter 18 mm · ${mat(cfg.wallMaterialId) ?? 'overhead'}`,
          loft: `Shutter 18 mm · ${mat(cfg.loftMaterialId) ?? 'loft'}`,
        },
      }),
      bought: kitchenBoughtItems(cfg),
    };
  }, [k.config, k.projectName, customer?.name, materials]);
  const add = (tier: 'base' | 'wall' | 'loft', type: 'shutter' | 'tall' = 'shutter') => {
    setAddMenu(null);
    const wall = k.activeWall;
    dispatch(kitchenActions.addBox({ wall, tier, width: type === 'tall' ? 24 : 18, type }));
  };

  const doSave = async (customerId?: string) => {
    setSaving(true);
    try {
      const p = await save(customerId);
      notify(`${kindLabel(k.config)} saved`, 'success');
      if (window.location.hash !== `#/kitchen/${p.id}`) navigate(`/kitchen/${p.id}`, { replace: true });
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box component="header" sx={{ height: 62, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1.5, px: 2, borderBottom: 1, borderColor: 'divider', bgcolor: '#fff' }}>
      <Tooltip title="Back to dashboard">
        <IconButton onClick={() => navigate(takeReturnTo())} size="small" aria-label="Back"><BackIcon /></IconButton>
      </Tooltip>
      <Box sx={{ cursor: 'pointer' }} onClick={() => navigate('/')}><Logo compact={small} /></Box>
      {tablet && (
        <Tooltip title="Plan and boxes">
          <IconButton onClick={onToggleLeft} aria-label="Open plan panel"><LayersIcon /></IconButton>
        </Tooltip>
      )}
      <Box sx={{ width: '1px', height: 28, bgcolor: 'divider', mx: 0.5, display: { xs: 'none', sm: 'block' } }} />
      <Stack sx={{ flex: 1, minWidth: 0 }}>
        <InputBase
          value={k.projectName}
          onChange={(e) => dispatch(kitchenActions.setProjectName(e.target.value))}
          inputProps={{ 'aria-label': 'Project name', maxLength: 120 }}
          sx={{ fontWeight: 600, fontSize: 15, '& input': { textOverflow: 'ellipsis', py: 0.2, borderRadius: 1, px: 0.5, '&:hover, &:focus': { bgcolor: '#f6f2ea' } } }}
        />
        <Stack direction="row" spacing={0.8} alignItems="center">
          <Chip size="small" label={(KIND_INFO[k.config.kind ?? 'kitchen'] ?? KIND_INFO.kitchen).short} sx={{ height: 20, fontSize: 11, bgcolor: '#e9efe6' }} />
          <Chip size="small" icon={<PersonIcon />} label={customer?.name ?? 'Assign customer'} onClick={() => setPicker('assign')} variant={customer ? 'filled' : 'outlined'} sx={{ height: 20, fontSize: 11, maxWidth: 200 }} />
          {k.dirty && <Chip size="small" label="Unsaved" sx={{ height: 20, fontSize: 11, bgcolor: '#f6ecd9', color: '#8a6d3b' }} />}
        </Stack>
      </Stack>
      <Button variant="contained" color="primary" startIcon={<AddIcon />} onClick={(e) => setAddMenu(e.currentTarget)} sx={{ minWidth: small ? 0 : undefined, bgcolor: '#2b6fd6', '&:hover': { bgcolor: '#245fb8' } }} data-testid="top-add">
        {small ? '' : 'Add'}
      </Button>
      <Menu anchorEl={addMenu} open={!!addMenu} onClose={() => setAddMenu(null)}>
        <MenuItem onClick={() => add('base')}><ListItemIcon><TierGlyph tier="base" /></ListItemIcon><ListItemText primary="Bottom box" secondary={`On wall ${'ABC'[k.activeWall] ?? 'A'}`} /></MenuItem>
        <MenuItem onClick={() => add('wall')}><ListItemIcon><TierGlyph tier="wall" /></ListItemIcon><ListItemText primary="Overhead box" secondary={`On wall ${'ABC'[k.activeWall] ?? 'A'}`} /></MenuItem>
        {k.config.loft.height > 0 && <MenuItem onClick={() => add('loft')}><ListItemIcon><TierGlyph tier="loft" /></ListItemIcon><ListItemText primary="Loft box" secondary={`On wall ${'ABC'[k.activeWall] ?? 'A'}`} /></MenuItem>}
        <MenuItem onClick={() => add('base', 'tall')}><ListItemIcon><TierGlyph tier="tall" /></ListItemIcon><ListItemText primary="Tall unit" secondary="Floor to the top of the overhead units" /></MenuItem>
        <Divider />
        <MenuItem onClick={() => { setAddMenu(null); navigate('/draw-unit'); }}><ListItemIcon><DrawIcon fontSize="small" /></ListItemIcon><ListItemText primary="Draw a unit" secondary="TV, wardrobe, shoe or crockery unit from its front" /></MenuItem>
      </Menu>
      <Tooltip title={problems ? `${problems} problem${problems > 1 ? 's' : ''} found` : 'Check the design'}>
        <Badge color="error" badgeContent={problems} overlap="circular">
          <Button variant="outlined" color="inherit" startIcon={<CheckIcon />} onClick={() => setCheckOpen(true)} sx={{ borderColor: 'divider', minWidth: small ? 0 : undefined }} data-testid="top-check">
            {small ? '' : 'Check'}
          </Button>
        </Badge>
      </Tooltip>
      <Button variant="outlined" color="inherit" startIcon={<ExportIcon />} onClick={(e) => setExportMenu(e.currentTarget)} sx={{ borderColor: 'divider', minWidth: small ? 0 : undefined }} data-testid="top-export">
        {small ? '' : 'Export'}
      </Button>
      <Menu anchorEl={exportMenu} open={!!exportMenu} onClose={() => setExportMenu(null)}>
        <MenuItem onClick={() => { setExportMenu(null); setExportOpen(true); }} data-testid="menu-package"><ListItemIcon><PackageIcon fontSize="small" /></ListItemIcon><ListItemText primary="Package PDF" secondary="3D, drawings, check, cutting list" /></MenuItem>
        <MenuItem onClick={() => { setExportMenu(null); setCutOpen(true); }} data-testid="menu-cutlist"><ListItemIcon><CutIcon fontSize="small" /></ListItemIcon><ListItemText primary="Cutting list and sheets" secondary="Boards, 8' x 4' sheets, edge band" /></MenuItem>
      </Menu>
      <Tooltip title="Undo (Ctrl+Z)"><span><IconButton size="small" disabled={!k.past.length} onClick={() => dispatch(kitchenActions.undo())} aria-label="Undo"><UndoIcon /></IconButton></span></Tooltip>
      <Tooltip title="Redo (Ctrl+Y)"><span><IconButton size="small" disabled={!k.future.length} onClick={() => dispatch(kitchenActions.redo())} aria-label="Redo"><RedoIcon /></IconButton></span></Tooltip>
      <Button variant="outlined" color="inherit" startIcon={saving ? <CircularProgress size={16} /> : <SaveIcon />} onClick={() => (k.customerId ? doSave() : setPicker('save'))} disabled={saving} sx={{ borderColor: 'divider', minWidth: small ? 0 : undefined }}>
        {small ? '' : 'Save'}
      </Button>
      <Button variant="outlined" color="inherit" startIcon={<PresentIcon />} onClick={() => dispatch(kitchenActions.setMode('presentation'))} sx={{ borderColor: 'divider', minWidth: small ? 0 : undefined }}>
        {small ? '' : 'Present'}
      </Button>
      {showPrices && (
        <Button variant="contained" startIcon={<QuoteIcon />} onClick={() => setQuoteOpen(true)} sx={{ minWidth: small ? 0 : undefined }}>
        {small ? '' : 'Quotation'}
      </Button>
      )}
      {tablet && (
        <Tooltip title="Box, laminates, price">
          <IconButton onClick={onToggleRight} aria-label="Open settings panel"><TuneIcon /></IconButton>
        </Tooltip>
      )}
      <CustomerPicker
        open={!!picker}
        title={picker === 'save' ? `Choose the customer for this ${kindLabel(k.config).toLowerCase()}` : 'Assign customer'}
        onClose={() => setPicker(null)}
        onPicked={(c) => {
          const wasSave = picker === 'save';
          setPicker(null);
          if (wasSave) doSave(c.id);
          else dispatch(kitchenActions.setCustomer(c.id));
        }}
      />
      <QuotationDialog open={quoteOpen} onClose={() => setQuoteOpen(false)} kitchen />
      <CheckDialog open={checkOpen} onClose={() => setCheckOpen(false)} items={checks} />
      {cutOpen && <CutListDialog open onClose={() => setCutOpen(false)} input={cut} />}
      {exportOpen && <ExportDialog open onClose={() => setExportOpen(false)} cut={cut} />}
    </Box>
  );
}

/** A small wall picture with the new box drawn where it goes (bottom, overhead, loft or tall). */
function TierGlyph({ tier }: { tier: 'base' | 'wall' | 'loft' | 'tall' }) {
  const r = { base: [3, 13, 8, 8], wall: [3, 6, 8, 5], loft: [3, 2, 8, 3], tall: [3, 2, 8, 19] }[tier];
  return (
    <svg width="20" height="22" viewBox="0 0 20 22" aria-hidden>
      <rect x="1" y="1" width="18" height="20" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1" />
      <rect x={r[0]} y={r[1]} width={r[2]} height={r[3]} rx="1" fill="#2b6fd6" fillOpacity="0.85" />
      <rect x="12" y="13" width="5" height="8" fill="currentColor" fillOpacity="0.18" />
    </svg>
  );
}
