/**
 * Main layout for all pages except the full-screen designer:
 * a charcoal sidebar with navigation and the page content on the right.
 * On tablets the sidebar collapses into a menu button.
 */
import { BRAND } from '../../features/brand';
import { useState, Suspense, type ReactNode } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Avatar, Box, Chip, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText, Stack, Tooltip, Typography, useMediaQuery } from '@mui/material';
import WardrobeIcon from '@mui/icons-material/DoorSlidingOutlined';
import FolderIcon from '@mui/icons-material/FolderOutlined';
import PeopleIcon from '@mui/icons-material/PeopleOutline';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import PaletteIcon from '@mui/icons-material/PaletteOutlined';
import PriceIcon from '@mui/icons-material/CurrencyRupeeRounded';
import AdminIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import KitchenIcon from '@mui/icons-material/KitchenOutlined';
import TvIcon from '@mui/icons-material/TvOutlined';
import TempleIcon from '@mui/icons-material/TempleHinduOutlined';
import LogoutIcon from '@mui/icons-material/LogoutRounded';
import MenuIcon from '@mui/icons-material/MenuRounded';
import HouseIcon from '@mui/icons-material/HomeWorkOutlined';
import PlanIcon from '@mui/icons-material/SpaceDashboardOutlined';
import HomeIcon from '@mui/icons-material/GridViewRounded';
import CrockeryIcon from '@mui/icons-material/TableRestaurantOutlined';
import UtilityIcon from '@mui/icons-material/LocalLaundryServiceOutlined';
import LeadsIcon from '@mui/icons-material/PhoneInTalkOutlined';
import CallsIcon from '@mui/icons-material/InsightsOutlined';
import OffersIcon from '@mui/icons-material/LocalOfferOutlined';
import BillingIcon from '@mui/icons-material/ReceiptLongOutlined';
import CallSetupIcon from '@mui/icons-material/SupportAgentOutlined';
import SiteIcon from '@mui/icons-material/EngineeringOutlined';
import FinanceIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import ChatIcon from '@mui/icons-material/ForumOutlined';
import AttendanceIcon from '@mui/icons-material/BadgeOutlined';
import ProcureIcon from '@mui/icons-material/LocalShippingOutlined';
import { Logo } from './Logo';
import NewIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { openWhatsNew } from '../common/WhatsNewDialog';
import { APP_VERSION } from '../../features/app/whatsNew';
import { useAppDispatch, useAppSelector } from '../../hooks/store';
import { authActions } from '../../features/app/authSlice';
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

const GROUPS: { title?: string; items: NavItem[] }[] = [
  { items: [{ to: '/', label: 'Dashboard', icon: <HomeIcon /> }] },
  {
    title: 'Design',
    items: [
      { to: '/plans', label: 'Floor Plans', icon: <PlanIcon />, badge: 'New' },
      { to: '/kitchen', label: 'Kitchen Designer', icon: <KitchenIcon /> },
      { to: '/designer', label: 'Wardrobe Designer', icon: <WardrobeIcon /> },
      { to: '/modules/tv-unit', label: 'TV Unit', icon: <TvIcon /> },
      { to: '/modules/pooja-unit', label: 'Puja Unit', icon: <TempleIcon /> },
      { to: '/modules/crockery', label: 'Crockery Unit', icon: <CrockeryIcon /> },
      { to: '/modules/utility', label: 'Utility', icon: <UtilityIcon /> },
    ],
  },
  {
    title: 'Sales',
    items: [
      { to: '/customers', label: 'Customers', icon: <PeopleIcon /> },
      { to: '/leads', label: 'Leads & Follow-ups', icon: <LeadsIcon />, badge: 'AI' },
      { to: '/calls', label: 'Calls Dashboard', icon: <CallsIcon /> },
      { to: '/offers', label: 'Offers', icon: <OffersIcon /> },
      { to: '/projects', label: 'My Projects', icon: <FolderIcon /> },
      { to: '/house', label: 'Full House Quote', icon: <HouseIcon /> },
      { to: '/quotations', label: 'Quotations', icon: <QuoteIcon /> },
      { to: '/billing', label: 'Billing & Invoices', icon: <BillingIcon /> },
    ],
  },
  {
    title: 'Operations',
    items: [
      { to: '/finance', label: 'Payments', icon: <FinanceIcon /> },
      { to: '/site-projects', label: 'Site Projects', icon: <SiteIcon /> },
      { to: '/procurement', label: 'Procurement', icon: <ProcureIcon /> },
      { to: '/team-chat', label: 'Team Chat', icon: <ChatIcon />, badge: 'New' },
      { to: '/attendance', label: 'Attendance', icon: <AttendanceIcon />, badge: 'New' },
    ],
  },
  {
    title: 'Setup',
    items: [
      { to: '/materials', label: 'Material Catalogue', icon: <PaletteIcon /> },
      { to: '/pricing', label: 'Price Management', icon: <PriceIcon />, admin: true },
      { to: '/calling-settings', label: 'AI Calling Setup', icon: <CallSetupIcon />, admin: true },
      { to: '/admin', label: 'Administration', icon: <AdminIcon />, admin: true },
    ],
  },
];

