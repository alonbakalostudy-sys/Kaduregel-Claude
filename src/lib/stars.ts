// Field-relative star rating: 0, 0.5, 1, 1.5, 2 stars.
// Players with < 2 games return null (=> show "?").
// Best W/L ratio in the field gets 2 stars, worst gets 0, others
// scaled linearly between them.

export type StatLine = { wins: number; losses: number; ties: number };

export function winRatio(s: StatLine): number {
  // ties count as half a win
  const games = s.wins + s.losses + s.ties;
  if (games === 0) return 0;
  return (s.wins + s.ties * 0.5) / games;
}

export function totalGames(s: StatLine): number {
  return s.wins + s.losses + s.ties;
}

export function computeFieldStars(
  stats: Record<string, StatLine | undefined>,
): Record<string, number | null> {
  const eligible: { id: string; r: number }[] = [];
  const out: Record<string, number | null> = {};

  for (const [id, s] of Object.entries(stats)) {
    if (!s || totalGames(s) < 2) {
      out[id] = null;
    } else {
      eligible.push({ id, r: winRatio(s) });
    }
  }

  if (eligible.length === 0) return out;
  if (eligible.length === 1) {
    out[eligible[0].id] = 1; // single eligible player → middle
    return out;
  }

  const ratios = eligible.map((e) => e.r);
  const min = Math.min(...ratios);
  const max = Math.max(...ratios);

  for (const e of eligible) {
    if (max === min) {
      out[e.id] = 1;
      continue;
    }
    const norm = (e.r - min) / (max - min); // 0..1
    // Map to 0, 0.5, 1, 1.5, 2 (snap to nearest 0.5 of 0..2 range)
    const raw = norm * 2;
    out[e.id] = Math.round(raw * 2) / 2;
  }
  return out;
}

// Elo-based field-relative stars.
// Inputs:
//   entries: { id, elo, games } per participant
// Rules:
//   - Players with < 2 games => null (show "?")
//   - Best Elo in field => 2 stars; worst => 0; others linearly snapped to 0/0.5/1/1.5/2
export type EloStatLine = { elo: number; games: number };

export function computeFieldStarsElo(
  entries: Record<string, EloStatLine | undefined>,
): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  const eligible: { id: string; elo: number }[] = [];
  for (const [id, s] of Object.entries(entries)) {
    if (!s || s.games < 2) {
      out[id] = null;
    } else {
      eligible.push({ id, elo: s.elo });
    }
  }
  if (eligible.length === 0) return out;
  if (eligible.length === 1) {
    out[eligible[0].id] = 1;
    return out;
  }
  const elos = eligible.map((e) => e.elo);
  const min = Math.min(...elos);
  const max = Math.max(...elos);
  for (const e of eligible) {
    if (max === min) {
      out[e.id] = 1;
      continue;
    }
    const norm = (e.elo - min) / (max - min);
    out[e.id] = Math.round(norm * 2 * 2) / 2;
  }
  return out;
}
