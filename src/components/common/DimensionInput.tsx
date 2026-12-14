/**
 * Size input + slider shown in FEET and INCHES.
 * `value`, `min`, `max` are in the unit the caller stores (mm by default, or
 * inches when `unit="in"`). The user types 7'6", 7 6, 7.5 (feet) or 90in.
 * The value is only sent to the store when it is valid (on Enter / blur / slider
 * release), so half-typed numbers never break the 3D model.
 */
import { useEffect, useState } from 'react';
import { Box, Slider, Stack, TextField, Typography } from '@mui/material';
import { inchesText, parseFeetInches, MM_PER_INCH } from '../../utils/format';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Slider step in the stored unit. Default: 1 inch. */
  step?: number;
  /** Stored unit of value/min/max. */
  unit?: 'mm' | 'in';
  helper?: string;
  onCommit: (value: number) => void;
}

export function DimensionInput({ label, value, min, max, step, unit = 'mm', helper, onCommit }: Props) {
  const toIn = (v: number) => (unit === 'mm' ? v / MM_PER_INCH : v);
  const fromIn = (inch: number) => (unit === 'mm' ? Math.round(inch * MM_PER_INCH) : Math.round(inch * 2) / 2);
  const sliderStep = step ?? (unit === 'mm' ? MM_PER_INCH : 0.5);

  const [text, setText] = useState(inchesText(toIn(value)));
  const [slider, setSlider] = useState(value);
  const [error, setError] = useState<string | null>(null);

  // Keep local text in sync when the store value changes elsewhere (undo, presets …).
  useEffect(() => {
    setText(inchesText(toIn(value)));
    setSlider(value);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, unit]);

  const commit = () => {
    const inches = parseFeetInches(text);
    if (inches === null) {
      setError(`Type feet and inches, like 7'6" or 7.5`);
      return;
    }
    const n = fromIn(inches);
    const lo = Math.ceil(min - 0.5);
    const hi = Math.floor(max + 0.5);
    if (n < lo || n > hi) {
      setError(`Allowed: ${inchesText(toIn(min))} to ${inchesText(toIn(max))}`);
      return;
    }
    const clamped = Math.min(max, Math.max(min, n));
    setError(null);
    setText(inchesText(toIn(clamped)));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <Box>
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
        <Typography variant="body2" sx={{ fontWeight: 500 }}>{label}</Typography>
        <TextField
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          error={!!error}
          placeholder={`7' 6"`}
          inputProps={{ 'aria-label': `${label} in feet and inches`, style: { textAlign: 'right', padding: '6px 8px' } }}
          sx={{ width: 100 }}
        />
      </Stack>
      <Slider
        size="small"
        color="secondary"
        min={min}
        max={max}
        step={sliderStep}
        value={slider}
        valueLabelDisplay="auto"
        valueLabelFormat={(v) => inchesText(toIn(v))}
        onChange={(_, v) => {
          setSlider(v as number);
          setText(inchesText(toIn(v as number)));
        }}
        onChangeCommitted={(_, v) => onCommit(fromIn(toIn(v as number)))}
        sx={{ mt: -0.5 }}
      />
      {(error || helper) && (
        <Typography variant="caption" color={error ? 'error' : 'text.secondary'} sx={{ display: 'block', mt: -0.8 }}>
          {error ?? helper}
        </Typography>
      )}
    </Box>
  );
}
