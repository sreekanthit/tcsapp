/**
 * Main layout for all pages except the full-screen designer:
 * a charcoal sidebar with navigation and the page content on the right.
 * On tablets the sidebar collapses into a menu button.
 */
import { useEffect, useState, Suspense, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { AppErrorBoundary } from '../common/AppErrorBoundary';
import { Box, Chip, Collapse, Drawer, List, ListItemButton, ListItemIcon, ListItemText, Stack, Typography, useMediaQuery } from '@mui/material';
import WardrobeIcon from '@mui/icons-material/DoorSlidingOutlined';
import FolderIcon from '@mui/icons-material/FolderOutlined';
import PeopleIcon from '@mui/icons-material/PeopleOutline';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import KitchenIcon from '@mui/icons-material/KitchenOutlined';
import TvIcon from '@mui/icons-material/TvOutlined';
import TempleIcon from '@mui/icons-material/TempleHinduOutlined';
import HouseIcon from '@mui/icons-material/HomeWorkOutlined';
import PlanIcon from '@mui/icons-material/SpaceDashboardOutlined';
import HomeIcon from '@mui/icons-material/GridViewRounded';
import CrockeryIcon from '@mui/icons-material/TableRestaurantOutlined';
import UtilityIcon from '@mui/icons-material/LocalLaundryServiceOutlined';
import LeadsIcon from '@mui/icons-material/PhoneInTalkOutlined';
import CallsIcon from '@mui/icons-material/InsightsOutlined';
import OffersIcon from '@mui/icons-material/LocalOfferOutlined';
import BillingIcon from '@mui/icons-material/ReceiptLongOutlined';
import SiteIcon from '@mui/icons-material/EngineeringOutlined';
import FinanceIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import ChatIcon from '@mui/icons-material/ForumOutlined';
import AttendanceIcon from '@mui/icons-material/BadgeOutlined';
import ProcureIcon from '@mui/icons-material/LocalShippingOutlined';
import FunnelIcon from '@mui/icons-material/FilterAltOutlined';
import ConsultIcon from '@mui/icons-material/PeopleAltOutlined';
import SofaIcon from '@mui/icons-material/WeekendOutlined';
import CodeIcon from '@mui/icons-material/QrCode2Rounded';
import FollowIcon from '@mui/icons-material/EventRepeatOutlined';
import ReportIcon from '@mui/icons-material/BarChartRounded';
import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import ExpandIcon from '@mui/icons-material/ExpandMoreRounded';
import { Logo } from './Logo';
import { TopBar } from './TopBar';
import { useAppSelector } from '../../hooks/store';
import { journeyApi } from '../../features/journey/api';
import { brand } from '../../theme';
import { PageLoader } from '../../App';

const SIDEBAR_W = 248;

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  admin?: boolean;
  badge?: string;
}

/** The spec's main menu, in the order the customer journey runs. */
const MAIN: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: <HomeIcon /> },
  { to: '/leads', label: 'Leads', icon: <FunnelIcon /> },
  { to: '/consultations', label: 'Consultations', icon: <ConsultIcon /> },
  { to: '/site-visits', label: 'Site Visits', icon: <SiteIcon /> },
  { to: '/design-studio', label: 'Design Studio', icon: <SofaIcon /> },
  { to: '/code-generator', label: 'Code Generator', icon: <CodeIcon /> },
  { to: '/journey-quotations', label: 'Quotations', icon: <QuoteIcon /> },
  { to: '/follow-ups', label: 'Follow Ups', icon: <FollowIcon /> },
  { to: '/projects', label: 'Projects', icon: <FolderIcon /> },
  { to: '/customers', label: 'Clients', icon: <PeopleIcon /> },
  { to: '/reports', label: 'Reports', icon: <ReportIcon /> },
  { to: '/settings', label: 'Settings', icon: <SettingsIcon /> },
];

