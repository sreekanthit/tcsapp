/**
 * Follow Ups: overdue, today and upcoming follow-ups across all leads, with
 * Log Activity, Schedule, Won and Lost, and a team-wide activity timeline.
 */
import { useMemo, useState } from 'react';
import { Alert, Box, Button, Grid, IconButton, Menu, MenuItem, Stack, Tab, Tabs, Tooltip, Typography } from '@mui/material';
import MoreIcon from '@mui/icons-material/MoreVertRounded';
import OpenIcon from '@mui/icons-material/OpenInNewRounded';
import { useNavigate } from 'react-router-dom';
import { journeyApi } from '../../features/journey/api';
import type { FollowUp } from '../../features/journey/types';
import { JourneyHeader, LeadAvatar, Panel, StatusChip, fmtDateTime, fmtTime, gold, useLoad } from '../../features/journey/ui';
import { LogActivityDialog, MarkLostDialog, ScheduleFollowUpDialog, Timeline, channelIcon, isOverdue, outcomeLabel } from '../../features/journey/panels/FollowUpPanel';
import { NeedsServer } from './LeadManagementPage';
import { useNotify } from '../../components/common/Notifier';
import { getMode } from '../../services/api';
import { brand } from '../../theme';

export default function FollowUpsPage() {
  if (getMode() !== 'server')
    return (
      <Box>
        <JourneyHeader title="Follow Ups" subtitle="Keep every lead moving until it is won or lost" current="follow_up" />
        <NeedsServer />
      </Box>
    );
  return <FollowUps />;
}

const istDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);

