/**
 * Starts a new design of one kind and opens its designer:
 *   /modules/tv-unit, /modules/pooja-unit, /modules/crockery, /modules/utility,
 *   /modules/kitchen  → the unit designer with that kind's default layout
 *   /modules/bedroom, /modules/wardrobe → the wardrobe designer
 */
import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { useAppDispatch } from '../hooks/store';
import { kitchenActions } from '../features/kitchen/kitchenSlice';
import { designerActions } from '../features/wardrobe/designerSlice';
import type { UnitKind } from '../types';

const UNIT: Record<string, UnitKind> = { kitchen: 'kitchen', utility: 'utility', 'tv-unit': 'tv-unit', crockery: 'crockery', 'pooja-unit': 'puja-unit', 'puja-unit': 'puja-unit' };

export default function ModulePage() {
  const { module = '' } = useParams();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  useEffect(() => {
    const kind = UNIT[module];
    if (kind) {
      dispatch(kitchenActions.newDesign({ kind }));
      navigate('/kitchen', { replace: true });
    } else {
      dispatch(designerActions.newDesign({ customerId: null, projectName: 'Untitled wardrobe' }));
      navigate('/designer', { replace: true });
    }
  }, [module, dispatch, navigate]);

  return (
    <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 300 }}>
      <CircularProgress />
    </Box>
  );
}
