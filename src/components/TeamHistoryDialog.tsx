import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";

type Team = { team_key: string; name: string; color: string };
type GameRow = { id: string; played_at: string; game_index: number; score_a: number; score_b: number };
type GoalRow = { game_index: number; team_key: string };
type EventRow = { game_index: number; team_key: string };

export function TeamHistoryDialog({
  open, onOpenChange, fieldId, focusTeam, teams, onPickGame,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  fieldId: string;
  focusTeam: Team | null;
  teams: Team[];
  onPickGame: (g: { id: string; played_at: string; game_index: number; score_a: number; score_b: number }) => void;
}) {
  const [games, setGames] = useState<GameRow[]>([]);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const [{ data: g }, { data: gl }, { data: ev }] = await Promise.all([
        supabase.from("games").select("id, played_at, game_index, score_a, score_b").eq("field_id", fieldId).order("game_index", { ascending: false }),
        supabase.from("goals").select("game_index, team_key").eq("field_id", fieldId),
        supabase.from("player_events").select("game_index, team_key").eq("field_id", fieldId),
      ]);
      setGames((g as GameRow[]) ?? []);
      setGoals((gl as GoalRow[]) ?? []);
      setEvents((ev as EventRow[]) ?? []);
    })();
  }, [open, fieldId]);

  // Map: game_index -> { team_key -> score }, derived from goals (best signal for which team_keys actually played).
  const perGame = useMemo(() => {
    const m: Record<number, Record<string, number>> = {};
    for (const goal of goals) {
      m[goal.game_index] ??= {};
      m[goal.game_index][goal.team_key] = (m[goal.game_index][goal.team_key] ?? 0) + 1;
    }
    // Also seed teams that participated (via player_events) so 0–0 games show both teams.
    for (const e of events) {
      m[e.game_index] ??= {};
      if (m[e.game_index][e.team_key] == null) m[e.game_index][e.team_key] = 0;
    }
    return m;
  }, [goals, events]);

  const teamGames = useMemo(() => {
    if (!focusTeam) return [];
    return games.filter((g) => perGame[g.game_index]?.[focusTeam.team_key] != null);
  }, [games, perGame, focusTeam]);

  const summary = useMemo(() => {
    if (!focusTeam) return { w: 0, l: 0, t: 0 };
    let w = 0, l = 0, t = 0;
    for (const g of teamGames) {
      const scores = perGame[g.game_index] ?? {};
      const my = scores[focusTeam.team_key] ?? 0;
      const max = Math.max(...Object.values(scores));
      const winners = Object.values(scores).filter((s) => s === max).length;
      if (my === max && winners === 1) w++;
      else if (my === max) t++;
      else l++;
    }
    return { w, l, t };
  }, [teamGames, perGame, focusTeam]);

  const list = showAll ? games : teamGames;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl flex items-center gap-2">
            {focusTeam && (
              <span className="rounded-md px-2 py-0.5 text-xs font-extrabold tracking-wider text-white" style={{ background: focusTeam.color }}>
                {focusTeam.name}
              </span>
            )}
            {focusTeam ? "history" : "Games this field"}
          </DialogTitle>
        </DialogHeader>

        {focusTeam && (
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-success/15 p-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-success">Wins</p>
              <p className="font-display text-2xl text-success">{summary.w}</p>
            </div>
            <div className="rounded-xl bg-muted p-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Ties</p>
              <p className="font-display text-2xl">{summary.t}</p>
            </div>
            <div className="rounded-xl bg-destructive/10 p-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-destructive">Losses</p>
              <p className="font-display text-2xl text-destructive">{summary.l}</p>
            </div>
          </div>
        )}

        {focusTeam && games.length > teamGames.length && (
          <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3 py-2">
            <Label htmlFor="show-all" className="text-sm">Show all field games</Label>
            <Switch id="show-all" checked={showAll} onCheckedChange={setShowAll} />
          </div>
        )}

        <div className="rounded-2xl bg-card p-3 shadow-card">
          {list.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">No games yet</p>
          ) : (
            <ul className="divide-y divide-border">
              {list.map((g) => {
                const scores = perGame[g.game_index] ?? {};
                const teamKeys = Object.keys(scores);
                return (
                  <li key={g.id}>
                    <button
                      onClick={() => onPickGame(g)}
                      className="flex w-full items-center justify-between gap-2 py-2 text-left hover:bg-muted/40 rounded px-1"
                    >
                      <div className="min-w-0 flex flex-col">
                        <span className="text-sm font-medium">Game {g.game_index}</span>
                        <span className="text-[10px] text-muted-foreground">{format(new Date(g.played_at), "MMM d, HH:mm")}</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap justify-end">
                        {teamKeys.map((tk) => {
                          const tt = teams.find((x) => x.team_key === tk);
                          return (
                            <span
                              key={tk}
                              className="rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums"
                              style={{ background: tt?.color ?? "hsl(var(--muted-foreground))" }}
                            >
                              {tt?.name ?? tk.toUpperCase()} {scores[tk]}
                            </span>
                          );
                        })}
                      </div>
                    </button>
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
