/**
 * Test call in the browser: you play the customer. Type (or speak, in Chrome)
 * and the AI answers exactly as it would on a real call. Nothing is dialled.
 * When the call ends, the answers are saved to the lead like a real call.
 */
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, IconButton, Paper, Stack, Switch, TextField, Tooltip, Typography, FormControlLabel } from '@mui/material';
import SendIcon from '@mui/icons-material/SendRounded';
import MicIcon from '@mui/icons-material/MicRounded';
import CallEndIcon from '@mui/icons-material/CallEndRounded';
import { callingApi, CallingError } from './api';
import { LANG_LABEL, OUTCOME_LABEL, SPEECH_LANG, v } from './labels';
import type { CallLog, Lang } from './types';

interface Line {
  role: 'ai' | 'customer' | 'system';
  text: string;
}

type SpeechRec = { lang: string; interimResults: boolean; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; onerror: () => void; start: () => void; stop: () => void };

export function TestCallConsole({ callId, firstReply, firstLanguage, brain, onEnded }: { callId: string; firstReply: string; firstLanguage: Lang; brain?: string; onEnded: (call: CallLog) => void }) {
  const [lines, setLines] = useState<Line[]>([{ role: 'ai', text: firstReply }]);
  const [lang, setLang] = useState<Lang>(firstLanguage);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [ended, setEnded] = useState<CallLog | null>(null);
  const [error, setError] = useState('');
  const [speak, setSpeak] = useState(false);
  const [listening, setListening] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const recRef = useRef<SpeechRec | null>(null);

  const Rec = (window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SpeechRec }).webkitSpeechRecognition;

  // Braces matter: newer Chrome returns a promise here, and React would call it as the clean-up.
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [lines]);

  const say = (t: string, l: Lang) => {
    if (!speak || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(t);
    u.lang = SPEECH_LANG[l];
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  const send = async (raw?: string) => {
    const t = (raw ?? text).trim();
    if (!t || busy || ended) return;
    setText('');
    setError('');
    setBusy(true);
    setLines((x) => [...x, { role: 'customer', text: t }]);
    try {
      const r = await callingApi.turn(callId, t);
      setLang(r.language);
      setLines((x) => [...x, ...r.events.map((e) => ({ role: 'system' as const, text: e })), { role: 'ai', text: r.reply }]);
      say(r.reply, r.language);
      if (r.ended && r.call) {
        setEnded(r.call);
        onEnded(r.call);
      }
    } catch (e) {
      setError((e as CallingError).message);
    } finally {
      setBusy(false);
    }
  };

  const hangUp = async () => {
    setBusy(true);
    try {
      const c = await callingApi.endCall(callId);
      setEnded(c);
      onEnded(c);
    } catch (e) {
      setError((e as CallingError).message);
    } finally {
      setBusy(false);
    }
  };

  const listen = () => {
    if (!Rec) return;
    const r = new Rec();
    r.lang = SPEECH_LANG[lang];
    r.interimResults = false;
    r.onresult = (e) => void send(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recRef.current = r;
    setListening(true);
    r.start();
  };

  const extracted = (ended as (CallLog & { extracted?: { collected?: Record<string, unknown> } }) | null)?.extracted?.collected;

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <Chip size="small" color="secondary" label="Test call – nothing is dialled" />
        <Chip size="small" variant="outlined" label={`Language: ${LANG_LABEL[lang]}`} />
        {brain && <Chip size="small" variant="outlined" label={brain === 'llm' ? 'AI model' : 'Built-in script'} />}
        <Box sx={{ flex: 1 }} />
        <FormControlLabel control={<Switch size="small" checked={speak} onChange={(e) => setSpeak(e.target.checked)} />} label={<Typography variant="body2">Read AI replies aloud</Typography>} />
      </Stack>
      <Paper variant="outlined" sx={{ p: 1.5, height: 340, overflowY: 'auto', bgcolor: '#faf8f5' }}>
        <Stack spacing={1}>
          {lines.map((l, i) =>
            l.role === 'system' ? (
              <Typography key={i} variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>• {l.text}</Typography>
            ) : (
              <Box key={i} sx={{ alignSelf: l.role === 'ai' ? 'flex-start' : 'flex-end', maxWidth: '82%', px: 1.5, py: 1, borderRadius: 2, bgcolor: l.role === 'ai' ? '#fff' : '#2f2a26', color: l.role === 'ai' ? 'text.primary' : '#fff', border: l.role === 'ai' ? '1px solid #e7e1d9' : 'none' }}>
                <Typography variant="caption" sx={{ opacity: 0.6, display: 'block' }}>{l.role === 'ai' ? 'AI assistant' : 'Customer (you)'}</Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{l.text}</Typography>
              </Box>
            ),
          )}
          <div ref={end} />
        </Stack>
      </Paper>
      {error && <Alert severity="error">{error}</Alert>}
      {!ended ? (
        <Stack direction="row" spacing={1} alignItems="center">
          <TextField
            fullWidth
            size="small"
            autoFocus
            placeholder="Answer as the customer, in English, Telugu or Hindi…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void send()}
            disabled={busy}
          />
          {Rec && (
            <Tooltip title={listening ? 'Listening…' : `Speak (${LANG_LABEL[lang]})`}>
              <span><IconButton color={listening ? 'error' : 'default'} onClick={listen} disabled={busy || listening}><MicIcon /></IconButton></span>
            </Tooltip>
          )}
          <IconButton color="primary" onClick={() => void send()} disabled={busy || !text.trim()}><SendIcon /></IconButton>
          <Button color="error" variant="outlined" startIcon={<CallEndIcon />} onClick={hangUp} disabled={busy}>End</Button>
        </Stack>
      ) : (
        <Alert severity="success">
          <Typography variant="subtitle2">Call saved: {OUTCOME_LABEL[ended.outcome ?? ''] ?? ended.outcome}</Typography>
          <Typography variant="body2">{ended.summary}</Typography>
          {ended.nextAction && <Typography variant="body2" sx={{ mt: 0.5 }}><b>Next:</b> {ended.nextAction}</Typography>}
          {extracted && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              Saved to the customer: {Object.entries(extracted).filter(([k, x]) => x !== undefined && x !== null && !['recordingConsent'].includes(k)).map(([k, x]) => `${k}: ${Array.isArray(x) ? x.map((y) => v(String(y))).join(', ') : typeof x === 'string' ? v(x) : String(x)}`).join(' · ')}
            </Typography>
          )}
        </Alert>
      )}
    </Stack>
  );
}
