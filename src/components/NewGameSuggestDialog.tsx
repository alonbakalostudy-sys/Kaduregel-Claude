import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArrowLeftRight, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type RosterPlayer = { id: string; nickname: string; team_key: string | null };
type Team = { id: string; team_key: string; name: string; color: string; is_playing: boolean };

/**
 * Suggested rotations between games. Two independent options:
 *  - Swap a single player from a team with a bench player.
 *  - Swap one playing team with a bench team.
 * Both are optional — admin can skip and start with the same lineup.
 */
export function NewGameSuggestDialog({
  open, onOpenChange, assigned, unassigned, teams = [], onContinue,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  assigned: RosterPlayer[];
  unassigned: RosterPlayer[];
  teams?: Team[];
  onContinue: () => void;
}) {
  const [outId, setOutId] = useState<string | null>(null);
  const [inId, setInId] = useState<string | null>(null);
  const [outTeamId, setOutTeamId] = useState<string | null>(null);
  const [inTeamId, setInTeamId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const playingTeams = teams.filter((t) => t.is_playing !== false);
  const benchTeams = teams.filter((t) => t.is_playing === false);

  const teamOf = (k: string | null) => teams.find((t) => t.team_key === k);

  const chip = (p: RosterPlayer, selected: boolean, onClick: () => void) => {
    const t = teamOf(p.team_key);
    return (
      <button
        key={p.id}
        onClick={onClick}
        className={`flex items-center gap-1.5 rounded-full pl-1 pr-2.5 py-1 text-xs font-medium shadow-sm border transition-all ${
          selected
            ? "bg-primary text-primary-foreground border-primary scale-105"
            : "bg-card border-border"
        }`}
      >
        <span
          className="grid h-4 w-4 place-items-center rounded-full text-[9px] font-bold text-white"
          style={{ background: t?.color ?? "hsl(var(--muted-foreground))" }}
          title={t?.name ?? "Bench"}
        >
          {t ? t.name[0]?.toUpperCase() : "·"}
        </span>
        <span>{p.nickname}</span>
      </button>
    );
  };

  const doPlayerSwap = async () => {
    if (!outId || !inId) return;
    const out = assigned.find((p) => p.id === outId);
    const inP = unassigned.find((p) => p.id === inId);
    if (!out || !inP) return;
    setBusy(true);
    const targetTeam = out.team_key;
    await Promise.all([
      supabase.from("field_participants").update({ team_key: null, team: "none" }).eq("id", out.id),
      supabase.from("field_participants").update({ team_key: targetTeam, team: targetTeam ?? "none" }).eq("id", inP.id),
    ]);
    toast.success(`Swapped ${out.nickname} ↔ ${inP.nickname}`);
    setBusy(false);
    setOutId(null); setInId(null);
    onContinue();
  };

  const doTeamSwap = async () => {
    if (!outTeamId || !inTeamId) return;
    setBusy(true);
    await Promise.all([
      supabase.from("field_teams").update({ is_playing: false } as never).eq("id", outTeamId),
      supabase.from("field_teams").update({ is_playing: true } as never).eq("id", inTeamId),
    ]);
    const outT = teams.find((t) => t.id === outTeamId);
    const inT = teams.find((t) => t.id === inTeamId);
    toast.success(`${inT?.name ?? "Bench team"} replaces ${outT?.name ?? "playing team"}`);
    setBusy(false);
    setOutTeamId(null); setInTeamId(null);
    onContinue();
  };

  const noPlayerSwap = unassigned.length === 0;
  const noTeamSwap = benchTeams.length === 0 || playingTeams.length < 2;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Rotate before next game?</DialogTitle>
        </DialogHeader>

        {noPlayerSwap && noTeamSwap ? (
          <p className="py-4 text-sm text-muted-foreground">
            No bench players or teams available — start the next game with the same lineup.
          </p>
        ) : (
          <div className="space-y-5 text-sm">
            {/* Player swap */}
            {!noPlayerSwap && (
              <section className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Swap a player</p>
                <p className="text-xs text-muted-foreground">Pick someone to bench and someone to bring in. Optional.</p>
                <div>
                  <p className="mb-1 text-[11px] font-semibold text-muted-foreground">Send to bench</p>
                  <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                    {assigned.map((p) => chip(p, outId === p.id, () => setOutId(p.id === outId ? null : p.id)))}
                  </div>
                </div>
                <div className="flex justify-center"><ArrowLeftRight className="h-4 w-4 text-muted-foreground" /></div>
                <div>
                  <p className="mb-1 text-[11px] font-semibold text-muted-foreground">Bring in (from bench)</p>
                  <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                    {unassigned.map((p) => chip(p, inId === p.id, () => setInId(p.id === inId ? null : p.id)))}
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={doPlayerSwap}
                  disabled={!outId || !inId || busy}
                  className="w-full"
                >
                  {busy ? "Swapping…" : "Swap player & start next game"}
                </Button>
              </section>
            )}

            {/* Team swap */}
            {!noTeamSwap && (
              <section className="space-y-2 border-t pt-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Users className="h-3 w-3" /> Swap a team
                </p>
                <p className="text-xs text-muted-foreground">Replace a playing team with a bench team. Optional.</p>
                <div>
                  <p className="mb-1 text-[11px] font-semibold text-muted-foreground">Send team to bench</p>
                  <div className="flex flex-wrap gap-1.5">
                    {playingTeams.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setOutTeamId(t.id === outTeamId ? null : t.id)}
                        className="rounded-full px-3 py-1 text-xs font-bold text-white shadow-sm border transition-all"
                        style={{
                          background: t.color,
                          opacity: outTeamId === t.id ? 1 : 0.45,
                          transform: outTeamId === t.id ? "scale(1.05)" : "scale(1)",
                          borderColor: outTeamId === t.id ? t.color : "transparent",
                        }}
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex justify-center"><ArrowLeftRight className="h-4 w-4 text-muted-foreground" /></div>
                <div>
                  <p className="mb-1 text-[11px] font-semibold text-muted-foreground">Bring in (from bench)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {benchTeams.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setInTeamId(t.id === inTeamId ? null : t.id)}
                        className="rounded-full px-3 py-1 text-xs font-bold text-white shadow-sm border transition-all"
                        style={{
                          background: t.color,
                          opacity: inTeamId === t.id ? 1 : 0.45,
                          transform: inTeamId === t.id ? "scale(1.05)" : "scale(1)",
                          borderColor: inTeamId === t.id ? t.color : "transparent",
                        }}
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={doTeamSwap}
                  disabled={!outTeamId || !inTeamId || busy}
                  className="w-full"
                >
                  {busy ? "Swapping…" : "Swap team & start next game"}
                </Button>
              </section>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onContinue} className="w-full">
            Skip · Same lineup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
