/**
 * WARDROBE DESIGNER – the main studio screen.
 *
 *  ┌──────────────────────── Top navigation ────────────────────────┐
 *  │ Logo · Project name · Undo/Redo · Save · Present · Quotation    │
 *  ├──────────┬──────────────────────────────────────┬──────────────┤
 *  │ Left     │          3D wardrobe viewer           │ Right panel  │
 *  │ panel    │                                       │ (dims, price)│
 *  └──────────┴──────────────────────────────────────┴──────────────┘
 *
 * In presentation mode the side panels are hidden and a clean customer view is shown.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, Drawer, Stack, useMediaQuery } from '@mui/material';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { designerActions } from '../features/wardrobe/designerSlice';
import { WardrobeViewer } from '../components/viewer3d/WardrobeViewer';
import { LeftPanel } from '../components/wardrobe/LeftPanel';
import { RightPanel } from '../components/wardrobe/RightPanel';
import { DesignerTopBar } from '../components/wardrobe/DesignerTopBar';
import { PresentationOverlay } from '../components/presentation/PresentationOverlay';
import { PageLoader } from '../App';

const LEFT_W = 372;
const RIGHT_W = 330;

export default function DesignerPage() {
  const { projectId } = useParams();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const mode = useAppSelector((s) => s.designer.mode);
  const openId = useAppSelector((s) => s.designer.projectId);
  const projects = useAppSelector((s) => s.projects);
  const tablet = useMediaQuery('(max-width:1200px)');
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);

  // Open the project from the URL (/designer/:projectId) once projects are loaded.
  const project = projectId ? projects.items.find((p) => p.id === projectId) : undefined;
  useEffect(() => {
    if (project && project.id !== openId) {
      dispatch(
        designerActions.openDesign({
          config: project.config,
          projectId: project.id,
          projectName: project.name,
          customerId: project.customerId,
          discountPercent: project.discountPercent,
        }),
      );
    }
  }, [project, openId, dispatch]);

  // Keyboard shortcuts: Ctrl+Z undo, Ctrl+Y / Ctrl+Shift+Z redo, Esc leaves presentation.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        dispatch(e.shiftKey ? designerActions.redo() : designerActions.undo());
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        dispatch(designerActions.redo());
      } else if (e.key === 'Escape') {
        dispatch(designerActions.setMode('edit'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  if (projectId && !project) {
    if (projects.status === 'loading' || projects.status === 'idle') return <PageLoader />;
    return (
      <Box sx={{ p: 4 }}>
        <Alert severity="warning" action={<Button onClick={() => navigate('/projects')}>My projects</Button>}>This project was not found. It may have been deleted.</Alert>
      </Box>
    );
  }

  const presenting = mode === 'presentation';

  return (
    <Stack sx={{ height: '100vh', overflow: 'hidden', bgcolor: 'background.default' }}>
      {!presenting && <DesignerTopBar tablet={tablet} onToggleLeft={() => setLeftOpen((v) => !v)} onToggleRight={() => setRightOpen((v) => !v)} />}
      <Box sx={{ flex: 1, display: 'flex', minHeight: 0 }}>
        {!presenting &&
          (tablet ? (
            <Drawer open={leftOpen} onClose={() => setLeftOpen(false)} PaperProps={{ sx: { width: LEFT_W } }}>
              <LeftPanel />
            </Drawer>
          ) : (
            <Box component="aside" sx={{ width: LEFT_W, flexShrink: 0, borderRight: 1, borderColor: 'divider', bgcolor: '#fff' }}>
              <LeftPanel />
            </Box>
          ))}

        <Box sx={{ flex: 1, minWidth: 0, position: 'relative' }}>
          <WardrobeViewer presentation={presenting} />
          {presenting && <PresentationOverlay />}
        </Box>

        {!presenting &&
          (tablet ? (
            <Drawer anchor="right" open={rightOpen} onClose={() => setRightOpen(false)} PaperProps={{ sx: { width: RIGHT_W } }}>
              <RightPanel />
            </Drawer>
          ) : (
            <Box component="aside" sx={{ width: RIGHT_W, flexShrink: 0, borderLeft: 1, borderColor: 'divider', bgcolor: '#fff' }}>
              <RightPanel />
            </Box>
          ))}
      </Box>
    </Stack>
  );
}
