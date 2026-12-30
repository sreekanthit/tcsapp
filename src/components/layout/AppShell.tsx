/**
 * Main layout for all pages except the full-screen designer:
 * a charcoal sidebar with navigation and the page content on the right.
 * On tablets the sidebar collapses into a menu button.
 */
import DrawUnitIcon from '@mui/icons-material/DashboardCustomizeOutlined';
import { useEffect, useState, Suspense, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AppErrorBoundary } from '../common/AppErrorBoundary';
import { Box, Chip, Collapse, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText, Stack, Tooltip, Typography, useMediaQuery } from '@mui/material';
import MoreIcon from '@mui/icons-material/AppsRounded';
import CollapseMenuIcon from '@mui/icons-material/KeyboardDoubleArrowLeftRounded';
import ExpandMenuIcon from '@mui/icons-material/KeyboardDoubleArrowRightRounded';
import WardrobeIcon from '@mui/icons-material/DoorSlidingOutlined';
import FolderIcon from '@mui/icons-material/FolderOutlined';
import PeopleIcon from '@mui/icons-material/PeopleOutline';
import QuoteIcon from '@mui/icons-material/RequestQuoteOutlined';
import KitchenIcon from '@mui/icons-material/KitchenOutlined';
import TvIcon from '@mui/icons-material/TvOutlined';
import TempleIcon from '@mui/icons-material/TempleHinduOutlined';
import HouseIcon from '@mui/icons-material/HomeWorkOutlined';
import AgentIcon from '@mui/icons-material/AutoAwesomeOutlined';
import SalesAgentsIcon from '@mui/icons-material/SupportAgentOutlined';
import LayoutIcon from '@mui/icons-material/DashboardCustomizeOutlined';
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
import CompanyIcon from '@mui/icons-material/StorefrontOutlined';
import PlanCardIcon from '@mui/icons-material/WorkspacePremiumOutlined';
import PlatformIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import { Logo, LogoMark } from './Logo';
import { useBrand } from './BrandedTheme';
import { alpha } from '../../features/brand';
import { TrialBanner } from './TrialBanner';
import { TopBar } from './TopBar';
import { useAppSelector } from '../../hooks/store';
import { journeyApi } from '../../features/journey/api';
import { PageLoader } from '../../App';

const SIDEBAR_W = 248;

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  admin?: boolean;
  /** The Cubik Spaces team only (super admin). */
  platform?: boolean;
  /** Needs the server (hidden in the online demo). */
  server?: boolean;
  badge?: string;
}

/** The main menu: sales first, then design, money and reports. Groups open to show their screens. */
interface NavGroup {
  key: string;
  label: string;
  icon: ReactNode;
  children: NavItem[];
}
type NavEntry = NavItem | NavGroup;
const isGroup = (e: NavEntry): e is NavGroup => 'children' in e;

/** The main menu in three headed sections; everything used less often is under "More". */
const SECTIONS: { title: string; entries: NavEntry[] }[] = [
  {
    title: 'Work',
    entries: [
      { to: '/', label: 'Dashboard', icon: <HomeIcon /> },
      { to: '/sales-agents', label: 'Sales Agents', icon: <SalesAgentsIcon /> },
      {
        key: 'leads',
        label: 'Leads',
        icon: <FunnelIcon />,
        children: [
          { to: '/leads', label: 'All Leads', icon: <FunnelIcon /> },
          { to: '/consultations', label: 'Consultations', icon: <ConsultIcon /> },
          { to: '/site-visits', label: 'Site Visits', icon: <SiteIcon /> },
          { to: '/follow-ups', label: 'Follow Ups', icon: <FollowIcon /> },
        ],
      },
      { to: '/customers', label: 'Customers', icon: <PeopleIcon /> },
      { to: '/projects', label: 'Projects', icon: <FolderIcon /> },
    ],
  },
  {
    title: 'Designs',
    entries: [
      { to: '/design-agent', label: 'Design Agent', icon: <AgentIcon /> },
      { to: '/quote-layout', label: 'Layout from Quote', icon: <LayoutIcon /> },
      { to: '/design-studio', label: 'Design Studio', icon: <SofaIcon /> },
      { to: '/plans', label: 'Floor Plans', icon: <PlanIcon /> },
      { to: '/kitchen', label: 'Kitchen Designer', icon: <KitchenIcon /> },
      { to: '/draw-unit', label: 'Draw a unit', icon: <DrawUnitIcon /> },
      { to: '/designer', label: 'Wardrobe Designer', icon: <WardrobeIcon /> },
    ],
  },
  {
    title: 'Money',
    entries: [
      { to: '/journey-quotations', label: 'Quotations', icon: <QuoteIcon /> },
      { to: '/finance', label: 'Payments', icon: <FinanceIcon /> },
      { to: '/reports', label: 'Reports', icon: <ReportIcon /> },
    ],
  },
];
const MAIN: NavEntry[] = SECTIONS.flatMap((x) => x.entries);

