/**
 * Team chat: one chat per site project with @mentions, plus a WhatsApp inbox of client
 * messages logged on leads (sent and received through the calling setup).
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Badge, Box, Button, Card, InputAdornment, MenuItem, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/SearchRounded';
import OpenIcon from '@mui/icons-material/OpenInNewRounded';
import { ProjectChat } from '../components/ops/ProjectChat';
import { ErrorNote, Loading, PageHeader, Pill, STAGE_COLOR, colorFor, initials } from '../components/ops/ui';
import { STAGE_LABEL, STAGES, opsApi, opsError, type ChatThread, type Stage, type WhatsAppThread } from '../features/ops/api';
import { brand } from '../theme';

const when = (d: string) => {
  const x = new Date(d);
  const today = new Date().toDateString() === x.toDateString();
  return today ? x.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

function ListRow({ title, sub, time, unread, active, onClick }: { title: string; sub: string; time?: string; unread?: number; active: boolean; onClick: () => void }) {
  return (
    <Stack direction="row" spacing={1.2} alignItems="center" onClick={onClick}
      sx={{ px: 1.5, py: 1.2, cursor: 'pointer', borderLeft: `3px solid ${active ? brand.gold : 'transparent'}`, bgcolor: active ? brand.cream : 'transparent', '&:hover': { bgcolor: brand.ivory } }}>
      <Avatar sx={{ width: 34, height: 34, fontSize: 13, fontWeight: 700, bgcolor: `${colorFor(title)}22`, color: colorFor(title) }}>{initials(title)}</Avatar>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{title}</Typography>
        <Typography variant="caption" color="text.secondary" noWrap component="div">{sub}</Typography>
      </Box>
      <Stack alignItems="flex-end" spacing={0.4}>
        {time && <Typography variant="caption" color="text.secondary">{time}</Typography>}
        {!!unread && <Box sx={{ minWidth: 18, height: 18, px: 0.6, borderRadius: 9, bgcolor: 'error.main', color: '#fff', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{unread}</Box>}
      </Stack>
    </Stack>
  );
}

export default function TeamChatPage() {
  const nav = useNavigate();
  const [tab, setTab] = useState<'team' | 'whatsapp'>('team');
  const [threads, setThreads] = useState<ChatThread[] | null>(null);
  const [wa, setWa] = useState<WhatsAppThread[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [stage, setStage] = useState<'all' | Stage>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [openWa, setOpenWa] = useState<string | null>(null);

  const loadThreads = () => opsApi.chatThreads().then((t) => { setThreads(t); setOpen((o) => o ?? t[0]?.id ?? null); }).catch((e) => setError(opsError(e)));
  useEffect(() => {
    void loadThreads();
    const timer = window.setInterval(loadThreads, 20000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (tab === 'whatsapp' && !wa) opsApi.whatsapp().then((w) => { setWa(w); setOpenWa(w[0]?.lead.id ?? null); }).catch((e) => setError(opsError(e)));
  }, [tab, wa]);

  const shown = useMemo(() => (threads ?? []).filter((t) => (stage === 'all' || t.stage === stage) && (!q || `${t.title} ${t.client} ${t.city}`.toLowerCase().includes(q.toLowerCase()))), [threads, q, stage]);
  const waShown = useMemo(() => (wa ?? []).filter((w) => !q || w.lead.name.toLowerCase().includes(q.toLowerCase())), [wa, q]);
  const current = threads?.find((t) => t.id === open);
  const currentWa = wa?.find((w) => w.lead.id === openWa);
  const unread = (threads ?? []).reduce((a, t) => a + t.unread, 0);

  return (
    <Box>
      <PageHeader title="Team chat" sub="Talk about each site with the team. Type @ to mention someone." />
      {error ? <ErrorNote text={error} /> : !threads ? <Loading /> : (
        <Card sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '320px 1fr' }, height: 'calc(100vh - 190px)', minHeight: 520 }}>
          <Stack sx={{ borderRight: `1px solid ${brand.line}`, minHeight: 0 }}>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ borderBottom: `1px solid ${brand.line}` }}>
              <Tab value="team" label={<Stack direction="row" spacing={1} alignItems="center"><span>Team chat</span>{unread > 0 && <Badge badgeContent={unread} color="error" sx={{ ml: 1.5 }} />}</Stack>} />
              <Tab value="whatsapp" label="WhatsApp" />
            </Tabs>
            <Stack spacing={1} sx={{ p: 1.5 }}>
              <TextField size="small" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
              {tab === 'team' && (
                <TextField select size="small" value={stage} onChange={(e) => setStage(e.target.value as 'all' | Stage)}>
                  <MenuItem value="all">All stages</MenuItem>
                  {STAGES.map((s) => <MenuItem key={s} value={s}>{STAGE_LABEL[s]}</MenuItem>)}
                </TextField>
              )}
            </Stack>
            <Box sx={{ flex: 1, overflowY: 'auto' }}>
              {tab === 'team' && shown.map((t) => (
                <ListRow key={t.id} title={t.title} sub={t.last ? `${t.last.userName}: ${t.last.body}` : `${t.client}${t.city ? `, ${t.city}` : ''}`}
                  time={t.last ? when(t.last.createdAt) : undefined} unread={t.id === open ? 0 : t.unread} active={t.id === open} onClick={() => setOpen(t.id)} />
              ))}
              {tab === 'team' && shown.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>{threads.length ? 'No chat matches.' : 'Each site project gets a chat. Create a client order in Billing first.'}</Typography>}
              {tab === 'whatsapp' && !wa && <Loading />}
              {tab === 'whatsapp' && waShown.map((w) => (
                <ListRow key={w.lead.id} title={w.lead.name} sub={w.messages[w.messages.length - 1]?.messageText ?? w.messages[w.messages.length - 1]?.summary ?? `${w.count} ${w.count === 1 ? 'message' : 'messages'}`} time={w.messages.length ? when(w.messages[w.messages.length - 1].createdAt) : undefined}
                  unread={w.inbound} active={w.lead.id === openWa} onClick={() => setOpenWa(w.lead.id)} />
              ))}
              {tab === 'whatsapp' && wa && waShown.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>WhatsApp messages to and from leads show here once the WhatsApp number is set up in AI Calling Setup.</Typography>}
            </Box>
          </Stack>

          <Stack sx={{ minHeight: 0, p: 2 }}>
            {tab === 'team' && current && (
              <>
                <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1.5 }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700 }} noWrap>{current.title}</Typography>
                    <Typography variant="caption" color="text.secondary">{current.client}{current.city ? `, ${current.city}` : ''} · {current.number}</Typography>
                  </Box>
                  <Pill label={STAGE_LABEL[current.stage]} color={STAGE_COLOR[current.stage]} />
                  <Button size="small" endIcon={<OpenIcon fontSize="small" />} onClick={() => nav(`/site-projects/${current.id}`)}>Project</Button>
                </Stack>
                <Box sx={{ flex: 1, minHeight: 0 }}><ProjectChat orderId={current.id} height="100%" onRead={() => setThreads((l) => l?.map((t) => (t.id === current.id ? { ...t, unread: 0 } : t)) ?? l)} /></Box>
              </>
            )}
            {tab === 'team' && !current && <Typography color="text.secondary" sx={{ m: 'auto' }}>Pick a project on the left.</Typography>}
            {tab === 'whatsapp' && currentWa && (
              <>
                <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1.5 }}>
                  <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 700 }}>{currentWa.lead.name}</Typography><Typography variant="caption" color="text.secondary">{currentWa.count} {currentWa.count === 1 ? 'message' : 'messages'}</Typography></Box>
                  <Button size="small" endIcon={<OpenIcon fontSize="small" />} onClick={() => nav("/leads")}>Open lead</Button>
                </Stack>
                <Box sx={{ flex: 1, overflowY: 'auto', p: 2, bgcolor: brand.ivory, borderRadius: 2 }}>
                  {currentWa.messages.map((m) => {
                    const out = m.direction !== 'inbound';
                    return (
                      <Stack key={m.id} alignItems={out ? 'flex-end' : 'flex-start'} sx={{ mb: 1 }}>
                        <Box sx={{ px: 1.5, py: 1, maxWidth: '75%', borderRadius: 2, bgcolor: out ? '#dcf3e3' : '#fff', border: `1px solid ${brand.line}` }}>
                          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{m.messageText ?? m.summary ?? (m.kind ? m.kind.replace(/_/g, ' ') : 'Message')}</Typography>
                          <Typography variant="caption" color="text.secondary" component="div" sx={{ textAlign: 'right', fontSize: 10.5 }}>{when(m.createdAt)} · {m.status}</Typography>
                        </Box>
                      </Stack>
                    );
                  })}
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>To send a WhatsApp message, open the lead and use its WhatsApp button, so consent and test mode are checked.</Typography>
              </>
            )}
            {tab === 'whatsapp' && wa && !currentWa && <Typography color="text.secondary" sx={{ m: 'auto' }}>No WhatsApp conversations yet.</Typography>}
          </Stack>
        </Card>
      )}
    </Box>
  );
}
