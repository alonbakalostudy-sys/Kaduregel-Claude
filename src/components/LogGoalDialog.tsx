import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Goal } from "lucide-react";
import { fireGoalCelebration } from "@/components/GoalCelebration";

type Team = { team_key: string; name: string; color: string };
type RosterEntry = { id: string; user_id: string | null; manual_player_id: string | null; nickname: string; team_key: string | null };

const NONE = "__none__";

export function LogGoalDialog({
  open, onOpenChange, fieldId, teams, roster, matchTimeMs, gameIndex, onLogged,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  fieldId: string;
  teams: Team[];
  roster: RosterEntry[];
  matchTimeMs: number;
  gameIndex: number;
  onLogged: () => void;
}) {
  const { user } = useAuth();
  const [teamKey, setTeamKey] = useState<string>(teams[0]?.team_key ?? "a");
  const [scorer, setScorer] = useState<string>("");
  const [assist, setAssist] = useState<string>(NONE);
  const [gk, setGk] = useState<string>(NONE);
  const [saving, setSaving] = useState(false);

  const teamPlayers = roster.filter((r) => r.team_key === teamKey);
  const otherTeamPlayers = roster.filter((r) => r.team_key && r.team_key !== teamKey && r.team_key !== "none");

  // encoded as "u:<userId>" or "m:<manualId>"
  const decode = (v: string) => {
    if (!v || v === NONE) return { user_id: null as string | null, manual_id: null as string | null };
    const [t, id] = v.split(":");
    return t === "u" ? { user_id: id, manual_id: null } : { user_id: null, manual_id: id };
  };

  const submit = async () => {
    if (!scorer) return toast.error("Pick the scorer");
    setSaving(true);
    const sc = decode(scorer);
    const as = decode(assist);
    const g = decode(gk);
    // bump score
    const team = teams.find((t) => t.team_key === teamKey);
    if (team) {
      const { data: cur } = await supabase.from("field_teams").select("score, id").eq("field_id", fieldId).eq("team_key", teamKey).maybeSingle();
      if (cur) await supabase.from("field_teams").update({ score: (cur.score ?? 0) + 1 }).eq("id", (cur as any).id);
    }
    const realTime = new Date().toISOString();
    const matchTime = Math.floor(matchTimeMs);
    const { data: goalRow, error } = await supabase.from("goals").insert({
      field_id: fieldId,
      team_key: teamKey,
      scorer_id: sc.user_id,
      scorer_manual_id: sc.manual_id,
      assist_id: as.user_id,
      assist_manual_id: as.manual_id,
      goalkeeper_id: g.user_id,
      goalkeeper_manual_id: g.manual_id,
      match_time_ms: matchTime,
      real_time: realTime,
      game_index: gameIndex,
      recorded_by: user!.id,
    }).select().single();
    if (error || !goalRow) {
      setSaving(false);
      toast.error(error?.message ?? "Failed");
      return;
    }

    // Write per-player events: scorer/assist + 'by teammate' for own team, 'conceded' for others.
    const events: Array<Record<string, unknown>> = [];
    const baseEvent = {
      field_id: fieldId,
      goal_id: goalRow.id,
      team_key: teamKey,
      match_time_ms: matchTime,
      real_time: realTime,
    };
    const scoringTeamPlayers = roster.filter((r) => r.team_key === teamKey);
    const opposingPlayers = roster.filter((r) => r.team_key && r.team_key !== teamKey && r.team_key !== "none");
    for (const r of scoringTeamPlayers) {
      const isScorer = (sc.user_id && r.user_id === sc.user_id) || (sc.manual_id && r.manual_player_id === sc.manual_id);
      const isAssister = as.user_id || as.manual_id
        ? (as.user_id && r.user_id === as.user_id) || (as.manual_id && r.manual_player_id === as.manual_id)
        : false;
      let event_type: string;
      if (isScorer) event_type = "goal";
      else if (isAssister) event_type = "assist";
      else if (as.user_id || as.manual_id) event_type = "goal_by_teammate";
      else event_type = "goal_by_teammate";
      events.push({
        ...baseEvent,
        user_id: r.user_id,
        manual_player_id: r.manual_player_id,
        event_type,
      });
    }
    for (const r of opposingPlayers) {
      events.push({
        ...baseEvent,
        team_key: r.team_key,
        user_id: r.user_id,
        manual_player_id: r.manual_player_id,
        event_type: "goal_conceded",
      });
    }
    if (events.length) {
      await supabase.from("player_events").insert(events as never);
    }

    setSaving(false);
    const teamColor = teams.find((t) => t.team_key === teamKey)?.color;
    fireGoalCelebration(teamColor);
    toast.success("GOAL!! ⚽");
    setScorer(""); setAssist(NONE); setGk(NONE);
    onLogged();
    onOpenChange(false);
  };

  const optionValue = (r: RosterEntry) => r.user_id ? `u:${r.user_id}` : `m:${r.manual_player_id}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl"><Goal className="inline h-5 w-5 mr-1" />Log a goal</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Scoring team</Label>
            <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {teams.map((t) => (
                <button
                  key={t.team_key}
                  onClick={() => setTeamKey(t.team_key)}
                  className="rounded-lg px-3 py-2 text-sm font-bold text-white transition-all"
                  style={{
                    background: t.color,
                    opacity: teamKey === t.team_key ? 1 : 0.4,
                    transform: teamKey === t.team_key ? "scale(1.04)" : "scale(1)",
                  }}
                >{t.name}</button>
              ))}
            </div>
          </div>

          <div>
            <Label>Scorer</Label>
            <Select value={scorer} onValueChange={setScorer}>
              <SelectTrigger><SelectValue placeholder="Pick player" /></SelectTrigger>
              <SelectContent>
                {teamPlayers.length === 0 ? (
                  <SelectItem value="__empty" disabled>No players in this team</SelectItem>
                ) : (
                  teamPlayers.map((r) => (
                    <SelectItem key={r.id} value={optionValue(r)}>{r.nickname}</SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Assist (optional)</Label>
            <Select value={assist} onValueChange={setAssist}>
              <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>None</SelectItem>
                {teamPlayers.map((r) => (
                  <SelectItem key={r.id} value={optionValue(r)}>{r.nickname}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Goalkeeper conceded (optional)</Label>
            <Select value={gk} onValueChange={setGk}>
              <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>None</SelectItem>
                {otherTeamPlayers.map((r) => (
                  <SelectItem key={r.id} value={optionValue(r)}>{r.nickname}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <p className="text-xs text-muted-foreground">
            Match time: {Math.floor(matchTimeMs / 60000)}:{String(Math.floor((matchTimeMs % 60000) / 1000)).padStart(2, "0")} · Real time: {new Date().toLocaleTimeString()}
          </p>
        </div>
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={saving} className="bg-gradient-goal text-accent-foreground">
            {saving ? "Saving..." : "GOAL ⚽"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
