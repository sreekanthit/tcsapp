/**
 * CUSTOMER QUOTATIONS: list every quotation, re-download the PDF,
 * and mark quotations Approved / Rejected (admin) – clearly separating
 * ESTIMATED quotes from APPROVED ones.
 */
import { useState } from 'react';
import { Card, Chip, IconButton, Link, Menu, MenuItem, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, Tooltip, Typography } from '@mui/material';
import PdfIcon from '@mui/icons-material/PictureAsPdfOutlined';
import MoreIcon from '@mui/icons-material/MoreVertRounded';
import { useAppDispatch, useAppSelector } from '../hooks/store';
import { deleteQuotation, saveProject, saveQuotation } from '../features/projects/projectsSlice';
import { downloadQuotationPdf } from '../components/quotation/quotationActions';
import { PageHeader } from '../components/common/PageHeader';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useNotify } from '../components/common/Notifier';
import { formatDate, formatINR } from '../utils/format';
import type { Quotation, QuotationStatus } from '../types';

const COLORS: Record<QuotationStatus, { bg: string; fg: string }> = {
  Estimated: { bg: '#f6ecd9', fg: '#8a6d3b' },
  Approved: { bg: '#4d7c5a', fg: '#fff' },
  Rejected: { bg: '#eee', fg: '#777' },
};

export default function QuotationsPage() {
  const dispatch = useAppDispatch();
  const notify = useNotify();
  const quotations = useAppSelector((s) => s.projects.quotations);
  const projects = useAppSelector((s) => s.projects.items);
  const customers = useAppSelector((s) => s.customers.items);
  const materials = useAppSelector((s) => s.materials.items);
  const rules = useAppSelector((s) => s.pricing.rules);
  const isAdmin = useAppSelector((s) => s.auth.user?.role === 'admin');
  const [tab, setTab] = useState<'All' | QuotationStatus>('All');
  const plans = useAppSelector((s) => s.plans.items);
  const [menu, setMenu] = useState<{ el: HTMLElement; q: Quotation } | null>(null);
  const [toDelete, setToDelete] = useState<Quotation | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const list = quotations.filter((q) => tab === 'All' || q.status === tab).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const pdf = async (q: Quotation) => {
    const project = projects.find((p) => p.id === q.projectId);
    if (!project) return notify('The project for this quotation was deleted', 'error');
    setBusyId(q.id);
    try {
      await downloadQuotationPdf(q, project, customers.find((c) => c.id === q.customerId), materials, rules, plans.find((pl) => pl.customerId === q.customerId));
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const setStatus = async (q: Quotation, status: QuotationStatus) => {
    setMenu(null);
    const res = await dispatch(saveQuotation({ quotation: { ...q, status, approvedAt: status === 'Approved' ? new Date().toISOString() : undefined }, isNew: false }));
    if (saveQuotation.rejected.match(res)) return notify(res.error.message ?? 'Update failed', 'error');
    const project = projects.find((p) => p.id === q.projectId);
    if (project && status === 'Approved') await dispatch(saveProject({ project: { ...project, status: 'Approved', updatedAt: new Date().toISOString() }, isNew: false }));
    notify(`Quotation ${q.number} marked ${status}`, 'success');
  };

  return (
    <>
      <PageHeader title="Customer Quotations" subtitle="Estimated quotations become final only when approved" />
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }} textColor="inherit" TabIndicatorProps={{ sx: { bgcolor: 'secondary.main' } }}>
        {(['All', 'Estimated', 'Approved', 'Rejected'] as const).map((t) => (
          <Tab key={t} value={t} label={`${t} (${t === 'All' ? quotations.length : quotations.filter((q) => q.status === t).length})`} />
        ))}
      </Tabs>
      <Card>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Number</TableCell>
                <TableCell>Customer</TableCell>
                <TableCell>Project</TableCell>
                <TableCell>Date</TableCell>
                <TableCell>Valid until</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.map((q) => {
                const expired = q.status === 'Estimated' && new Date(q.validUntil) < new Date();
                return (
                  <TableRow key={q.id} hover>
                    <TableCell sx={{ fontWeight: 600 }}>{q.number}</TableCell>
                    <TableCell>{customers.find((c) => c.id === q.customerId)?.name ?? '—'}</TableCell>
                    <TableCell>{q.rooms?.length ? `Full house (${q.rooms.length} rooms)` : projects.find((p) => p.id === q.projectId)?.name ?? <i>deleted</i>}</TableCell>
                    <TableCell>{formatDate(q.createdAt)}</TableCell>
                    <TableCell sx={{ color: expired ? 'error.main' : undefined }}>{formatDate(q.validUntil)}{expired ? ' (expired)' : ''}</TableCell>
                    <TableCell><Chip size="small" label={q.status} sx={{ bgcolor: COLORS[q.status].bg, color: COLORS[q.status].fg }} /></TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>{formatINR(q.breakdown.total)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Download PDF">
                        <span><IconButton size="small" disabled={busyId === q.id} onClick={() => pdf(q)}><PdfIcon fontSize="small" /></IconButton></span>
                      </Tooltip>
                      {q.pdfUrl && <Link href={q.pdfUrl} target="_blank" rel="noreferrer" sx={{ fontSize: 12, mx: 0.5 }}>Stored copy</Link>}
                      <IconButton size="small" onClick={(e) => setMenu({ el: e.currentTarget, q })} aria-label="More actions"><MoreIcon fontSize="small" /></IconButton>
                    </TableCell>
                  </TableRow>
                );
              })}
              {!list.length && (
                <TableRow>
                  <TableCell colSpan={8} align="center" sx={{ py: 5 }}>
                    <Stack spacing={1} alignItems="center">
                      <Typography color="text.secondary">No quotations here yet.</Typography>
                      <Typography variant="caption" color="text.secondary">Create one from the Wardrobe Designer with “Generate quotation”.</Typography>
                    </Stack>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        {isAdmin && menu?.q.status !== 'Approved' && <MenuItem onClick={() => menu && setStatus(menu.q, 'Approved')}>Mark as Approved</MenuItem>}
        {isAdmin && menu?.q.status !== 'Rejected' && <MenuItem onClick={() => menu && setStatus(menu.q, 'Rejected')}>Mark as Rejected</MenuItem>}
        {isAdmin && menu?.q.status !== 'Estimated' && <MenuItem onClick={() => menu && setStatus(menu.q, 'Estimated')}>Back to Estimated</MenuItem>}
        {!isAdmin && <MenuItem disabled>Only an admin can approve quotations</MenuItem>}
        <MenuItem sx={{ color: 'error.main' }} onClick={() => { setToDelete(menu!.q); setMenu(null); }}>Delete</MenuItem>
      </Menu>
      <ConfirmDialog
        open={!!toDelete}
        title="Delete quotation?"
        message={`${toDelete?.number} will be permanently deleted.`}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete) await dispatch(deleteQuotation(toDelete.id));
          setToDelete(null);
        }}
      />
      {!isAdmin && <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: 'block' }}>Approval of quotations is limited to administrators.</Typography>}
    </>
  );
}
