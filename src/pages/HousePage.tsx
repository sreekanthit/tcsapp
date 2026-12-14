/**
 * FULL HOUSE: every room of one customer (kitchen, wardrobes …) on one page.
 * Pick the rooms, open any room to edit its design, then create ONE quotation
 * with the house total and a page per room with its 3D picture and items.
 */
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Autocomplete, Box, Button, Card, CardActionArea, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider,
  Grid, InputAdornment, Stack, TextField, Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/EditOutlined';
import AddIcon from '@mui/icons-material/AddRounded';
import PdfIcon from '@mui/icons-material/PictureAsPdfOutlined';
import KitchenIcon from '@mui/icons-material/KitchenOutlined';
import WardrobeIcon from '@mui/icons-material/DoorSlidingOutlined';
import HomeIcon from '@mui/icons-material/HomeWorkOutlined';
import PlanIcon from '@mui/icons-material/SpaceDashboardOutlined';
import TvIcon from '@mui/icons-material/TvOutlined';
import TempleIcon from '@mui/icons-material/TempleHinduOutlined';
import CrockeryIcon from '@mui/icons-material/TableRestaurantOutlined';
import UtilityIcon from '@mui/icons-material/LocalLaundryServiceOutlined';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { KitchenThumb, WardrobeThumb } from '../components/kitchen/KitchenThumb';
import { saveQuotation } from '../features/projects/projectsSlice';
import { kitchenActions } from '../features/kitchen/kitchenSlice';
import { KIND_INFO, kindLabel } from '../features/kitchen/models';
import { hasScale, planAreaSqft } from '../features/plan/plan';
import { PlanThumb } from './PlansPage';
import { designerActions } from '../features/wardrobe/designerSlice';
import { WARDROBE_MODELS } from '../features/wardrobe/models';
import { combineRooms, roomBreakdown, roomFromProject } from '../features/pricing/house';
import { createHouseQuotation, downloadQuotationPdf } from '../components/quotation/quotationActions';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { setReturnTo } from '../utils/returnTo';
import { formatDate, formatINR } from '../utils/format';
import type { Project, Quotation, UnitKind } from '../types';

type NewKind = 'wardrobe' | UnitKind;
const NEW_KINDS: { kind: NewKind; label: string; icon: JSX.Element }[] = [
  { kind: 'kitchen', label: 'Kitchen', icon: <KitchenIcon /> },
  { kind: 'wardrobe', label: 'Wardrobe', icon: <WardrobeIcon /> },
  { kind: 'tv-unit', label: 'TV unit', icon: <TvIcon /> },
  { kind: 'puja-unit', label: 'Puja unit', icon: <TempleIcon /> },
  { kind: 'crockery', label: 'Crockery', icon: <CrockeryIcon /> },
  { kind: 'utility', label: 'Utility', icon: <UtilityIcon /> },
];

const isRoom = (p: Project) => !!p.kitchen || (p.roomType === 'Wardrobe' && !!p.config?.sections?.length);

