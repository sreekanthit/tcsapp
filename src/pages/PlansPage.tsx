/** FLOOR PLANS: every customer's plan, and a start for a new one. */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Autocomplete, Box, Button, Card, CardActionArea, Chip, Grid, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import PlanIcon from '@mui/icons-material/SpaceDashboardOutlined';
import { useAppSelector } from '../hooks/store';
import { PageHeader } from '../components/common/PageHeader';
import { hasScale, planAreaSqft, roomKindInfo } from '../features/plan/plan';
import { formatDate } from '../utils/format';
import type { Customer, FloorPlan } from '../types';

export default function PlansPage() {
  const navigate = useNavigate();
  const plans = useAppSelector((s) => s.plans.items);
  const customers = useAppSelector((s) => s.customers.items);
  const [pick, setPick] = useState<Customer | null>(null);
  const list = useMemo(() => [...plans].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [plans]);
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? 'Customer';

  return (
    <Box>
      <PageHeader title="Floor plans" subtitle="Upload the customer's plan, mark the rooms, and design every room from its walls." />
      <Card sx={{ p: 2.5, mb: 3, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        <Box sx={{ width: 44, height: 44, borderRadius: '14px', display: 'grid', placeItems: 'center', bgcolor: 'rgba(176,141,87,0.12)', color: 'primary.main' }}>
          <PlanIcon />
        </Box>
        <Typography sx={{ fontWeight: 600, mr: 'auto' }}>Start or open a plan</Typography>
        <Autocomplete
          sx={{ width: 320 }}
          size="small"
          options={customers}
          value={pick}
          getOptionLabel={(c) => c.name}
          onChange={(_, c) => setPick(c)}
          renderInput={(p) => <TextField {...p} label="Customer" />}
        />
        <Button variant="contained" startIcon={<AddIcon />} disabled={!pick} onClick={() => pick && navigate(`/plan/${pick.id}`)}>
          Open floor plan
        </Button>
      </Card>

      {!list.length && <Typography color="text.secondary">No floor plans yet.</Typography>}
      <Grid container spacing={2.5}>
        {list.map((p) => (
          <Grid item xs={12} sm={6} lg={4} key={p.id}>
            <Card>
              <CardActionArea onClick={() => navigate(`/plan/${p.customerId}`)}>
                <PlanThumb plan={p} />
                <Box sx={{ p: 2 }}>
                  <Typography sx={{ fontWeight: 600 }}>{name(p.customerId)}</Typography>
                  <Typography variant="body2" color="text.secondary">{p.name}</Typography>
                  <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                    <Chip size="small" label={`${p.rooms.length} rooms`} />
                    {hasScale(p) && <Chip size="small" label={`${planAreaSqft(p).toLocaleString('en-IN')} sft`} />}
                    {p.rooms.some((r) => r.designs.length) && <Chip size="small" color="secondary" label={`${p.rooms.reduce((a, r) => a + r.designs.length, 0)} designs`} />}
                    <Chip size="small" label={`Updated ${formatDate(p.updatedAt)}`} variant="outlined" />
                  </Stack>
                </Box>
              </CardActionArea>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}

/** A small clean drawing of the traced rooms. */
export function PlanThumb({ plan, height = 180 }: { plan: FloorPlan; height?: number }) {
  const rooms = plan.rooms;
  const minX = rooms.length ? Math.min(...rooms.map((r) => r.x)) : 0;
  const minY = rooms.length ? Math.min(...rooms.map((r) => r.y)) : 0;
  const maxX = rooms.length ? Math.max(...rooms.map((r) => r.x + r.w)) : plan.imageW;
  const maxY = rooms.length ? Math.max(...rooms.map((r) => r.y + r.h)) : plan.imageH;
  const pad = Math.max(maxX - minX, maxY - minY) * 0.06;
  return (
    <Box sx={{ height, bgcolor: '#faf7f2', borderBottom: '1px solid', borderColor: 'divider' }}>
      {rooms.length ? (
        <svg width="100%" height="100%" viewBox={`${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`} preserveAspectRatio="xMidYMid meet">
          {rooms.map((r) => (
            <rect key={r.id} x={r.x} y={r.y} width={r.w} height={r.h} fill={roomKindInfo(r.kind).tint} stroke="#2b2a28" strokeWidth={(maxX - minX) / 260} />
          ))}
        </svg>
      ) : plan.image ? (
        <Box component="img" src={plan.image} alt="" sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      ) : null}
    </Box>
  );
}
