/**
 * The company logo shown in the menu and on screens.
 * The Cubik Spaces: the gold "TCS" cube mark with the company name beside it.
 * Other companies: their own uploaded logo, or their initials until they add one.
 * The mark files live in src/assets/brand (logo-mark.png, logo-full.png, logo-dark.jpg).
 */
import { Box, Typography } from '@mui/material';
import markUrl from '../../assets/brand/logo-mark.png';
import { BRAND, alpha, initials } from '../../features/brand';
import { useBrand } from './BrandedTheme';

export { BRAND };

export function LogoMark({ size = 34 }: { size?: number; color?: string; accent?: string }) {
  const b = useBrand();
  // A small square tile on white, so dark and light logos both show on the dark menu.
  // Wide logos are cut to their left part, where most logos keep their symbol.
  if (b.logo) return (
    <Box aria-hidden sx={{ width: size, height: size, borderRadius: '10px', bgcolor: '#ffffff', overflow: 'hidden', flexShrink: 0, display: 'grid', placeItems: 'center' }}>
      <Box component="img" src={b.logo} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'left center', display: 'block' }} />
    </Box>
  );
  if (b.isOwner) return <Box component="img" src={markUrl} alt="" aria-hidden sx={{ height: size, width: 'auto', display: 'block', flexShrink: 0 }} />;
  return (
    <Box aria-hidden sx={{ width: size, height: size, borderRadius: '10px', bgcolor: alpha(b.accent, 0.2), color: b.accent, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: size * 0.4, letterSpacing: 0.5, flexShrink: 0 }}>
      {initials(b.name)}
    </Box>
  );
}

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  const b = useBrand();
  const color = light ? '#ffffff' : '#2b2a28';
  // A company's own logo usually carries its name already, so it is shown whole, on a white tile.
  if (b.logo && !compact) return (
    <Box aria-label={b.name} sx={{ bgcolor: '#ffffff', borderRadius: '10px', px: 1.25, py: 0.75, display: 'inline-flex', alignItems: 'center', maxWidth: '100%', boxShadow: light ? 'none' : '0 0 0 1px rgba(0,0,0,0.06)' }}>
      <Box component="img" src={b.logo} alt={b.name} sx={{ height: 34, width: 'auto', maxWidth: 180, objectFit: 'contain', display: 'block' }} />
    </Box>
  );
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.1, minWidth: 0 }} aria-label={b.name}>
      <LogoMark size={38} />
      {!compact && (
        <Box sx={{ lineHeight: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 700, fontSize: b.name.length > 20 ? 16 : 19, color, lineHeight: 1.05, letterSpacing: 1.2, textTransform: 'uppercase' }}>
            {b.name}
          </Typography>
          {b.tagline && (
            <Typography noWrap sx={{ fontSize: 9, letterSpacing: 2.2, color: light ? alpha(b.accent, 0.95) : '#a8875a', mt: 0.5, fontWeight: 600, textTransform: 'uppercase' }}>
              {b.tagline}
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
}