export function AppShell() {
  const tablet = useMediaQuery('(max-width:1100px)');
  const [open, setOpen] = useState(false);

  const sidebar = <Sidebar onNavigate={() => setOpen(false)} />;
  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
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
        {tablet && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1, borderBottom: 1, borderColor: 'divider', bgcolor: '#fff' }}>
            <IconButton onClick={() => setOpen(true)} aria-label="Open menu">
              <MenuIcon />
            </IconButton>
            <Logo />
          </Box>
        )}
        <Box sx={{ p: { xs: 2, md: 5 }, maxWidth: 1440, mx: 'auto' }} className="page-fade">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </Box>
      </Box>
    </Box>
  );
}

function Sidebar({ onNavigate }: { onNavigate: () => void }) {
  const user = useAppSelector((s) => s.auth.user);
  const backend = useAppSelector((s) => s.auth.backend);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const item = (n: NavItem) =>
    n.admin && user?.role !== 'admin' ? null : (
      <ListItemButton
        key={n.to}
        component={NavLink}
        to={n.to}
        end={n.to === '/'}
        onClick={onNavigate}
        sx={{
          position: 'relative',
          borderRadius: '10px',
          mx: 1.5,
          mb: 0.25,
          py: 0.7,
          color: 'rgba(255,255,255,0.66)',
          transition: 'background-color .18s, color .18s',
          '& .MuiListItemIcon-root': { color: 'inherit', minWidth: 34, '& svg': { fontSize: 20 } },
          '&.active': {
            bgcolor: 'rgba(217,199,167,0.13)',
            color: '#fff',
            '& .MuiListItemIcon-root': { color: brand.beige },
            '&::before': { content: '""', position: 'absolute', left: -12, top: 8, bottom: 8, width: 3, borderRadius: 3, bgcolor: brand.gold },
          },
          '&:hover': { bgcolor: 'rgba(255,255,255,0.06)', color: '#fff' },
        }}
      >
        <ListItemIcon>{n.icon}</ListItemIcon>
        <ListItemText primary={n.label} primaryTypographyProps={{ fontSize: 13.5, fontWeight: 500 }} />
        {n.badge && <Chip size="small" label={n.badge} sx={{ height: 18, fontSize: 10, bgcolor: brand.gold, color: '#fff' }} />}
      </ListItemButton>
    );

  return (
    <Stack sx={{ height: '100%', color: '#fff' }}>
      <Box sx={{ px: 2.5, py: 3 }}>
        <Logo light />
        <Typography sx={{ mt: 1, ml: 0.3, fontSize: 11.5, color: 'rgba(255,255,255,0.55)', letterSpacing: 0.4 }}>{BRAND.phone}</Typography>
      </Box>
      <List dense sx={{ flex: 1, overflowY: 'auto' }} className="scroll-panel">
        {GROUPS.map((g, i) => (
          <Box key={i} sx={{ mb: 1 }}>
            {g.title && (
              <Typography variant="overline" sx={{ display: 'block', px: 3, mt: 1.5, mb: 0.5, color: 'rgba(255,255,255,0.36)' }}>
                {g.title}
              </Typography>
            )}
            {g.items.map(item)}
          </Box>
        ))}
      </List>
      <ListItemButton
        onClick={() => { openWhatsNew(); onNavigate(); }}
        sx={{ borderRadius: '10px', mx: 1.5, mb: 1, py: 0.6, color: 'rgba(255,255,255,0.66)', '& .MuiListItemIcon-root': { color: brand.beige, minWidth: 34, '& svg': { fontSize: 19 } }, '&:hover': { bgcolor: 'rgba(255,255,255,0.06)', color: '#fff' } }}
      >
        <ListItemIcon><NewIcon /></ListItemIcon>
        <ListItemText primary="What's new" secondary={`Version ${APP_VERSION}`} primaryTypographyProps={{ fontSize: 13, fontWeight: 500 }} secondaryTypographyProps={{ fontSize: 10.5, color: 'rgba(255,255,255,0.4)' }} />
      </ListItemButton>
      <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)' }} />
      <Stack direction="row" alignItems="center" spacing={1.2} sx={{ p: 2 }}>
        <Avatar sx={{ bgcolor: brand.gold, width: 34, height: 34, fontSize: 14 }}>{user?.name?.[0] ?? '?'}</Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 13, fontWeight: 600 }}>{user?.name}</Typography>
          <Stack direction="row" spacing={0.6} alignItems="center">
            <Typography sx={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', textTransform: 'capitalize' }}>{user?.role}</Typography>
            <Tooltip title={backend === 'server' ? 'Connected to the database server' : 'Demo mode: data is saved in this browser only'}>
              <Chip size="small" label={backend === 'server' ? 'Online' : 'Demo'} sx={{ height: 16, fontSize: 10, bgcolor: backend === 'server' ? '#4d7c5a' : '#8a6d3b', color: '#fff' }} />
            </Tooltip>
          </Stack>
        </Box>
        <Tooltip title="Sign out">
          <IconButton
            size="small"
            sx={{ color: 'rgba(255,255,255,0.7)' }}
            onClick={() => {
              dispatch(authActions.logout());
              navigate('/login');
            }}
          >
            <LogoutIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
    </Stack>
  );
}
