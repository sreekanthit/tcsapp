/** Settings: one place for every setup screen, so the main menu stays short. */
import type { ReactNode } from 'react';
import { Box, Card, CardActionArea, Grid, Stack, Typography } from '@mui/material';
import PaletteIcon from '@mui/icons-material/PaletteOutlined';
import PriceIcon from '@mui/icons-material/CurrencyRupeeRounded';
import CallSetupIcon from '@mui/icons-material/SupportAgentOutlined';
import AdminIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import ArrowIcon from '@mui/icons-material/ArrowForwardRounded';
import { useNavigate } from 'react-router-dom';
import { useAppSelector } from '../../hooks/store';
import { brand } from '../../theme';

const ITEMS: { to: string; title: string; text: string; icon: ReactNode; admin?: boolean }[] = [
  { to: '/materials', title: 'Material Catalogue', text: 'Laminates, finishes and materials used in designs', icon: <PaletteIcon /> },
  { to: '/pricing', title: 'Price Management', text: 'Rates, hardware, GST, company details and quotation terms', icon: <PriceIcon />, admin: true },
  { to: '/calling-settings', title: 'AI Calling Setup', text: 'Calling provider, scripts and follow-up rules', icon: <CallSetupIcon />, admin: true },
  { to: '/admin', title: 'Administration', text: 'Users and roles, app settings and backups', icon: <AdminIcon />, admin: true },
];

export default function SettingsPage() {
  const navigate = useNavigate();
  const role = useAppSelector((s) => s.auth.user?.role);
  return (
    <Box>
      <Typography sx={{ fontSize: 26, fontWeight: 700, letterSpacing: -0.4 }}>Settings</Typography>
      <Typography sx={{ fontSize: 13.5, color: brand.muted, mb: 2.5 }}>Set up the app for your team</Typography>
      <Grid container spacing={2}>
        {ITEMS.filter((i) => !i.admin || role === 'admin').map((i) => (
          <Grid key={i.to} item xs={12} sm={6} lg={4}>
            <Card sx={{ borderRadius: '12px' }}>
              <CardActionArea onClick={() => navigate(i.to)} sx={{ p: 2.5 }}>
                <Stack direction="row" spacing={2} alignItems="center">
                  <Box sx={{ width: 46, height: 46, borderRadius: '14px', display: 'grid', placeItems: 'center', bgcolor: '#f6ead3', color: '#8a6328' }}>{i.icon}</Box>
                  <Box sx={{ flex: 1 }}>
                    <Typography sx={{ fontWeight: 650 }}>{i.title}</Typography>
                    <Typography variant="body2" color="text.secondary">{i.text}</Typography>
                  </Box>
                  <ArrowIcon sx={{ color: brand.sand }} />
                </Stack>
              </CardActionArea>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}
