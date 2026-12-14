/**
 * Customers state.
 */
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { Customer } from '../../types';
import { api } from '../../services/api';

interface CustomersState {
  items: Customer[];
  status: 'idle' | 'loading' | 'ready' | 'error';
}

export const loadCustomers = createAsyncThunk('customers/load', () => api.listCustomers());
export const saveCustomer = createAsyncThunk('customers/save', ({ customer, isNew }: { customer: Customer; isNew: boolean }) =>
  api.saveCustomer(customer, isNew),
);
export const deleteCustomer = createAsyncThunk('customers/delete', async (id: string) => {
  await api.deleteCustomer(id);
  return id;
});

const slice = createSlice({
  name: 'customers',
  initialState: { items: [], status: 'idle' } as CustomersState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(loadCustomers.pending, (s) => {
      s.status = 'loading';
    });
    b.addCase(loadCustomers.fulfilled, (s, a) => {
      s.status = 'ready';
      s.items = a.payload;
    });
    b.addCase(loadCustomers.rejected, (s) => {
      s.status = 'error';
    });
    b.addCase(saveCustomer.fulfilled, (s, a) => {
      const i = s.items.findIndex((c) => c.id === a.payload.id);
      if (i >= 0) s.items[i] = a.payload;
      else s.items.unshift(a.payload);
    });
    b.addCase(deleteCustomer.fulfilled, (s, a) => {
      s.items = s.items.filter((c) => c.id !== a.payload);
    });
  },
});

export default slice.reducer;
