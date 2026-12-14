/** Edits the payment steps of an order: name, amount (or %), due date. */
import { Alert, Box, Button, IconButton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import { defaultSteps, inr, type StepInput } from './api';

export function stepsTotal(steps: StepInput[]) {
  return Math.round(steps.reduce((s, x) => s + (Number(x.amount) || 0), 0) * 100) / 100;
}

export function ScheduleEditor({ steps, total, onChange }: { steps: StepInput[]; total: number; onChange: (s: StepInput[]) => void }) {
  const set = (i: number, patch: Partial<StepInput>) => onChange(steps.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const sum = stepsTotal(steps);
  const diff = Math.round((total - sum) * 100) / 100;
  return (
    <Box>
      <Stack spacing={1.25}>
        {steps.map((s, i) => (
          <Stack key={s.id ?? i} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
            <TextField size="small" label="Payment step" value={s.label} onChange={(e) => set(i, { label: e.target.value })} sx={{ flex: 2 }} />
            <TextField size="small" label="Amount (₹)" type="number" value={s.amount || ''} onChange={(e) => set(i, { amount: Number(e.target.value) })} sx={{ flex: 1, minWidth: 130 }}
              helperText={total > 0 && s.amount ? `${Math.round((s.amount / total) * 1000) / 10}% of total` : ' '} />
            <TextField size="small" label="Due date" type="date" value={s.dueDate ?? ''} onChange={(e) => set(i, { dueDate: e.target.value || null })} InputLabelProps={{ shrink: true }} sx={{ flex: 1, minWidth: 150 }} helperText="Reminders need a date" />
            <Tooltip title="Remove this step">
              <span><IconButton onClick={() => onChange(steps.filter((_, j) => j !== i))} disabled={steps.length <= 1}><DeleteIcon /></IconButton></span>
            </Tooltip>
          </Stack>
        ))}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
        <Button size="small" startIcon={<AddIcon />} onClick={() => onChange([...steps, { label: '', amount: Math.max(0, diff), dueDate: null }])}>Add a step</Button>
        <Button size="small" onClick={() => total > 0 && onChange(defaultSteps(total))} disabled={!(total > 0)}>Use 50 / 40 / 10</Button>
        {diff !== 0 && steps.length > 0 && (
          <Button size="small" onClick={() => set(steps.length - 1, { amount: Math.round((steps[steps.length - 1].amount + diff) * 100) / 100 })}>Put the difference in the last step</Button>
        )}
      </Stack>
      {diff !== 0 ? (
        <Alert severity="warning" sx={{ mt: 1 }}>The steps add up to {inr(sum)}, but the total is {inr(total)} ({diff > 0 ? `${inr(diff)} short` : `${inr(-diff)} over`}).</Alert>
      ) : (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>The steps add up to the total of {inr(total)}.</Typography>
      )}
    </Box>
  );
}
