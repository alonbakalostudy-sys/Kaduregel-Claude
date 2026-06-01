import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Slider } from "@/components/ui/slider";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Wand2, Info, Pencil, Plus, Trash2, Send, Check, Settings, Sparkles,
  ChevronDown, ChevronUp, GripVertical, Star, Minus,
} from "lucide-react";
import { SubjectiveStarsRating } from "@/components/SubjectiveStarsRating";
import {
  DndContext, useDraggable, useDroppable, useSensor, useSensors,
  MouseSensor, TouchSensor, type DragEndEvent, DragOverlay,
} from "@dnd-kit/core";
import { cn } from "@/lib/utils";

type Team = {
  id: string;
  team_key: string;
  name: string;
  color: string;
  is_playing?: boolean;
};
type RosterEntry = {
  id: string;
  user_id: string | null;
  manual_player_id: string | null;
  nickname: string;
  elo: number;
};
type ApprovedParticipant = {
  id: string;
  user_id: string | null;
  is_co_admin?: boolean;
  is_team_manager?: boolean;
};

const PALETTE = [
  "#1f9d55", "#3b82f6", "#ef4444", "#f59e0b",
  "#a855f7", "#06b6d4", "#ec4899", "#84cc16",
];
const KEYS = ["a", "b", "c", "d"];
const BENCH = "__bench";

