import { useEffect, useState } from "react";
import { Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { format } from "date-fns";
import iconKicker from "@/assets/icon-kicker.jpg";
import iconAssist from "@/assets/icon-assist.jpg";
import iconGK from "@/assets/icon-goalkeeper.jpg";

export type GoalEvent = {
  id: string;
  field_id: string;
  team_key: string;
  scorer_id: string | null;
  scorer_manual_id: string | null;
  assist_id: string | null;
  assist_manual_id: string | null;
  goalkeeper_id: string | null;
  goalkeeper_manual_id: string | null;
  match_time_ms: number;
  real_time: string;
  recorded_by: string;
};

type Team = { team_key: string; name: string; color: string };

type Deletion = {
  id: string;
  field_id: string;
  deleted_by: string;
  deleted_at: string;
  restored: boolean;
  team_key: string;
  scorer_id: string | null;
  scorer_manual_id: string | null;
  assist_id: string | null;
  assist_manual_id: string | null;
  goalkeeper_id: string | null;
  goalkeeper_manual_id: string | null;
  match_time_ms: number;
  real_time: string;
  recorded_by: string;
  scorer_name: string | null;
};

export function GoalLog({
  goals, teams, nameOf, canEdit, isAdmin, fieldId, onDeleted,
}: {
  goals: GoalEvent[];
  teams: Team[];
  nameOf: (uid: string | null, mid: string | null) => string;
  canEdit: boolean;
  isAdmin: boolean;
  fieldId: string;
  onDeleted: () => void;
}) {
  const { user } = useAuth();
  const teamOf = (k: string) => teams.find((t) => t.team_key === k);
  const [deletions, setDeletions] = useState<Deletion[]>([]);

  const loadDeletions = async () => {
    const { data } = await supabase
      .from("goal_deletions" as never)
      .select("*")
      .eq("field_id", fieldId)
      .eq("restored", false)
      .order("deleted_at", { ascending: false })
      .limit(20);
    setDeletions(((data as unknown) as Deletion[]) ?? []);
  };

  useEffect(() => { loadDeletions(); }, [fieldId, goals.length]);

  const remove = async (g: GoalEvent) => {
    if (!confirm("Delete this goal? The team's score will go down. Admin can restore it later.")) return;
    const team = teamOf(g.team_key);

    // 1) Snapshot to deletions log first
    await supabase.from("goal_deletions" as never).insert({
      field_id: g.field_id,
      deleted_by: user!.id,
      team_key: g.team_key,
      scorer_id: g.scorer_id,
      scorer_manual_id: g.scorer_manual_id,
      assist_id: g.assist_id,
      assist_manual_id: g.assist_manual_id,
      goalkeeper_id: g.goalkeeper_id,
      goalkeeper_manual_id: g.goalkeeper_manual_id,
      match_time_ms: g.match_time_ms,
      real_time: g.real_time,
      recorded_by: g.recorded_by,
      scorer_name: nameOf(g.scorer_id, g.scorer_manual_id),
      assist_name: (g.assist_id || g.assist_manual_id) ? nameOf(g.assist_id, g.assist_manual_id) : null,
    } as never);

    // 2) Decrement the team score (read fresh value)
    if (team) {
      const { data: cur } = await supabase
        .from("field_teams")
        .select("id, score")
        .eq("field_id", g.field_id)
        .eq("team_key", g.team_key)
        .maybeSingle();
      if (cur) {
        const next = Math.max(0, ((cur as { score: number }).score ?? 0) - 1);
        const { error: upErr } = await supabase
          .from("field_teams")
          .update({ score: next })
          .eq("id", (cur as { id: string }).id);
        if (upErr) toast.error(`Score not updated: ${upErr.message}`);
      }
    }

    // 3) Remove per-player events
    await supabase.from("player_events").delete().eq("goal_id", g.id);

    // 4) Remove the goal
    const { error } = await supabase.from("goals").delete().eq("id", g.id);
    if (error) toast.error(error.message);
    else { toast.success("Goal removed"); onDeleted(); loadDeletions(); }
  };

  const restore = async (d: Deletion) => {
    if (!confirm("Restore this goal? Team score will go up by 1.")) return;
    // Recreate the goal
    const { error: gErr } = await supabase.from("goals").insert({
      field_id: d.field_id,
      team_key: d.team_key,
      scorer_id: d.scorer_id,
      scorer_manual_id: d.scorer_manual_id,
      assist_id: d.assist_id,
      assist_manual_id: d.assist_manual_id,
      goalkeeper_id: d.goalkeeper_id,
      goalkeeper_manual_id: d.goalkeeper_manual_id,
      match_time_ms: d.match_time_ms,
      real_time: d.real_time,
      recorded_by: d.recorded_by,
    } as never);
    if (gErr) { toast.error(gErr.message); return; }

    // Bump team score back
    const { data: cur } = await supabase
      .from("field_teams")
      .select("id, score")
      .eq("field_id", d.field_id)
      .eq("team_key", d.team_key)
      .maybeSingle();
    if (cur) {
      await supabase.from("field_teams")
        .update({ score: ((cur as { score: number }).score ?? 0) + 1 })
        .eq("id", (cur as { id: string }).id);
    }

    await supabase.from("goal_deletions" as never)
      .update({ restored: true, restored_at: new Date().toISOString() } as never)
      .eq("id", d.id);

    toast.success("Goal restored");
    onDeleted();
    loadDeletions();
  };

  return (
    <div className="space-y-4">
      {goals.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No goals yet — let's score one ⚽</p>
      ) : (
        <ul className="space-y-2">
          {[...goals].sort((a, b) => b.match_time_ms - a.match_time_ms).map((g) => {
            const team = teamOf(g.team_key);
            const total = Math.floor(g.match_time_ms / 1000);
            const m = String(Math.floor(total / 60)).padStart(2, "0");
            const s = String(total % 60).padStart(2, "0");
            return (
              <li key={g.id} className="flex items-start gap-2.5 rounded-xl bg-muted/50 p-2.5">
                <span
                  className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full ring-2"
                  style={{ background: team?.color ?? "hsl(var(--muted))", boxShadow: `0 0 0 1px ${team?.color ?? "transparent"}` }}
                >
                  <img src={iconKicker} alt="" className="h-10 w-10 object-cover mix-blend-multiply" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-sm">
                    <span className="font-bold truncate">{nameOf(g.scorer_id, g.scorer_manual_id)}</span>
                    <span className="text-xs text-muted-foreground">scored for</span>
                    <span className="font-semibold" style={{ color: team?.color }}>{team?.name ?? g.team_key}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    <span>⏱️ {m}:{s}</span>
                    <span>🕓 {format(new Date(g.real_time), "HH:mm")}</span>
                    {(g.assist_id || g.assist_manual_id) && (
                      <span className="inline-flex items-center gap-1">
                        <img src={iconAssist} alt="" className="h-4 w-4 rounded-sm object-cover mix-blend-multiply" />
                        {nameOf(g.assist_id, g.assist_manual_id)}
                      </span>
                    )}
                    {(g.goalkeeper_id || g.goalkeeper_manual_id) && (
                      <span className="inline-flex items-center gap-1">
                        <img src={iconGK} alt="" className="h-4 w-4 rounded-sm object-cover mix-blend-multiply" />
                        {nameOf(g.goalkeeper_id, g.goalkeeper_manual_id)}
                      </span>
                    )}
                  </div>
                </div>
                {canEdit && (
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => remove(g)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {deletions.length > 0 && (
        <div className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 p-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-destructive">
            Recent deletions ({deletions.length})
          </p>
          <ul className="space-y-1.5">
            {deletions.map((d) => {
              const team = teamOf(d.team_key);
              const total = Math.floor(d.match_time_ms / 1000);
              const m = String(Math.floor(total / 60)).padStart(2, "0");
              const s = String(total % 60).padStart(2, "0");
              return (
                <li key={d.id} className="flex items-start gap-2 rounded-lg bg-card/60 p-2">
                  <span className="text-base">🗑️</span>
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold line-through">{d.scorer_name ?? "—"}</span>
                      <span className="text-muted-foreground">→</span>
                      <span className="font-semibold" style={{ color: team?.color }}>{team?.name ?? d.team_key}</span>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      ⏱️ {m}:{s} · removed {format(new Date(d.deleted_at), "HH:mm")}
                    </p>
                  </div>
                  {isAdmin && (
                    <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => restore(d)}>
                      <Undo2 className="mr-1 h-3 w-3" />Restore
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
