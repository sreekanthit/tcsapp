/**
 * The interactive 3D viewer (centre panel) with its floating toolbar:
 * camera views, zoom, open/close shutters and drawers, 360° turntable,
 * dimensions on/off, screenshot, GLB export and GLB import.
 */
import { Component, Suspense, useRef, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { Box, ButtonBase, Divider, IconButton, Paper, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography, CircularProgress, Alert } from '@mui/material';
import ZoomInIcon from '@mui/icons-material/ZoomInRounded';
import ZoomOutIcon from '@mui/icons-material/ZoomOutRounded';
import DoorOpenIcon from '@mui/icons-material/SensorDoorOutlined';
import DrawerIcon from '@mui/icons-material/CalendarViewDayOutlined';
import RotateIcon from '@mui/icons-material/ThreeSixtyRounded';
import RulerIcon from '@mui/icons-material/StraightenRounded';
import CameraIcon from '@mui/icons-material/PhotoCameraOutlined';
import DownloadIcon from '@mui/icons-material/ViewInArOutlined';
import UploadIcon from '@mui/icons-material/FileUploadOutlined';
import CloseIcon from '@mui/icons-material/CloseRounded';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { designerActions, type CameraView } from '../../features/wardrobe/designerSlice';
import { WardrobeScene } from '../../three/WardrobeScene';
import { viewerApi } from '../../three/controls/viewerApi';
import { exportGlb } from '../../three/exportGlb';
import { exportDae } from '../../three/exportDae';
import { viewActions } from '../../features/app/viewSlice';
import SketchIcon from '@mui/icons-material/ArchitectureRounded';
import LightIcon from '@mui/icons-material/LightbulbOutlined';
import SketchUpIcon from '@mui/icons-material/HomeWorkOutlined';
import { dataUrlToBlob, saveFile } from '../../utils/download';
import { WardrobeMoveBar } from './WardrobeMoveBar';
import { useNotify } from '../common/Notifier';
import { WARDROBE_MODELS } from '../../features/wardrobe/models';
import { MiniElevation } from '../wardrobe/LeftPanel';
import { ftIn } from '../../utils/format';

const VIEWS: { id: CameraView; label: string }[] = [
  { id: 'perspective', label: '3D' },
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'internal', label: 'Internal' },
  { id: 'top', label: 'Top' },
];

/** True when the browser can draw WebGL (3D). */
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Catches errors inside the 3D canvas (e.g. a broken GLB) and shows a message instead of a blank screen. */
class ViewerErrorBoundary extends Component<{ children: ReactNode; onReset: () => void }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(err: Error) {
    return { error: err.message || 'The 3D model could not be displayed.' };
  }
  render() {
    if (this.state.error) {
      return (
        <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', p: 3 }}>
          <Alert
            severity="error"
            action={
              <IconButton
                size="small"
                onClick={() => {
                  this.setState({ error: null });
                  this.props.onReset();
                }}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            }
          >
            {this.state.error} — the viewer has switched back to the built-in wardrobe model.
          </Alert>
        </Box>
      );
    }
    return this.props.children;
  }
}

interface Props {
  /** Presentation mode: fewer controls, no dimension lines. */
  presentation?: boolean;
}

export { Tool, CenteredLoader, hasWebGL, ViewerErrorBoundary };