function FollowUps() {
  const notify = useNotify();
  const navigate = useNavigate();
  const [view, setView] = useState<'open' | 'done'>('open');
  const list = useLoad(() => journeyApi.followUps(view), [view]);
  const activity = useLoad(() => journeyApi.activity(), []);
  const [log, setLog] = useState<FollowUp | null>(null);
  const [schedule, setSchedule] = useState<FollowUp | null>(null);
  const [lost, setLost] = useState<FollowUp | null>(null);
  const [menu, setMenu] = useState<{ el: HTMLElement; f: FollowUp } | null>(null);

  const groups = useMemo(() => {
    const today = istDay(new Date());
    const all = list.data ?? [];
    if (view === 'done') return [{ key: 'done', title: 'Completed', items: all }];
    return [
      { key: 'overdue', title: 'Overdue', items: all.filter((f) => isOverdue(f)) },
      { key: 'today', title: 'Today', items: all.filter((f) => !isOverdue(f) && istDay(new Date(f.dueAt)) === today) },
      { key: 'upcoming', title: 'Upcoming', items: all.filter((f) => !isOverdue(f) && istDay(new Date(f.dueAt)) > today) },
    ];
  }, [list.data, view]);

  const refresh = () => {
    void list.reload();
    void activity.reload();
  };
  const won = async (f: FollowUp) => {
    try {
      await journeyApi.setOutcome(f.leadId, 'won');
      notify(`${f.lead?.name ?? 'Lead'} marked as won`, 'success');
      refresh();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  return (
    <Box>
      <JourneyHeader title="Follow Ups" subtitle="Keep every lead moving until it is won or lost" current="follow_up" />
      {list.error && <Alert severity="error" sx={{ mb: 2 }}>{list.error}</Alert>}
      <Grid container spacing={2}>
        <Grid item xs={12} md={7.5}>
          <Panel pad={1.8}>
            <Tabs value={view} onChange={(_, v) => setView(v)} sx={{ minHeight: 36, mb: 1, '& .MuiTab-root': { minHeight: 36, textTransform: 'none', fontWeight: 600 }, '& .MuiTabs-indicator': { bgcolor: gold } }}>
              <Tab value="open" label="Due" />
              <Tab value="done" label="Completed" />
            </Tabs>
            <Stack spacing={2}>
              {groups.map((g) => (
                <Box key={g.key}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.8 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{g.title}</Typography>
                    <Typography sx={{ fontSize: 13, color: g.key === 'overdue' && g.items.length ? '#b0392b' : brand.muted, fontWeight: 600 }}>{g.items.length}</Typography>
                  </Stack>
                  <Stack spacing={0.8}>
                    {g.items.map((f) => (
                      <Stack key={f.id} direction="row" spacing={1.4} alignItems="center" sx={{ p: 1.2, borderRadius: '10px', border: '1px solid', borderColor: g.key === 'overdue' ? '#f2c7c0' : '#ece6db', bgcolor: g.key === 'overdue' ? '#fdf5f3' : '#fff' }}>
                        <LeadAvatar name={f.lead?.name ?? '?'} />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 650 }}>{f.lead?.name}<Typography component="span" sx={{ fontSize: 12, color: brand.muted, ml: 1 }}>{[f.lead?.bhk, f.lead?.location].filter(Boolean).join(' • ')}</Typography></Typography>
                          <Stack direction="row" spacing={0.6} alignItems="center" sx={{ color: brand.muted, '& svg': { fontSize: 15 } }}>
                            {channelIcon(f.channel)}
                            <Typography noWrap sx={{ fontSize: 12 }}>{g.key === 'today' ? fmtTime(f.dueAt) : fmtDateTime(f.dueAt)}{f.owner ? ` · ${f.owner}` : ''}{f.outcome ? ` · ${outcomeLabel(f.outcome)}` : ''}{f.notes ? ` · ${f.notes}` : ''}</Typography>
                          </Stack>
                        </Box>
                        {f.priority === 'High' && <StatusChip label="High" />}
                        {view === 'open' && <Button size="small" variant="outlined" onClick={() => setLog(f)}>Log Activity</Button>}
                        <Tooltip title="Open lead"><IconButton size="small" onClick={() => navigate(`/leads?lead=${f.leadId}`)}><OpenIcon sx={{ fontSize: 17 }} /></IconButton></Tooltip>
                        <IconButton size="small" aria-label="More" onClick={(e) => setMenu({ el: e.currentTarget, f })}><MoreIcon sx={{ fontSize: 18 }} /></IconButton>
                      </Stack>
                    ))}
                    {!g.items.length && <Typography variant="body2" color="text.secondary" sx={{ pl: 0.5 }}>{g.key === 'overdue' ? 'Nothing overdue.' : 'Nothing here.'}</Typography>}
                  </Stack>
                </Box>
              ))}
            </Stack>
          </Panel>
        </Grid>
        <Grid item xs={12} md={4.5}>
          <Panel title="Team activity" pad={1.8}>
            <Timeline items={activity.data ?? []} showLead />
          </Panel>
        </Grid>
      </Grid>

      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => { setSchedule(menu!.f); setMenu(null); }}>Schedule Follow-up</MenuItem>
        <MenuItem onClick={() => { const f = menu!.f; setMenu(null); void won(f); }}>Mark Won</MenuItem>
        <MenuItem onClick={() => { setLost(menu!.f); setMenu(null); }} sx={{ color: '#b0392b' }}>Mark Lost</MenuItem>
      </Menu>
      {log && <LogActivityDialog open followUp={log} leadId={log.leadId} leadName={log.lead?.name ?? ''} onClose={() => setLog(null)} onSaved={() => { setLog(null); refresh(); }} />}
      {schedule && <ScheduleFollowUpDialog open leadId={schedule.leadId} leadName={schedule.lead?.name ?? ''} defaultOwner={schedule.owner} onClose={() => setSchedule(null)} onSaved={() => { setSchedule(null); refresh(); }} />}
      {lost && <MarkLostDialog open leadId={lost.leadId} leadName={lost.lead?.name ?? ''} onClose={() => setLost(null)} onSaved={() => { setLost(null); refresh(); }} />}
    </Box>
  );
}
