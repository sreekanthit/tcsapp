/** Page title + subtitle + actions row used on every list page. */
import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'flex-end' }} spacing={2} sx={{ mb: 4 }}>
      <Box>
        <Typography variant="h3" sx={{ fontSize: { xs: 34, md: 46 }, lineHeight: 1.1, mb: 0.5 }}>{title}</Typography>
        {subtitle && <Typography color="text.secondary" sx={{ fontSize: { md: 17 } }}>{subtitle}</Typography>}
      </Box>
      {actions && <Stack direction="row" spacing={1}>{actions}</Stack>}
    </Stack>
  );
}
