/**
 * The Cubik Spaces logo: the gold "TCS" cube mark from the company logo, with
 * the company name and "Interiors & Architecture" set beside it.
 * The mark files live in src/assets/brand (logo-mark.png, logo-full.png, logo-dark.jpg).
 */
import { Box, Typography } from '@mui/material';
import markUrl from '../../assets/brand/logo-mark.png';
import { BRAND } from '../../features/brand';

export { BRAND };

export function LogoMark({ size = 34 }: { size?: number; color?: string; accent?: string }) {
  return <Box component="img" src={markUrl} alt="" aria-hidden sx={{ height: size, width: 'auto', display: 'block', flexShrink: 0 }} />;
}

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  const color = light ? '#ffffff' : '#2b2a28';
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.1 }} aria-label={BRAND.name}>
      <LogoMark size={38} />
      {!compact && (
        <Box sx={{ lineHeight: 1 }}>
          <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 700, fontSize: 19, color, lineHeight: 1, letterSpacing: 1.2, textTransform: 'uppercase' }}>
            The Cubik Spaces
          </Typography>
          <Typography sx={{ fontSize: 9, letterSpacing: 2.2, color: light ? '#d9c08f' : '#a8875a', mt: 0.5, fontWeight: 600, textTransform: 'uppercase' }}>
            {BRAND.tagline}
          </Typography>
        </Box>
      )}
    </Box>
  );
}
