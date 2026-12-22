/**
 * Dashboard: one tab per area, each showing only its own cards and table:
 * Lead journey (first), Sales (leads insight), Payments, Site projects, Procurement, Attendance,
 * Communication and Design studio (quick actions, key numbers, recent projects).
 */
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, ButtonBase, Card, CardActionArea, Grid, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import FolderIcon from '@mui/icons-material/FolderOutlined';
import WardrobeIcon from '@mui/icons-material/DoorSlidingOutlined';
import KitchenIcon from '@mui/icons-material/KitchenOutlined';
import PlanIcon from '@mui/icons-material/SpaceDashboardOutlined';
import AgentIcon from '@mui/icons-material/AutoAwesomeOutlined';
import CrockeryIcon from '@mui/icons-material/TableRestaurantOutlined';
import UtilityIcon from '@mui/icons-material/LocalLaundryServiceOutlined';
import HouseIcon from '@mui/icons-material/HomeWorkOutlined';
import PeopleIcon from '@mui/icons-material/PeopleOutline';
import TvIcon from '@mui/icons-material/TvOutlined';
import TempleIcon from '@mui/icons-material/TempleHinduOutlined';
import PaletteIcon from '@mui/icons-material/PaletteOutlined';
import PriceIcon from '@mui/icons-material/CurrencyRupeeRounded';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import ArrowIcon from '@mui/icons-material/ArrowForwardRounded';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { NewDesignDialog } from '../components/dashboard/NewDesignDialog';
import { ProjectCard } from '../components/dashboard/ProjectCard';
import { LeadsInsight } from '../components/dashboard/LeadsInsight';
import { JourneyDashboard } from '../components/dashboard/JourneyDashboard';
import { GettingStarted } from '../components/dashboard/GettingStarted';
import { BRAND } from '../features/brand';
import JourneyIcon from '@mui/icons-material/AltRouteRounded';
import { AttendanceOverview, CommunicationOverview, PaymentsOverview, ProcurementOverview, ProjectsOverview } from '../components/dashboard/ModuleOverviews';
import SalesIcon from '@mui/icons-material/TrendingUpRounded';
import PayIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import SiteIcon from '@mui/icons-material/ConstructionOutlined';
import CartIcon from '@mui/icons-material/ShoppingCartOutlined';
import BadgeIcon from '@mui/icons-material/BadgeOutlined';
import ChatIcon from '@mui/icons-material/ForumOutlined';
import StudioIcon from '@mui/icons-material/DesignServicesOutlined';
import { designerActions } from '../features/wardrobe/designerSlice';
import { kitchenActions } from '../features/kitchen/kitchenSlice';
import { formatINR } from '../utils/format';
import { brand } from '../theme';

