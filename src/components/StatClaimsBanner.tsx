import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Check, X } from "lucide-react";
import { toast } from "sonner";

type Claim = {
  id: string;
  manual_player_id: string;
  status: string;
  manual_players: {
    id: string;
    nickname: string;
    email: string | null;
    wins: number;
    losses: number;
    ties: number;
    created_by: string;
  } | null;
};

export function StatClaimsBanner() {
  const { user, refreshProfile } = useAuth();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [creatorNames, setCreatorNames] = useState<Record<string, string>>({});

  const load = async () => {
    if (!user?.email) return;
    // Find manual players matching my email that haven't been claimed by me
    const { data: mps } = await supabase
      .from("manual_players")
      .select("*")
      .ilike("email", user.email)
      .is("claimed_by", null);

    if (!mps || mps.length === 0) {
      setClaims([]);
      return;
    }
    // Auto-create pending claims for new ones
    const { data: existing } = await supabase
      .from("stat_claims")
      .select("id, manual_player_id, status")
      .eq("user_id", user.id);
    const existingIds = new Set((existing ?? []).map((c) => c.manual_player_id));
    const toCreate = mps.filter((m) => !existingIds.has(m.id));
    if (toCreate.length) {
      await supabase.from("stat_claims").insert(
        toCreate.map((m) => ({ manual_player_id: m.id, user_id: user.id, status: "pending" }))
      );
    }
    // Reload pending claims with manual player info
    const { data: pending } = await supabase
      .from("stat_claims")
      .select("id, manual_player_id, status, manual_players(*)")
      .eq("user_id", user.id)
      .eq("status", "pending");
    setClaims((pending as any) ?? []);
    // Load creator names
    const creatorIds = Array.from(new Set(((pending as any) ?? []).map((c: any) => c.manual_players?.created_by).filter(Boolean)));
    if (creatorIds.length) {
      const { data: profs } = await supabase.from("profiles").select("id, nickname").in("id", creatorIds as string[]);
      const map: Record<string, string> = {};
      (profs ?? []).forEach((p: any) => (map[p.id] = p.nickname));
      setCreatorNames(map);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const accept = async (c: Claim) => {
    if (!c.manual_players) return;
    const mp = c.manual_players;
    // Merge stats into profile
    const { data: prof } = await supabase.from("profiles").select("wins, losses, ties").eq("id", user!.id).maybeSingle();
    const cur = prof ?? { wins: 0, losses: 0, ties: 0 };
    await supabase.from("profiles").update({
      wins: cur.wins + mp.wins,
      losses: cur.losses + mp.losses,
      ties: cur.ties + mp.ties,
    }).eq("id", user!.id);
    // Mark manual player as claimed
    await supabase.from("manual_players").update({ claimed_by: user!.id }).eq("id", mp.id);
    // Resolve claim
    await supabase.from("stat_claims").update({ status: "accepted", resolved_at: new Date().toISOString() }).eq("id", c.id);
    toast.success(`Claimed ${mp.wins + mp.losses + mp.ties} games`);
    await refreshProfile();
    load();
  };

  const reject = async (c: Claim) => {
    await supabase.from("stat_claims").update({ status: "rejected", resolved_at: new Date().toISOString() }).eq("id", c.id);
    toast.success("Rejected");
    load();
  };

  if (claims.length === 0) return null;

  return (
    <div className="rounded-2xl border border-warning/40 bg-warning/10 p-4">
      <p className="font-display text-lg text-foreground">📬 Stats waiting for you</p>
      <p className="text-xs text-muted-foreground">Someone added you as a manual player. Accept or reject the stats they recorded.</p>
      <ul className="mt-3 space-y-2">
        {claims.map((c) => {
          const mp = c.manual_players;
          if (!mp) return null;
          const total = mp.wins + mp.losses + mp.ties;
          return (
            <li key={c.id} className="flex items-center justify-between gap-2 rounded-xl bg-card p-2.5 shadow-sm">
              <div className="min-w-0">
                <p className="font-semibold truncate">{mp.nickname}</p>
                <p className="text-[11px] text-muted-foreground">
                  {total} games (W{mp.wins} L{mp.losses} T{mp.ties}) · added by {creatorNames[mp.created_by] ?? "someone"}
                </p>
              </div>
              <div className="flex gap-1">
                <Button size="icon" className="h-8 w-8 bg-success text-success-foreground hover:bg-success/90" onClick={() => accept(c)}>
                  <Check className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="destructive" className="h-8 w-8" onClick={() => reject(c)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
