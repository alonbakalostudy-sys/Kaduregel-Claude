import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronDown, Trophy, Pencil, Check, Palette, LogOut, Users2, History as HistoryIcon, ArrowRight } from "lucide-react";
import { useAuth, applyThemeColor } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { toast } from "sonner";
import { StatClaimsBanner } from "@/components/StatClaimsBanner";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { FriendsPanel } from "@/components/FriendsPanel";
import { PlayerStatsDialog } from "@/components/PlayerStatsDialog";
import { PlayerRatingPanel } from "@/components/PlayerRatingPanel";
import { PastGameDialog } from "@/components/PastGameDialog";
import { PhoneInput } from "@/components/PhoneInput";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const THEME_PRESETS: { name: string; hsl: string }[] = [
  { name: "Pitch Green", hsl: "142 72% 32%" },
  { name: "Madrid White/Gold", hsl: "45 90% 45%" },
  { name: "Barça Blaugrana", hsl: "340 75% 38%" },
  { name: "Liverpool Red", hsl: "0 78% 42%" },
  { name: "Man City Sky", hsl: "200 85% 48%" },
  { name: "Chelsea Blue", hsl: "220 85% 38%" },
  { name: "Juventus Mono", hsl: "0 0% 18%" },
  { name: "Bayern Red", hsl: "355 80% 42%" },
  { name: "PSG Navy", hsl: "225 70% 28%" },
  { name: "Arsenal Red", hsl: "5 82% 45%" },
  { name: "Dortmund Yellow", hsl: "48 95% 50%" },
  { name: "Inter Black/Blue", hsl: "215 80% 30%" },
];

