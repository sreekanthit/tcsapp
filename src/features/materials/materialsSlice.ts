/**
 * Material catalogue state (laminates, handle finishes) with async load/save.
 */
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { Material } from '../../types';
import { api } from '../../services/api';
import { DEFAULT_MATERIALS } from './catalogue';

interface MaterialsState {
  items: Material[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
}

const initialState: MaterialsState = { items: DEFAULT_MATERIALS, status: 'idle', error: null };

export const loadMaterials = createAsyncThunk('materials/load', () => api.listMaterials());
export const saveMaterial = createAsyncThunk('materials/save', ({ material, isNew }: { material: Material; isNew: boolean }) =>
  api.saveMaterial(material, isNew),
);
export const deleteMaterial = createAsyncThunk('materials/delete', async (id: string) => {
  await api.deleteMaterial(id);
  return id;
});

const slice = createSlice({
  name: 'materials',
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(loadMaterials.pending, (s) => {
      s.status = 'loading';
    });
    b.addCase(loadMaterials.fulfilled, (s, a) => {
      s.status = 'ready';
      s.items = a.payload.length ? a.payload : DEFAULT_MATERIALS;
    });
    b.addCase(loadMaterials.rejected, (s, a) => {
      s.status = 'error';
      s.error = a.error.message ?? 'Could not load materials';
    });
    b.addCase(saveMaterial.fulfilled, (s, a) => {
      const i = s.items.findIndex((m) => m.id === a.payload.id);
      if (i >= 0) s.items[i] = a.payload;
      else s.items.push(a.payload);
    });
    b.addCase(deleteMaterial.fulfilled, (s, a) => {
      s.items = s.items.filter((m) => m.id !== a.payload);
    });
  },
});

export default slice.reducer;