export function AutoTeamsDialog({
  open,
  onOpenChange,
  fieldId = "",
  fieldName = "this field",
  teams,
  roster,
  approved = [],
  ratingByUser = {},
  ratingByManual = {},
  canApply = true,
  currentUserName = "Someone",
  onApplied,
  onRatingChanged,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  fieldId?: string;
  fieldName?: string;
  teams: Team[];
  roster: RosterEntry[];
  approved?: ApprovedParticipant[];
  ratingByUser?: Record<string, number>;
  ratingByManual?: Record<string, number>;
  canApply?: boolean;
  currentUserName?: string;
  onApplied: () => void;
  onRatingChanged?: () => void;
}) {
  const playingTeams = useMemo(() => teams.filter((t) => t.is_playing !== false), [teams]);
  const defaultPer = Math.max(2, Math.min(8, Math.round(roster.length / Math.max(playingTeams.length, 1)) || 2));
  const [perTeam, setPerTeam] = useState<number>(defaultPer);
  const [busy, setBusy] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // subjectiveWeight: 0 = all ELO, 100 = all subjective. default 50.
  const [subjectiveWeight, setSubjectiveWeight] = useState<number>(50);
  // assignments: id -> team_key or null (bench). null until Generate is pressed
  const [assignments, setAssignments] = useState<Record<string, string | null> | null>(null);
  const [allocOpen, setAllocOpen] = useState(false);
  const [activeDragPid, setActiveDragPid] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  useEffect(() => {
    if (open) {
      setPerTeam(defaultPer);
      setAssignments(null);
      setAllocOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // ---- Rating lookup ----
  const ratingOf = (r: RosterEntry): number | null => {
    if (r.user_id && typeof ratingByUser[r.user_id] === "number") return ratingByUser[r.user_id];
    if (r.manual_player_id && typeof ratingByManual[r.manual_player_id] === "number") return ratingByManual[r.manual_player_id];
    return null;
  };

  // ---- Weighted score for ranking (normalize each axis 0..1 across the roster) ----
  const scoreOf = useMemo(() => {
    const elos = roster.map((r) => r.elo);
    const eMin = Math.min(...elos, 1000), eMax = Math.max(...elos, 1000);
    const eRange = Math.max(1, eMax - eMin);
    const ratings = roster.map((r) => ratingOf(r)).filter((v): v is number => typeof v === "number");
    const rMin = ratings.length ? Math.min(...ratings) : 1;
    const rMax = ratings.length ? Math.max(...ratings) : 5;
    const rRange = Math.max(0.5, rMax - rMin);
    const wSub = subjectiveWeight / 100;
    const wElo = 1 - wSub;
    return (r: RosterEntry) => {
      const eN = (r.elo - eMin) / eRange;
      const subj = ratingOf(r);
      // Fallback: when no subjective rating, use the elo position so player isn't penalized
      const sN = subj == null ? eN : (subj - rMin) / rRange;
      return wElo * eN + wSub * sN;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roster, ratingByUser, ratingByManual, subjectiveWeight]);

  // ---- Generate allocation (snake draft using weighted score) ----
  const generate = () => {
    if (playingTeams.length < 2) return toast.error("Need at least 2 playing teams");
    const sorted = [...roster].sort((a, b) => scoreOf(b) - scoreOf(a));
    const cap = playingTeams.length * perTeam;
    const picked = sorted.slice(0, cap);
    const leftover = sorted.slice(cap);
    const map: Record<string, string | null> = {};
    let idx = 0, dir = 1;
    for (const p of picked) {
      map[p.id] = playingTeams[idx]?.team_key ?? null;
      idx += dir;
      if (idx === playingTeams.length) { idx = playingTeams.length - 1; dir = -1; }
      else if (idx < 0) { idx = 0; dir = 1; }
    }
    for (const r of leftover) map[r.id] = null;
    setAssignments(map);
    setAllocOpen(true);
  };

  const grouped = useMemo(() => {
    const g: Record<string, RosterEntry[]> = { [BENCH]: [] };
    for (const t of playingTeams) g[t.team_key] = [];
    if (!assignments) return g;
    for (const r of roster) {
      const key = assignments[r.id];
      if (key && g[key]) g[key].push(r);
      else g[BENCH].push(r);
    }
    return g;
  }, [assignments, roster, playingTeams]);

  const teamAverages = (entries: RosterEntry[]) => {
    const elos = entries.map((r) => r.elo);
    const avgElo = elos.length ? Math.round(elos.reduce((s, x) => s + x, 0) / elos.length) : null;
    const ratings = entries.map((r) => ratingOf(r)).filter((v): v is number => typeof v === "number");
    const avgRating = ratings.length ? ratings.reduce((s, x) => s + x, 0) / ratings.length : null;
    return { avgElo, avgRating };
  };

  // ---- Drag handler within preview ----
  const handleDragEnd = (e: DragEndEvent) => {
    setActiveDragPid(null);
    const over = e.over?.id ? String(e.over.id) : null;
    const id = String(e.active.id);
    if (!over) return;
    const target = over.startsWith("team:") ? over.slice(5) : null;
    if (target === null) return;
    setAssignments((prev) => {
      const base = prev ?? {};
      return { ...base, [id]: target === "none" ? null : target };
    });
  };

  // ---- Apply directly (for managers) ----
  const apply = async () => {
    if (!assignments) return toast.error("Generate an allocation first");
    if (playingTeams.length < 2) return toast.error("Need at least 2 playing teams");
    setBusy(true);
    const updates = Object.entries(assignments).map(([pid, key]) =>
      supabase.from("field_participants").update({ team_key: key, team: key ?? "none" }).eq("id", pid),
    );
    await Promise.all(updates);
    setBusy(false);
    toast.success("Teams updated");
    onApplied();
    onOpenChange(false);
  };

  // ---- Send suggestion as notification to approvers ----
  const sendForApproval = async () => {
    if (!assignments) return toast.error("Generate an allocation first");
    const approvers = approved.filter((p) => p.user_id && (p.is_co_admin || p.is_team_manager));
    const lines = playingTeams.map((t) => {
      const names = grouped[t.team_key]?.map((r) => r.nickname).join(", ") || "—";
      return `${t.name}: ${names}`;
    });
    const benchNames = grouped[BENCH]?.map((r) => r.nickname).join(", ");
    if (benchNames) lines.push(`Bench: ${benchNames}`);
    const body = `${currentUserName} suggests new teams for ${fieldName}:\n${lines.join("\n")}`;

    setBusy(true);
    const { data: fieldRow } = await supabase.from("fields").select("created_by").eq("id", fieldId).maybeSingle();
    const targets = new Set<string>();
    if (fieldRow?.created_by) targets.add(fieldRow.created_by);
    for (const a of approvers) if (a.user_id) targets.add(a.user_id);
    if (targets.size === 0) {
      setBusy(false);
      toast.error("No admins to notify");
      return;
    }
    const rows = Array.from(targets).map((uid) => ({
      user_id: uid,
      field_id: fieldId,
      kind: "team_suggestion",
      title: "New auto-team suggestion",
      body,
      link: `/field/${fieldId}`,
    }));
    const { error } = await supabase.from("notifications").insert(rows as never);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Sent to ${targets.size} approver${targets.size === 1 ? "" : "s"}`);
    onOpenChange(false);
  };

  // ---- Team list editing (only if canApply) ----
  const addTeam = async () => {
    if (teams.length >= 4) return toast.error("Max 4 teams");
    const used = new Set(teams.map((t) => t.team_key));
    const key = KEYS.find((k) => !used.has(k));
    if (!key) return;
    const { error } = await supabase.from("field_teams").insert({
      field_id: fieldId,
      team_key: key,
      name: `Team ${key.toUpperCase()}`,
      color: PALETTE[teams.length % PALETTE.length],
      display_order: teams.length,
      is_playing: true,
    } as never);
    if (error) toast.error(error.message);
    else onApplied();
  };
  const renameTeam = async (id: string, name: string) => {
    const { error } = await supabase.from("field_teams").update({ name } as never).eq("id", id);
    if (error) toast.error(error.message); else onApplied();
  };
  const recolorTeam = async (id: string, color: string) => {
    const { error } = await supabase.from("field_teams").update({ color } as never).eq("id", id);
    if (error) toast.error(error.message); else onApplied();
  };
  const removeTeam = async (id: string) => {
    if (teams.length <= 2) return toast.error("Need at least 2 teams");
    const { error } = await supabase.from("field_teams").delete().eq("id", id);
    if (error) toast.error(error.message); else onApplied();
  };

  const clampPer = (n: number) => Math.max(2, Math.min(8, Math.round(n) || 2));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl flex items-center gap-2">
            <Wand2 className="h-5 w-5" />
            Auto-arrange teams
            <button
              type="button"
              onClick={() => setShowInfo((v) => !v)}
              className="ml-auto rounded-full p-1 text-muted-foreground hover:bg-muted"
              aria-label="How this works"
            >
              <Info className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="rounded-full p-1 text-muted-foreground hover:bg-muted"
              aria-label="Allocation settings"
              title="Allocation settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </DialogTitle>
        </DialogHeader>

        {showInfo && (
          <div className="rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground space-y-1.5">
            <p>Picks the best players by a weighted score (ELO + subjective stars) and snake-drafts them across the playing teams. Tap the gear to tune the weight.</p>
            <p>Anyone can build a suggestion. Only admins, co-admins, and team managers can apply it — others can send it for approval.</p>
          </div>
        )}

        {/* Top row: small per-team input + teams pills + edit */}
        <div className="flex items-start gap-3">
          <div className="shrink-0">
            <Label htmlFor="perteam" className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Per team</Label>
            <div className="mt-1 flex items-center gap-1">
              <Button size="icon" variant="outline" className="h-8 w-8 shrink-0" onClick={() => setPerTeam((n) => clampPer(n - 1))} aria-label="decrease">
                <Minus className="h-3 w-3" />
              </Button>
              <Input
                id="perteam"
                type="number"
                min={2}
                max={8}
                value={perTeam}
                onChange={(e) => setPerTeam(clampPer(parseInt(e.target.value, 10)))}
                className="h-8 w-12 px-1 text-center tabular-nums"
              />
              <Button size="icon" variant="outline" className="h-8 w-8 shrink-0" onClick={() => setPerTeam((n) => clampPer(n + 1))} aria-label="increase">
                <Plus className="h-3 w-3" />
              </Button>
            </div>
            <p className="mt-1 text-[10px] text-muted-foreground">
              {roster.length} · {Math.max(0, roster.length - perTeam * playingTeams.length)} bench
            </p>
          </div>

          <div className="flex-1 min-w-0 border-l pl-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Teams</p>
              {canApply && (
                <Button
                  size="icon"
                  variant={editMode ? "default" : "ghost"}
                  className="h-6 w-6"
                  onClick={() => setEditMode((v) => !v)}
                  title="Edit teams"
                >
                  <Pencil className="h-3 w-3" />
                </Button>
              )}
            </div>
            <ul className="mt-1 space-y-1.5">
              {teams.map((t) => (
                <li key={t.id} className="flex items-center gap-1.5">
                  {editMode && canApply ? (
                    <>
                      <input
                        type="color"
                        value={t.color}
                        onChange={(e) => recolorTeam(t.id, e.target.value)}
                        className="h-6 w-6 shrink-0 cursor-pointer rounded border border-border bg-transparent"
                        aria-label="Team color"
                      />
                      <Input
                        defaultValue={t.name}
                        onBlur={(e) => { if (e.target.value !== t.name) renameTeam(t.id, e.target.value); }}
                        className="h-7 px-2 text-xs"
                      />
                      <Button size="icon" variant="ghost" className="h-6 w-6 shrink-0" onClick={() => removeTeam(t.id)} disabled={teams.length <= 2}>
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: t.color }} />
                      <span className="flex-1 truncate text-xs font-medium">{t.name}</span>
                      {t.is_playing === false && <Badge variant="outline" className="h-4 px-1 text-[9px]">bench</Badge>}
                    </>
                  )}
                </li>
              ))}
            </ul>
            {canApply && editMode && teams.length < 4 && (
              <Button size="sm" variant="outline" className="mt-1.5 w-full" onClick={addTeam}>
                <Plus className="mr-1 h-3 w-3" />Add team
              </Button>
            )}
          </div>
        </div>

        {/* Generate */}
        <Button onClick={generate} variant="default" className="w-full">
          <Sparkles className="mr-1 h-4 w-4" />
          {assignments ? "Re-generate allocation" : "Generate allocation"}
        </Button>

        {/* Suggested allocation — collapsible */}
        <Collapsible open={allocOpen} onOpenChange={setAllocOpen}>
          <CollapsibleTrigger className="flex w-full items-center justify-between rounded-xl bg-muted/40 px-3 py-2 text-xs font-bold uppercase tracking-wider text-muted-foreground hover:bg-muted/60">
            <span>Suggested allocation {assignments ? "" : "(not yet generated)"}</span>
            {allocOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 space-y-2">
            {!assignments ? (
              <p className="rounded-xl bg-muted/30 p-3 text-center text-xs text-muted-foreground">
                Press Generate to build a suggestion. Drag players between teams to adjust.
              </p>
            ) : (
              <DndContext
                sensors={sensors}
                onDragStart={(e) => setActiveDragPid(String(e.active.id))}
                onDragCancel={() => setActiveDragPid(null)}
                onDragEnd={handleDragEnd}
              >
                {playingTeams.map((t) => {
                  const entries = grouped[t.team_key] ?? [];
                  const { avgElo, avgRating } = teamAverages(entries);
                  return (
                    <TeamDropPanel
                      key={t.id}
                      team={t}
                      entries={entries}
                      ratingOf={ratingOf}
                      avgElo={avgElo}
                      avgRating={avgRating}
                      activeDragPid={activeDragPid}
                    />
                  );
                })}
                <BenchDropPanel
                  entries={grouped[BENCH] ?? []}
                  ratingOf={ratingOf}
                  activeDragPid={activeDragPid}
                />
                <DragOverlay>
                  {activeDragPid ? (
                    <div className="rounded-lg bg-card px-3 py-1.5 text-sm font-medium shadow-glow ring-2 ring-primary">
                      {roster.find((r) => r.id === activeDragPid)?.nickname ?? "Player"}
                    </div>
                  ) : null}
                </DragOverlay>
              </DndContext>
            )}
          </CollapsibleContent>
        </Collapsible>

        <DialogFooter className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          {canApply ? (
            <Button onClick={apply} disabled={busy || !assignments}>
              <Check className="mr-1 h-4 w-4" />
              {busy ? "Applying…" : "Apply"}
            </Button>
          ) : (
            <Button onClick={sendForApproval} disabled={busy || !assignments}>
              <Send className="mr-1 h-4 w-4" />
              {busy ? "Sending…" : "Send for approval"}
            </Button>
          )}
        </DialogFooter>

        {/* Settings sub-dialog */}
        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          subjectiveWeight={subjectiveWeight}
          setSubjectiveWeight={setSubjectiveWeight}
          roster={roster}
          ratingOf={ratingOf}
          scoreOf={scoreOf}
          onRatingChanged={onRatingChanged}
        />
      </DialogContent>
    </Dialog>
  );
}

// ---------- Settings sub-dialog ----------
function SettingsDialog({
  open, onOpenChange, subjectiveWeight, setSubjectiveWeight, roster, ratingOf, scoreOf, onRatingChanged,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  subjectiveWeight: number;
  setSubjectiveWeight: (v: number) => void;
  roster: RosterEntry[];
  ratingOf: (r: RosterEntry) => number | null;
  scoreOf: (r: RosterEntry) => number;
  onRatingChanged?: () => void;
}) {
  const sorted = useMemo(() => [...roster].sort((a, b) => scoreOf(b) - scoreOf(a)), [roster, scoreOf]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl flex items-center gap-2">
            <Settings className="h-5 w-5" />
            Allocation settings
          </DialogTitle>
        </DialogHeader>

        {/* Weight bar */}
        <div className="space-y-2 rounded-2xl bg-muted/40 p-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Rank weighting
          </p>
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
            <span className="text-muted-foreground">ELO {100 - subjectiveWeight}%</span>
            <span className="text-muted-foreground">{subjectiveWeight}% Stars</span>
          </div>
          <Slider
            value={[subjectiveWeight]}
            onValueChange={([v]) => setSubjectiveWeight(v)}
            min={0}
            max={100}
            step={5}
          />
          <p className="text-[10px] text-muted-foreground">
            Players are ranked by a weighted blend of ELO and their subjective star rating.
          </p>
        </div>

        {/* Player list with quick star rating */}
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Players (ranked by current weighting)
          </p>
          <ul className="space-y-1">
            {sorted.map((r, i) => {
              const sub = ratingOf(r);
              return (
                <li key={r.id} className="flex items-center gap-2 rounded-lg bg-card px-2 py-1.5">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-muted text-[10px] font-bold tabular-nums text-muted-foreground">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.nickname}</span>
                  <span className="font-mono text-[10px] text-muted-foreground" title="ELO">
                    {r.elo}
                  </span>
                  <SubjectiveStarsRating
                    subjectUserId={r.user_id}
                    subjectManualId={r.manual_player_id}
                    value={sub}
                    onChanged={onRatingChanged}
                  />
                </li>
              );
            })}
            {sorted.length === 0 && (
              <p className="py-2 text-center text-xs text-muted-foreground">No approved players yet.</p>
            )}
          </ul>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Drag/drop panels (local to this dialog) ----------
function TeamDropPanel({
  team, entries, ratingOf, avgElo, avgRating, activeDragPid,
}: {
  team: Team;
  entries: RosterEntry[];
  ratingOf: (r: RosterEntry) => number | null;
  avgElo: number | null;
  avgRating: number | null;
  activeDragPid: string | null;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: `team:${team.team_key}` });
  const showRing = !!activeDragPid;
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-2xl bg-card p-2.5 shadow-card transition-all",
        showRing && "ring-1 ring-primary/40",
        isOver && "ring-2 ring-primary scale-[1.01]",
      )}
      style={{ borderTop: `4px solid ${team.color}` }}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="rounded-md px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white" style={{ background: team.color }}>{team.name}</span>
        <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-muted-foreground">
          <span className="inline-flex items-center gap-1" title="Avg stars">
            <Star className="h-3 w-3 fill-current text-warning" />
            <span className="font-mono tabular-nums text-foreground">{avgRating != null ? avgRating.toFixed(1) : "—"}</span>
          </span>
          <span className="inline-flex items-center gap-1" title="Avg ELO">
            <span className="font-bold">ELO</span>
            <span className="font-mono tabular-nums text-foreground">{avgElo ?? "—"}</span>
          </span>
          <span className="text-muted-foreground">{entries.length}p</span>
        </div>
      </div>
      {entries.length === 0 ? (
        <p className="py-2 text-center text-[11px] text-muted-foreground">Drag players here</p>
      ) : (
        <ul className="space-y-1">
          {entries.map((r) => (
            <DraggableRow key={r.id} pid={r.id}>
              <PlayerRow r={r} subj={ratingOf(r)} />
            </DraggableRow>
          ))}
        </ul>
      )}
    </div>
  );
}

function BenchDropPanel({
  entries, ratingOf, activeDragPid,
}: {
  entries: RosterEntry[];
  ratingOf: (r: RosterEntry) => number | null;
  activeDragPid: string | null;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: "team:none", disabled: !activeDragPid });
  const elos = entries.map((r) => r.elo);
  const avgElo = elos.length ? Math.round(elos.reduce((s, x) => s + x, 0) / elos.length) : null;
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-2xl border border-dashed border-muted-foreground/30 p-2.5 transition-all bg-muted/40",
        activeDragPid && "ring-1 ring-primary/40",
        isOver && activeDragPid && "ring-2 ring-primary",
      )}
    >
      <div className="mb-1.5 flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Bench</p>
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
          <span className="font-bold">ELO</span> <span className="font-mono tabular-nums text-foreground">{avgElo ?? "—"}</span> · {entries.length}p
        </span>
      </div>
      {entries.length === 0 ? (
        <p className="py-2 text-center text-[11px] text-muted-foreground">Drag here to bench</p>
      ) : (
        <ul className="space-y-1">
          {entries.map((r) => (
            <DraggableRow key={r.id} pid={r.id}>
              <PlayerRow r={r} subj={ratingOf(r)} />
            </DraggableRow>
          ))}
        </ul>
      )}
    </div>
  );
}

function PlayerRow({ r, subj }: { r: RosterEntry; subj: number | null }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.nickname}</span>
      <SubjectiveStarsRating
        subjectUserId={r.user_id}
        subjectManualId={r.manual_player_id}
        value={subj}
      />
      <span className="font-mono text-[10px] text-muted-foreground" title="ELO">{r.elo}</span>
    </div>
  );
}

function DraggableRow({ pid, children }: { pid: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: pid });
  return (
    <li
      ref={setNodeRef}
      className={cn(
        "flex items-center gap-1 rounded-lg px-1 py-1 hover:bg-muted/50",
        isDragging && "opacity-30",
      )}
    >
      <button
        {...attributes}
        {...listeners}
        aria-label="Drag to move"
        className="grid h-7 w-5 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      {children}
    </li>
  );
}
