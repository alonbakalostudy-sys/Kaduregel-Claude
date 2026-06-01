import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { Goal as GoalIcon } from "lucide-react";

type GameSummary = { id: string; played_at: string; score_a: number; score_b: number; game_index: number };
type Team = { team_key: string; name: string; color: string };
type GoalRow = {
  id: string; team_key: string; match_time_ms: number; real_time: string;
  scorer_id: string | null; scorer_manual_id: string | null;
  assist_id: string | null; assist_manual_id: string | null;
};
type EventRow = {
  user_id: string | null; manual_player_id: string | null; team_key: string; event_type: string;
};

export function PastGameDialog({
  open, onOpenChange, fieldId, game, teams, nameOf,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  fieldId: string;
  game: GameSummary | null;
  teams: Team[];
  nameOf: (uid: string | null, mid: string | null) => string;
}) {
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [rosterByTeam, setRosterByTeam] = useState<Record<string, { uid: string | null; mid: string | null }[]>>({});

  useEffect(() => {
    if (!open || !game) return;
    (async () => {
      const [{ data: g }, { data: ev }] = await Promise.all([
        supabase.from("goals").select("*").eq("field_id", fieldId).eq("game_index", game.game_index).order("match_time_ms"),
        supabase.from("player_events").select("user_id, manual_player_id, team_key, event_type").eq("field_id", fieldId).eq("game_index", game.game_index),
      ]);
      setGoals((g as GoalRow[]) ?? []);
      // Reconstruct rosters from player_events: any player who appears for a team played for that team.
      const seen = new Set<string>();
      const map: Record<string, { uid: string | null; mid: string | null }[]> = {};
      for (const e of (ev as EventRow[]) ?? []) {
        const k = `${e.team_key}|${e.user_id ?? ""}|${e.manual_player_id ?? ""}`;
        if (seen.has(k)) continue;
        seen.add(k);
        (map[e.team_key] ??= []).push({ uid: e.user_id, mid: e.manual_player_id });
      }
      setRosterByTeam(map);
    })();
  }, [open, game, fieldId]);

  if (!game) return null;
  const fmtClock = (ms: number) => {
    const t = Math.floor(ms / 1000);
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            Game {game.game_index} · {game.score_a}–{game.score_b}
          </DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">{format(new Date(game.played_at), "EEE MMM d, HH:mm")}</p>

        <div className="space-y-3">
          {teams.map((t) => {
            const players = rosterByTeam[t.team_key] ?? [];
            return (
              <div key={t.team_key} className="rounded-xl bg-muted/40 p-3" style={{ borderTop: `3px solid ${t.color}` }}>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: t.color }}>{t.name} ({players.length})</p>
                {players.length === 0 ? (
                  <p className="text-xs text-muted-foreground">—</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {players.map((p, i) => (
                      <span key={i} className="rounded-full bg-card px-2.5 py-1 text-xs font-medium shadow-sm">
                        {nameOf(p.uid, p.mid)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="rounded-xl bg-card p-3 shadow-card">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1">
            <GoalIcon className="h-3 w-3" />Goals ({goals.length})
          </p>
          {goals.length === 0 ? (
            <p className="text-xs text-muted-foreground">No goal log was kept.</p>
          ) : (
            <ul className="divide-y divide-border">
              {goals.map((g) => {
                const t = teams.find((x) => x.team_key === g.team_key);
                return (
                  <li key={g.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">{fmtClock(g.match_time_ms)}</span>
                      <span className="rounded px-1.5 text-[10px] font-bold text-white" style={{ background: t?.color ?? "#666" }}>{t?.name ?? g.team_key}</span>
                      <span className="truncate">
                        ⚽ {nameOf(g.scorer_id, g.scorer_manual_id)}
                        {(g.assist_id || g.assist_manual_id) && (
                          <span className="text-muted-foreground"> · 🅰️ {nameOf(g.assist_id, g.assist_manual_id)}</span>
                        )}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
