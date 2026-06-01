// "Official rank" — a player's effective subjective rank as shown to a given viewer.
//
// Rule: if the viewer has personally rated this player, the official rank
// equals their own rating. Otherwise it falls back to the average of all
// ratings. Returns null when there are no ratings at all.
//
// This same logic is reused in auto-team allocation so that an admin's own
// opinion overrides the crowd average for players they've rated.

export type RatingRow = { rater_id: string; rating: number };

export function computeOfficialRank(
  ratings: RatingRow[],
  viewerId: string | null | undefined,
): number | null {
  if (!ratings || ratings.length === 0) return null;
  if (viewerId) {
    const mine = ratings.find((r) => r.rater_id === viewerId);
    if (mine) return mine.rating;
  }
  const avg = ratings.reduce((s, r) => s + r.rating, 0) / ratings.length;
  return Math.round(avg * 10) / 10;
}

export function computeAverageRank(ratings: RatingRow[]): number | null {
  if (!ratings || ratings.length === 0) return null;
  const avg = ratings.reduce((s, r) => s + r.rating, 0) / ratings.length;
  return Math.round(avg * 10) / 10;
}
