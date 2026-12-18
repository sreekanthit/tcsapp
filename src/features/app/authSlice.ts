/**
 * Authentication + backend mode (server / demo), and the signed-in company.
 */
import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Company, User } from '../../types';
import { api, detectBackend, type BackendMode } from '../../services/api';
import { applyBrand } from '../brand';

interface AuthState {
  user: User | null;
  /** The company this person works for. Null in the online demo. */
  company: Company | null;
  backend: BackendMode | null;
  status: 'booting' | 'ready';
  error: string | null;
}

/** Runs once on startup: find the server, then restore the logged-in user. */
export const bootstrap = createAsyncThunk('auth/bootstrap', async () => {
  const backend = await detectBackend();
  const me = await api.me();
  applyBrand(me?.company ?? null);
  return { backend, user: me?.user ?? null, company: me?.company ?? null };
});
export const login = createAsyncThunk('auth/login', async ({ email, password }: { email: string; password: string }) => {
  const r = await api.login(email, password);
  applyBrand(r.company);
  return r;
});
export const signup = createAsyncThunk('auth/signup', async (data: Parameters<typeof api.signup>[0]) => {
  const r = await api.signup(data);
  applyBrand(r.company);
  return r;
});
/** Reload the company (after a plan change, logo upload and so on). */
export const refreshCompany = createAsyncThunk('auth/refreshCompany', async () => {
  const me = await api.me();
  applyBrand(me?.company ?? null);
  return me?.company ?? null;
});

const slice = createSlice({
  name: 'auth',
  initialState: { user: null, company: null, backend: null, status: 'booting', error: null } as AuthState,
  reducers: {
    logout(s) {
      api.logout();
      applyBrand(null);
      s.user = null;
      s.company = null;
    },
    setCompany(s, a: PayloadAction<Company>) {
      applyBrand(a.payload);
      s.company = a.payload;
    },
  },
  extraReducers: (b) => {
    b.addCase(bootstrap.fulfilled, (s, a) => {
      s.backend = a.payload.backend;
      s.user = a.payload.user;
      s.company = a.payload.company;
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
      s.user = a.payload.user;
      s.company = a.payload.company;
    });
    b.addCase(login.rejected, (s, a) => {
      s.error = a.error.message ?? 'Login failed';
    });
    b.addCase(signup.pending, (s) => {
      s.error = null;
    });
    b.addCase(signup.fulfilled, (s, a) => {
      s.user = a.payload.user;
      s.company = a.payload.company;
    });
    b.addCase(signup.rejected, (s, a) => {
      s.error = a.error.message ?? 'Sign-up failed';
    });
    b.addCase(refreshCompany.fulfilled, (s, a) => {
      if (a.payload) s.company = a.payload;
    });
  },
});

export const authActions = slice.actions;
export default slice.reducer;