interface Tile {
  title: string;
  text: string;
  icon: ReactNode;
  onClick: () => void;
  adminOnly?: boolean;
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const projects = useAppSelector((s) => s.projects.items);
  const quotations = useAppSelector((s) => s.projects.quotations);
  const customers = useAppSelector((s) => s.customers.items);
  const materials = useAppSelector((s) => s.materials.items);
  const [newOpen, setNewOpen] = useState(false);
  const [section, setSection] = useState<Area>(() => {
    const saved = localStorage.getItem('tcs.dashboard.area');
    return AREAS.some((a) => a.id === saved) ? (saved as Area) : 'journey';
  });
  const pickSection = (v: Area) => {
    setSection(v);
    try { localStorage.setItem('tcs.dashboard.area', v); } catch { /* private mode */ }
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const estimated = quotations.filter((q) => q.status === 'Estimated').reduce((a, q) => a + q.breakdown.total, 0);
  const approved = quotations.filter((q) => q.status === 'Approved').reduce((a, q) => a + q.breakdown.total, 0);

  const startUnit = (kind: 'kitchen' | 'tv-unit' | 'puja-unit' | 'crockery' | 'utility') => {
    dispatch(kitchenActions.newDesign({ kind }));
    navigate('/kitchen');
  };

  const design: Tile[] = [
    { title: 'Kitchen', text: 'L, U, straight and parallel, box by box', icon: <KitchenIcon />, onClick: () => startUnit('kitchen') },
    {
      title: 'Wardrobe',
      text: 'Hinged, sliding and walk-in with loft',
      icon: <WardrobeIcon />,
      onClick: () => {
        dispatch(designerActions.newDesign({ customerId: null, projectName: 'Untitled wardrobe design' }));
        navigate('/designer');
      },
    },
    { title: 'TV Unit', text: 'Console, TV panel and showcases', icon: <TvIcon />, onClick: () => startUnit('tv-unit') },
    { title: 'Puja Unit', text: 'Lit mandir niche with drawers', icon: <TempleIcon />, onClick: () => startUnit('puja-unit') },
    { title: 'Crockery Unit', text: 'Drawers below, glass display above', icon: <CrockeryIcon />, onClick: () => startUnit('crockery') },
    { title: 'Utility', text: 'Washing machine, sink and storage', icon: <UtilityIcon />, onClick: () => startUnit('utility') },
  ];

  const business: Tile[] = [
    { title: 'Customers', text: `${customers.length} customer${customers.length === 1 ? '' : 's'}`, icon: <PeopleIcon />, onClick: () => navigate('/customers') },
    { title: 'My Projects', text: `${projects.length} saved design${projects.length === 1 ? '' : 's'}`, icon: <FolderIcon />, onClick: () => navigate('/projects') },
    { title: 'Full House Quote', text: 'Every room on one quotation', icon: <HouseIcon />, onClick: () => navigate('/house') },
    { title: 'Quotations', text: `${quotations.length} quotation${quotations.length === 1 ? '' : 's'}`, icon: <QuoteIcon />, onClick: () => navigate('/quotations') },
    { title: 'Material Catalogue', text: `${materials.length} laminates & finishes`, icon: <PaletteIcon />, onClick: () => navigate('/materials') },
    { title: 'Price Management', text: 'Base rates, hardware, GST', icon: <PriceIcon />, onClick: () => navigate('/pricing'), adminOnly: true },
  ];

  const tileGrid = (list: Tile[], md = 4) => (
    <Grid container spacing={2}>
      {list
        .filter((t) => !t.adminOnly || user?.role === 'admin')
        .map((t) => (
          <Grid item xs={12} sm={6} md={md} key={t.title}>
            <Card className="lift" sx={{ height: '100%' }}>
              <CardActionArea onClick={t.onClick} sx={{ p: 2.5, height: '100%', display: 'flex', alignItems: 'center', gap: 2, justifyContent: 'flex-start' }}>
                <Box sx={{ width: 46, height: 46, flexShrink: 0, borderRadius: '14px', display: 'grid', placeItems: 'center', bgcolor: brand.cream, color: brand.gold }}>{t.icon}</Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600 }}>{t.title}</Typography>
                  <Typography variant="body2" color="text.secondary" noWrap>{t.text}</Typography>
                </Box>
                <ArrowIcon className="arrow" sx={{ color: brand.sand, transition: 'transform .2s' }} />
              </CardActionArea>
            </Card>
          </Grid>
        ))}
    </Grid>
  );

  const recent = [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);

  const studio = (
    <Stack spacing={4}>
      {/* ---------- Hero ---------- */}
      <Card sx={{ p: { xs: 3, md: 4 }, border: 0, color: '#fff', background: `linear-gradient(120deg, ${brand.charcoal} 0%, #4a3f32 70%, #7a6448 100%)`, position: 'relative', overflow: 'hidden' }}>
        <Box sx={{ position: 'absolute', right: -40, top: -40, width: 260, height: 260, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.08)' }} />
        <Box sx={{ position: 'absolute', right: 40, bottom: -90, width: 220, height: 220, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.08)' }} />
        <Box sx={{ position: 'absolute', right: { md: 40, lg: 72 }, top: '50%', transform: 'translateY(-50%)', display: { xs: 'none', md: 'block' }, opacity: 0.9 }}>
          <HeroPlan />
        </Box>
        <Typography variant="overline" sx={{ color: brand.beige }}>{BRAND.name}</Typography>
        <Typography variant="h3" sx={{ fontSize: { xs: 32, md: 42 }, mt: 0.5, mb: 1 }}>Live 3D Interior Designer</Typography>
        <Typography sx={{ opacity: 0.75, maxWidth: 560, mb: 3 }}>
          Start from the customer's floor plan, design every room in 3D in front of them, and share one full house quotation in minutes.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <Button variant="contained" color="secondary" size="large" startIcon={<PlanIcon />} onClick={() => navigate('/plans')}>
            Start from a floor plan
          </Button>
          <Button variant="contained" color="secondary" size="large" startIcon={<AgentIcon />} onClick={() => navigate('/design-agent')}>
            Design Agent
          </Button>
          <Button variant="outlined" size="large" startIcon={<AddIcon />} sx={{ color: '#fff', borderColor: 'rgba(255,255,255,0.35)', '&:hover': { borderColor: '#fff', bgcolor: 'rgba(255,255,255,0.06)' } }} onClick={() => setNewOpen(true)}>
            New customer design
          </Button>
        </Stack>
      </Card>

      {/* ---------- Key numbers ---------- */}
      {/* (wrapped in a Box: the page Stack would wipe the grid's negative margins) */}
      <Box>
      <Grid container spacing={2}>
        <Stat label="Active projects" value={String(projects.filter((p) => p.status !== 'Completed').length)} />
        <Stat label="Customers" value={String(customers.length)} />
        <Stat label="Estimated quotations" value={formatINR(estimated)} hint="Awaiting approval" />
        <Stat label="Approved business" value={formatINR(approved)} hint="Approved quotations" />
      </Grid>
      </Box>

      {/* ---------- Studio ---------- */}
      <Box>
        <Typography variant="h5" sx={{ mb: 0.5 }}>Design studio</Typography>
        <Typography color="text.secondary" sx={{ mb: 2 }}>Every unit opens in the same 3D designer, with sizes in feet and inches.</Typography>
        {tileGrid(design)}
      </Box>

      <Box>
        <Typography variant="h5" sx={{ mb: 2 }}>Business</Typography>
        {tileGrid(business)}
      </Box>

      {/* ---------- Recent projects ---------- */}
      <Box>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Typography variant="h5">Recent projects</Typography>
          {projects.length > 0 && <Button endIcon={<ArrowIcon />} onClick={() => navigate('/projects')}>View all</Button>}
        </Stack>
        {recent.length === 0 ? (
          <Card sx={{ p: 4, textAlign: 'center' }}>
            <Typography color="text.secondary" sx={{ mb: 2 }}>No projects yet. Start your first customer design.</Typography>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setNewOpen(true)}>New customer design</Button>
          </Card>
        ) : (
          <Grid container spacing={2}>
            {recent.map((p) => (
              <Grid item xs={12} sm={6} lg={3} key={p.id}>
                <ProjectCard project={p} />
              </Grid>
            ))}
          </Grid>
        )}
      </Box>

    </Stack>
  );

  const area = AREAS.find((a) => a.id === section) ?? AREAS[0];
  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="overline" color="text.secondary">{greeting}, {user?.name?.split(' ')[0]}</Typography>
        <Typography variant="h4" sx={{ fontSize: { xs: 26, md: 32 } }}>{area.title}</Typography>
        <Typography color="text.secondary">{area.sub}</Typography>
      </Box>
      <GettingStarted />
      {/* One tab per area, so each part of the business has its own screen. */}
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', pb: 2, borderBottom: `1px solid ${brand.line}` }}>
        {AREAS.map((a) => {
          const on = a.id === section;
          return (
            <ButtonBase
              key={a.id}
              onClick={() => pickSection(a.id)}
              sx={{
                display: 'flex', alignItems: 'center', gap: 0.8, px: 1.8, py: 1, borderRadius: 2.5, fontSize: 14, fontWeight: 600,
                color: on ? '#fff' : brand.ink, bgcolor: on ? brand.charcoal : '#fff', border: `1px solid ${on ? brand.charcoal : brand.line}`,
                transition: 'background-color .15s', '&:hover': { bgcolor: on ? brand.charcoal : brand.ivory }, '& svg': { fontSize: 19, color: on ? brand.beige : brand.gold },
              }}
            >
              {a.icon}{a.label}
            </ButtonBase>
          );
        })}
      </Box>
      <Box key={section} className="page-fade">
        {section === 'journey' && <JourneyDashboard />}
        {section === 'insight' && <LeadsInsight />}
        {section === 'payments' && <PaymentsOverview />}
        {section === 'projects' && <ProjectsOverview />}
        {section === 'procurement' && <ProcurementOverview />}
        {section === 'attendance' && <AttendanceOverview />}
        {section === 'communication' && <CommunicationOverview />}
        {section === 'studio' && studio}
      </Box>
      <NewDesignDialog open={newOpen} onClose={() => setNewOpen(false)} />
    </Stack>
  );
}