/** Everything else stays one click away under "More tools". */
const MORE: { title: string; items: NavItem[] }[] = [
  {
    title: 'Design tools',
    items: [
      { to: '/plans', label: 'Floor Plans', icon: <PlanIcon /> },
      { to: '/kitchen', label: 'Kitchen Designer', icon: <KitchenIcon /> },
      { to: '/designer', label: 'Wardrobe Designer', icon: <WardrobeIcon /> },
      { to: '/modules/tv-unit', label: 'TV Unit', icon: <TvIcon /> },
      { to: '/modules/pooja-unit', label: 'Puja Unit', icon: <TempleIcon /> },
      { to: '/modules/crockery', label: 'Crockery Unit', icon: <CrockeryIcon /> },
      { to: '/modules/utility', label: 'Utility', icon: <UtilityIcon /> },
      { to: '/house', label: 'Full House Quote', icon: <HouseIcon /> },
    ],
  },
  {
    title: 'Sales tools',
    items: [
      { to: '/leads/ai', label: 'AI Calling Leads', icon: <LeadsIcon />, badge: 'AI' },
      { to: '/calls', label: 'Calls Dashboard', icon: <CallsIcon /> },
      { to: '/offers', label: 'Offers', icon: <OffersIcon /> },
      { to: '/quotations', label: 'Design Quotes (old)', icon: <QuoteIcon /> },
      { to: '/billing', label: 'Billing & Invoices', icon: <BillingIcon /> },
    ],
  },
  {
    title: 'Operations',
    items: [
      { to: '/finance', label: 'Payments', icon: <FinanceIcon /> },
      { to: '/site-projects', label: 'Site Projects', icon: <SiteIcon /> },
      { to: '/procurement', label: 'Procurement', icon: <ProcureIcon /> },
      { to: '/team-chat', label: 'Team Chat', icon: <ChatIcon /> },
      { to: '/attendance', label: 'Attendance', icon: <AttendanceIcon /> },
    ],
  },
];
const MORE_PATHS = MORE.flatMap((g) => g.items.map((i) => i.to));

export function AppShell() {
  const tablet = useMediaQuery('(max-width:1100px)');
  const location = useLocation();
  const [open, setOpen] = useState(false);

  const sidebar = <Sidebar onNavigate={() => setOpen(false)} />;
  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: '#f7f5f1' }}>
      {tablet ? (
        <Drawer open={open} onClose={() => setOpen(false)} PaperProps={{ sx: { width: SIDEBAR_W, bgcolor: brand.charcoal } }}>
          {sidebar}
        </Drawer>
      ) : (
        <Box component="nav" sx={{ width: SIDEBAR_W, flexShrink: 0, background: `linear-gradient(180deg, ${brand.charcoal} 0%, #22211f 100%)`, position: 'sticky', top: 0, height: '100vh' }}>
          {sidebar}
        </Box>
      )}
      <Box component="main" sx={{ flex: 1, minWidth: 0 }}>
        <TopBar onMenu={tablet ? () => setOpen(true) : undefined} />
        <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1680, mx: 'auto' }} className="page-fade">
          {/* A failing screen shows its error with a Reload button; the menu stays usable. */}
          <AppErrorBoundary area="page" key={location.pathname}>
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </AppErrorBoundary>
        </Box>
      </Box>
    </Box>
  );
}

