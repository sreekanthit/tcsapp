/**
 * Projects and quotations state.
 */
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { Project, Quotation } from '../../types';
import { api } from '../../services/api';

interface ProjectsState {
  items: Project[];
  quotations: Quotation[];
  status: 'idle' | 'loading' | 'ready' | 'error';
}

export const loadProjects = createAsyncThunk('projects/load', async () => {
  const [projects, quotations] = await Promise.all([api.listProjects(), api.listQuotations()]);
  return { projects, quotations };
});
export const saveProject = createAsyncThunk('projects/save', ({ project, isNew }: { project: Project; isNew: boolean }) =>
  api.saveProject(project, isNew),
);
export const deleteProject = createAsyncThunk('projects/delete', async (id: string) => {
  await api.deleteProject(id);
  return id;
});
export const saveQuotation = createAsyncThunk('quotations/save', ({ quotation, isNew }: { quotation: Quotation; isNew: boolean }) =>
  api.saveQuotation(quotation, isNew),
);
export const deleteQuotation = createAsyncThunk('quotations/delete', async (id: string) => {
  await api.deleteQuotation(id);
  return id;
});

const slice = createSlice({
  name: 'projects',
  initialState: { items: [], quotations: [], status: 'idle' } as ProjectsState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(loadProjects.pending, (s) => {
      s.status = 'loading';
    });
    b.addCase(loadProjects.fulfilled, (s, a) => {
      s.status = 'ready';
      s.items = a.payload.projects;
      s.quotations = a.payload.quotations;
    });
    b.addCase(loadProjects.rejected, (s) => {
      s.status = 'error';
    });
    b.addCase(saveProject.fulfilled, (s, a) => {
      const i = s.items.findIndex((p) => p.id === a.payload.id);
      if (i >= 0) s.items[i] = a.payload;
      else s.items.unshift(a.payload);
    });
    b.addCase(deleteProject.fulfilled, (s, a) => {
      s.items = s.items.filter((p) => p.id !== a.payload);
      s.quotations = s.quotations.filter((q) => q.projectId !== a.payload);
    });
    b.addCase(saveQuotation.fulfilled, (s, a) => {
      const i = s.quotations.findIndex((q) => q.id === a.payload.id);
      if (i >= 0) s.quotations[i] = a.payload;
      else s.quotations.unshift(a.payload);
    });
    b.addCase(deleteQuotation.fulfilled, (s, a) => {
      s.quotations = s.quotations.filter((q) => q.id !== a.payload);
    });
  },
});

export default slice.reducer;