type Area = 'journey' | 'insight' | 'payments' | 'projects' | 'procurement' | 'attendance' | 'communication' | 'studio';
const AREAS: { id: Area; label: string; title: string; sub: string; icon: ReactNode }[] = [
  { id: 'journey', label: 'Lead Journey', title: 'Lead journey', sub: 'Funnel, today\'s follow-ups, recent activity and conversion.', icon: <JourneyIcon /> },
  { id: 'insight', label: 'Sales', title: 'Sales and leads', sub: 'Leads, sales owners and monthly goals.', icon: <SalesIcon /> },
  { id: 'studio', label: 'Design studio', title: 'Design studio', sub: 'Start a design, quotations and recent projects.', icon: <StudioIcon /> },
  { id: 'payments', label: 'Payments', title: 'Payments', sub: 'Money in from clients and money out to vendors.', icon: <PayIcon /> },
  { id: 'projects', label: 'Site projects', title: 'Site projects', sub: 'Progress of every confirmed order.', icon: <SiteIcon /> },
  { id: 'procurement', label: 'Procurement', title: 'Procurement', sub: 'Purchase requests, orders and deliveries.', icon: <CartIcon /> },
  { id: 'attendance', label: 'Attendance', title: 'Attendance', sub: "Today's team at a glance.", icon: <BadgeIcon /> },
  { id: 'communication', label: 'Communication', title: 'Communication', sub: 'Team chat and WhatsApp from leads.', icon: <ChatIcon /> },
];

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Grid item xs={6} md={3}>
      <Card sx={{ p: 2.5, height: '100%' }}>
        <Typography variant="overline" color="text.secondary">{label}</Typography>
        <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 30, fontWeight: 700, lineHeight: 1.2 }}>{value}</Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </Card>
    </Grid>
  );
}