export default function HousePage() {
  const { customerId } = useParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const notify = useNotify();
  const customers = useAppSelector((s) => s.customers.items);
  const projects = useAppSelector((s) => s.projects.items);
  const quotations = useAppSelector((s) => s.projects.quotations);
  const materials = useAppSelector((s) => s.materials.items);
  const rules = useAppSelector((s) => s.pricing.rules);
  const isAdmin = useAppSelector((s) => s.auth.user?.role === 'admin');
  const customer = customers.find((c) => c.id === customerId) ?? null;

  const rooms = useMemo(
    () => projects.filter((p) => p.customerId === customerId && isRoom(p)).sort((a, b) => (a.kitchen ? 0 : 1) - (b.kitchen ? 0 : 1) || a.createdAt.localeCompare(b.createdAt)),
    [projects, customerId],
  );
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [extra, setExtra] = useState(0);
  const [busy, setBusy] = useState(false);
  const [busyQuote, setBusyQuote] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newRoom, setNewRoom] = useState<{ kind: NewKind; name: string }>({ kind: 'wardrobe', name: '' });
  const plan = useAppSelector((s) => s.plans.items.find((p) => p.customerId === customerId));

  const chosen = rooms.filter((r) => !skipped.has(r.id));
  const maxExtra = isAdmin ? 100 : rules.maxDiscountPercent;
  const total = useMemo(() => combineRooms(chosen.map((p) => roomFromProject(p, rules, materials)), extra), [chosen, rules, materials, extra]);
  const houseQuotes = quotations.filter((q) => q.customerId === customerId && q.rooms?.length).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const toggle = (id: string) => {
    const next = new Set(skipped);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSkipped(next);
  };

  const edit = (p: Project) => {
    setReturnTo(`/house/${customerId}`);
    navigate(p.kitchen ? `/kitchen/${p.id}` : `/designer/${p.id}`);
  };

  const addRoom = () => {
    if (!customer) return;
    const name = newRoom.name.trim() || (newRoom.kind === 'wardrobe' ? 'Wardrobe' : KIND_INFO[newRoom.kind].label);
    setAddOpen(false);
    setReturnTo(`/house/${customer.id}`);
    if (newRoom.kind !== 'wardrobe') {
      dispatch(kitchenActions.newDesign({ customerId: customer.id, name, kind: newRoom.kind }));
      navigate('/kitchen');
    } else {
      dispatch(designerActions.newDesign({ customerId: customer.id, projectName: name, modelId: WARDROBE_MODELS[1].id }));
      navigate('/designer');
    }
  };

  const pdf = async (q: Quotation) => {
    const main = projects.find((p) => p.id === q.projectId);
    if (!main) return notify('The rooms of this quotation were deleted', 'error');
    setBusyQuote(q.id);
    try {
      await downloadQuotationPdf(q, main, customer ?? undefined, materials, rules, plan);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusyQuote(null);
    }
  };

  const create = async () => {
    if (chosen.length < 2) return;
    setBusy(true);
    try {
      const q = createHouseQuotation(chosen, rules, materials, quotations, extra);
      const res = await dispatch(saveQuotation({ quotation: q, isNew: true }));
      if (saveQuotation.rejected.match(res)) throw new Error(res.error.message ?? 'Could not save the quotation');
      const url = await downloadQuotationPdf(res.payload, chosen[0], customer ?? undefined, materials, rules, plan);
      if (url) await dispatch(saveQuotation({ quotation: { ...res.payload, pdfUrl: url }, isNew: false }));
      notify(`Full house quotation ${res.payload.number} created`, 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <PageHeader title="Full house" subtitle="Every room of one customer, edited one by one and quoted together." />

      <Autocomplete
        sx={{ maxWidth: 460, mb: 3 }}
        options={customers}
        value={customer}
        onChange={(_, c) => navigate(c ? `/house/${c.id}` : '/house')}
        getOptionLabel={(c) => `${c.name}${c.city ? ` · ${c.city}` : ''}`}
        renderInput={(p) => <TextField {...p} label="Customer" placeholder="Choose the customer" />}
      />

      {!customer ? (
        <Card sx={{ p: 5, textAlign: 'center', color: 'text.secondary' }}>
          <HomeIcon sx={{ fontSize: 44, mb: 1, color: 'secondary.main' }} />
          <Typography>Choose a customer to see all their rooms and make one quotation for the whole house.</Typography>
        </Card>
      ) : (
        <Grid container spacing={3}>
          <Grid item xs={12} md={8}>
            <Card sx={{ mb: 3, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, overflow: 'hidden' }}>
              <Box sx={{ width: { sm: 260 }, flexShrink: 0, cursor: 'pointer' }} onClick={() => navigate(`/plan/${customer.id}`)}>
                {plan ? (
                  <PlanThumb plan={plan} height={170} />
                ) : (
                  <Box sx={{ height: 170, display: 'grid', placeItems: 'center', bgcolor: '#faf7f2', color: 'secondary.main' }}><PlanIcon sx={{ fontSize: 46 }} /></Box>
                )}
              </Box>
              <Box sx={{ p: 2.5, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <Typography variant="overline" color="text.secondary">Floor plan</Typography>
                {plan ? (
                  <>
                    <Typography variant="h5">{plan.rooms.length} rooms{hasScale(plan) ? ` · ${planAreaSqft(plan).toLocaleString('en-IN')} sft` : ''}</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      {plan.rooms.reduce((a, r) => a + r.designs.filter((d) => rooms.some((p) => p.id === d.projectId)).length, 0)} designs placed on the plan. The quotation includes a measured plan page.
                    </Typography>
                  </>
                ) : (
                  <>
                    <Typography variant="h5">Start from the floor plan</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Upload the plan, mark the rooms, and design each room from its real walls.</Typography>
                  </>
                )}
                <Box><Button variant="contained" startIcon={<PlanIcon />} onClick={() => navigate(`/plan/${customer.id}`)}>{plan ? 'Open floor plan' : 'Upload floor plan'}</Button></Box>
              </Box>
            </Card>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
              <Typography variant="h6">{rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}</Typography>
              <Button startIcon={<AddIcon />} variant="outlined" onClick={() => { setNewRoom({ kind: rooms.some((r) => r.kitchen?.kind === 'kitchen') ? 'wardrobe' : 'kitchen', name: '' }); setAddOpen(true); }}>
                Add a room
              </Button>
            </Stack>
            <Grid container spacing={2}>
              {rooms.map((p) => {
                const b = roomBreakdown(p, rules, materials);
                const on = !skipped.has(p.id);
                return (
                  <Grid item xs={12} sm={6} key={p.id}>
                    <Card sx={{ borderWidth: on ? 2 : 1, borderColor: on ? 'secondary.main' : 'divider', opacity: on ? 1 : 0.6, transition: 'all .15s' }}>
                      <CardActionArea onClick={() => edit(p)}>
                        <Box sx={{ aspectRatio: '16 / 10', bgcolor: '#f3ede3', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
                          {p.thumbnail ? (
                            <Box component="img" src={p.thumbnail} alt={p.name} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : p.kitchen ? (
                            <KitchenThumb cfg={p.kitchen} materials={materials} />
                          ) : p.config?.sections?.length ? (
                            <WardrobeThumb cfg={p.config} materials={materials} />
                          ) : (
                            <WardrobeIcon sx={{ fontSize: 48, color: 'text.disabled' }} />
                          )}
                        </Box>
                      </CardActionArea>
                      <Stack direction="row" alignItems="center" spacing={1} sx={{ p: 1.5 }}>
                        <Checkbox checked={on} onChange={() => toggle(p.id)} color="secondary" inputProps={{ 'aria-label': `Include ${p.name}` }} sx={{ p: 0.5 }} />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography fontWeight={600} noWrap>{p.name}</Typography>
                          <Typography variant="body2" color="text.secondary">{p.kitchen ? kindLabel(p.kitchen) : p.roomType}</Typography>
                        </Box>
                        <Box sx={{ textAlign: 'right' }}>
                          <Typography fontWeight={700}>{formatINR(b.total)}</Typography>
                          <Button size="small" startIcon={<EditIcon fontSize="small" />} onClick={() => edit(p)} sx={{ mr: -1 }}>Edit design</Button>
                        </Box>
                      </Stack>
                    </Card>
                  </Grid>
                );
              })}
              {!rooms.length && (
                <Grid item xs={12}>
                  <Card sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>This customer has no rooms yet. Start from the floor plan, or add the kitchen, wardrobes, TV unit and puja unit one by one.</Card>
                </Grid>
              )}
            </Grid>
          </Grid>

          <Grid item xs={12} md={4}>
            <Card sx={{ p: 2.5, position: { md: 'sticky' }, top: { md: 88 } }}>
              <Typography variant="overline" color="text.secondary">Estimated amount</Typography>
              <Typography sx={{ fontSize: 34, fontWeight: 700, lineHeight: 1.1, fontFamily: '"Cormorant Garamond", serif' }}>{formatINR(total.total)}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {chosen.length} of {rooms.length} rooms, including fitting and GST
              </Typography>
              <Stack spacing={0.6} sx={{ mb: 2 }}>
                <Typography variant="caption" color="text.secondary">Rooms before fitting and GST</Typography>
                {chosen.map((p) => (
                  <Row key={p.id} label={p.name} value={formatINR(roomBreakdown(p, rules, materials).subtotal)} />
                ))}
                <Divider sx={{ my: 0.5 }} />
                <Row label="Rooms" value={formatINR(total.subtotal)} />
                <Row label={`Installation (${rules.installationPercent}%)`} value={formatINR(total.installation)} />
                {total.discount > 0 && <Row label="Discount" value={`- ${formatINR(total.discount)}`} />}
                <Row label={`GST (${rules.gstPercent}%)`} value={formatINR(total.gst)} />
              </Stack>
              <TextField
                label="Extra discount on the whole house"
                type="number"
                size="small"
                fullWidth
                value={extra}
                onChange={(e) => setExtra(Math.min(maxExtra, Math.max(0, Number(e.target.value) || 0)))}
                InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                helperText={isAdmin ? 'On top of each room’s own discount' : `Up to ${maxExtra}%, on top of each room’s own discount`}
                sx={{ mb: 2 }}
              />
              <Button fullWidth variant="contained" color="secondary" size="large" startIcon={busy ? <CircularProgress size={18} color="inherit" /> : <PdfIcon />} disabled={busy || chosen.length < 2} onClick={create}>
                Create full house quotation
              </Button>
              {chosen.length < 2 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Tick at least two rooms.</Typography>}

              {!!houseQuotes.length && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>Earlier full house quotations</Typography>
                  <Stack spacing={0.5}>
                    {houseQuotes.slice(0, 5).map((q) => (
                      <Stack key={q.id} direction="row" alignItems="center" spacing={1}>
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="body2" fontWeight={600}>{q.number}</Typography>
                          <Typography variant="caption" color="text.secondary">{formatDate(q.createdAt)} · {q.rooms?.length} rooms · {formatINR(q.breakdown.total)}</Typography>
                        </Box>
                        <Button size="small" onClick={() => pdf(q)} disabled={busyQuote === q.id} startIcon={<PdfIcon fontSize="small" />}>PDF</Button>
                      </Stack>
                    ))}
                  </Stack>
                </>
              )}
            </Card>
          </Grid>
        </Grid>
      )}

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Add a room for {customer?.name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1 }}>
              {NEW_KINDS.map((k) => {
                const on = newRoom.kind === k.kind;
                return (
                  <Box
                    key={k.kind}
                    onClick={() => setNewRoom({ ...newRoom, kind: k.kind })}
                    sx={{ p: 1.5, borderRadius: 3, cursor: 'pointer', textAlign: 'center', border: '1.5px solid', borderColor: on ? 'secondary.main' : 'divider', bgcolor: on ? 'rgba(176,141,87,0.08)' : '#fff', transition: '.15s', color: on ? 'text.primary' : 'text.secondary', '&:hover': { borderColor: 'secondary.light' } }}
                  >
                    <Box sx={{ color: on ? 'secondary.main' : 'inherit' }}>{k.icon}</Box>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{k.label}</Typography>
                  </Box>
                );
              })}
            </Box>
            <TextField
              label="Room name"
              autoFocus
              placeholder={newRoom.kind === 'wardrobe' ? 'e.g. Master bedroom wardrobe' : KIND_INFO[newRoom.kind].label}
              value={newRoom.name}
              onChange={(e) => setNewRoom({ ...newRoom, name: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && addRoom()}
            />
            <Typography variant="body2" color="text.secondary">The designer opens. Save the design there, then use the back arrow to come back here.</Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddOpen(false)}>Cancel</Button>
          <Button variant="contained" color="secondary" onClick={addRoom}>Open the designer</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="row" justifyContent="space-between" spacing={2}>
      <Typography variant="body2" color="text.secondary" noWrap>{label}</Typography>
      <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>{value}</Typography>
    </Stack>
  );
}
