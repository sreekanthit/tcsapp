import { useEffect, useState } from 'react';
import { opsApi, type TeamMember } from '../ops/api';

let cache: TeamMember[] | null = null;

/** Active team members for owner, consultant and engineer pickers (loaded once). */
export function useTeam() {
  const [team, setTeam] = useState<TeamMember[]>(cache ?? []);
  useEffect(() => {
    if (cache) return;
    opsApi
      .team()
      .then((t) => {
        cache = t;
        setTeam(t);
      })
      .catch(() => undefined);
  }, []);
  return team;
}