/** A small line drawing of a floor plan for the welcome card. */
function HeroPlan() {
  const line = 'rgba(255,255,255,0.55)';
  const gold = brand.beige;
  return (
    <svg width="300" height="190" viewBox="0 0 300 190" fill="none" aria-hidden>
      <rect x="1" y="1" width="298" height="188" rx="4" stroke={line} strokeWidth="2" />
      <path d="M1 92h120M121 1v188M121 120h80M201 1v119M201 60h98M240 120v69" stroke={line} strokeWidth="1.5" />
      <rect x="205" y="64" width="90" height="12" fill={gold} fillOpacity="0.55" />
      <rect x="283" y="64" width="12" height="52" fill={gold} fillOpacity="0.55" />
      <rect x="6" y="6" width="10" height="80" fill="rgba(255,255,255,0.22)" />
      <rect x="6" y="98" width="10" height="86" fill="rgba(255,255,255,0.22)" />
      <rect x="140" y="6" width="44" height="8" fill="rgba(255,255,255,0.22)" />
      <text x="230" y="100" fill="#fff" fontSize="9" fontFamily="Inter" letterSpacing="1">KITCHEN</text>
      <text x="36" y="50" fill="#fff" fontSize="9" fontFamily="Inter" letterSpacing="1">BEDROOM</text>
      <text x="140" y="70" fill="#fff" fontSize="9" fontFamily="Inter" letterSpacing="1">LIVING</text>
      <text x="36" y="144" fill="#fff" fontSize="9" fontFamily="Inter" letterSpacing="1">MASTER</text>
      <path d="M205 132h90" stroke={gold} strokeWidth="1" />
      <path d="M205 128v8M295 128v8" stroke={gold} strokeWidth="1" />
      <rect x="232" y="125" width="36" height="14" rx="7" fill={brand.charcoal} stroke={gold} />
      <text x="250" y="135" fill="#fff" fontSize="8" textAnchor="middle" fontFamily="Inter">11' 0"</text>
    </svg>
  );
}
