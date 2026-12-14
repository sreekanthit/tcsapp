/**
 * ADMINISTRATOR DASHBOARD
 * Business overview, user accounts, system status and data backup.
 */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, LinearProgress, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/PersonAddAlt1Outlined';
import DownloadIcon from '@mui/icons-material/DownloadRounded';
import { useAppSelector } from '../hooks/store';
import { api } from '../services/api';
import { saveFile } from '../utils/download';
import { PageHeader } from '../components/common/PageHeader';
import { useNotify } from '../components/common/Notifier';
import { STATUS_COLOR } from '../components/dashboard/ProjectCard';
import { formatINR } from '../utils/format';
import type { ProjectStatus, User } from '../types';

export default function AdminPage() {
  const notify = useNotify();
  const backend = useAppSelector((s) => s.auth.backend);
  const projects = useAppSelector((s) => s.projects.items);
  const quotations = useAppSelector((s) => s.projects.quotations);
  const customers = useAppSelector((s) => s.customers.items);
  const materials = useAppSelector((s) => s.materials.items);
  const pricing = useAppSelector((s) => s.pricing.rules);
  const [users, setUsers] = useState<User[] | null>(null);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'designer' as User['role'] });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    api.listUsers().then(setUsers).catch((e) => setUsersError(e.message));
  }, []);

  const byStatus = (Object.keys(STATUS_COLOR) as ProjectStatus[]).map((s) => ({ s, n: projects.filter((p) => p.status === s).length }));
  const approved = quotations.filter((q) => q.status === 'Approved');
  const estimated = quotations.filter((q) => q.status === 'Estimated');
  const conversion = quotations.length ? Math.round((approved.length / quotations.length) * 100) : 0;
  const outOfStock = materials.filter((m) => !m.available).length;

  const createUser = async () => {
    const e: Record<string, string> = {};
    if (form.name.trim().length < 2) e.name = 'Required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Valid email required';
    if (form.password.length < 8) e.password = 'At least 8 characters';
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      const u = await api.createUser(form);
      setUsers((prev) => [...(prev ?? []), u]);
      setDialog(false);
      notify('User created', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const backup = async () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), customers, projects, quotations, materials, pricing }, null, 2)], { type: 'application/json' });
    try {
      await saveFile(`cubik-backup-${new Date().toISOString().slice(0, 10)}.json`, blob);
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  return (
    <>
      <PageHeader title="Administration" subtitle="Business overview, users and system" actions={<Button startIcon={<DownloadIcon />} variant="outlined" color="inherit" onClick={backup}>Download data backup</Button>} />
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          ['Approved value', formatINR(approved.reduce((a, q) => a + q.breakdown.total, 0))],
          ['Pipeline (estimated)', formatINR(estimated.reduce((a, q) => a + q.breakdown.total, 0))],
          ['Quote → approval', `${conversion}%`],
          ['Customers', String(customers.length)],
        ].map(([k, v]) => (
          <Grid item xs={6} md={3} key={k}>
            <Card sx={{ p: 2.5 }}>
              <Typography variant="overline" color="text.secondary">{k}</Typography>
              <Typography sx={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 28, fontWeight: 700 }}>{v}</Typography>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Grid container spacing={3}>
        <Grid item xs={12} md={5}>
          <Card sx={{ p: 2.5, height: '100%' }}>
            <Typography variant="subtitle2" sx={{ mb: 2 }}>Projects by status</Typography>
            <Stack spacing={1.5}>
              {byStatus.map(({ s, n }) => (
                <Box key={s}>
                  <Stack direction="row" justifyContent="space-between"><Typography variant="body2">{s}</Typography><Typography variant="body2" sx={{ fontWeight: 600 }}>{n}</Typography></Stack>
                  <LinearProgress variant="determinate" value={projects.length ? (n / projects.length) * 100 : 0} sx={{ height: 6, borderRadius: 3, bgcolor: '#f1ece4', '& .MuiLinearProgress-bar': { bgcolor: STATUS_COLOR[s] } }} />
                </Box>
              ))}
            </Stack>
            <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>System</Typography>
            <Stack spacing={0.5}>
              <Typography variant="body2">Data: {backend === 'server' ? <Chip size="small" color="success" label="PostgreSQL server" /> : <Chip size="small" label="Demo – this browser only" />}</Typography>
              <Typography variant="body2">Materials: {materials.length} ({outOfStock} out of stock)</Typography>
              <Typography variant="body2">Base rate: {formatINR(pricing.baseRatePerSqft)}/sq.ft</Typography>
            </Stack>
          </Card>
        </Grid>
        <Grid item xs={12} md={7}>
          <Card sx={{ p: 2.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="subtitle2">Users</Typography>
              <Button size="small" startIcon={<AddIcon />} onClick={() => setDialog(true)} disabled={backend !== 'server'}>Add user</Button>
            </Stack>
            {backend !== 'server' && <Alert severity="info" sx={{ mb: 1 }}>Adding users needs the server. Demo mode has one admin and one designer account.</Alert>}
            {usersError && <Alert severity="error">{usersError}</Alert>}
            {!users && !usersError ? (
              <LinearProgress color="secondary" />
            ) : (
              <Table size="small">
                <TableHead><TableRow><TableCell>Name</TableCell><TableCell>Email</TableCell><TableCell>Role</TableCell></TableRow></TableHead>
                <TableBody>
                  {users?.map((u) => (
                    <TableRow key={u.id}><TableCell>{u.name}</TableCell><TableCell>{u.email}</TableCell><TableCell><Chip size="small" label={u.role} color={u.role === 'admin' ? 'secondary' : 'default'} /></TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </Grid>
      </Grid>

      <Dialog open={dialog} onClose={() => setDialog(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Add user</DialogTitle>
        <DialogContent>
          <Stack spacing={1} sx={{ pt: 1 }}>
            <TextField label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={!!errors.name} helperText={errors.name ?? ' '} />
            <TextField label="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={!!errors.email} helperText={errors.email ?? ' '} />
            <TextField label="Temporary password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={!!errors.password} helperText={errors.password ?? ' '} />
            <TextField select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as User['role'] })}>
              <MenuItem value="designer">Designer</MenuItem>
              <MenuItem value="admin">Administrator</MenuItem>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setDialog(false)}>Cancel</Button>
          <Button variant="contained" onClick={createUser}>Create</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
