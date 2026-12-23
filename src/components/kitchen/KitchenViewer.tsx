/**
 * The kitchen's 3D viewer (centre panel) with its floating toolbar.
 */
import { Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { Alert, Box, ButtonBase, Divider, Paper, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import ZoomInIcon from '@mui/icons-material/ZoomInRounded';
import ZoomOutIcon from '@mui/icons-material/ZoomOutRounded';
import DoorOpenIcon from '@mui/icons-material/SensorDoorOutlined';
import DrawerIcon from '@mui/icons-material/CalendarViewDayOutlined';
import RotateIcon from '@mui/icons-material/ThreeSixtyRounded';
import RulerIcon from '@mui/icons-material/StraightenRounded';
import CameraIcon from '@mui/icons-material/PhotoCameraOutlined';
import DownloadIcon from '@mui/icons-material/ViewInArOutlined';
import SketchIcon from '@mui/icons-material/ArchitectureRounded';
import LightIcon from '@mui/icons-material/LightbulbOutlined';
import SketchUpIcon from '@mui/icons-material/HomeWorkOutlined';
import DarkIcon from '@mui/icons-material/DarkModeOutlined';
import { boxName } from '../../features/kitchen/modules';
import { inchesText } from '../../utils/format';
import { viewActions } from '../../features/app/viewSlice';
import { exportDae } from '../../three/exportDae';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { kitchenActions } from '../../features/kitchen/kitchenSlice';
import type { CameraView } from '../../features/wardrobe/designerSlice';
import { KitchenScene } from '../../three/KitchenScene';
import { viewerApi } from '../../three/controls/viewerApi';
import { exportGlb } from '../../three/exportGlb';
import { dataUrlToBlob, saveFile } from '../../utils/download';
import { useNotify } from '../common/Notifier';
import { CenteredLoader, hasWebGL, Tool, ViewerErrorBoundary } from '../viewer3d/WardrobeViewer';
import { KitchenDrawing } from './KitchenDrawing';
import { setDimUnit, useDimUnit } from '../../features/kitchen/units';

const VIEWS: { id: CameraView; label: string }[] = [
  { id: 'perspective', label: '3D' },
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'internal', label: 'Close' },
  { id: 'top', label: 'Top' },
];

export function KitchenViewer({ presentation = false }: { presentation?: boolean }) {
  const dispatch = useAppDispatch();
  const notify = useNotify();
  const k = useAppSelector((s) => s.kitchen);
  const look = useAppSelector((s) => s.view);
  const hasLights = !!k.config.lights?.length;
  const [drawing, setDrawing] = useState(false);
  const unit = useDimUnit();

  if (!hasWebGL()) {
    return (
      <Box sx={{ height: '100%', display: 'grid', placeItems: 'center', p: 4 }}>
        <Alert severity="warning">This browser cannot show 3D graphics. Please use the latest Chrome or Edge.</Alert>
      </Box>
    );
  }

  const fileName = (k.projectName || k.config.name || 'kitchen').replace(/[^\w-]+/g, '_');
  const downloadScreenshot = async () => {
    const url = viewerApi.screenshot({ type: 'image/png' });
    if (!url) return;
    try {
      await saveFile(`${fileName}.png`, await dataUrlToBlob(url));
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  const onExport = async () => {
    const root = viewerApi.getModelRoot();
    if (!root) return;
    try {
      await exportGlb(root, fileName);
      notify('GLB file downloaded', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  const onSketchUp = async () => {
    const root = viewerApi.getModelRoot();
    if (!root) return;
    try {
      await exportDae(root, fileName, k.projectName || k.config.name || 'Kitchen');
      notify('SketchUp file downloaded. In SketchUp: File, Import, COLLADA (.dae)', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  return (
    <Box sx={{ position: 'relative', height: '100%', width: '100%', overflow: 'hidden', bgcolor: look.sketch ? '#f4f4f2' : '#f5f1ea' }}>
      <ViewerErrorBoundary onReset={() => undefined}>
        <Suspense fallback={<CenteredLoader />}>
          <Canvas
            shadows="soft"
            dpr={[1, 2]}
            frameloop="demand"
            camera={{ position: [3, 2, 5], fov: 35, near: 0.05, far: 80 }}
            gl={{ antialias: true, preserveDrawingBuffer: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
            onPointerMissed={() => !presentation && dispatch(kitchenActions.selectBox(null))}
          >
            <KitchenScene clean={presentation} interactive={!presentation} openable={presentation} />
          </Canvas>
        </Suspense>
      </ViewerErrorBoundary>

      <Paper elevation={0} sx={{ position: 'absolute', ...(presentation || drawing ? { bottom: 24 } : { bottom: 46 }), left: '50%', transform: 'translateX(-50%)', zIndex: 20, borderRadius: 99, p: 0.5, border: 1, borderColor: 'divider', bgcolor: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(6px)' }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={drawing ? 'drawing' : k.view}
          onChange={(_, v: CameraView | 'drawing' | null) => {
            if (!v) return;
            if (v === 'drawing') return setDrawing(true);
            setDrawing(false);
            dispatch(kitchenActions.setView(v));
          }}
          sx={{ '& .MuiToggleButton-root': { border: 0, borderRadius: '99px !important', px: 1.6, py: 0.4 } }}
        >
          {VIEWS.map((v) => (
            <ToggleButton key={v.id} value={v.id} onClick={() => !drawing && v.id === k.view && dispatch(kitchenActions.setView(v.id))}>
              {v.label}
            </ToggleButton>
          ))}
          <ToggleButton value="drawing" data-testid="view-drawing">Drawing</ToggleButton>
        </ToggleButtonGroup>
      </Paper>

      {drawing && <KitchenDrawing />}

      {!drawing && <Paper elevation={0} sx={{ position: 'absolute', zIndex: 20, right: 14, top: '50%', transform: 'translateY(-50%)', borderRadius: 3, border: 1, borderColor: 'divider', bgcolor: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(6px)' }}>
        <Stack sx={{ p: 0.5 }} spacing={0.3}>
          <Tool title="Zoom in" onClick={() => viewerApi.zoom(0.6)} icon={<ZoomInIcon />} />
          <Tool title="Zoom out" onClick={() => viewerApi.zoom(-0.6)} icon={<ZoomOutIcon />} />
          <Divider flexItem />
          {presentation && (
            <>
              <Tool title={k.doorsOpen ? 'Close shutters' : 'Open shutters'} active={k.doorsOpen} onClick={() => dispatch(kitchenActions.toggleDoors())} icon={<DoorOpenIcon />} />
              <Tool title={k.drawersOpen ? 'Close drawers and pull-outs' : 'Open drawers and pull-outs'} active={k.drawersOpen} onClick={() => dispatch(kitchenActions.toggleDrawers())} icon={<DrawerIcon />} />
            </>
          )}
          <Tool title="360° turntable" active={k.autoRotate} onClick={() => dispatch(kitchenActions.toggleAutoRotate())} icon={<RotateIcon />} />
          <Divider flexItem />
          <Tool title={look.dark ? 'Light background' : 'Dark studio background with floor grid'} active={look.dark} onClick={() => dispatch(viewActions.setDark(!look.dark))} icon={<DarkIcon />} />
          <Tool title={look.sketch ? 'Back to the realistic view' : 'SketchUp style view (clean drawing with outlines)'} active={look.sketch} onClick={() => dispatch(viewActions.toggleSketch())} icon={<SketchIcon />} />
          {hasLights && <Tool title={look.lightsOn ? 'Day view' : 'Evening view: switch the lights on'} active={look.lightsOn} onClick={() => dispatch(viewActions.setLightsOn(!look.lightsOn))} icon={<LightIcon />} />}
          <Tool title="Show sizes" active={k.showDimensions} onClick={() => dispatch(kitchenActions.toggleDimensions())} icon={<RulerIcon />} />
          {k.showDimensions && (
            <Tooltip title={unit === 'mm' ? 'Sizes in mm. Click for feet and inches' : 'Sizes in feet and inches. Click for mm'} placement="left">
              <ButtonBase onClick={() => setDimUnit(unit === 'mm' ? 'ft-in' : 'mm')} sx={{ height: 30, borderRadius: 1.5, fontSize: 11.5, fontWeight: 700, color: '#2b4fd8' }} data-testid="dim-unit">
                {unit === 'mm' ? 'mm' : 'ft·in'}
              </ButtonBase>
            </Tooltip>
          )}
          {!presentation && (
            <>
              <Divider flexItem />
              <Tool title="Download screenshot (PNG)" onClick={downloadScreenshot} icon={<CameraIcon />} />
              <Tool title="Download 3D model (GLB)" onClick={onExport} icon={<DownloadIcon />} />
              <Tool title="Download for SketchUp (.dae)" onClick={onSketchUp} icon={<SketchUpIcon />} />
            </>
          )}
        </Stack>
      </Paper>}

      {!presentation && !drawing && <StatusLine dark={look.dark && !look.sketch} />}
    </Box>
  );
}

/** The line at the foot of the 3D view: what is selected, and how to move around. */
function StatusLine({ dark }: { dark: boolean }) {
  const k = useAppSelector((s) => s.kitchen);
  const sel = k.config.cabinets.find((c) => c.id === k.selectedId);
  const run = sel ? k.config.cabinets.filter((c) => c.wall === sel.wall && c.tier === sel.tier) : [];
  const tierName = sel ? (sel.tier === 'base' ? 'bottom' : sel.tier === 'wall' ? 'overhead' : 'loft') : '';
  return (
    <Stack
      direction="row"
      spacing={2}
      alignItems="center"
      sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 30, px: 2, zIndex: 15, fontSize: 12, color: dark ? '#b8c2cf' : 'text.secondary', bgcolor: dark ? 'rgba(10,14,20,0.75)' : 'rgba(255,255,255,0.8)', borderTop: 1, borderColor: dark ? '#222c38' : 'divider' }}
      data-testid="status-line"
    >
      <Typography sx={{ fontSize: 12, fontWeight: 700, color: dark ? '#e6ebf1' : 'text.primary' }}>
        {sel ? `${boxName(sel)} · wall ${'ABC'[sel.wall] ?? '?'}, ${tierName} box ${run.indexOf(sel) + 1} · ${inchesText(sel.width)} wide` : 'Nothing selected'}
      </Typography>
      <Box sx={{ flex: 1 }} />
      <Typography sx={{ fontSize: 12 }}>Left button: turn · Right button: pan · Scroll: zoom · Click a box to select it, drag it to move it</Typography>
    </Stack>
  );
}