function hexToHsl(hex: string): string | null {
  const m = hex.replace("#", "").match(/^([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0; const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

type GameRow = {
  id: string;
  field_id: string | null;
  field_name: string;
  played_at: string;
  score_a: number;
  score_b: number;
  game_index: number;
  started_at: string | null;
  duration_ms: number;
};
type GP = { game_id: string; user_id: string; team: "a" | "b"; result: "win" | "loss" | "tie" };
type FieldTeam = { team_key: string; name: string; color: string };

export default function Profile() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") === "friends" ? "friends" : "history";
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [games, setGames] = useState<GameRow[]>([]);
  const [gps, setGps] = useState<GP[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [nick, setNick] = useState("");
  const [phone, setPhone] = useState("");
  const [statsDialog, setStatsDialog] = useState<{ user_id: string | null; manual_player_id: string | null } | null>(null);
  const [pastGame, setPastGame] = useState<GameRow | null>(null);
  const [pastGameTeams, setPastGameTeams] = useState<FieldTeam[]>([]);
  const [pastGameManuals, setPastGameManuals] = useState<Record<string, string>>({});
  const [recentFriends, setRecentFriends] = useState<{ id: string; nickname: string; lastPlayedAt: string | null }[]>([]);

  const openPastGame = async (g: GameRow) => {
    if (!g.field_id) {
      toast.error("This game isn't tied to a live field anymore");
      return;
    }
    // Fetch teams + manual-player nicknames referenced by this game's player_events.
    const [{ data: ts }, { data: ev }] = await Promise.all([
      supabase.from("field_teams").select("team_key, name, color").eq("field_id", g.field_id).order("display_order"),
      supabase.from("player_events").select("manual_player_id").eq("field_id", g.field_id).eq("game_index", g.game_index).not("manual_player_id", "is", null),
    ]);
    setPastGameTeams((ts as FieldTeam[]) ?? []);
    const manualIds = Array.from(new Set(((ev as { manual_player_id: string | null }[] | null) ?? []).map((x) => x.manual_player_id).filter(Boolean) as string[]));
    if (manualIds.length) {
      const { data: mps } = await supabase.from("manual_players").select("id, nickname").in("id", manualIds);
      const map: Record<string, string> = {};
      ((mps as { id: string; nickname: string }[] | null) ?? []).forEach((m) => (map[m.id] = m.nickname));
      setPastGameManuals(map);
    } else {
      setPastGameManuals({});
    }
    setPastGame(g);
  };

  useEffect(() => {
    if (profile) {
      setNick(profile.nickname);
      setPhone(profile.phone ?? "");
    }
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: myGp } = await supabase
        .from("game_players")
        .select("game_id")
        .eq("user_id", user.id);
      const ids = (myGp ?? []).map((g) => g.game_id);
      if (ids.length === 0) return;
      const [{ data: gs }, { data: allGp }] = await Promise.all([
        supabase.from("games").select("*").in("id", ids).order("played_at", { ascending: false }),
        supabase.from("game_players").select("game_id, user_id, team, result").in("game_id", ids),
      ]);
      setGames((gs as GameRow[]) ?? []);
      setGps((allGp as GP[]) ?? []);
      const userIds = Array.from(new Set((allGp ?? []).map((x) => x.user_id)));
      if (userIds.length) {
        const { data: profs } = await supabase.from("profiles").select("id, nickname").in("id", userIds);
        const map: Record<string, string> = {};
        (profs ?? []).forEach((p: { id: string; nickname: string }) => (map[p.id] = p.nickname));
        setProfiles(map);
      }
    })();
  }, [user]);

  // Recently active friends — sort friends by latest game they appear in
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: fr } = await supabase
        .from("friends")
        .select("user_id, friend_id")
        .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`);
      const friendIds = ((fr as { user_id: string; friend_id: string }[] | null) ?? [])
        .map((f) => (f.user_id === user.id ? f.friend_id : f.user_id));
      if (friendIds.length === 0) { setRecentFriends([]); return; }
      const [{ data: profs }, { data: gp }] = await Promise.all([
        supabase.from("profiles").select("id, nickname").in("id", friendIds),
        supabase.from("game_players").select("game_id, user_id").in("user_id", friendIds),
      ]);
      const gameIds = Array.from(new Set(((gp as { game_id: string; user_id: string }[] | null) ?? []).map((x) => x.game_id)));
      const dateByGame: Record<string, string> = {};
      if (gameIds.length) {
        const { data: gs } = await supabase.from("games").select("id, played_at").in("id", gameIds);
        ((gs as { id: string; played_at: string }[] | null) ?? []).forEach((g) => { dateByGame[g.id] = g.played_at; });
      }
      const lastByUser: Record<string, string> = {};
      ((gp as { game_id: string; user_id: string }[] | null) ?? []).forEach((row) => {
        const d = dateByGame[row.game_id];
        if (!d) return;
        if (!lastByUser[row.user_id] || d > lastByUser[row.user_id]) lastByUser[row.user_id] = d;
      });
      const list = ((profs as { id: string; nickname: string }[] | null) ?? []).map((p) => ({
        id: p.id, nickname: p.nickname, lastPlayedAt: lastByUser[p.id] ?? null,
      })).sort((a, b) => {
        if (a.lastPlayedAt && b.lastPlayedAt) return b.lastPlayedAt.localeCompare(a.lastPlayedAt);
        if (a.lastPlayedAt) return -1;
        if (b.lastPlayedAt) return 1;
        return a.nickname.localeCompare(b.nickname);
      });
      setRecentFriends(list);
    })();
  }, [user]);

  if (!profile || !user) return null;

  const total = profile.wins + profile.losses + profile.ties;
  const winRate = total ? Math.round((profile.wins / total) * 100) : 0;

  const saveProfile = async () => {
    if (nick.trim().length < 2) return toast.error("Min 2 chars");
    const cleanedPhone = phone.trim() && phone.trim() !== "+972" ? phone.trim() : null;
    const { error } = await supabase
      .from("profiles")
      .update({ nickname: nick.trim(), phone: cleanedPhone })
      .eq("id", user.id);
    if (error) return toast.error(error.message);
    await refreshProfile();
    setEditing(false);
    toast.success("Profile updated");
  };

  return (
    <div className="space-y-5">
      <StatClaimsBanner />
      {/* Profile card */}
      <div className="overflow-hidden rounded-3xl bg-gradient-pitch p-6 text-primary-foreground shadow-glow">
        <div className="flex items-center gap-4">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-card text-3xl shadow-card">⚽</div>
          <div className="min-w-0 flex-1">
            {editing ? (
              <div className="space-y-2">
                <div>
                  <Label className="text-primary-foreground/85 text-xs">Nickname</Label>
                  <Input value={nick} onChange={(e) => setNick(e.target.value)} className="bg-card text-foreground" maxLength={24} />
                </div>
                <div>
                  <Label className="text-primary-foreground/85 text-xs">Phone</Label>
                  <PhoneInput value={phone} onChange={setPhone} className="bg-card text-foreground" />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={saveProfile} className="flex-1"><Check className="h-4 w-4 mr-1" />Save</Button>
                  <Button size="sm" variant="ghost" className="text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground" onClick={() => { setEditing(false); setNick(profile.nickname); setPhone(profile.phone ?? ""); }}>Cancel</Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-3xl truncate">{profile.nickname}</h1>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground" onClick={() => setEditing(true)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <p className="text-sm text-primary-foreground/80">{total} matches · {winRate}% win rate</p>
                {profile.phone ? (
                  <p className="text-xs text-primary-foreground/70">📱 {profile.phone}</p>
                ) : (
                  <p className="text-xs text-primary-foreground/70">📱 No phone — add one so teammates can reach you</p>
                )}
              </>
            )}
          </div>
        </div>
        <div className="mt-5 grid grid-cols-4 gap-2 text-center">
          <Stat label="Elo" value={profile.elo} accent="bg-primary-foreground/15" />
          <Stat label="Subjective rank" accent="bg-primary-foreground/15">
            <PlayerRatingPanel subjectUserId={user.id} subjectManualId={null} size="lg" />
          </Stat>
          <Stat label="Wins" value={profile.wins} accent="bg-success/30" />
          <Stat label="Ties" value={profile.ties} accent="bg-warning/30" />
          <Stat label="Losses" value={profile.losses} accent="bg-destructive/30" />
        </div>
      </div>

      {/* Recently active friends — single row */}
      <div className="rounded-3xl bg-card p-4 shadow-card">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            <Users2 className="h-3.5 w-3.5" /> Recently active friends
          </p>
        </div>
        {recentFriends.length === 0 ? (
          <p className="text-xs text-muted-foreground">No friends yet — add some below.</p>
        ) : (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {recentFriends.slice(0, 8).map((f) => (
              <button
                key={f.id}
                onClick={() => setStatsDialog({ user_id: f.id, manual_player_id: null })}
                className="flex shrink-0 items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium hover:border-primary/50 hover:bg-muted"
                title={f.lastPlayedAt ? `Last played ${format(new Date(f.lastPlayedAt), "MMM d, yyyy")}` : "No games yet"}
              >
                <span className="grid h-5 w-5 place-items-center rounded-full bg-primary/10 text-[10px]">⚽</span>
                <span className="truncate max-w-[100px]">{f.nickname}</span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" className="justify-between" onClick={() => setActiveTab("friends")}>
            See all friends <ArrowRight className="h-3.5 w-3.5" />
          </Button>
          <Button variant="outline" size="sm" className="justify-between" asChild>
            <Link to="/past-players">
              Players I played with <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {/* My match history quick-link */}
      <Button variant="outline" className="w-full justify-between" onClick={() => setActiveTab("history")}>
        <span className="inline-flex items-center gap-2"><HistoryIcon className="h-4 w-4" /> My match history</span>
        <ArrowRight className="h-4 w-4" />
      </Button>

      {/* Theme color picker — collapsible */}
      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="group w-full justify-between">
            <span className="inline-flex items-center gap-2"><Palette className="h-4 w-4" /> Team colors</span>
            <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-2">
          <ThemePicker currentHsl={profile.theme_color ?? null} userId={user.id} onSaved={refreshProfile} />
        </CollapsibleContent>
      </Collapsible>

      {/* Tabs: History + Friends */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid grid-cols-2">
          <TabsTrigger value="history">Match History</TabsTrigger>
          <TabsTrigger value="friends">Friends</TabsTrigger>
        </TabsList>
        <TabsContent value="history" className="mt-3">
          {games.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-border bg-card/50 p-8 text-center">
              <p className="text-4xl">📜</p>
              <p className="mt-2 font-display text-xl">No matches yet</p>
              <p className="text-sm text-muted-foreground">Your stats will fill up as you play.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {games.map((g) => {
                const myGp = gps.find((x) => x.game_id === g.id && x.user_id === user.id);
                if (!myGp) return null;
                const teammates = gps.filter((x) => x.game_id === g.id && x.team === myGp.team && x.user_id !== user.id);
                const foes = gps.filter((x) => x.game_id === g.id && x.team !== myGp.team);
                const open = openId === g.id;
                const myScore = myGp.team === "a" ? g.score_a : g.score_b;
                const foeScore = myGp.team === "a" ? g.score_b : g.score_a;
                return (
                  <li key={g.id} className="overflow-hidden rounded-2xl bg-card shadow-card">
                    <button onClick={() => setOpenId(open ? null : g.id)} className="flex w-full items-center justify-between gap-2 p-4 text-left">
                      <div className="flex items-center gap-3 min-w-0">
                        <ResultBadge result={myGp.result} />
                        <div className="min-w-0">
                          <p className="font-display text-lg leading-tight truncate">{g.field_name}</p>
                          <p className="text-xs text-muted-foreground">{format(new Date(g.played_at), "MMM d, yyyy")}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="scoreboard-digit text-2xl font-bold tabular-nums">{myScore}<span className="mx-1 text-muted-foreground">–</span>{foeScore}</span>
                        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />
                      </div>
                    </button>
                    {open && (
                      <div className="border-t border-border bg-muted/30 p-4 space-y-3">
                        <PlayerList title="Teammates" players={teammates} profiles={profiles} accent="text-success" onPlayerClick={(uid) => setStatsDialog({ user_id: uid, manual_player_id: null })} />
                        <PlayerList title="Opponents" players={foes} profiles={profiles} accent="text-destructive" onPlayerClick={(uid) => setStatsDialog({ user_id: uid, manual_player_id: null })} />
                        {g.field_id && (
                          <Button size="sm" variant="outline" className="w-full" onClick={() => openPastGame(g)}>
                            View full game details (goals, timing, rosters)
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>
        <TabsContent value="friends" className="mt-3">
          <FriendsPanel />
        </TabsContent>
      </Tabs>

      {statsDialog && (
        <PlayerStatsDialog
          open={!!statsDialog}
          onOpenChange={(v) => !v && setStatsDialog(null)}
          userId={statsDialog.user_id}
          manualPlayerId={statsDialog.manual_player_id}
        />
      )}
      <PastGameDialog
        open={!!pastGame}
        onOpenChange={(v) => !v && setPastGame(null)}
        fieldId={pastGame?.field_id ?? ""}
        game={pastGame}
        teams={pastGameTeams}
        nameOf={(uid, mid) => (uid && profiles[uid]) || (mid && pastGameManuals[mid]) || "Player"}
      />

      {/* Sign out — kept at the very bottom so it's deliberate */}
      <div className="pt-6">
        <Button variant="outline" className="w-full text-muted-foreground" onClick={signOut}>
          <LogOut className="h-4 w-4 mr-2" />
          Sign out
        </Button>
      </div>
    </div>
  );
}

function Stat({ label, value, accent, children }: { label: string; value?: number; accent: string; children?: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl px-2 py-3 text-center backdrop-blur-sm", accent)}>
      {children ?? <p className="scoreboard-digit text-2xl font-bold">{value}</p>}
      <p className="text-[10px] font-bold uppercase tracking-wider opacity-90">{label}</p>
    </div>
  );
}

function ResultBadge({ result }: { result: "win" | "loss" | "tie" }) {
  const map = {
    win: { label: "W", cls: "bg-success text-success-foreground" },
    loss: { label: "L", cls: "bg-destructive text-destructive-foreground" },
    tie: { label: "T", cls: "bg-warning text-warning-foreground" },
  } as const;
  const m = map[result];
  return <span className={cn("font-display grid h-10 w-10 place-items-center rounded-full text-xl", m.cls)}>{m.label}</span>;
}

function PlayerList({ title, players, profiles, accent, onPlayerClick }: { title: string; players: GP[]; profiles: Record<string, string>; accent: string; onPlayerClick?: (uid: string) => void }) {
  return (
    <div>
      <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-1.5", accent)}>{title} ({players.length})</p>
      {players.length === 0 ? (
        <p className="text-xs text-muted-foreground">—</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {players.map((p) => (
            <button
              key={p.user_id}
              onClick={() => onPlayerClick?.(p.user_id)}
              className="rounded-full bg-card px-2.5 py-1 text-xs font-medium shadow-sm underline-offset-2 hover:underline hover:bg-muted"
            >
              {profiles[p.user_id] ?? "Player"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ThemePicker({ currentHsl, userId, onSaved }: { currentHsl: string | null; userId: string; onSaved: () => Promise<void> }) {
  const [custom, setCustom] = useState("#16a34a");
  const [busy, setBusy] = useState(false);

  const apply = async (hsl: string) => {
    setBusy(true);
    applyThemeColor(hsl);
    const { error } = await supabase.from("profiles").update({ theme_color: hsl } as never).eq("id", userId);
    setBusy(false);
    if (error) return toast.error(error.message);
    await onSaved();
    toast.success("Theme updated");
  };

  return (
    <div className="rounded-3xl bg-card p-4 shadow-card">
      <div className="mb-3 flex items-center gap-2">
        <Palette className="h-4 w-4 text-primary" />
        <h2 className="font-display text-lg">Team colors</h2>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {THEME_PRESETS.map((p) => {
          const active = currentHsl === p.hsl;
          return (
            <button
              key={p.hsl}
              onClick={() => apply(p.hsl)}
              disabled={busy}
              className={cn(
                "group flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium leading-tight transition",
                active ? "border-primary bg-primary/10" : "border-border bg-background hover:border-primary/50"
              )}
            >
              <span
                className="h-7 w-7 rounded-full border border-border shadow-sm"
                style={{ background: `hsl(${p.hsl})` }}
              />
              <span className="line-clamp-2 text-center">{p.name}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
        <Label className="text-xs text-muted-foreground">Custom</Label>
        <input
          type="color"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          className="h-8 w-12 cursor-pointer rounded border border-border bg-transparent"
          aria-label="Pick custom color"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => {
            const hsl = hexToHsl(custom);
            if (!hsl) return toast.error("Invalid color");
            apply(hsl);
          }}
        >
          Apply
        </Button>
      </div>
    </div>
  );
}
