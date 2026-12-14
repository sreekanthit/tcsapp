/**
 * CUSTOMERS: list, add, edit, delete, and start a design for a customer.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, InputAdornment, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import DesignIcon from '@mui/icons-material/DoorSlidingOutlined';
import SearchIcon from '@mui/icons-material/SearchRounded';
import HouseIcon from '@mui/icons-material/HomeWorkOutlined';
import PlanIcon from '@mui/icons-material/SpaceDashboardOutlined';
import FollowIcon from '@mui/icons-material/PhoneInTalkOutlined';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { deleteCustomer, saveCustomer } from '../features/customers/customersSlice';
import { designerActions } from '../features/wardrobe/designerSlice';
import { PageHeader } from '../components/common/PageHeader';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useNotify } from '../components/common/Notifier';
import { validateCustomer } from '../utils/validation';
import { formatDate } from '../utils/format';
import { uid } from '../utils/id';
import type { Customer } from '../types';
import { FollowUpDialog } from '../features/calling/FollowUpDialog';
import { callingApi, CallingError } from '../features/calling/api';
import type { Lead } from '../features/calling/types';

const EMPTY = { name: '', phone: '', email: '', city: '', address: '' };

export default function CustomersPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const notify = useNotify();
  const customers = useAppSelector((s) => s.customers.items);
  const projects = useAppSelector((s) => s.projects.items);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toDelete, setToDelete] = useState<Customer | null>(null);
  const [query, setQuery] = useState('');
  const [followLead, setFollowLead] = useState<Lead | null>(null);

  // Follow up: find or create this customer's lead, then open the AI call / message window.
  const followUp = async (c: Customer) => {
    try {
      setFollowLead(await callingApi.leadForCustomer(c.id));
    } catch (e) {
      notify((e as CallingError).message, 'warning');
    }
  };

  const open = (c: Customer | null) => {
    setIsNew(!c);
    setEditing(c ?? ({ id: uid('cus'), ...EMPTY, createdAt: new Date().toISOString() } as Customer));
    setForm(c ? { name: c.name, phone: c.phone, email: c.email, city: c.city, address: c.address } : EMPTY);
    setErrors({});
  };

  const submit = async () => {
    const errs = validateCustomer(form);
    setErrors(errs);
    if (Object.keys(errs).length || !editing) return;
    const res = await dispatch(saveCustomer({ customer: { ...editing, ...form }, isNew }));
    if (saveCustomer.fulfilled.match(res)) {
      notify('Customer saved', 'success');
      setEditing(null);
    } else notify(res.error.message ?? 'Save failed', 'error');
  };

  const q = query.trim().toLowerCase();
  const list = customers.filter((c) => !q || `${c.name} ${c.phone} ${c.email} ${c.city}`.toLowerCase().includes(q));

  return (
    <>
      <PageHeader title="Customers" subtitle={`${customers.length} customers`} actions={<Button variant="contained" startIcon={<AddIcon />} onClick={() => open(null)}>Add customer</Button>} />
      <TextField placeholder="Search name, phone, email or city" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ mb: 2, width: '100%', maxWidth: 420 }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
      <Card>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Mobile</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>City</TableCell>
                <TableCell align="center">Projects</TableCell>
                <TableCell>Added</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.map((c) => (
                <TableRow key={c.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{c.name}</TableCell>
                  <TableCell>{c.phone}</TableCell>
                  <TableCell>{c.email || '—'}</TableCell>
                  <TableCell>{c.city || '—'}</TableCell>
                  <TableCell align="center">{projects.filter((p) => p.customerId === c.id).length}</TableCell>
                  <TableCell>{formatDate(c.createdAt)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Follow up: AI call or WhatsApp message">
                      <IconButton size="small" color="secondary" onClick={() => void followUp(c)}><FollowIcon fontSize="small" /></IconButton>
                    </Tooltip>
                    <Tooltip title="Floor plan: mark the rooms and design each one">
                      <IconButton size="small" onClick={() => navigate(`/plan/${c.id}`)}><PlanIcon fontSize="small" /></IconButton>
                    </Tooltip>
                    <Tooltip title="Full house: all rooms and one quotation">
                      <IconButton size="small" onClick={() => navigate(`/house/${c.id}`)}><HouseIcon fontSize="small" /></IconButton>
                    </Tooltip>
                    <Tooltip title="New wardrobe design for this customer">
                      <IconButton size="small" onClick={() => { dispatch(designerActions.newDesign({ customerId: c.id, projectName: `${c.name} – Wardrobe` })); navigate('/designer'); }}><DesignIcon fontSize="small" /></IconButton>
                    </Tooltip>
                    <Tooltip title="Edit"><IconButton size="small" onClick={() => open(c)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title="Delete"><IconButton size="small" color="error" onClick={() => setToDelete(c)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
              {!list.length && (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 5 }}>
                    <Typography color="text.secondary">{customers.length ? 'No customers match your search.' : 'No customers yet. Add your first customer.'}</Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Dialog open={!!editing} onClose={() => setEditing(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{isNew ? 'Add customer' : 'Edit customer'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={1.5} sx={{ pt: 1 }}>
            {(['name', 'phone', 'email', 'city'] as const).map((k) => (
              <Grid item xs={12} sm={6} key={k}>
                <TextField fullWidth label={{ name: 'Name *', phone: 'Mobile *', email: 'Email', city: 'City' }[k]} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} error={!!errors[k]} helperText={errors[k] ?? ' '} />
              </Grid>
            ))}
            <Grid item xs={12}>
              <TextField fullWidth multiline minRows={2} label="Site address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setEditing(null)}>Cancel</Button>
          <Button variant="contained" onClick={submit}>Save</Button>
        </DialogActions>
      </Dialog>

      <FollowUpDialog lead={followLead} open={!!followLead} onClose={() => setFollowLead(null)} />

      <ConfirmDialog
        open={!!toDelete}
        title="Delete customer?"
        message={projects.some((p) => p.customerId === toDelete?.id) ? 'This customer has projects. Delete or reassign those projects first.' : `${toDelete?.name} will be permanently deleted.`}
        confirmLabel={projects.some((p) => p.customerId === toDelete?.id) ? 'OK' : 'Delete'}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete && !projects.some((p) => p.customerId === toDelete.id)) {
            const res = await dispatch(deleteCustomer(toDelete.id));
            notify(deleteCustomer.fulfilled.match(res) ? 'Customer deleted' : res.error.message ?? 'Delete failed', deleteCustomer.fulfilled.match(res) ? 'success' : 'error');
          }
          setToDelete(null);
        }}
      />
    </>
  );
}
