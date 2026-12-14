/**
 * KITCHEN DESIGNER: plan and boxes on the left, 3D in the middle,
 * selected box, laminates and price on the right.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, Drawer, Stack, useMediaQuery } from '@mui/material';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { kitchenActions } from '../features/kitchen/kitchenSlice';
import { buildPreset } from '../features/kitchen/models';
import { KitchenViewer } from '../components/kitchen/KitchenViewer';
import { KitchenLeftPanel } from '../components/kitchen/KitchenLeftPanel';
import { KitchenRightPanel } from '../components/kitchen/KitchenRightPanel';
import { KitchenTopBar } from '../components/kitchen/KitchenTopBar';
import { KitchenPresentation } from '../components/kitchen/KitchenPresentation';
import { PageLoader } from '../App';

const LEFT_W = 372;
const RIGHT_W = 330;

export default function KitchenDesignerPage() {
  const { projectId } = useParams();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const mode = useAppSelector((s) => s.kitchen.mode);
  const openId = useAppSelector((s) => s.kitchen.projectId);
  const projects = useAppSelector((s) => s.projects);
  const tablet = useMediaQuery('(max-width:1200px)');
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);

  const project = projectId ? projects.items.find((p) => p.id === projectId) : undefined;
  useEffect(() => {
    if (project && project.id !== openId) {
      dispatch(
        kitchenActions.openDesign({
          config: project.kitchen ?? buildPreset('l-10x4'),
          projectId: project.id,
          projectName: project.name,
          customerId: project.customerId,
          discountPercent: project.discountPercent,
        }),
      );
    }
  }, [project, openId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        dispatch(e.shiftKey ? kitchenActions.redo() : kitchenActions.undo());
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        dispatch(kitchenActions.redo());
      } else if (e.key === 'Escape') {
        dispatch(kitchenActions.setMode('edit'));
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
      {!presenting && <KitchenTopBar tablet={tablet} onToggleLeft={() => setLeftOpen((v) => !v)} onToggleRight={() => setRightOpen((v) => !v)} />}
      <Box sx={{ flex: 1, display: 'flex', minHeight: 0 }}>
        {!presenting &&
          (tablet ? (
            <Drawer open={leftOpen} onClose={() => setLeftOpen(false)} PaperProps={{ sx: { width: LEFT_W } }}><KitchenLeftPanel /></Drawer>
          ) : (
            <Box component="aside" sx={{ width: LEFT_W, flexShrink: 0, borderRight: 1, borderColor: 'divider', bgcolor: '#fff' }}><KitchenLeftPanel /></Box>
          ))}
        <Box sx={{ flex: 1, minWidth: 0, position: 'relative' }}>
          <KitchenViewer presentation={presenting} />
          {presenting && <KitchenPresentation />}
        </Box>
        {!presenting &&
          (tablet ? (
            <Drawer anchor="right" open={rightOpen} onClose={() => setRightOpen(false)} PaperProps={{ sx: { width: RIGHT_W } }}><KitchenRightPanel /></Drawer>
          ) : (
            <Box component="aside" sx={{ width: RIGHT_W, flexShrink: 0, borderLeft: 1, borderColor: 'divider', bgcolor: '#fff' }}><KitchenRightPanel /></Box>
          ))}
      </Box>
    </Stack>
  );
}