export function WardrobeViewer({ presentation = false }: Props) {
  const dispatch = useAppDispatch();
  const notify = useNotify();
  const d = useAppSelector((s) => s.designer);
  const sketch = useAppSelector((s) => s.view.sketch);
  const lightsOn = useAppSelector((s) => s.view.lightsOn);
  const hasLights = useAppSelector((s) => !!s.designer.config.lights?.length);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [webgl] = useState(hasWebGL);

  if (!webgl) {
    return (
      <Box sx={{ height: '100%', display: 'grid', placeItems: 'center', p: 4 }}>
        <Alert severity="warning">
          This browser cannot show 3D graphics (WebGL is turned off). Please use the latest Chrome or Edge and enable hardware acceleration.
        </Alert>
      </Box>
    );
  }

  const downloadScreenshot = async () => {
    const url = viewerApi.screenshot({ type: 'image/png' });
    if (!url) return;
    try {
      await saveFile(`${(d.projectName || 'wardrobe').replace(/[^\w-]+/g, '_')}.png`, await dataUrlToBlob(url));
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const onExport = async () => {
    const root = viewerApi.getModelRoot();
    if (!root) return;
    setBusy(true);
    try {
      await exportGlb(root, (d.projectName || 'wardrobe').replace(/[^\w-]+/g, '_'));
      notify('GLB file downloaded', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const onSketchUp = async () => {
    const root = viewerApi.getModelRoot();
    if (!root) return;
    try {
      await exportDae(root, (d.projectName || 'wardrobe').replace(/[^\w-]+/g, '_'), d.projectName || 'Wardrobe');
      notify('SketchUp file downloaded. In SketchUp: File, Import, COLLADA (.dae)', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const onLoadGlb = (file: File | undefined) => {
    if (!file) return;
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      notify('Please choose a .glb or .gltf file', 'error');
      return;
    }
    if (file.size > 60 * 1024 * 1024) {
      notify('Model is larger than 60 MB — please optimise it in Blender first', 'error');
      return;
    }
    dispatch(designerActions.setCustomGlb({ url: URL.createObjectURL(file), name: file.name }));
    notify(`Loaded ${file.name}. Laminates apply to meshes named EXT_, INT_ and HDL_.`, 'info');
  };

  return (
    <Box sx={{ position: 'relative', height: '100%', width: '100%', overflow: 'hidden', bgcolor: sketch ? '#f4f4f2' : '#f5f1ea' }}>
      <ViewerErrorBoundary onReset={() => dispatch(designerActions.setCustomGlb(null))}>
        <Suspense fallback={<CenteredLoader />}>
          <Canvas
            shadows="soft"
            dpr={[1, 2]}
            frameloop="demand"
            camera={{ position: [2.2, 1.6, 4], fov: 35, near: 0.05, far: 60 }}
            gl={{ antialias: true, preserveDrawingBuffer: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
            onPointerMissed={() => !presentation && dispatch(designerActions.selectSection(null))}
          >
            <WardrobeScene clean={presentation} interactive={!presentation} openable={presentation} />
          </Canvas>
        </Suspense>
      </ViewerErrorBoundary>

      {/* ---------- Camera views (top centre) ---------- */}
      <Paper elevation={0} sx={{ position: 'absolute', ...(presentation ? { bottom: 24 } : { top: 14 }), left: '50%', transform: 'translateX(-50%)', zIndex: 20, borderRadius: 99, p: 0.5, border: 1, borderColor: 'divider', bgcolor: 'rgba(255,255,255,0.88)', backdropFilter: 'blur(6px)' }}>
        <ToggleButtonGroup size="small" exclusive value={d.view} onChange={(_, v: CameraView | null) => v && dispatch(designerActions.setView(v))} sx={{ '& .MuiToggleButton-root': { border: 0, borderRadius: '99px !important', px: 1.6, py: 0.4 } }}>
          {VIEWS.filter((v) => presentation || v.id !== 'internal').map((v) => (
            <ToggleButton key={v.id} value={v.id} onClick={() => v.id === d.view && dispatch(designerActions.setView(v.id))}>
              {v.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Paper>

      {/* ---------- Tools (right edge) ---------- */}
      <Paper elevation={0} sx={{ position: 'absolute', zIndex: 20, right: 14, top: '50%', transform: 'translateY(-50%)', borderRadius: 3, border: 1, borderColor: 'divider', bgcolor: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(6px)' }}>
        <Stack sx={{ p: 0.5 }} spacing={0.3}>
          <Tool title="Zoom in" onClick={() => viewerApi.zoom(0.6)} icon={<ZoomInIcon />} />
          <Tool title="Zoom out" onClick={() => viewerApi.zoom(-0.6)} icon={<ZoomOutIcon />} />
          <Divider flexItem />
          {presentation && (
            <>
              <Tool title={d.doorsOpen ? 'Close shutters' : 'Open shutters'} active={d.doorsOpen} onClick={() => dispatch(designerActions.setDoorsOpen(!d.doorsOpen))} icon={<DoorOpenIcon />} />
              <Tool title={d.drawersOpen ? 'Close drawers' : 'Open drawers'} active={d.drawersOpen} onClick={() => dispatch(designerActions.setDrawersOpen(!d.drawersOpen))} icon={<DrawerIcon />} />
            </>
          )}
          <Tool title="360° turntable" active={d.autoRotate} onClick={() => dispatch(designerActions.setAutoRotate(!d.autoRotate))} icon={<RotateIcon />} />
          <Divider flexItem />
          <Tool title={sketch ? 'Back to the realistic view' : 'SketchUp style view (clean drawing with outlines)'} active={sketch} onClick={() => dispatch(viewActions.toggleSketch())} icon={<SketchIcon />} />
          {hasLights && <Tool title={lightsOn ? 'Day view' : 'Evening view: switch the lights on'} active={lightsOn} onClick={() => dispatch(viewActions.setLightsOn(!lightsOn))} icon={<LightIcon />} />}
          {!presentation && (
            <>
              <Tool title="Show dimensions" active={d.showDimensions} onClick={() => dispatch(designerActions.setShowDimensions(!d.showDimensions))} icon={<RulerIcon />} />
              <Divider flexItem />
              <Tool title="Download screenshot (PNG)" onClick={downloadScreenshot} icon={<CameraIcon />} />
              <Tool title="Download 3D model (GLB)" onClick={onExport} icon={busy ? <CircularProgress size={18} /> : <DownloadIcon />} />
              <Tool title="Download for SketchUp (.dae)" onClick={onSketchUp} icon={<SketchUpIcon />} />
              <Tool title="Load a GLB model (from Blender)" onClick={() => fileRef.current?.click()} icon={<UploadIcon />} />
            </>
          )}
        </Stack>
      </Paper>
      <input ref={fileRef} type="file" accept=".glb,.gltf" hidden onChange={(e) => { onLoadGlb(e.target.files?.[0]); e.target.value = ''; }} />

      {/* ---------- Hints ---------- */}
      {!presentation && d.emptyRoom && (
        <Typography variant="caption" sx={{ position: 'absolute', left: 16, bottom: 12, color: 'text.secondary', bgcolor: 'rgba(255,255,255,0.7)', px: 1, borderRadius: 1 }}>
          Drag to turn the room · Scroll to zoom
        </Typography>
      )}
      {!presentation && !d.customGlbUrl && <WardrobeMoveBar />}

      {/* ---------- Empty room: click a wardrobe to place it ---------- */}
      {d.emptyRoom && !presentation && (
        <Paper elevation={3} sx={{ position: 'absolute', zIndex: 15, left: '50%', top: '50%', transform: 'translate(-50%, -50%)', p: 2, borderRadius: 3, width: 'min(520px, calc(100% - 140px))', bgcolor: 'rgba(255,255,255,0.95)' }}>
          <Typography sx={{ fontSize: 15, fontWeight: 700 }}>Empty room</Typography>
          <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mb: 1.2 }}>Click a wardrobe to place it on the back wall. Then drag it to move it.</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', gap: 1 }}>
            {WARDROBE_MODELS.map((m) => (
              <ButtonBase
                key={m.id}
                onClick={() => dispatch(designerActions.loadModel(m.id))}
                sx={{ flexDirection: 'column', gap: 0.5, p: 1, borderRadius: 2, border: 1, borderColor: 'divider', bgcolor: '#fff', '&:hover': { borderColor: 'secondary.main', bgcolor: '#fbf3e4' } }}
              >
                <MiniElevation sections={m.config.sections.map((x) => ({ ...x, id: '' }))} sliding={m.config.shutterType === 'sliding'} loft={m.config.loftHeight > 0} />
                <Typography sx={{ fontSize: 12, fontWeight: 600, textAlign: 'center', lineHeight: 1.2 }}>{m.name}</Typography>
                <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{ftIn(m.config.width)} wide</Typography>
              </ButtonBase>
            ))}
          </Box>
        </Paper>
      )}
      {d.customGlbName && !presentation && (
        <Alert
          severity="info"
          sx={{ position: 'absolute', left: 16, top: 14, py: 0 }}
          action={<IconButton size="small" onClick={() => dispatch(designerActions.setCustomGlb(null))}><CloseIcon fontSize="small" /></IconButton>}
        >
          Showing {d.customGlbName}
        </Alert>
      )}
    </Box>
  );
}

function Tool({ title, icon, onClick, active }: { title: string; icon: ReactNode; onClick: () => void; active?: boolean }) {
  return (
    <Tooltip title={title} placement="left">
      <IconButton aria-label={title} size="small" onClick={onClick} sx={{ color: active ? '#fff' : 'text.primary', bgcolor: active ? 'primary.main' : 'transparent', '&:hover': { bgcolor: active ? 'primary.dark' : 'action.hover' } }}>
        {icon}
      </IconButton>
    </Tooltip>
  );
}

function CenteredLoader() {
  return (
    <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
      <Stack alignItems="center" spacing={1.5}>
        <CircularProgress color="secondary" />
        <Typography variant="body2" color="text.secondary">Preparing 3D studio…</Typography>
      </Stack>
    </Box>
  );
}
