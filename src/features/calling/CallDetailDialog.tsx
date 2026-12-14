/** One call or message: summary, outcome and the word-for-word transcript. */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Link, Stack, Typography } from '@mui/material';
import { callingApi, CallingError } from './api';
import { fmtDateTime, fmtDuration, KIND_LABEL, LANG_LABEL, OUTCOME_LABEL } from './labels';
import type { CallLog } from './types';

export function CallDetailDialog({ callId, onClose }: { callId: string | null; onClose: () => void }) {
  const [call, setCall] = useState<CallLog | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setCall(null);
    setError('');
    if (callId) callingApi.call(callId).then(setCall).catch((e: CallingError) => setError(e.message));
  }, [callId]);

  return (
    <Dialog open={!!callId} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        {call ? `${call.channel === 'voice' ? 'Call' : call.kind ? KIND_LABEL[call.kind] ?? 'Message' : 'Message'} with ${call.lead?.name ?? ''}` : 'Call'}
        {call && (
          <Stack direction="row" spacing={1} sx={{ mt: 0.5 }} flexWrap="wrap" useFlexGap>
            <Chip size="small" label={OUTCOME_LABEL[call.outcome ?? ''] ?? call.outcome ?? call.status} />
            <Chip size="small" variant="outlined" label={call.mode === 'test' ? 'Test' : 'Live'} />
            {call.language && <Chip size="small" variant="outlined" label={LANG_LABEL[call.language]} />}
            {call.sentiment && <Chip size="small" variant="outlined" label={`Mood: ${call.sentiment}`} />}
            <Chip size="small" variant="outlined" label={`${fmtDateTime(call.startedAt ?? call.createdAt)} · ${fmtDuration(call.durationSec)}`} />
          </Stack>
        )}
      </DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error">{error}</Alert>}
        {call && (
          <Stack spacing={2}>
            {call.blockedReason && <Alert severity="warning">{call.blockedReason}</Alert>}
            {call.summary && (
              <Box>
                <Typography variant="subtitle2">Summary</Typography>
                <Typography variant="body2">{call.summary}</Typography>
                {call.nextAction && <Typography variant="body2" sx={{ mt: 0.5 }}><b>Next action:</b> {call.nextAction}</Typography>}
              </Box>
            )}
            {call.messageText && (
              <Box>
                <Typography variant="subtitle2">Message</Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{call.messageText}</Typography>
              </Box>
            )}
            {call.recordingUrl && <Link href={call.recordingUrl} target="_blank" rel="noreferrer">Listen to the recording</Link>}
            {call.transcript?.length > 0 && (
              <>
                <Divider />
                <Typography variant="subtitle2">Transcript</Typography>
                <Stack spacing={0.75}>
                  {call.transcript.map((t, i) => (
                    <Typography key={i} variant="body2" color={t.role === 'system' ? 'text.secondary' : 'text.primary'} sx={{ fontStyle: t.role === 'system' ? 'italic' : 'normal' }}>
                      <b>{t.role === 'ai' ? 'AI' : t.role === 'customer' ? 'Customer' : 'Note'}:</b> {t.text}
                    </Typography>
                  ))}
                </Stack>
              </>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}
