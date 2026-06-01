// Classic team-Elo calculation.
// Each team has an average rating; we compute one update vs the average opponent.
// Result for a team is 1 (win), 0.5 (tie), or 0 (loss).
// K=32. Returns delta for the team (each player on the team gets +/- delta).

const K = 32;

export type TeamElo = {
  team_key: string;
  avg: number;
  result: 0 | 0.5 | 1;
};

function expected(a: number, b: number): number {
  return 1 / (1 + Math.pow(10, (b - a) / 400));
}

// For each team, expected score is averaged against every other team.
export function computeEloDeltas(teams: TeamElo[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of teams) {
    const opponents = teams.filter((o) => o.team_key !== t.team_key);
    if (opponents.length === 0) {
      out[t.team_key] = 0;
      continue;
    }
    const expSum = opponents.reduce((s, o) => s + expected(t.avg, o.avg), 0) / opponents.length;
    // Compare to average score across pairings.
    // result is already collapsed (overall match outcome), so apply once.
    const delta = K * (t.result - expSum);
    out[t.team_key] = Math.round(delta);
  }
  return out;
}
