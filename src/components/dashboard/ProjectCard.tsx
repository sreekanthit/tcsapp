/**
 * Project card with 3D thumbnail, used on the dashboard and in My Projects.
 */
import { kindLabel } from '../../features/kitchen/models';
import { useNavigate } from 'react-router-dom';
import { Box, Card, CardActionArea, Chip, Stack, Typography } from '@mui/material';
import WardrobeIcon from '@mui/icons-material/DoorSlidingOutlined';
import type { Project, ProjectStatus } from '../../types';
import { useAppSelector } from '../../hooks/store';
import { KitchenThumb, WardrobeThumb } from '../kitchen/KitchenThumb';
import { formatDate, formatINR } from '../../utils/format';
import { calculatePrice } from '../../features/pricing/engine';
import { calculateKitchenPrice } from '../../features/kitchen/pricing';

export const STATUS_COLOR: Record<ProjectStatus, string> = {
  Draft: '#9a8f80',
  'In Discussion': '#b7792b',
  Quoted: '#5b6f8a',
  Approved: '#4d7c5a',
  'In Production': '#7a5a8a',
  Completed: '#2b2a28',
};

export function ProjectCard({ project, footer }: { project: Project; footer?: React.ReactNode }) {
  const navigate = useNavigate();
  const customer = useAppSelector((s) => s.customers.items.find((c) => c.id === project.customerId));
  const rules = useAppSelector((s) => s.pricing.rules);
  const materials = useAppSelector((s) => s.materials.items);
  const isKitchen = !!project.kitchen;
  const isWardrobe = !isKitchen && project.roomType === 'Wardrobe';
  const canOpen = isWardrobe || isKitchen;
  const total = isKitchen
    ? calculateKitchenPrice(project.kitchen!, rules, materials, project.discountPercent).total
    : isWardrobe
      ? calculatePrice(project.config, rules, materials, project.discountPercent).total
      : 0;
  const openPath = isKitchen ? `/kitchen/${project.id}` : `/designer/${project.id}`;

  return (
    <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <CardActionArea onClick={() => canOpen && navigate(openPath)} disabled={!canOpen} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}>
        <Box sx={{ aspectRatio: '16/10', bgcolor: '#f3ede3', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
          {project.thumbnail ? (
            <img src={project.thumbnail} alt={project.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : project.kitchen ? (
            <KitchenThumb cfg={project.kitchen} materials={materials} />
          ) : project.config?.sections?.length ? (
            <WardrobeThumb cfg={project.config} materials={materials} />
          ) : (
            <WardrobeIcon sx={{ fontSize: 48, color: '#cbb994' }} />
          )}
        </Box>
        <Box sx={{ p: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
            <Typography sx={{ fontWeight: 600, lineHeight: 1.3 }}>{project.name}</Typography>
            <Chip size="small" label={project.status} sx={{ bgcolor: STATUS_COLOR[project.status], color: '#fff', height: 20, fontSize: 11 }} />
          </Stack>
          <Typography variant="body2" color="text.secondary">{customer?.name ?? 'No customer'} · {project.kitchen ? kindLabel(project.kitchen) : project.roomType}</Typography>
          <Stack direction="row" justifyContent="space-between" sx={{ mt: 1 }}>
            <Typography variant="caption" color="text.secondary">Updated {formatDate(project.updatedAt)}</Typography>
            {canOpen && <Typography variant="caption" sx={{ fontWeight: 700 }}>{formatINR(total)}</Typography>}
          </Stack>
        </Box>
      </CardActionArea>
      {footer}
    </Card>
  );
}
