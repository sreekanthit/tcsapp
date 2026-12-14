/**
 * A clickable laminate swatch (texture image + name).
 */
import { Box, Tooltip, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/CheckRounded';
import type { Material } from '../../types';
import { textureUrlFor } from '../../three/materials/textures';
import { formatINR } from '../../utils/format';

interface Props {
  material: Material;
  selected?: boolean;
  onClick?: () => void;
  size?: number;
  showLabel?: boolean;
}

export function MaterialSwatch({ material: m, selected, onClick, size = 56, showLabel = true }: Props) {
  const disabled = !m.available;
  return (
    <Tooltip title={`${m.name} · ${m.brand} ${m.code} · ${m.finish}${m.pricePerSqft ? ` · +${formatINR(m.pricePerSqft)}/sq.ft` : ''}${disabled ? ' · Out of stock' : ''}`}>
      <Box
        component="button"
        type="button"
        onClick={disabled ? undefined : onClick}
        aria-label={`${m.name}${selected ? ' (selected)' : ''}`}
        aria-pressed={selected}
        sx={{ all: 'unset', cursor: disabled ? 'not-allowed' : 'pointer', width: size, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: disabled ? 0.45 : 1, '&:focus-visible > div': { outline: '2px solid #b08d57' } }}
      >
        <Box
          sx={{
            position: 'relative',
            width: size,
            height: size,
            borderRadius: 2,
            backgroundImage: `url(${textureUrlFor(m)})`,
            backgroundSize: m.pattern === 'wood' || m.pattern === 'fluted' ? '180%' : 'cover',
            boxShadow: selected ? '0 0 0 2px #fff, 0 0 0 4px #b08d57' : 'inset 0 0 0 1px rgba(0,0,0,0.08)',
            transition: 'box-shadow .15s, transform .15s',
            '&:hover': { transform: disabled ? 'none' : 'scale(1.05)' },
          }}
        >
          {m.clearcoat ? <Box sx={{ position: 'absolute', inset: 0, borderRadius: 2, background: 'linear-gradient(135deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0) 45%)' }} /> : null}
          {selected && (
            <Box sx={{ position: 'absolute', right: 3, top: 3, width: 18, height: 18, borderRadius: '50%', bgcolor: '#b08d57', display: 'grid', placeItems: 'center' }}>
              <CheckIcon sx={{ fontSize: 14, color: '#fff' }} />
            </Box>
          )}
        </Box>
        {showLabel && (
          <Typography sx={{ fontSize: 10.5, mt: 0.5, lineHeight: 1.2, textAlign: 'center', color: 'text.secondary', maxWidth: size + 8 }} noWrap>
            {m.name}
          </Typography>
        )}
      </Box>
    </Tooltip>
  );
}
