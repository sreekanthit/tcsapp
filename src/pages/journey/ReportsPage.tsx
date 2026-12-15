/** Reports: the journey funnel, conversion, sources and recent activity in one place. */
import { Box } from '@mui/material';
import { JourneyHeader } from '../../features/journey/ui';
import { JourneyDashboard } from '../../components/dashboard/JourneyDashboard';

export default function ReportsPage() {
  return (
    <Box>
      <JourneyHeader title="Reports" subtitle="How leads move from source to won" />
      <JourneyDashboard report />
    </Box>
  );
}