function Sidebar({ onNavigate }: { onNavigate: () => void }) {
  const user = useAppSelector((s) => s.auth.user);
  const location = useLocation();
  const leadBadge = useNewLeadCount();
  const [more, setMore] = useState(() => MORE_PATHS.some((p) => p !== '/' && location.pathname.startsWith(p)));

  const item = (n: NavItem, small = false) =>
    n.admin && user?.role !== 'admin' ? null : (
      <ListItemButton
        key={n.to}
        component={NavLink}
        to={n.to}
        end={n.to === '/' || n.to === '/leads'}
        onClick={onNavigate}
        sx={{
          position: 'relative',
          borderRadius: '10px',
          mx: 1.5,
          mb: 0.25,
          py: small ? 0.45 : 0.75,
          color: 'rgba(255,255,255,0.68)',
          transition: 'background-color .18s, color .18s',
          '& .MuiListItemIcon-root': { color: 'inherit', minWidth: 34, '& svg': { fontSize: small ? 18 : 20 } },
          '&.active': {
            bgcolor: 'rgba(217,199,167,0.14)',
            color: '#fff',
            '& .MuiListItemIcon-root': { color: brand.beige },
            '&::before': { content: '""', position: 'absolute', left: -12, top: 8, bottom: 8, width: 3, borderRadius: 3, bgcolor: brand.gold },
          },
          '&:hover': { bgcolor: 'rgba(255,255,255,0.06)', color: '#fff' },
        }}
      >
        <ListItemIcon>{n.icon}</ListItemIcon>
        <ListItemText primary={n.label} primaryTypographyProps={{ fontSize: small ? 12.5 : 13.5, fontWeight: 500 }} />
        {n.to === '/leads' && leadBadge > 0 && <Chip size="small" label={leadBadge} sx={{ height: 19, minWidth: 26, fontSize: 10.5, fontWeight: 700, bgcolor: '#c9a063', color: '#2b2a28' }} />}
        {n.badge && <Chip size="small" label={n.badge} sx={{ height: 17, fontSize: 9.5, bgcolor: 'rgba(255,255,255,0.12)', color: '#fff' }} />}
      </ListItemButton>
    );

  return (
    <Stack sx={{ height: '100%', color: '#fff' }}>
      <Box sx={{ px: 2.5, pt: 2.6, pb: 2 }}>
        <Logo light />
      </Box>
      <List dense sx={{ flex: 1, overflowY: 'auto' }} className="scroll-panel">
        {MAIN.map((n) => item(n))}
        <ListItemButton onClick={() => setMore((m) => !m)} sx={{ mx: 1.5, mt: 1, borderRadius: '10px', py: 0.6, color: 'rgba(255,255,255,0.5)', '&:hover': { color: '#fff' } }}>
          <ListItemText primary="More tools" primaryTypographyProps={{ fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase' }} />
          <ExpandIcon sx={{ fontSize: 18, transform: more ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
        </ListItemButton>
        <Collapse in={more}>
          {MORE.map((g) => (
            <Box key={g.title} sx={{ mb: 0.5 }}>
              <Typography sx={{ display: 'block', px: 3, mt: 1, mb: 0.3, fontSize: 10.5, color: 'rgba(255,255,255,0.34)', letterSpacing: 0.5, textTransform: 'uppercase' }}>{g.title}</Typography>
              {g.items.map((n) => item(n, true))}
            </Box>
          ))}
        </Collapse>
      </List>
      <SidebarRoom />
    </Stack>
  );
}

/** The warm room picture at the foot of the menu, as in the cover design (drawn, so it works offline). */
function SidebarRoom() {
  return (
    <Box sx={{ m: 1.5, mt: 0.5, borderRadius: '12px', overflow: 'hidden', flex: 'none', display: { xs: 'none', md: 'block' }, '@media (max-height: 760px)': { display: 'none' } }}>
      <svg viewBox="0 0 220 110" width="100%" style={{ display: 'block' }} aria-hidden="true">
        <defs>
          <linearGradient id="sbWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4a443c" /><stop offset="1" stopColor="#3a352f" /></linearGradient>
          <linearGradient id="sbFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7a6248" /><stop offset="1" stopColor="#5c4936" /></linearGradient>
          <radialGradient id="sbGlow" cx="0.5" cy="0" r="0.8"><stop offset="0" stopColor="#f3d9a4" stopOpacity="0.55" /><stop offset="1" stopColor="#f3d9a4" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="220" height="110" fill="url(#sbWall)" />
        <rect y="84" width="220" height="26" fill="url(#sbFloor)" />
        <rect x="14" y="14" width="74" height="70" rx="2" fill="#d9c7a7" />
        {[0, 1, 2, 3].map((i) => <rect key={i} x={16 + i * 17.8} y="16" width="16.6" height="66" fill={i % 2 ? '#cdb893' : '#d6c29f'} />)}
        {[0, 1, 2, 3].map((i) => <rect key={i} x={29 + i * 17.8} y="42" width="1.4" height="12" fill="#6a5a44" />)}
        <rect x="14" y="10" width="74" height="4" fill="#f2dfb6" opacity="0.8" />
        <rect x="104" y="58" width="96" height="22" rx="5" fill="#b9a688" />
        <rect x="100" y="50" width="104" height="14" rx="5" fill="#c9b796" />
        <rect x="112" y="62" width="34" height="12" rx="3" fill="#d8c8aa" />
        <rect x="150" y="62" width="34" height="12" rx="3" fill="#d8c8aa" />
        <rect x="128" y="20" width="44" height="22" fill="#2b2a28" stroke="#c9a063" strokeWidth="1.5" />
        <circle cx="200" cy="8" r="34" fill="url(#sbGlow)" />
        <line x1="200" y1="0" x2="200" y2="16" stroke="#c9a063" strokeWidth="1" />
        <circle cx="200" cy="18" r="3" fill="#f6e2b8" />
      </svg>
    </Box>
  );
}

/** Leads waiting at the first stage, for the gold badge on "Leads". */
function useNewLeadCount() {
  const backend = useAppSelector((s) => s.auth.backend);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (backend !== 'server') return;
    let live = true;
    const load = () => journeyApi.leads({ filter: 'new' }).then((r) => live && setN(r.counts?.new ?? 0)).catch(() => undefined);
    void load();
    const t = setInterval(load, 120000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [backend]);
  return n;
}
