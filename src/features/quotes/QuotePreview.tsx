/**
 * The quotation as the customer will see it, drawn live from the form:
 * company header, customer and project, room-wise items, totals, payment
 * schedule, inclusions, exclusions, terms, signature and acceptance.
 * The PDF follows the same layout.
 */
import { Box, Stack, Typography } from '@mui/material';
import type { CodeQuotation } from '../journey/types';
import { fmtDate, inr } from '../journey/ui';
import { Logo } from '../../components/layout/Logo';
import { useAppSelector } from '../../hooks/store';
import { companyPhone } from '../brand';
import { PALETTE as P, byRoom, liveTotals, projectTypeLabel, unitLabel } from './model';

export function QuotePreview({ q, compact = false }: { q: CodeQuotation; compact?: boolean }) {
  const rules = useAppSelector((s) => s.pricing.rules);
  const c = rules.company;
  const t = liveTotals(q);
  const groups = byRoom(q.items.filter((i) => i.name || i.description || i.rate));
  const fs = compact ? 0.92 : 1;
  const m = q.materials ?? {};
  const matRows = m.include ? ([['Plywood', m.plywood], ['Laminate', [m.laminateBrand, m.laminateThickness].filter(Boolean).join(', ')], ['Hardware', m.hardwareBrand], ['Finish', m.finish], ['Accessories', m.accessories], ['Labour', m.labourNote], ['Installation', m.installationNote]] as [string, string | undefined][]).filter(([, v]) => v) : [];
  const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  const head = { fontSize: 10.5 * fs, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase' as const, color: P.grey, mb: 0.6 };
  return (
    <Box sx={{ bgcolor: P.surface, color: P.charcoal, borderRadius: '14px', border: `1px solid ${P.line}`, boxShadow: '0 8px 28px rgba(37,37,37,0.06)', p: compact ? 2.2 : 3.4, fontSize: 12.5 * fs, fontFamily: 'Inter, system-ui, sans-serif' }} data-testid="quote-preview">
      <Stack direction="row" alignItems="flex-start" spacing={2}>
        <Box sx={{ transform: compact ? 'scale(0.85)' : 'none', transformOrigin: 'left top' }}><Logo /></Box>
        <Box sx={{ flex: 1 }} />
        <Box sx={{ textAlign: 'right', fontSize: 11 * fs, color: P.grey, lineHeight: 1.6 }}>
          <Box>{c.address}</Box>
          <Box>{[companyPhone(c.phone), c.email].filter(Boolean).join(' · ')}</Box>
          {c.gstin && !/not set/i.test(c.gstin) && <Box>GSTIN {c.gstin}</Box>}
        </Box>
      </Stack>
      <Box sx={{ height: 2, bgcolor: P.beige, my: 2, borderRadius: 2 }} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between">
        <Box>
          <Typography sx={{ fontSize: 22 * fs, fontWeight: 750, letterSpacing: -0.2 }}>Quotation</Typography>
          <Typography sx={{ fontSize: 12 * fs, color: P.grey }}>{q.number}{q.version > 1 ? ` · Revision ${q.version}` : ''}</Typography>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'auto auto', columnGap: 2, rowGap: 0.3, fontSize: 12 * fs }}>
          <Box sx={{ color: P.grey }}>Date</Box><Box sx={{ fontWeight: 600 }}>{fmtDate(q.sharedAt ?? q.createdAt)}</Box>
          <Box sx={{ color: P.grey }}>Valid until</Box><Box sx={{ fontWeight: 600 }}>{fmtDate(q.validUntil)}</Box>
        </Box>
      </Stack>

      <Box sx={{ mt: 2, p: 1.6, borderRadius: '10px', bgcolor: P.beigePale, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.4 }}>
        <Box>
          <Box sx={head}>Prepared for</Box>
          <Box sx={{ fontWeight: 700, fontSize: 14 * fs }}>{q.customerName || 'Customer name'}</Box>
          <Box sx={{ color: P.grey }}>{[q.customerPhone, q.customerEmail].filter(Boolean).join(' · ')}</Box>
        </Box>
        <Box>
          <Box sx={head}>Project</Box>
          <Box sx={{ fontWeight: 700, fontSize: 14 * fs }}>{q.projectName || projectTypeLabel(q.projectType)}</Box>
          <Box sx={{ color: P.grey }}>{[projectTypeLabel(q.projectType), q.bhk, q.projectLocation].filter(Boolean).join(' · ')}</Box>
        </Box>
      </Box>

      {groups.length === 0 && <Box sx={{ mt: 3, py: 4, textAlign: 'center', color: P.grey, border: `1px dashed ${P.line}`, borderRadius: '10px' }}>Items you add show here</Box>}
      {groups.map((g) => {
        const sum = g.rows.reduce((s, r) => s + (Number(r.item.quantity) || 0) * (Number(r.item.rate) || 0), 0);
        return (
          <Box key={g.room} sx={{ mt: 2.2 }}>
            <Stack direction="row" alignItems="baseline" sx={{ mb: 0.6 }}>
              <Typography sx={{ fontWeight: 700, fontSize: 13.5 * fs, flex: 1 }}>{g.room}</Typography>
              <Typography sx={{ fontSize: 12 * fs, color: P.grey }}>{inr(sum)}</Typography>
            </Stack>
            <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { py: 0.8, px: 0.8, borderBottom: `1px solid ${P.line}`, fontSize: 12 * fs, verticalAlign: 'top' }, '& th': { color: P.grey, fontWeight: 600, textAlign: 'left', fontSize: 11 * fs, bgcolor: '#FBFAF8' } }}>
              <thead><tr><th style={{ width: '46%' }}>Item</th><th style={{ textAlign: 'right' }}>Qty</th><th style={{ textAlign: 'right' }}>Rate</th><th style={{ textAlign: 'right' }}>Amount</th></tr></thead>
              <tbody>
                {g.rows.map(({ item, index }) => (
                  <tr key={index}>
                    <td>
                      <Box sx={{ fontWeight: 600 }}>{item.name || item.description || 'Item'}</Box>
                      {item.name && item.description && <Box sx={{ color: P.grey, fontSize: 11.5 * fs }}>{item.description}</Box>}
                      {(item.material || item.finish) && <Box sx={{ color: P.grey, fontSize: 11 * fs }}>{[item.material, item.finish].filter(Boolean).join(' · ')}</Box>}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{Number(item.quantity) || 0} {unitLabel(item.unit)}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{inr(item.rate)}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600 }}>{inr((Number(item.quantity) || 0) * (Number(item.rate) || 0))}</td>
                  </tr>
                ))}
              </tbody>
            </Box>
          </Box>
        );
      })}

      <Stack alignItems="flex-end" sx={{ mt: 2.4 }}>
        <Box sx={{ width: { xs: '100%', sm: 300 }, fontSize: 12.5 * fs, '& > div': { display: 'flex', justifyContent: 'space-between', py: 0.45 } }}>
          <div><span>Items</span><span>{inr(t.itemsTotal)}</span></div>
          {t.charges > 0 && <div><span>Labour, installation and transport</span><span>{inr(t.charges)}</span></div>}
          <div style={{ fontWeight: 600 }}><span>Subtotal</span><span>{inr(t.subtotal)}</span></div>
          {+q.discount > 0 && <div style={{ color: P.green }}><span>Discount</span><span>− {inr(q.discount)}</span></div>}
          <div><span>GST {q.taxPercent}%{q.gstMode === 'inclusive' ? ' (included)' : ''}</span><span>{inr(t.tax)}</span></div>
          <Box sx={{ mt: 0.6, pt: 1, borderTop: `2px solid ${P.charcoal}`, fontWeight: 800, fontSize: 16 * fs }}><span>Grand total</span><span>{inr(t.grandTotal)}</span></Box>
        </Box>
      </Stack>

      {q.packages?.length > 0 && (
        <Box sx={{ mt: 2.6 }}>
          <Box sx={head}>Package options</Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: `repeat(${q.packages.length}, 1fr)` }, gap: 1 }}>
            {q.packages.map((p) => (
              <Box key={p.name} sx={{ p: 1.4, borderRadius: '10px', border: `1px solid ${P.line}` }}>
                <Box sx={{ fontWeight: 700 }}>{p.name}</Box>
                <Box sx={{ fontWeight: 800, fontSize: 15 * fs, my: 0.4 }}>{inr(p.price)}</Box>
                {[p.materials, p.work, p.services].filter(Boolean).map((x, i) => <Box key={i} sx={{ color: P.grey, fontSize: 11.5 * fs }}>{x}</Box>)}
              </Box>
            ))}
          </Box>
        </Box>
      )}

      {matRows.length > 0 && (
        <Box sx={{ mt: 2.6 }}>
          <Box sx={head}>Materials</Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 0.3 }}>
            {matRows.map(([k, v]) => [<Box key={k} sx={{ color: P.grey }}>{k}</Box>, <Box key={k + 'v'}>{v}</Box>])}
          </Box>
        </Box>
      )}

      {q.milestones.length > 0 && (
        <Box sx={{ mt: 2.6 }}>
          <Box sx={head}>Payment schedule</Box>
          {q.milestones.map((ms, i) => (
            <Stack key={i} direction="row" sx={{ py: 0.4, borderBottom: `1px solid ${P.line}` }}>
              <Box sx={{ flex: 1 }}>{ms.label}</Box>
              <Box sx={{ width: 50, textAlign: 'right', color: P.grey }}>{ms.percent}%</Box>
              <Box sx={{ width: 110, textAlign: 'right', fontWeight: 600 }}>{inr((t.grandTotal * (Number(ms.percent) || 0)) / 100)}</Box>
            </Stack>
          ))}
        </Box>
      )}

      <Box sx={{ mt: 2.6, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
        {q.inclusions && <Box><Box sx={head}>Inclusions</Box>{lines(q.inclusions).map((l, i) => <Box key={i} sx={{ mb: 0.3 }}>• {l}</Box>)}</Box>}
        {q.exclusions && <Box><Box sx={head}>Exclusions</Box>{lines(q.exclusions).map((l, i) => <Box key={i} sx={{ mb: 0.3 }}>• {l}</Box>)}</Box>}
      </Box>
      {rules.quotationTerms.length > 0 && (
        <Box sx={{ mt: 2.4 }}>
          <Box sx={head}>Terms and conditions</Box>
          {rules.quotationTerms.map((l, i) => <Box key={i} sx={{ color: P.grey, fontSize: 11.5 * fs, mb: 0.3 }}>{i + 1}. {l}</Box>)}
        </Box>
      )}
      <Stack direction="row" spacing={3} sx={{ mt: 4 }}>
        <Box sx={{ flex: 1, borderTop: `1px solid ${P.charcoal}`, pt: 0.8, fontSize: 11.5 * fs, color: P.grey }}>Authorised signature<br /><b style={{ color: P.charcoal }}>{c.name}</b></Box>
        <Box sx={{ flex: 1, borderTop: `1px solid ${P.charcoal}`, pt: 0.8, fontSize: 11.5 * fs, color: P.grey }}>Customer acceptance<br /><b style={{ color: P.charcoal }}>{q.customerName || ' '}</b></Box>
      </Stack>
    </Box>
  );
}
