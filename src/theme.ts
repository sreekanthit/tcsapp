/**
 * Material UI theme – warm white, beige and charcoal, premium serif headings.
 */
import { createTheme } from '@mui/material/styles';

export const brand = {
  ivory: '#faf7f2',
  cream: '#f3ede3',
  beige: '#d9c7a7',
  sand: '#c8b08a',
  gold: '#b08d57',
  charcoal: '#2b2a28',
  ink: '#1d1c1a',
  muted: '#7b746a',
  line: '#e7dfd2',
};

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: brand.charcoal, contrastText: '#fff' },
    secondary: { main: brand.gold, contrastText: '#fff' },
    background: { default: '#f6f3ee', paper: '#ffffff' },
    text: { primary: brand.ink, secondary: brand.muted },
    divider: brand.line,
    success: { main: '#4d7c5a' },
    warning: { main: '#b7792b' },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: '"Inter", "Segoe UI", system-ui, sans-serif',
    h1: { fontFamily: '"Cormorant Garamond", Georgia, serif', fontWeight: 600 },
    h2: { fontFamily: '"Cormorant Garamond", Georgia, serif', fontWeight: 600 },
    h3: { fontFamily: '"Cormorant Garamond", Georgia, serif', fontWeight: 600, letterSpacing: -0.3 },
    h4: { fontFamily: '"Cormorant Garamond", Georgia, serif', fontWeight: 600 },
    h5: { fontFamily: '"Cormorant Garamond", Georgia, serif', fontWeight: 600 },
    h6: { fontWeight: 600, fontSize: '1.125rem' },
    subtitle2: { fontWeight: 600, letterSpacing: 0.2 },
    overline: { letterSpacing: 1.6, fontWeight: 600, fontSize: '0.68rem' },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    // Stack spacing uses CSS gap, so a Grid container inside a Stack keeps its own negative margins.
    MuiStack: { defaultProps: { useFlexGap: true } },
    MuiCssBaseline: {
      styleOverrides: { body: { backgroundColor: '#f6f3ee' } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 10, paddingInline: 18, transition: 'background-color .18s, box-shadow .18s, transform .12s', '&:active': { transform: 'translateY(1px)' } },
        containedPrimary: { boxShadow: '0 1px 0 rgba(255,255,255,0.12) inset, 0 6px 16px -8px rgba(29,28,26,0.55)', '&:hover': { backgroundColor: brand.ink } },
        containedSecondary: { boxShadow: '0 6px 16px -8px rgba(176,141,87,0.8)', '&:hover': { backgroundColor: '#9c7b48' } },
        outlined: { borderColor: '#dccfba', '&:hover': { borderColor: brand.sand, backgroundColor: 'rgba(176,141,87,0.06)' } },
        sizeLarge: { paddingBlock: 10 },
      },
    },
    MuiPaper: {
      styleOverrides: { root: { backgroundImage: 'none' }, outlined: { borderColor: brand.line } },
    },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: {
        root: { borderColor: '#ece5d9', borderRadius: 18, boxShadow: '0 1px 2px rgba(43,42,40,0.04), 0 14px 34px -26px rgba(59,47,30,0.28)' },
      },
    },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 20, boxShadow: '0 40px 80px -30px rgba(29,28,26,0.45)' } } },
    MuiDialogTitle: { styleOverrides: { root: { fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: 26, fontWeight: 600 } } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          backgroundColor: '#fff',
          '& .MuiOutlinedInput-notchedOutline': { borderColor: '#e2d9ca' },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: brand.sand },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: brand.gold, borderWidth: 1.5 },
        },
      },
    },
    MuiInputLabel: { styleOverrides: { root: { '&.Mui-focused': { color: '#8a6d3b' } } } },
    MuiTableCell: {
      styleOverrides: {
        head: { fontSize: 11.5, letterSpacing: 0.8, textTransform: 'uppercase', color: brand.muted, fontWeight: 600, backgroundColor: '#fbf9f5' },
        root: { borderColor: '#efe8dd' },
      },
    },
    MuiTableRow: { styleOverrides: { root: { '&.MuiTableRow-hover:hover': { backgroundColor: '#fcfaf6' } } } },
    MuiTextField: { defaultProps: { size: 'small' } },
    MuiSelect: { defaultProps: { size: 'small' } },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 600,
          borderColor: brand.line,
          '&.Mui-selected': { backgroundColor: brand.charcoal, color: '#fff', '&:hover': { backgroundColor: brand.ink } },
        },
      },
    },
    MuiTooltip: {
      defaultProps: { arrow: true },
      styleOverrides: { tooltip: { backgroundColor: brand.ink, fontSize: 12, borderRadius: 8, padding: '6px 10px' }, arrow: { color: brand.ink } },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 600, borderRadius: 8 } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 12 } } },
    MuiMenu: { styleOverrides: { paper: { borderRadius: 12, boxShadow: '0 20px 50px -20px rgba(29,28,26,0.35)' } } },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
  },
});

/**
 * The theme for the signed-in company. The Cubik Spaces keeps the theme above
 * exactly; other companies get their own main and highlight colours.
 */
export function themeForBrand(b: { primary: string; accent: string; isOwner: boolean }) {
  if (b.isOwner && b.primary.toLowerCase() === '#252525' && b.accent.toLowerCase() === '#c6a77b') return theme;
  return createTheme(theme, {
    palette: {
      primary: theme.palette.augmentColor({ color: { main: b.primary } }),
      secondary: theme.palette.augmentColor({ color: { main: b.accent } }),
    },
    components: {
      MuiButton: {
        styleOverrides: {
          containedPrimary: { '&:hover': { backgroundColor: b.primary, filter: 'brightness(0.92)' } },
          containedSecondary: { '&:hover': { backgroundColor: b.accent, filter: 'brightness(0.92)' } },
        },
      },
    },
  });
}
