/** Floor plans (one per customer). */
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { FloorPlan } from '../../types';
import { api } from '../../services/api';

interface PlansState {
  items: FloorPlan[];
  status: 'idle' | 'loading' | 'ready' | 'error';
}

export const loadPlans = createAsyncThunk('plans/load', () => api.listFloorPlans());
export const savePlan = createAsyncThunk('plans/save', (plan: FloorPlan) => api.saveFloorPlan({ ...plan, updatedAt: new Date().toISOString() }));
export const deletePlan = createAsyncThunk('plans/delete', async (customerId: string) => {
  await api.deleteFloorPlan(customerId);
  return customerId;
});

const slice = createSlice({
  name: 'plans',
  initialState: { items: [], status: 'idle' } as PlansState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(loadPlans.pending, (s) => {
      s.status = 'loading';
    });
    b.addCase(loadPlans.fulfilled, (s, a) => {
      s.status = 'ready';
      s.items = a.payload;
    });
    b.addCase(loadPlans.rejected, (s) => {
      s.status = 'error';
    });
    b.addCase(savePlan.fulfilled, (s, a) => {
      s.items = [a.payload, ...s.items.filter((p) => p.customerId !== a.payload.customerId)];
    });
    b.addCase(deletePlan.fulfilled, (s, a) => {
      s.items = s.items.filter((p) => p.customerId !== a.payload);
    });
  },
});

export default slice.reducer;
