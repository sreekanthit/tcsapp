/**
 * MY PROJECTS: search, filter by status, open, duplicate, change status, delete.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, CardActions, Grid, IconButton, InputAdornment, MenuItem, Select, Stack, TextField, Tooltip, Typography, CircularProgress } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import SearchIcon from '@mui/icons-material/SearchRounded';
import CopyIcon from '@mui/icons-material/ContentCopyRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { deleteProject, saveProject } from '../features/projects/projectsSlice';
import { ProjectCard } from '../components/dashboard/ProjectCard';
import { NewDesignDialog } from '../components/dashboard/NewDesignDialog';
import { PageHeader } from '../components/common/PageHeader';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useNotify } from '../components/common/Notifier';
import { uid } from '../utils/id';
import type { Project, ProjectStatus } from '../types';

const STATUSES: ProjectStatus[] = ['Draft', 'In Discussion', 'Quoted', 'Approved', 'In Production', 'Completed'];

export default function ProjectsPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const notify = useNotify();
  const { items, status } = useAppSelector((s) => s.projects);
  const customers = useAppSelector((s) => s.customers.items);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'All' | ProjectStatus>('All');
  const [newOpen, setNewOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Project | null>(null);

  const q = query.trim().toLowerCase();
  const list = items
    .filter((p) => filter === 'All' || p.status === filter)
    .filter((p) => !q || `${p.name} ${customers.find((c) => c.id === p.customerId)?.name ?? ''}`.toLowerCase().includes(q))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const duplicate = async (p: Project) => {
    const now = new Date().toISOString();
    const res = await dispatch(saveProject({ project: { ...p, id: uid('prj'), name: `${p.name} (copy)`, status: 'Draft', createdAt: now, updatedAt: now }, isNew: true }));
    if (saveProject.fulfilled.match(res)) notify('Project duplicated', 'success');
    else notify(res.error.message ?? 'Could not duplicate', 'error');
  };

  const setStatus = async (p: Project, s: ProjectStatus) => {
    const res = await dispatch(saveProject({ project: { ...p, status: s, updatedAt: new Date().toISOString() }, isNew: false }));
    if (saveProject.rejected.match(res)) notify(res.error.message ?? 'Could not update', 'error');
  };

  return (
    <>
      <PageHeader title="My Projects" subtitle="Every saved customer design" actions={<Button variant="contained" startIcon={<AddIcon />} onClick={() => setNewOpen(true)}>New customer design</Button>} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 3 }}>
        <TextField placeholder="Search project or customer" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ flex: 1, maxWidth: 420 }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
        <Select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} sx={{ minWidth: 180 }}>
          <MenuItem value="All">All statuses</MenuItem>
          {STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
        </Select>
      </Stack>

      {status === 'loading' ? (
        <Stack alignItems="center" sx={{ py: 8 }}><CircularProgress color="secondary" /></Stack>
      ) : list.length === 0 ? (
        <Card sx={{ p: 5, textAlign: 'center' }}>
          <Typography color="text.secondary" sx={{ mb: 2 }}>{items.length ? 'No projects match your search.' : 'No projects yet.'}</Typography>
          {!items.length && <Button variant="contained" onClick={() => setNewOpen(true)}>Start the first design</Button>}
        </Card>
      ) : (
        <Grid container spacing={2}>
          {list.map((p) => (
            <Grid item xs={12} sm={6} lg={4} xl={3} key={p.id}>
              <ProjectCard
                project={p}
                footer={
                  <CardActions sx={{ borderTop: 1, borderColor: 'divider', justifyContent: 'space-between', px: 1.5 }}>
                    <Select size="small" value={p.status} onChange={(e) => setStatus(p, e.target.value as ProjectStatus)} sx={{ fontSize: 13, '& .MuiSelect-select': { py: 0.5 } }}>
                      {STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                    </Select>
                    <Stack direction="row">
                      {p.kitchen ? (
                        <Button size="small" onClick={() => navigate(`/kitchen/${p.id}`)}>Open</Button>
                      ) : (
                        p.roomType === 'Wardrobe' && <Button size="small" onClick={() => navigate(`/designer/${p.id}`)}>Open</Button>
                      )}
                      <Tooltip title="Duplicate"><IconButton size="small" onClick={() => duplicate(p)}><CopyIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Delete"><IconButton size="small" color="error" onClick={() => setToDelete(p)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
                    </Stack>
                  </CardActions>
                }
              />
            </Grid>
          ))}
        </Grid>
      )}

      <NewDesignDialog open={newOpen} onClose={() => setNewOpen(false)} />
      <ConfirmDialog
        open={!!toDelete}
        title="Delete project?"
        message={`"${toDelete?.name}" and its quotations will be permanently deleted.`}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete) {
            const res = await dispatch(deleteProject(toDelete.id));
            notify(deleteProject.fulfilled.match(res) ? 'Project deleted' : res.error.message ?? 'Delete failed', deleteProject.fulfilled.match(res) ? 'success' : 'error');
          }
          setToDelete(null);
        }}
      />
    </>
  );
}
