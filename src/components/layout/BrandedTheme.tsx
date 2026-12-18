/**
 * Gives the whole app the signed-in company's colours, and re-renders when the
 * company changes its colours or logo.
 */
import { useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { ThemeProvider } from '@mui/material';
import { BRAND, brandVersion, subscribeBrand } from '../../features/brand';
import { themeForBrand } from '../../theme';

/** Re-render this component whenever the brand changes. */
export function useBrand() {
  useSyncExternalStore(subscribeBrand, brandVersion, brandVersion);
  return BRAND;
}

export function BrandedTheme({ children }: { children: ReactNode }) {
  const v = useSyncExternalStore(subscribeBrand, brandVersion, brandVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const t = useMemo(() => themeForBrand(BRAND), [v]);
  return <ThemeProvider theme={t}>{children}</ThemeProvider>;
}
