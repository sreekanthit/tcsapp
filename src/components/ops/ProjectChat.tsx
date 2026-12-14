/** Team chat for one site project, with @mentions. Checks for new messages every 10 seconds. */
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Box, IconButton, Paper, Stack, TextField, Typography } from '@mui/material';
import SendIcon from '@mui/icons-material/SendRounded';
import { useAppSelector } from '../../hooks/store';
import { opsApi, opsError, type ChatMessage, type TeamMember } from '../../features/ops/api';
import { brand } from '../../theme';
import { colorFor } from './ui';

const dayLabel = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const time = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

function withMentions(text: string, names: string[]): ReactNode[] {
  if (!names.length) return [text];
  const esc = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(@(?:${esc.join('|')}))`, 'gi');
  const one = new RegExp(`^@(?:${esc.join('|')})$`, 'i');
  return text.split(re).map((part, i) => (one.test(part) ? <Box key={i} component="span" sx={{ color: '#4f6bd8', fontWeight: 600 }}>{part}</Box> : <Fragment key={i}>{part}</Fragment>));
}

export function ProjectChat({ orderId, height = 520, onRead }: { orderId: string; height?: number | string; onRead?: () => void }) {
  const me = useAppSelector((s) => s.auth.user);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    setMsgs([]);
    setError('');
    const load = () => opsApi.chatMessages(orderId).then((m) => { if (live) { setMsgs(m); onRead?.(); } }).catch((e) => live && setError(opsError(e)));
    void load();
    opsApi.team().then((t) => live && setTeam(t)).catch(() => undefined);
    const timer = window.setInterval(load, 10000);
    return () => { live = false; window.clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);

  const names = useMemo(() => team.map((t) => t.name), [team]);
  const mentionQuery = /@([\w.]*)$/.exec(text)?.[1];
  const suggestions = mentionQuery !== undefined ? team.filter((t) => t.name.toLowerCase().startsWith(mentionQuery.toLowerCase())).slice(0, 6) : [];

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      const m = await opsApi.postChat(orderId, body);
      setMsgs((l) => [...l, m]);
      setText('');
    } catch (e) {
      setError(opsError(e));
    } finally {
      setSending(false);
    }
  };

  let lastDay = '';
  return (
    <Stack sx={{ height, minHeight: 0 }}>
      <Box sx={{ flex: 1, overflowY: 'auto', p: 2, bgcolor: brand.ivory, borderRadius: 2 }}>
        {error && <Alert severity="info" sx={{ mb: 2 }}>{error}</Alert>}
        {!error && msgs.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', mt: 4 }}>No messages yet. Type @ to mention someone.</Typography>}
        {msgs.map((m) => {
          const d = dayLabel(m.createdAt);
          const sep = d !== lastDay;
          lastDay = d;
          const mine = m.userId === me?.id;
          return (
            <Fragment key={m.id}>
              {sep && <Typography variant="caption" color="text.secondary" component="div" sx={{ textAlign: 'center', my: 1.5 }}>{d}</Typography>}
              <Stack alignItems={mine ? 'flex-end' : 'flex-start'} sx={{ mb: 1 }}>
                <Paper elevation={0} sx={{ px: 1.5, py: 1, maxWidth: '78%', borderRadius: 2, border: `1px solid ${brand.line}`, bgcolor: mine ? '#efe6d6' : '#fff' }}>
                  {!mine && <Typography variant="caption" sx={{ fontWeight: 700, color: colorFor(m.userName) }}>{m.userName}</Typography>}
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{withMentions(m.body, names)}</Typography>
                  <Typography variant="caption" color="text.secondary" component="div" sx={{ textAlign: 'right', fontSize: 10.5 }}>{time(m.createdAt)}</Typography>
                </Paper>
              </Stack>
            </Fragment>
          );
        })}
        <div ref={end} />
      </Box>
      <Box sx={{ position: 'relative', pt: 1 }}>
        {suggestions.length > 0 && (
          <Paper sx={{ position: 'absolute', bottom: '100%', left: 0, mb: 0.5, zIndex: 2, minWidth: 220 }}>
            {suggestions.map((t) => (
              <Box key={t.id} onMouseDown={(e) => { e.preventDefault(); setText((s) => s.replace(/@[\w.]*$/, `@${t.name} `)); }}
                sx={{ px: 1.5, py: 0.8, cursor: 'pointer', '&:hover': { bgcolor: brand.cream } }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{t.name}</Typography>
                <Typography variant="caption" color="text.secondary">{t.role}</Typography>
              </Box>
            ))}
          </Paper>
        )}
        <Stack direction="row" spacing={1} alignItems="flex-end">
          <TextField fullWidth size="small" multiline maxRows={4} placeholder="Message the team. Type @ to mention." value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !suggestions.length) { e.preventDefault(); void send(); } }} />
          <IconButton color="primary" disabled={sending || !text.trim()} onClick={send} sx={{ bgcolor: brand.charcoal, color: '#fff', '&:hover': { bgcolor: brand.ink } }}><SendIcon fontSize="small" /></IconButton>
        </Stack>
      </Box>
    </Stack>
  );
}
