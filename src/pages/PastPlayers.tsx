import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, UserPlus, Check } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { StarRating } from "@/components/StarRating";
import { computeFieldStarsElo } from "@/lib/stars";
import { format } from "date-fns";
import { toast } from "sonner";

type Row = {
  user_id: string;
  nickname: string;
  elo: number;
  games: number;
  lastPlayedAt: string;
  isFriend: boolean;
};

export default function PastPlayers() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      // 1. Games I played in
      const { data: myGp } = await supabase
        .from("game_players")
        .select("game_id")
        .eq("user_id", user.id);
      const gameIds = (myGp ?? []).map((g) => g.game_id);
      if (gameIds.length === 0) { setRows([]); setLoading(false); return; }

      // 2. All players in those games + games for date
      const [{ data: allGp }, { data: games }, { data: friends }] = await Promise.all([
        supabase.from("game_players").select("game_id, user_id").in("game_id", gameIds),
        supabase.from("games").select("id, played_at").in("id", gameIds),
        supabase.from("friends").select("user_id, friend_id").or(`user_id.eq.${user.id},friend_id.eq.${user.id}`),
      ]);

      const dateByGame: Record<string, string> = {};
      (games ?? []).forEach((g: { id: string; played_at: string }) => { dateByGame[g.id] = g.played_at; });

      // 3. Aggregate by other user
      const perUser: Record<string, { games: number; last: string }> = {};
      (allGp ?? []).forEach((row: { game_id: string; user_id: string }) => {
        if (row.user_id === user.id) return;
        const date = dateByGame[row.game_id];
        if (!date) return;
        const cur = perUser[row.user_id];
        if (!cur) perUser[row.user_id] = { games: 1, last: date };
        else {
          cur.games += 1;
          if (date > cur.last) cur.last = date;
        }
      });

      const userIds = Object.keys(perUser);
      if (userIds.length === 0) { setRows([]); setLoading(false); return; }

      const { data: profs } = await supabase
        .from("profiles")
        .select("id, nickname, elo")
        .in("id", userIds);

      const friendSet = new Set<string>();
      (friends ?? []).forEach((f: { user_id: string; friend_id: string }) => {
        friendSet.add(f.user_id === user.id ? f.friend_id : f.user_id);
      });

      const out: Row[] = ((profs as { id: string; nickname: string; elo: number }[] | null) ?? []).map((p) => ({
        user_id: p.id,
        nickname: p.nickname,
        elo: p.elo ?? 1000,
        games: perUser[p.id].games,
        lastPlayedAt: perUser[p.id].last,
        isFriend: friendSet.has(p.id),
      })).sort((a, b) => b.lastPlayedAt.localeCompare(a.lastPlayedAt));

      setRows(out);
      setLoading(false);
    })();
  }, [user]);

  const stars = useMemo(() => {
    const entries: Record<string, { elo: number; games: number }> = {};
    rows.forEach((r) => { entries[r.user_id] = { elo: r.elo, games: r.games }; });
    return computeFieldStarsElo(entries);
  }, [rows]);

  const addFriend = async (other: Row) => {
    if (!user) return;
    const { error } = await supabase.from("friend_requests").insert({
      requester_id: user.id, addressee_id: other.user_id, message: null,
    } as never);
    if (error) return toast.error(error.message);
    toast.success(`Friend request sent to ${other.nickname}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon"><Link to="/profile"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <h1 className="font-display text-2xl">Players I've played with</h1>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-border bg-card/50 p-8 text-center">
          <p className="text-4xl">⚽</p>
          <p className="mt-2 font-display text-xl">No past teammates yet</p>
          <p className="text-sm text-muted-foreground">Players you've shared games with will show up here.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.user_id} className="flex items-center justify-between gap-3 rounded-2xl bg-card p-3 shadow-card">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-display text-base">{r.nickname}</p>
                  {r.isFriend && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-success/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-success">
                      <Check className="h-2.5 w-2.5" /> Friend
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {r.games} game{r.games === 1 ? "" : "s"} · last {format(new Date(r.lastPlayedAt), "MMM d, yyyy")}
                </p>
              </div>
              <StarRating value={stars[r.user_id] ?? null} elo={r.elo} />
              {!r.isFriend && (
                <Button size="sm" variant="outline" onClick={() => addFriend(r)}>
                  <UserPlus className="h-3.5 w-3.5 mr-1" /> Add
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
