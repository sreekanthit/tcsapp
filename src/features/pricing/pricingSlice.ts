/**
 * Pricing rules state. Administrators edit these in Price Management.
 */
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { PricingRules } from '../../types';
import { api } from '../../services/api';
import { DEFAULT_PRICING } from './engine';
import { withKitchenDefaults } from '../kitchen/pricing';

interface PricingState {
  rules: PricingRules;
  status: 'idle' | 'loading' | 'ready' | 'error';
}

export const loadPricing = createAsyncThunk('pricing/load', () => api.getPricing());
export const savePricing = createAsyncThunk('pricing/save', (rules: PricingRules) => api.savePricing(rules));

const slice = createSlice({
  name: 'pricing',
  initialState: { rules: DEFAULT_PRICING, status: 'idle' } as PricingState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(loadPricing.pending, (s) => {
      s.status = 'loading';
    });
    b.addCase(loadPricing.fulfilled, (s, a) => {
      s.status = 'ready';
      s.rules = { ...DEFAULT_PRICING, ...a.payload, kitchen: withKitchenDefaults(a.payload.kitchen) };
    });
    b.addCase(loadPricing.rejected, (s) => {
      s.status = 'error';
    });
    b.addCase(savePricing.fulfilled, (s, a) => {
      s.rules = a.payload;
    });
  },
});

export default slice.reducer;