/** Everything else stays one click away under "More". */
const MORE: { title: string; items: NavItem[] }[] = [
  {
    title: 'More design tools',
    items: [
      { to: '/code-generator', label: 'Code Generator', icon: <CodeIcon /> },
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
      { to: '/site-projects', label: 'Site Projects', icon: <SiteIcon /> },
      { to: '/procurement', label: 'Procurement', icon: <ProcureIcon /> },
      { to: '/team-chat', label: 'Team Chat', icon: <ChatIcon /> },
      { to: '/attendance', label: 'Attendance', icon: <AttendanceIcon /> },
    ],
  },
  {
    title: 'Your company',
    items: [
      { to: '/settings', label: 'Settings', icon: <SettingsIcon /> },
      { to: '/company', label: 'Company Profile', icon: <CompanyIcon />, admin: true, server: true },
      { to: '/subscription', label: 'Subscription', icon: <PlanCardIcon />, server: true },
      { to: '/platform', label: 'Super Admin', icon: <PlatformIcon />, platform: true, server: true },
    ],
  },
];
const MORE_PATHS = MORE.flatMap((g) => g.items.map((i) => i.to));

const RAIL_W = 76;
const RAIL_KEY = 'tcs.sidebar.rail';

export function AppShell() {
  const tablet = useMediaQuery('(max-width:1100px)');
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [rail, setRail] = useState(() => {
    try {
      return localStorage.getItem(RAIL_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggleRail = () =>
    setRail((r) => {
      try {
        localStorage.setItem(RAIL_KEY, r ? '0' : '1');
      } catch {
        /* private mode */
      }
      return !r;
    });
  const narrow = rail && !tablet;
  const b = useBrand();
  const width = narrow ? RAIL_W : SIDEBAR_W;

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: '#F8F7F4' }}>
      {tablet ? (
        <Drawer open={open} onClose={() => setOpen(false)} PaperProps={{ sx: { width: SIDEBAR_W, bgcolor: b.primary } }}>
          <Sidebar rail={false} onNavigate={() => setOpen(false)} />
        </Drawer>
      ) : (
        <Box component="nav" aria-label="Main menu" sx={{ width, flexShrink: 0, bgcolor: b.primary, position: 'sticky', top: 0, height: '100vh', transition: 'width .22s ease', overflow: 'hidden' }}>
          <Sidebar rail={narrow} onToggle={toggleRail} onNavigate={() => undefined} />
        </Box>
      )}
      <Box component="main" sx={{ flex: 1, minWidth: 0 }}>
        <TopBar onMenu={tablet ? () => setOpen(true) : undefined} />
        <TrialBanner />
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

const pathActive = (pathname: string, to: string) => (to === '/' ? pathname === '/' : to === '/leads' ? pathname === '/leads' || /^\/leads\/(?!ai)/.test(pathname) : pathname === to || pathname.startsWith(`${to}/`));

function Sidebar({ rail, onToggle, onNavigate }: { rail: boolean; onToggle?: () => void; onNavigate: () => void }) {
  const user = useAppSelector((s) => s.auth.user);
  const backend = useAppSelector((s) => s.auth.backend);
  const b = useBrand();
  const A = b.accent;
  const location = useLocation();
  const navigate = useNavigate();
  const leadBadge = useNewLeadCount();
  const [more, setMore] = useState(() => MORE_PATHS.some((p) => p !== '/' && location.pathname.startsWith(p)));
  const groupActive = (g: NavGroup) => g.children.some((c) => pathActive(location.pathname, c.to));
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => Object.fromEntries(MAIN.filter(isGroup).map((g) => [g.key, groupActive(g)])));
  useEffect(() => {
    // Open the group of the screen you land on.
    MAIN.filter(isGroup).forEach((g) => {
      if (groupActive(g)) setOpenGroups((o) => (o[g.key] ? o : { ...o, [g.key]: true }));
    });
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const rowSx = (small: boolean) => ({
    position: 'relative',
    borderRadius: '10px',
    mx: rail ? 1.25 : 1.5,
    mb: 0.25,
    py: small ? 0.5 : 0.8,
    px: rail ? 0 : 1.5,
    justifyContent: rail ? 'center' : 'flex-start',
    color: 'rgba(255,255,255,0.66)',
    transition: 'background-color .18s, color .18s',
    '& .MuiListItemIcon-root': { color: 'inherit', minWidth: rail ? 0 : small ? 30 : 36, '& svg': { fontSize: small ? 17 : 20 } },
    '&:hover': { bgcolor: 'rgba(255,255,255,0.06)', color: '#fff' },
    '&:focus-visible': { outline: `2px solid ${A}`, outlineOffset: -2 },
  });
  const activeSx = {
    bgcolor: alpha(A, 0.16),
    color: '#fff',
    '& .MuiListItemIcon-root': { color: A },
    '&::before': { content: '""', position: 'absolute', left: rail ? -10 : -12, top: 8, bottom: 8, width: 3, borderRadius: 3, bgcolor: A },
  };
  const wrap = (label: string, node: ReactNode) => (rail ? <Tooltip key={label} title={label} placement="right" arrow>{node as React.ReactElement}</Tooltip> : node);

  const item = (n: NavItem, small = false) =>
    (n.admin && user?.role !== 'admin') || (n.platform && !user?.platformAdmin) || (n.server && backend !== 'server')
      ? null
      : wrap(
          n.label,
          <ListItemButton
            key={n.to}
            component={NavLink}
            to={n.to}
            end={n.to === '/' || n.to === '/leads'}
            onClick={onNavigate}
            aria-label={rail ? n.label : undefined}
            sx={{ ...rowSx(small), pl: rail ? 0 : small ? 4.5 : 1.5, '&.active': activeSx }}
          >
            <ListItemIcon>{n.icon}</ListItemIcon>
            {!rail && <ListItemText primary={n.label} primaryTypographyProps={{ fontSize: small ? 12.75 : 13.75, fontWeight: 500 }} />}
            {!rail && n.to === '/leads' && leadBadge > 0 && <Chip size="small" label={leadBadge} sx={{ height: 19, minWidth: 26, fontSize: 10.5, fontWeight: 700, bgcolor: A, color: b.primary }} />}
            {!rail && n.badge && <Chip size="small" label={n.badge} sx={{ height: 17, fontSize: 9.5, bgcolor: 'rgba(255,255,255,0.12)', color: '#fff' }} />}
          </ListItemButton>,
        );

  const group = (g: NavGroup) => {
    const active = groupActive(g);
    const isOpen = !!openGroups[g.key];
    if (rail)
      return wrap(
        g.label,
        <ListItemButton key={g.key} aria-label={g.label} onClick={() => { navigate(g.children[0].to); onNavigate(); }} sx={{ ...rowSx(false), ...(active ? activeSx : {}) }}>
          <ListItemIcon>{g.icon}</ListItemIcon>
          {g.key === 'leads' && leadBadge > 0 && <Box sx={{ position: 'absolute', top: 6, right: 12, width: 8, height: 8, borderRadius: '50%', bgcolor: A }} />}
        </ListItemButton>,
      );
    return (
      <Box key={g.key}>
        <ListItemButton onClick={() => setOpenGroups((o) => ({ ...o, [g.key]: !isOpen }))} aria-expanded={isOpen} sx={{ ...rowSx(false), ...(active && !isOpen ? activeSx : {}), color: active ? '#fff' : rowSx(false).color }}>
          <ListItemIcon sx={{ color: active ? `${A} !important` : undefined }}>{g.icon}</ListItemIcon>
          <ListItemText primary={g.label} primaryTypographyProps={{ fontSize: 13.75, fontWeight: 500 }} />
          {g.key === 'leads' && leadBadge > 0 && !isOpen && <Chip size="small" label={leadBadge} sx={{ height: 19, minWidth: 26, fontSize: 10.5, fontWeight: 700, bgcolor: A, color: b.primary, mr: 0.5 }} />}
          <ExpandIcon sx={{ fontSize: 18, opacity: 0.6, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
        </ListItemButton>
        <Collapse in={isOpen}>{g.children.map((c) => item(c, true))}</Collapse>
      </Box>
    );
  };

  return (
    <Stack sx={{ height: '100%', color: '#fff', width: rail ? RAIL_W : SIDEBAR_W }}>
      <Stack direction="row" alignItems="center" sx={{ px: rail ? 0 : 2.5, pt: 2.4, pb: 1.8, justifyContent: rail ? 'center' : 'space-between', minHeight: 64 }}>
        {rail ? (
          <LogoMark size={36} />
        ) : (
          <Logo light />
        )}
      </Stack>
      <List dense sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }} className="scroll-panel">
        {SECTIONS.map((sec, k) => (
          <Box key={sec.title} sx={{ mb: rail ? 0.5 : 1 }}>
            {rail ? (
              k > 0 && <Box sx={{ mx: 2, my: 1, borderTop: '1px solid rgba(255,255,255,0.1)' }} />
            ) : (
              <Typography sx={{ px: 3, mt: k ? 1.5 : 0.5, mb: 0.5, fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.42)', letterSpacing: 0.8, textTransform: 'uppercase' }}>{sec.title}</Typography>
            )}
            {sec.entries.map((e) => (isGroup(e) ? group(e) : item(e)))}
          </Box>
        ))}
        {rail ? (
          wrap(
            'More',
            <ListItemButton key="more" aria-label="More" onClick={() => { onToggle?.(); setMore(true); }} sx={{ ...rowSx(false), mt: 1 }}>
              <ListItemIcon><MoreIcon /></ListItemIcon>
            </ListItemButton>,
          )
        ) : (
          <>
            <ListItemButton onClick={() => setMore((m) => !m)} sx={{ mx: 1.5, mt: 1.5, borderRadius: '10px', py: 0.6, color: 'rgba(255,255,255,0.45)', '&:hover': { color: '#fff' } }}>
              <ListItemText primary="More" primaryTypographyProps={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase' }} />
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
          </>
        )}
      </List>
      {/* The picture only shows when the window is tall enough for the whole menu. */}
      {!rail && (
        <Box sx={{ '@media (max-height: 1040px)': { display: 'none' } }}>
          <SidebarRoom />
        </Box>
      )}
      {onToggle && (
        <Box sx={{ borderTop: '1px solid rgba(255,255,255,0.08)', p: 1, display: 'flex', justifyContent: rail ? 'center' : 'flex-end' }}>
          <Tooltip title={rail ? 'Show the full menu' : 'Make the menu narrow'} placement="right">
            <IconButton size="small" onClick={onToggle} aria-label={rail ? 'Expand menu' : 'Collapse menu'} sx={{ color: 'rgba(255,255,255,0.6)', '&:hover': { color: '#fff', bgcolor: 'rgba(255,255,255,0.08)' } }} data-testid="rail-toggle">
              {rail ? <ExpandMenuIcon fontSize="small" /> : <CollapseMenuIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        </Box>
      )}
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
