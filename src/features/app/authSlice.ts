/**
 * Authentication + backend mode (server / demo).
 */
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { User } from '../../types';
import { api, detectBackend, type BackendMode } from '../../services/api';

interface AuthState {
  user: User | null;
  backend: BackendMode | null;
  status: 'booting' | 'ready';
  error: string | null;
}

/** Runs once on startup: find the server, then restore the logged-in user. */
export const bootstrap = createAsyncThunk('auth/bootstrap', async () => {
  const backend = await detectBackend();
  const user = await api.me();
  return { backend, user };
});
export const login = createAsyncThunk('auth/login', ({ email, password }: { email: string; password: string }) => api.login(email, password));

const slice = createSlice({
  name: 'auth',
  initialState: { user: null, backend: null, status: 'booting', error: null } as AuthState,
  reducers: {
    logout(s) {
      api.logout();
      s.user = null;
    },
  },
  extraReducers: (b) => {
    b.addCase(bootstrap.fulfilled, (s, a) => {
      s.backend = a.payload.backend;
      s.user = a.payload.user;
      s.status = 'ready';
    });
    b.addCase(bootstrap.rejected, (s) => {
      s.backend = 'demo';
      s.status = 'ready';
    });
    b.addCase(login.pending, (s) => {
      s.error = null;
    });
    b.addCase(login.fulfilled, (s, a) => {
      s.user = a.payload;
    });
    b.addCase(login.rejected, (s, a) => {
      s.error = a.error.message ?? 'Login failed';
    });
  },
});

export const authActions = slice.actions;
export default slice.reducer;
