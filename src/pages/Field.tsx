import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, ArrowUp, ArrowDown, Play, Pause, RotateCcw, Plus, Minus, Check, X, Trophy, Settings, Users, Goal as GoalIcon, Coins, UserPlus, ListOrdered, Wand2, GripVertical, Bell, Pencil, ShieldCheck, Copy, Link as LinkIcon, UsersRound, Star, Menu, Home as HomeIcon, History, CalendarClock, Crown, Wallet, Megaphone, Sparkles, ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { LogGoalDialog } from "@/components/LogGoalDialog";
import { GoalLog, type GoalEvent } from "@/components/GoalLog";
import { CoinTossDialog } from "@/components/CoinTossDialog";
import { ManageTeamsDialog, AddManualPlayerDialog } from "@/components/FieldDialogs";
import { RemindersDialog, EditFieldDialog } from "@/components/OrganizerDialogs";
import { AutoTeamsDialog } from "@/components/AutoTeamsDialog";
import { PlayerStatsDialog } from "@/components/PlayerStatsDialog";
import { PastGameDialog } from "@/components/PastGameDialog";
import { NewGameSuggestDialog } from "@/components/NewGameSuggestDialog";
import { TeamHistoryDialog } from "@/components/TeamHistoryDialog";
import { ReplacePlayingTeamDialog } from "@/components/ReplacePlayingTeamDialog";
import { PreGameScreen } from "@/components/PreGameScreen";
import { AppNavMenu } from "@/components/AppNavMenu";
import { ShareInviteButton } from "@/components/ShareInviteButton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { StarRating } from "@/components/StarRating";
import { SubjectiveStarsRating } from "@/components/SubjectiveStarsRating";
import { computeFieldStarsElo } from "@/lib/stars";
import { computeEloDeltas } from "@/lib/elo";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  DndContext, useDraggable, useDroppable,
  TouchSensor, MouseSensor, useSensor, useSensors,
  type DragEndEvent, DragOverlay,
} from "@dnd-kit/core";

type Field = {
  id: string; name: string; game_date: string; location: string | null;
  status: "open" | "live" | "closed" | "finished";
  created_by: string;
  visibility?: "friends" | "public";
  invite_token?: string;
  admin_message?: string | null;
  whatsapp_group_url?: string | null;
  desired_player_count?: number | null;
  started_at?: string | null;
  timer_started_at: string | null;
  timer_accumulated_ms: number;
  timer_running: boolean;
  team_count: number;
  next_game_index?: number;
};
type Team = { id: string; field_id: string; team_key: string; name: string; color: string; score: number; display_order: number; is_playing: boolean };
type Participant = {
  id: string; field_id: string; user_id: string | null;
  manual_player_id: string | null;
  status: "pending" | "approved" | "waiting" | "rejected";
  team_key: string | null;
  confirmed: boolean; paid: boolean;
  can_edit_stats: boolean;
  is_payment_collector: boolean;
  is_co_admin?: boolean;
  is_team_manager?: boolean;
  requested_message?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  adder_participant_id?: string | null;
  reminded_confirm_at: string | null;
  reminded_pay_at: string | null;
  created_at?: string | null;
};
type Profile = { id: string; nickname: string; avatar_url: string | null; wins: number; losses: number; ties: number; elo: number; phone: string | null };
type ManualPlayer = { id: string; nickname: string; email: string | null; phone: string | null; wins: number; losses: number; ties: number; elo: number; created_by: string };

export default function Field() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [field, setField] = useState<Field | null>(null);
  const lastVisibleFieldRef = useRef<Field | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [parts, setParts] = useState<Participant[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [manuals, setManuals] = useState<Record<string, ManualPlayer>>({});
  // Latest verified phone per subject (user_id or manual_player_id) — overrides stored phone.
  const [verifiedPhones, setVerifiedPhones] = useState<Record<string, string>>({});
  const [goals, setGoals] = useState<GoalEvent[]>([]);
  const [pastGames, setPastGames] = useState<{ id: string; played_at: string; score_a: number; score_b: number; game_index: number; started_at: string | null; duration_ms: number }[]>([]);
  const [trustMap, setTrustMap] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState(Date.now());
  const [ratingByUser, setRatingByUser] = useState<Record<string, number>>({});
  const [ratingByManual, setRatingByManual] = useState<Record<string, number>>({});
  const [ratingRefreshKey, setRatingRefreshKey] = useState(0);
  const [fieldInfoOpen, setFieldInfoOpen] = useState(false);

  // dialogs
  const [logGoalOpen, setLogGoalOpen] = useState(false);
  const [tossOpen, setTossOpen] = useState(false);
  const [teamsOpen, setTeamsOpen] = useState(false);
  const [addManualOpen, setAddManualOpen] = useState(false);
  const [autoTeamsOpen, setAutoTeamsOpen] = useState(false);
  const [statsDialog, setStatsDialog] = useState<{ user_id: string | null; manual_player_id: string | null } | null>(null);
  const [scoreFlash, setScoreFlash] = useState<Record<string, boolean>>({});
  const [activeDragPid, setActiveDragPid] = useState<string | null>(null);
  const [remindKind, setRemindKind] = useState<"confirm" | "pay" | null>(null);
  const [activeTab, setActiveTab] = useState<string>("");
  const [showTeamPlayers, setShowTeamPlayers] = useState(false);
  const [showPlayerList, setShowPlayerList] = useState(false);
  const showPlayersBtnRef = useRef<HTMLButtonElement>(null);
  const [showMoreAdmin, setShowMoreAdmin] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [editFieldOpen, setEditFieldOpen] = useState(false);
  const [pastGame, setPastGame] = useState<{ id: string; played_at: string; score_a: number; score_b: number; game_index: number; started_at?: string | null; duration_ms?: number } | null>(null);
  const [suggestSwapOpen, setSuggestSwapOpen] = useState(false);
  const [adminMsgDraft, setAdminMsgDraft] = useState<string>("");
  const [closePromptShown, setClosePromptShown] = useState(false);
  const [historyTeam, setHistoryTeam] = useState<Team | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [replacePlayingTeam, setReplacePlayingTeam] = useState<Team | null>(null);
  const [bringOnBenchTeam, setBringOnBenchTeam] = useState<Team | null>(null);
  const [assignUnassigned, setAssignUnassigned] = useState<Participant | null>(null);
  const [assignTargetTeam, setAssignTargetTeam] = useState<Team | null>(null);
  // Pre-game vs gameplay view. While status='open' we default to pre-game; once 'live'/'finished'/'closed' we default to gameplay.
  // User (admin/co-admin) can toggle to peek at the other view, including forcing pre-game on a live field.
  const [showGameplay, setShowGameplay] = useState<boolean | null>(null);
  const [showBench, setShowBench] = useState(false);
  const [expandedBenchTeams, setExpandedBenchTeams] = useState<Set<string>>(new Set());

  // dnd-kit sensors — pointer for desktop, touch for mobile (with delay so taps still work).
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const load = async () => {
    if (!id) return;
    const [{ data: f }, { data: t }, { data: p }, { data: g }, { data: pg }] = await Promise.all([
      supabase.from("fields").select("*").eq("id", id).maybeSingle(),
      supabase.from("field_teams").select("*").eq("field_id", id).order("display_order"),
      supabase.from("field_participants").select("*").eq("field_id", id),
      supabase.from("goals").select("*").eq("field_id", id),
      supabase.from("games").select("id, played_at, score_a, score_b, game_index, started_at, duration_ms").eq("field_id", id).order("game_index", { ascending: false }),
    ]);
    const visibleField = (f as Field | null) ?? lastVisibleFieldRef.current;
    if (f) lastVisibleFieldRef.current = f as Field;
    setField(visibleField);
    setTeams((t as Team[]) ?? []);
    setParts((p as Participant[]) ?? []);
    // Show goals for the current (in-progress) game. Older goals are stamped at game end with their own game_index.
    const currentGameIndex = (visibleField?.next_game_index ?? 1);
    setGoals(((g as (GoalEvent & { game_index?: number | null })[] | null) ?? []).filter((x) => {
      const gi = x.game_index ?? currentGameIndex;
      return gi === currentGameIndex;
    }) as GoalEvent[]);
    setPastGames((pg as { id: string; played_at: string; score_a: number; score_b: number; game_index: number; started_at: string | null; duration_ms: number }[]) ?? []);
    const userIds = ((p as Participant[]) ?? []).map((x) => x.user_id).filter(Boolean) as string[];
    const manualIds = ((p as Participant[]) ?? []).map((x) => x.manual_player_id).filter(Boolean) as string[];
    // Ensure the field creator's profile is loaded even if they have no participant row.
    if (visibleField?.created_by && !userIds.includes(visibleField.created_by)) {
      userIds.push(visibleField.created_by);
    }
    if (userIds.length) {
      const { data: profs } = await supabase.from("profiles").select("*").in("id", userIds);
      const map: Record<string, Profile> = {};
      (profs as Profile[] | null)?.forEach((pr) => (map[pr.id] = pr));
      setProfiles(map);
    } else setProfiles({});
    if (manualIds.length) {
      const { data: mps } = await supabase.from("manual_players").select("*").in("id", manualIds);
      const map: Record<string, ManualPlayer> = {};
      (mps as ManualPlayer[] | null)?.forEach((m) => (map[m.id] = m));
      setManuals(map);
    } else setManuals({});

    // Latest verified phone per subject
    const vmap: Record<string, string> = {};
    if (userIds.length || manualIds.length) {
      const filters: string[] = [];
      if (userIds.length) filters.push(`subject_user_id.in.(${userIds.join(",")})`);
      if (manualIds.length) filters.push(`subject_manual_id.in.(${manualIds.join(",")})`);
      const { data: vers } = await supabase
        .from("phone_verifications")
        .select("phone, subject_user_id, subject_manual_id, created_at")
        .or(filters.join(","))
        .order("created_at", { ascending: false });
      (vers as { phone: string; subject_user_id: string | null; subject_manual_id: string | null }[] | null)?.forEach((v) => {
        const key = v.subject_user_id ?? v.subject_manual_id;
        if (key && !vmap[key]) vmap[key] = v.phone; // first = latest because we ordered desc
      });
    }
    setVerifiedPhones(vmap);
  };

  useEffect(() => {
    load();
    if (!id) return;
    const ch = supabase
      .channel(`field-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "fields", filter: `id=eq.${id}` }, (p) => {
        if (p.new) setField(p.new as Field);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "field_teams", filter: `field_id=eq.${id}` }, (p) => {
        const newRow = p.new as Team | undefined;
        const oldRow = p.old as Team | undefined;
        if (newRow && oldRow && newRow.score > oldRow.score) {
          setScoreFlash((s) => ({ ...s, [newRow.team_key]: true }));
          setTimeout(() => setScoreFlash((s) => ({ ...s, [newRow.team_key]: false })), 600);
        }
        load();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "field_participants", filter: `field_id=eq.${id}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "goals", filter: `field_id=eq.${id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id]);

  // Load this admin's trust decisions for participants (persisted across fields)
  useEffect(() => {
    if (!user || !field || field.created_by !== user.id) { setTrustMap({}); return; }
    const userIds = parts.map((p) => p.user_id).filter(Boolean) as string[];
    if (!userIds.length) { setTrustMap({}); return; }
    (async () => {
      const { data } = await supabase
        .from("user_trust")
        .select("target_user_id, trusted")
        .eq("admin_id", user.id)
        .in("target_user_id", userIds);
      const m: Record<string, boolean> = {};
      (data ?? []).forEach((r: { target_user_id: string; trusted: boolean }) => { m[r.target_user_id] = r.trusted; });
      setTrustMap(m);
    })();
  }, [user, field, parts]);

  // Sync admin message draft when the field loads / changes externally
  useEffect(() => {
    if (field) setAdminMsgDraft(field.admin_message ?? "");
  }, [field?.id, field?.admin_message]);

  // Prompt admin to close the field if it's outdated (>12h after game_date) and still open
  useEffect(() => {
    if (!field || closePromptShown) return;
    const isAdminLocal = field.created_by === user?.id;
    const isOutdated = field.status === "open" && new Date(field.game_date).getTime() < Date.now() - 12 * 60 * 60 * 1000;
    if (isAdminLocal && isOutdated) {
      setClosePromptShown(true);
      setTimeout(() => {
        if (confirm(`This field's date has passed. Close it?\n\n"${field.name}"`)) {
          supabase.from("fields").update({ status: "closed" } as never).eq("id", field.id).then(({ error }) => {
            if (!error) toast.success("Field closed");
          });
        }
      }, 600);
    }
  }, [field, user, closePromptShown]);

  const isAdmin = !!field && field.created_by === user?.id;
  const myPart = parts.find((p) => p.user_id === user?.id);
  const isApproved = myPart?.status === "approved" || isAdmin;
  const canEditStats = isAdmin || (myPart?.status === "approved");
  const isCollector = isAdmin || !!myPart?.is_payment_collector;
  const isCoAdmin = isAdmin || !!myPart?.is_co_admin;
  const isTeamManager = isAdmin || isCoAdmin || !!myPart?.is_team_manager;
  const canManage = isAdmin || isCoAdmin;

  const elapsedMs = useMemo(() => {
    if (!field) return 0;
    let ms = field.timer_accumulated_ms;
    if (field.timer_running && field.timer_started_at) {
      ms += now - new Date(field.timer_started_at).getTime();
    }
    return ms;
  }, [field, now]);

  const nameOf = (uid: string | null, mid: string | null) => {
    if (uid) return profiles[uid]?.nickname ?? "Player";
    if (mid) return manuals[mid]?.nickname ?? "Player";
    return "—";
  };

  // Build roster for dialogs / display
  const approved = parts.filter((p) => p.status === "approved");
  const roster = approved.map((p) => ({
    id: p.id,
    user_id: p.user_id,
    manual_player_id: p.manual_player_id,
    nickname: nameOf(p.user_id, p.manual_player_id),
    team_key: p.team_key,
    is_manual: !!p.manual_player_id,
    elo: (p.user_id ? profiles[p.user_id]?.elo : p.manual_player_id ? manuals[p.manual_player_id]?.elo : 1000) ?? 1000,
  }));

  // compute stars per participant (Elo-based, field-relative)
  const starsMap = useMemo(() => {
    const entries: Record<string, { elo: number; games: number }> = {};
    for (const p of approved) {
      if (p.user_id) {
        const pr = profiles[p.user_id];
        if (pr) entries[p.id] = { elo: pr.elo, games: pr.wins + pr.losses + pr.ties };
      } else if (p.manual_player_id) {
        const m = manuals[p.manual_player_id];
        if (m) entries[p.id] = { elo: m.elo, games: m.wins + m.losses + m.ties };
      }
    }
    return computeFieldStarsElo(entries);
  }, [approved, profiles, manuals]);

  const eloOf = (p: Participant): number | null => {
    if (p.user_id) return profiles[p.user_id]?.elo ?? null;
    if (p.manual_player_id) return manuals[p.manual_player_id]?.elo ?? null;
    return null;
  };

  const avgEloForTeam = (teamKey: string): number | null => {
    const players = approved.filter((p) => p.team_key === teamKey);
    const elos = players.map(eloOf).filter((e): e is number => e !== null);
    if (elos.length === 0) return null;
    return Math.round(elos.reduce((s, x) => s + x, 0) / elos.length);
  };

  // Fetch subjective player ratings (avg per subject) for everyone in this field
  const approvedUserIdsKey = approved.map((p) => p.user_id).filter(Boolean).sort().join(",");
  const approvedManualIdsKey = approved.map((p) => p.manual_player_id).filter(Boolean).sort().join(",");
  useEffect(() => {
    const uids = approvedUserIdsKey ? approvedUserIdsKey.split(",") : [];
    const mids = approvedManualIdsKey ? approvedManualIdsKey.split(",") : [];
    if (uids.length === 0 && mids.length === 0) {
      setRatingByUser({}); setRatingByManual({}); return;
    }
    (async () => {
      const userPromise = uids.length
        ? supabase.from("player_ratings" as never).select("subject_user_id, rater_id, rating").in("subject_user_id", uids)
        : Promise.resolve({ data: [] as { subject_user_id: string; rater_id: string; rating: number }[] });
      const manualPromise = mids.length
        ? supabase.from("player_ratings" as never).select("subject_manual_id, rater_id, rating").in("subject_manual_id", mids)
        : Promise.resolve({ data: [] as { subject_manual_id: string; rater_id: string; rating: number }[] });
      const [u, m] = await Promise.all([userPromise, manualPromise]);
      // "Official" rank per subject: if the current viewer has rated this
      // subject, use their own rating; otherwise fall back to the average.
      const viewerId = user?.id ?? null;
      const reduce = <K extends string>(rows: Array<Record<K, string> & { rater_id: string; rating: number }>, key: K) => {
        const grouped: Record<string, { sum: number; n: number; mine: number | null }> = {};
        rows.forEach((r) => {
          const id = r[key]; if (!id) return;
          const cur = grouped[id] ?? { sum: 0, n: 0, mine: null };
          cur.sum += Number(r.rating); cur.n += 1;
          if (viewerId && r.rater_id === viewerId) cur.mine = Number(r.rating);
          grouped[id] = cur;
        });
        const out: Record<string, number> = {};
        for (const [id, v] of Object.entries(grouped)) {
          out[id] = v.mine != null ? v.mine : v.sum / v.n;
        }
        return out;
      };
      setRatingByUser(reduce(((u.data ?? []) as { subject_user_id: string; rater_id: string; rating: number }[]), "subject_user_id"));
      setRatingByManual(reduce(((m.data ?? []) as { subject_manual_id: string; rater_id: string; rating: number }[]), "subject_manual_id"));
    })();
  }, [approvedUserIdsKey, approvedManualIdsKey, ratingRefreshKey, user?.id]);


  const ratingForPart = (p: Participant): number | null => {
    if (p.user_id && typeof ratingByUser[p.user_id] === "number") return ratingByUser[p.user_id];
    if (p.manual_player_id && typeof ratingByManual[p.manual_player_id] === "number") return ratingByManual[p.manual_player_id];
    return null;
  };

  const avgRatingForTeam = (teamKey: string): number | null => {
    const vals = approved.filter((p) => p.team_key === teamKey).map(ratingForPart).filter((v): v is number => typeof v === "number");
    if (vals.length === 0) return null;
    return vals.reduce((s, x) => s + x, 0) / vals.length;
  };

  if (!field) {
    return (
      <div className="min-h-screen grid place-items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!isApproved) {
    const adminProfile = profiles[field.created_by];
    const coAdmins = approved.filter((p) => p.is_co_admin && p.user_id);
    const isRejected = myPart?.status === "rejected";
    const cancelRequest = async () => {
      if (!myPart) return;
      const { error } = await supabase.from("field_participants").delete().eq("id", myPart.id);
      if (error) { toast.error(error.message); return; }
      toast.success("Join request canceled");
      // Don't reload — without a pending row this field may no longer be visible via RLS.
      // Drop our participant row locally so the UI shows the "Send join request" CTA.
      setParts((prev) => prev.filter((p) => p.id !== myPart.id));
    };
    const sendRequest = async () => {
      if (!user) return;
      const prevId = myPart?.id;
      if (myPart) {
        await supabase.from("field_participants").delete().eq("id", myPart.id);
      }
      const { data: inserted, error } = await supabase.from("field_participants").insert({
        field_id: field.id,
        user_id: user.id,
        status: "pending",
      } as never).select().single();
      if (error) { toast.error(error.message); return; }
      toast.success("Join request sent");
      setParts((prev) => [...prev.filter((p) => p.id !== prevId), inserted as Participant]);
    };

    return (
      <div className="min-h-screen bg-background p-6">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Back</Link>
        <div className="mx-auto mt-6 max-w-md space-y-4">
          <div className="rounded-2xl border border-border bg-card p-5">
            <Badge className={cn("mb-2", isRejected ? "bg-destructive text-destructive-foreground" : "bg-warning text-warning-foreground")}>
              {isRejected ? "Request rejected" : myPart ? "Waiting for approval" : "Not registered"}
            </Badge>
            <h1 className="font-display text-2xl leading-tight">{field.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {new Date(field.game_date).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            </p>
            {field.location && <p className="text-sm text-muted-foreground">{field.location}</p>}
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Admin</p>
              <p className="text-sm font-medium">{adminProfile?.nickname ?? "Organizer"}</p>
            </div>
            {coAdmins.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Co-admins</p>
                <p className="text-sm">{coAdmins.map((p) => profiles[p.user_id!]?.nickname ?? "Player").join(", ")}</p>
              </div>
            )}
            <div className="flex items-center gap-2 pt-2 border-t border-border/60">
              <Users className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm"><span className="font-bold">{approved.length}</span> player{approved.length === 1 ? "" : "s"} registered</p>
            </div>
            {field.admin_message && (
              <div className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground whitespace-pre-wrap">
                {field.admin_message}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-5">
            {myPart && !isRejected ? (
              <>
                <p className="text-sm text-muted-foreground mb-3">Your request is pending. The admin will approve you soon.</p>
                <Button variant="outline" className="w-full" onClick={cancelRequest}>
                  <X className="mr-2 h-4 w-4" />Cancel join request
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground mb-3">
                  {isRejected ? "Your previous request was rejected. You can send a new one." : "Send a request to join this field."}
                </p>
                <Button className="w-full" onClick={sendRequest}>
                  <UserPlus className="mr-2 h-4 w-4" />{isRejected || !myPart ? "Send join request" : "Send again"}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ----- timer / score actions (any approved player can control) -----
  const updateField = async (patch: Partial<Field>) => {
    setField({ ...field, ...patch });
    const { error } = await supabase.from("fields").update(patch).eq("id", field.id);
    if (error) { toast.error(error.message); load(); }
  };
  const startGame = async () => {
    if (!canManage) return toast.error("Only admins, co-admins, or collectors can start the game.");
    const startedAt = new Date().toISOString();
    await updateField({ status: "live", started_at: field.started_at ?? startedAt });
    toast.success("Game started! ⚽");
    setShowGameplay(true);
  };
  const logTimerEvent = async (action: "start" | "pause" | "reset", accMs: number) => {
    if (!user || !field) return;
    await supabase.from("timer_events").insert({
      field_id: field.id,
      game_index: field.next_game_index ?? 1,
      user_id: user.id,
      action,
      accumulated_ms: accMs,
    } as never);
  };
  const startPause = () => {
    if (!canEditStats) return;
    if (field.timer_running) {
      const acc = field.timer_accumulated_ms + (Date.now() - new Date(field.timer_started_at!).getTime());
      updateField({ timer_running: false, timer_accumulated_ms: acc, timer_started_at: null });
      logTimerEvent("pause", acc);
    } else {
      updateField({ timer_running: true, timer_started_at: new Date().toISOString() });
      logTimerEvent("start", field.timer_accumulated_ms);
    }
  };
  const resetTimer = () => {
    if (!canEditStats) return;
    if (!confirm("Reset the timer to 0?")) return;
    updateField({ timer_running: false, timer_started_at: null, timer_accumulated_ms: 0 });
    logTimerEvent("reset", 0);
  };
  const bumpScore = async (teamId: string, delta: number) => {
    if (!canEditStats) return;
    const team = teams.find((t) => t.id === teamId);
    if (!team) return;
    const next = Math.max(0, team.score + delta);
    await supabase.from("field_teams").update({ score: next }).eq("id", teamId);
  };
  const setTeam = async (pid: string, team_key: string | null) => {
    if (!canEditStats) return;
    // Allow unassigning anytime (we just send players to the bench).
    // Only block re-assigning to a real team while the timer is running.
    if (team_key && field.timer_running) {
      toast.error("Players can not be moved between teams during the game. Stop the timer first.");
      return;
    }
    const { error } = await supabase
      .from("field_participants")
      .update({ team_key, team: team_key ?? "none" })
      .eq("id", pid);
    if (error) toast.error(error.message);
  };
  const handleDragEnd = (e: DragEndEvent) => {
    setActiveDragPid(null);
    const pid = String(e.active.id);
    const overId = e.over?.id;
    if (overId == null) return;
    const target = String(overId);
    if (!target.startsWith("team:")) return;
    const key = target.slice(5);
    // Always allow drop-to-bench. Only block drops onto a real team while timer is running.
    if (key === "none") {
      setTeam(pid, null);
      return;
    }
    if (field.timer_running) {
      toast.error("Players can not be moved between teams during the game. Stop the timer first.");
      return;
    }
    setTeam(pid, key);
  };
  const toggleFlag = async (p: Participant, key: "confirmed" | "paid") => {
    if (key === "paid") {
      // Only admin or payment collector
      if (!isCollector) return toast.error("Only the admin or payment collector can change paid status.");
      await supabase.from("field_participants").update({ paid: !p.paid }).eq("id", p.id);
      return;
    }
    // confirmed
    const isSelf = p.user_id && p.user_id === user?.id;
    if (isCollector) {
      // Organizers can toggle anyone freely (e.g. mark someone as confirmed)
      await supabase.from("field_participants").update({ confirmed: !p.confirmed }).eq("id", p.id);
      return;
    }
    if (isSelf) {
      // Players self-confirm — irreversible until field name/date changes.
      if (p.confirmed) return toast.error("Once you confirm, only the admin can undo it (or if the date/name changes).");
      await supabase.from("field_participants").update({ confirmed: true }).eq("id", p.id);
      return;
    }
    return toast.error("Only the player can confirm themselves.");
  };
  const toggleCollector = async (p: Participant) => {
    if (!isAdmin) return;
    if (!p.user_id) return toast.error("Manual players can't be collectors.");
    await supabase.from("field_participants").update({ is_payment_collector: !p.is_payment_collector }).eq("id", p.id);
  };
  const setStatus = async (pid: string, status: "approved" | "rejected") => {
    if (!canManage) return;
    const part = parts.find((x) => x.id === pid);
    let trustForThis: boolean | undefined;
    if (status === "approved" && part?.user_id && isAdmin && user) {
      // Look up admin's previous trust decision for this user (defaults to true if absent)
      const { data: trow } = await supabase
        .from("user_trust")
        .select("trusted")
        .eq("admin_id", user.id)
        .eq("target_user_id", part.user_id)
        .maybeSingle();
      trustForThis = trow ? (trow as { trusted: boolean }).trusted : true;
    }
    const patch: Record<string, unknown> =
      status === "approved"
        ? { status, approved_by: user!.id, approved_at: new Date().toISOString(), ...(trustForThis !== undefined ? { can_edit_stats: trustForThis } : {}) }
        : { status };
    await supabase.from("field_participants").update(patch as never).eq("id", pid);
  };

  const toggleCoAdmin = async (p: Participant) => {
    if (!isAdmin) return;
    if (!p.user_id) return toast.error("Manual players can't be co-admins.");
    await supabase
      .from("field_participants")
      .update({ is_co_admin: !p.is_co_admin } as never)
      .eq("id", p.id);
  };

  const toggleTeamManager = async (p: Participant) => {
    if (!isAdmin) return;
    if (!p.user_id) return toast.error("Manual players can't be team managers.");
    await supabase
      .from("field_participants")
      .update({ is_team_manager: !p.is_team_manager } as never)
      .eq("id", p.id);
  };

  // End current game: archive results, then RESET scores/timer/goals so a new game starts
  // with the same teams & players. Field stays open. Only trusted players can call this.
  const finishMatch = async (opts: { closeField?: boolean } = {}) => {
    if (!canEditStats) return toast.error("Only trusted players can end the match");
    const label = opts.closeField ? "End match and close field?" : "End this game and start a new one (same teams)?";
    if (!confirm(label)) return;
    const teamsWithPlayers = teams
      .filter((t) => t.is_playing !== false)
      .map((t) => ({
        ...t,
        players: approved.filter((p) => p.team_key === t.team_key),
      })).filter((t) => t.players.length > 0);
    if (teamsWithPlayers.length < 2) {
      toast.error("Need players in at least 2 teams");
      return;
    }
    const maxScore = Math.max(...teamsWithPlayers.map((t) => t.score));
    const winners = teamsWithPlayers.filter((t) => t.score === maxScore);
    const isTie = winners.length > 1;

    const tA = teamsWithPlayers[0];
    const tB = teamsWithPlayers[1];
    const gameIndex = field.next_game_index ?? 1;
    // Find the first 'start' event for this game to record the actual start time.
    const { data: firstStart } = await supabase
      .from("timer_events")
      .select("created_at")
      .eq("field_id", field.id)
      .eq("game_index", gameIndex)
      .eq("action", "start")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    const { data: game, error: gErr } = await supabase
      .from("games")
      .insert({
        field_id: field.id,
        field_name: `${field.name} · Game ${gameIndex}`,
        score_a: tA.score, score_b: tB.score,
        game_index: gameIndex,
        started_at: (firstStart as { created_at: string } | null)?.created_at ?? null,
        duration_ms: elapsedMs,
      } as never)
      .select()
      .single();
    if (gErr || !game) { toast.error(gErr?.message ?? "Failed"); return; }

    const rows: { game_id: string; user_id: string; team: "a" | "b"; result: "win" | "loss" | "tie" }[] = [];
    const manualUpdates: Promise<unknown>[] = [];

    const teamElo = teamsWithPlayers.map((t) => {
      const elos: number[] = [];
      for (const p of t.players) {
        if (p.user_id && profiles[p.user_id]) elos.push(profiles[p.user_id].elo);
        else if (p.manual_player_id && manuals[p.manual_player_id]) elos.push(manuals[p.manual_player_id].elo);
      }
      const avg = elos.length ? elos.reduce((a, b) => a + b, 0) / elos.length : 1000;
      const result: 0 | 0.5 | 1 = isTie && t.score === maxScore ? 0.5 : t.score === maxScore ? 1 : 0;
      return { team_key: t.team_key, avg, result };
    });
    const eloDeltas = computeEloDeltas(teamElo);

    for (const t of teamsWithPlayers) {
      const result: "win" | "loss" | "tie" =
        isTie && t.score === maxScore ? "tie" : t.score === maxScore ? "win" : "loss";
      const teamLetter: "a" | "b" = t.team_key === tA.team_key ? "a" : "b";
      const delta = eloDeltas[t.team_key] ?? 0;
      for (const p of t.players) {
        if (p.user_id) {
          rows.push({ game_id: game.id, user_id: p.user_id, team: teamLetter, result });
        }
        if (p.manual_player_id) {
          const m = manuals[p.manual_player_id];
          if (m) {
            const col = result === "win" ? "wins" : result === "loss" ? "losses" : "ties";
            manualUpdates.push(
              Promise.resolve(supabase.from("manual_players").update({
                [col]: (m as any)[col] + 1,
                elo: m.elo + delta,
              } as never).eq("id", m.id)),
            );
          }
        }
      }
    }
    if (rows.length) await supabase.from("game_players").insert(rows);
    for (const r of rows) {
      const col = r.result === "win" ? "wins" : r.result === "loss" ? "losses" : "ties";
      const team = teamsWithPlayers.find((t) => (r.team === "a" ? t.team_key === tA.team_key : t.team_key === tB.team_key));
      const delta = team ? (eloDeltas[team.team_key] ?? 0) : 0;
      const { data: prof } = await supabase.from("profiles").select("wins, losses, ties, elo").eq("id", r.user_id).maybeSingle();
      const cur: any = prof ?? { wins: 0, losses: 0, ties: 0, elo: 1000 };
      await supabase.from("profiles").update({
        [col]: cur[col] + 1,
        elo: cur.elo + delta,
      } as never).eq("id", r.user_id);
    }
    await Promise.all(manualUpdates);

    // Reconcile unassigned goals as before
    const realTime = new Date().toISOString();
    const filler: Array<Record<string, unknown>> = [];
    for (const t of teamsWithPlayers) {
      const loggedForTeam = goals.filter((g) => g.team_key === t.team_key).length;
      const missing = Math.max(0, t.score - loggedForTeam);
      for (let i = 0; i < missing; i++) {
        for (const p of t.players) {
          filler.push({
            field_id: field.id,
            team_key: t.team_key,
            user_id: p.user_id,
            manual_player_id: p.manual_player_id,
            event_type: "goal_unassigned",
            match_time_ms: 0,
            real_time: realTime,
          });
        }
        for (const ot of teamsWithPlayers) {
          if (ot.team_key === t.team_key) continue;
          for (const p of ot.players) {
            filler.push({
              field_id: field.id,
              team_key: ot.team_key,
              user_id: p.user_id,
              manual_player_id: p.manual_player_id,
              event_type: "goal_conceded_unknown",
              match_time_ms: 0,
              real_time: realTime,
            });
          }
        }
      }
    }
    // Stamp the just-archived events with this game's index so we can show its details later.
    const stampedFiller = filler.map((f) => ({ ...f, game_index: gameIndex }));
    if (stampedFiller.length) await supabase.from("player_events").insert(stampedFiller as never);
    // Stamp goals with this game_index BEFORE we delete them (so the dialog can find them).
    await supabase.from("goals").update({ game_index: gameIndex } as never).eq("field_id", field.id);

    if (opts.closeField) {
      await supabase.from("fields").update({ status: "finished", timer_running: false } as never).eq("id", field.id);
      toast.success("Match recorded! 🏆");
      navigate("/");
    } else {
      // Reset scores/timer; KEEP goals (now stamped) so past-game dialog can show them.
      await supabase.from("field_teams").update({ score: 0 } as never).eq("field_id", field.id);
      await supabase
        .from("fields")
        .update({
          score_a: 0, score_b: 0,
          timer_running: false,
          timer_started_at: null,
          timer_accumulated_ms: 0,
          next_game_index: gameIndex + 1,
        } as never)
        .eq("id", field.id);
      toast.success(`Game ${gameIndex} saved · Game ${gameIndex + 1} starting`);
      // Offer to swap one bench player for one assigned before next game.
      setSuggestSwapOpen(true);
      load();
    }
  };

  // Reopen a finished field and start a fresh game (admin only).
  const reopenField = async () => {
    if (!isAdmin || !field) return;
    if (!confirm("Reopen this field and start a new game?")) return;
    await supabase.from("fields").update({
      status: "open",
      score_a: 0, score_b: 0,
      timer_running: false,
      timer_started_at: null,
      timer_accumulated_ms: 0,
    } as never).eq("id", field.id);
    await supabase.from("field_teams").update({ score: 0 } as never).eq("field_id", field.id);
    toast.success("Field reopened");
    load();
  };

  const saveAdminMessage = async () => {
    if (!field || !isAdmin) return;
    const { error } = await supabase.from("fields").update({ admin_message: adminMsgDraft.trim() || null } as never).eq("id", field.id);
    if (error) return toast.error(error.message);
    toast.success("Message saved");
  };

  const pendingReqs = parts.filter((p) => p.status === "pending");
  const unassigned = approved
    .filter((p) => !p.team_key || p.team_key === "none")
    .slice()
    .sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime());
  const playingTeams = teams.filter((t) => t.is_playing !== false);
  const benchTeams = teams.filter((t) => t.is_playing === false);

  const togglePlaying = async (team: Team) => {
    if (!canManage) return;
    const next = !(team.is_playing !== false);
    if (!next && playingTeams.length <= 2) return toast.error("Need at least 2 teams playing");
    const { error } = await supabase.from("field_teams").update({ is_playing: next } as never).eq("id", team.id);
    if (error) toast.error(error.message);
  };

  // Tap on a playing team in the scoreboard.
  // - With 3+ playing teams: just bench it.
  // - With exactly 2 playing teams: prompt to swap with a bench team.
  const handleTapPlayingTeam = (team: Team) => {
    if (!canManage) return;
    if (field.timer_running) return toast.error("Stop the timer to change playing teams.");
    if (playingTeams.length > 2) {
      togglePlaying(team);
      return;
    }
    if (benchTeams.length === 0) {
      toast.error("No bench teams to swap with. Add a team first.");
      return;
    }
    setReplacePlayingTeam(team);
  };

  const performReplace = async (benchTeamId: string) => {
    if (!replacePlayingTeam) return;
    const outId = replacePlayingTeam.id;
    setReplacePlayingTeam(null);
    await Promise.all([
      supabase.from("field_teams").update({ is_playing: false } as never).eq("id", outId),
      supabase.from("field_teams").update({ is_playing: true } as never).eq("id", benchTeamId),
    ]);
  };

  // Tap on a bench team chip: ask which playing team to replace.
  const swapBenchWithLowest = (benchTeam: Team) => {
    if (!canManage) return;
    if (field.timer_running) return toast.error("Stop the timer to change playing teams.");
    if (playingTeams.length < 2) {
      // Just bring it on the pitch if we don't have enough playing teams.
      togglePlaying(benchTeam);
      return;
    }
    setBringOnBenchTeam(benchTeam);
  };

  const performBringOn = async (playingTeamId: string) => {
    const benchTeam = bringOnBenchTeam;
    if (!benchTeam) return;
    setBringOnBenchTeam(null);
    const out = playingTeams.find((t) => t.id === playingTeamId);
    await Promise.all([
      supabase.from("field_teams").update({ is_playing: false } as never).eq("id", playingTeamId),
      supabase.from("field_teams").update({ is_playing: true } as never).eq("id", benchTeam.id),
    ]);
    if (out) toast.success(`${benchTeam.name} replaces ${out.name}`);
  };

  // Coin: pick any 2 teams at random to be playing (others bench).
  const randomizePlayingTeams = async () => {
    if (!canManage) return;
    if (field.timer_running) return toast.error("Stop the timer first.");
    if (teams.length < 2) return;
    const shuffled = [...teams].sort(() => Math.random() - 0.5);
    const pick = new Set(shuffled.slice(0, 2).map((t) => t.id));
    await Promise.all(teams.map((t) =>
      supabase.from("field_teams").update({ is_playing: pick.has(t.id) } as never).eq("id", t.id)
    ));
    const names = teams.filter((t) => pick.has(t.id)).map((t) => t.name).join(" vs ");
    toast.success(`🎲 ${names}`);
  };


  const phoneOf = (uid: string | null, mid: string | null): string | null => {
    if (uid) return verifiedPhones[uid] ?? profiles[uid]?.phone ?? null;
    if (mid) return verifiedPhones[mid] ?? manuals[mid]?.phone ?? null;
    return null;
  };

  // Pre-game view is the default while status='open'. Once 'live' (or finished/closed), gameplay view is default.
  // If user hasn't toggled yet, default based on status. Otherwise honour the toggle (allows forcing pre-game on live fields).
  const defaultGameplay = field.status !== "open";
  const effectiveShowGameplay = showGameplay ?? defaultGameplay;
  const showPreGame = !effectiveShowGameplay;

  const adminPanelContent = (
    <>
      <Button
        variant="outline"
        className="w-full bg-card h-auto py-2"
        onClick={() => setShowPlayerList((v) => !v)}
      >
        <Users className="mr-2 h-4 w-4 shrink-0" />
        <span className="truncate">{showPlayerList ? "Hide" : "Show"} player list: approved, paid, and roles</span>
      </Button>
      {showPlayerList && (
        <div className="space-y-3">
          {isCollector && (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="bg-card" onClick={() => setRemindKind("confirm")}>
                <Bell className="mr-1 h-4 w-4" />Remind to confirm
              </Button>
              <Button variant="outline" className="bg-card" onClick={() => setRemindKind("pay")}>
                <Bell className="mr-1 h-4 w-4" />Remind to pay
              </Button>
            </div>
          )}
          <div className="rounded-2xl bg-card p-3 shadow-card">
            {approved.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No players approved yet</p>
            ) : (
              <ul className="divide-y divide-border">
                {approved.map((p) => {
                  const team = teams.find((t) => t.team_key === p.team_key);
                  const isSelf = p.user_id && p.user_id === user?.id;
                  const canConfirm = isCollector || (isSelf && !p.confirmed);
                  const remindedConfirm = !!p.reminded_confirm_at && !p.confirmed;
                  const remindedPay = !!p.reminded_pay_at && !p.paid;
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                      <button className="flex items-center gap-2 min-w-0 text-left" onClick={() => setStatsDialog({ user_id: p.user_id, manual_player_id: p.manual_player_id })}>
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: team?.color ?? "hsl(var(--muted-foreground))" }} />
                        <span className="truncate text-sm font-medium underline-offset-2 hover:underline">{nameOf(p.user_id, p.manual_player_id)}</span>
                        <SubjectiveStarsRating
                          subjectUserId={p.user_id}
                          subjectManualId={p.manual_player_id}
                          value={ratingForPart(p)}
                          onChanged={() => setRatingRefreshKey((k) => k + 1)}
                        />
                        <span className="font-mono text-[10px] text-muted-foreground" title="ELO">{eloOf(p) ?? "—"}</span>
                        {p.manual_player_id && <Badge variant="outline" className="text-[9px]">MANUAL</Badge>}
                        {p.user_id === field.created_by && <Badge variant="secondary" className="text-[9px]">ADMIN</Badge>}
                        {p.is_payment_collector && p.user_id !== field.created_by && <Badge variant="secondary" className="text-[9px]">💰 COLLECTOR</Badge>}
                        {p.is_co_admin && p.user_id !== field.created_by && <Badge variant="secondary" className="text-[9px]">🛡️ CO-ADMIN</Badge>}
                        {p.is_team_manager && !p.is_co_admin && p.user_id !== field.created_by && <Badge variant="secondary" className="text-[9px]">🎯 TEAM MGR</Badge>}
                        {p.approved_by && p.approved_by !== field.created_by && profiles[p.approved_by] && (
                          <span className="text-[9px] text-muted-foreground">· by {profiles[p.approved_by].nickname}</span>
                        )}
                        {(remindedConfirm || remindedPay) && <span className="text-[10px]" title="Reminded">🔔</span>}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <FlagButton active={p.confirmed} label="Confirmed" emoji="✅" onClick={() => toggleFlag(p, "confirmed")} disabled={!canConfirm} activeClass="bg-success text-success-foreground" />
                        <FlagButton active={p.paid} label="Paid" emoji="💰" onClick={() => toggleFlag(p, "paid")} disabled={!isCollector} activeClass="bg-warning text-warning-foreground" />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {isAdmin && (
        <Button
          variant="outline"
          className="w-full bg-card h-auto py-2"
          onClick={() => setRolesOpen(true)}
        >
          <Crown className="mr-2 h-4 w-4 shrink-0" />
          <span className="truncate">Manage roles</span>
        </Button>
      )}
      {canManage && (
        <Button
          variant="outline"
          className="w-full bg-card"
          onClick={() => setShowMoreAdmin((v) => !v)}
        >
          <Settings className="mr-2 h-4 w-4" />
          {showMoreAdmin ? "Hide" : "Show"} more admin configurations
        </Button>
      )}
      {canManage && showMoreAdmin && (
        <>
          <div className="rounded-2xl bg-card p-3 shadow-card">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Join requests ({pendingReqs.length})</p>
            {pendingReqs.length === 0 ? (
              <p className="py-3 text-center text-sm text-muted-foreground">No pending requests</p>
            ) : (
              <ul className="space-y-2">
                {pendingReqs.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{nameOf(p.user_id, p.manual_player_id)}</span>
                    <div className="flex gap-1">
                      <Button size="sm" className="h-8 bg-success text-success-foreground hover:bg-success/90" onClick={() => setStatus(p.id, "approved")}><Check className="h-3.5 w-3.5" /></Button>
                      <Button size="sm" variant="destructive" className="h-8" onClick={() => setStatus(p.id, "rejected")}><X className="h-3.5 w-3.5" /></Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {isAdmin && (
            <div className="rounded-2xl bg-card p-3 shadow-card">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Field message</p>
              <p className="mb-2 text-[11px] text-muted-foreground">Free text shown to all players (WhatsApp link, payment info…).</p>
              <Textarea rows={2} value={adminMsgDraft} onChange={(e) => setAdminMsgDraft(e.target.value)} placeholder="Bring 30₪ cash · https://chat.whatsapp.com/…" />
              <Button size="sm" className="mt-2 w-full" onClick={saveAdminMessage}>Save message</Button>
            </div>
          )}
          <div className="rounded-2xl bg-card p-3 shadow-card">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Payment collectors</p>
            <p className="mb-2 text-[11px] text-muted-foreground">Collectors can mark paid, edit field name/date, and send reminders.</p>
            <ul className="space-y-1.5">
              {approved.filter((p) => p.user_id && p.user_id !== field.created_by).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <span className="text-sm">{nameOf(p.user_id, p.manual_player_id)}</span>
                  <Button size="sm" variant={p.is_payment_collector ? "default" : "outline"} className="h-7 px-2 text-xs" onClick={() => toggleCollector(p)}>
                    <ShieldCheck className="mr-1 h-3 w-3" />
                    {p.is_payment_collector ? "Collector ✓" : "Make collector"}
                  </Button>
                </li>
              ))}
              {approved.filter((p) => p.user_id && p.user_id !== field.created_by).length === 0 && (
                <li className="text-xs text-muted-foreground">No other approved players yet.</li>
              )}
            </ul>
          </div>
          {isAdmin && (
            <div className="rounded-2xl bg-card p-3 shadow-card">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Co-admins</p>
              <p className="mb-2 text-[11px] text-muted-foreground">Co-admins can approve join requests and edit the field.</p>
              <ul className="space-y-1.5">
                {approved.filter((p) => p.user_id && p.user_id !== field.created_by).map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <span className="text-sm">{nameOf(p.user_id, p.manual_player_id)}</span>
                    <Button size="sm" variant={p.is_co_admin ? "default" : "outline"} className="h-7 px-2 text-xs" onClick={() => toggleCoAdmin(p)}>
                      {p.is_co_admin ? "Co-admin ✓" : "Make co-admin"}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {isAdmin && (
            <div className="rounded-2xl bg-card p-3 shadow-card">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Team managers</p>
              <p className="mb-2 text-[11px] text-muted-foreground">Team managers can edit teams and approve auto-team suggestions.</p>
              <ul className="space-y-1.5">
                {approved.filter((p) => p.user_id && p.user_id !== field.created_by).map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <span className="text-sm">{nameOf(p.user_id, p.manual_player_id)}</span>
                    <Button size="sm" variant={p.is_team_manager ? "default" : "outline"} className="h-7 px-2 text-xs" onClick={() => toggleTeamManager(p)}>
                      <Megaphone className="mr-1 h-3 w-3" />
                      {p.is_team_manager ? "Team mgr ✓" : "Make team mgr"}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="rounded-2xl bg-card p-3 shadow-card">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Field controls</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => setEditFieldOpen(true)} disabled={field.status === "finished"}>
                <Pencil className="mr-1 h-4 w-4" />Edit name/date
              </Button>
              <Button variant="outline" onClick={() => updateField({ status: field.status === "open" ? "closed" : "open" })} disabled={field.status === "finished"}>
                {field.status === "open" ? "Close" : "Open"} field
              </Button>
              <Button className="col-span-2 bg-gradient-goal text-accent-foreground shadow-goal ring-2 ring-warning/80 ring-offset-2 ring-offset-background hover:ring-warning" onClick={() => finishMatch({ closeField: true })} disabled={field.status === "finished"}>
                <Trophy className="mr-1 h-4 w-4" />End match & close field
              </Button>
            </div>
          </div>
          {isAdmin && (
            <div className="rounded-2xl bg-card p-3 shadow-card">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Trusted players</p>
              <p className="mb-2 text-[11px] text-muted-foreground">Trusted players can add players, move them between teams, log goals and end the match. Players are trusted by default — tap to revoke. Your decision carries to your future fields with the same player.</p>
              <ul className="space-y-1.5">
                {approved.filter((p) => p.user_id && p.user_id !== field.created_by).map((p) => {
                  const next = !p.can_edit_stats;
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-2">
                      <span className="text-sm">{nameOf(p.user_id, p.manual_player_id)}</span>
                      <button
                        type="button"
                        className={cn(
                          "trust-toggle text-xs font-semibold underline-offset-2 hover:underline focus:outline-none",
                          p.can_edit_stats ? "text-success" : "text-destructive",
                        )}
                        onClick={async () => {
                          await supabase.from("field_participants").update({ can_edit_stats: next } as never).eq("id", p.id);
                          if (p.user_id) {
                            await supabase.from("user_trust").upsert({
                              admin_id: user!.id,
                              target_user_id: p.user_id,
                              trusted: next,
                              updated_at: new Date().toISOString(),
                            } as never, { onConflict: "admin_id,target_user_id" });
                          }
                        }}
                      >
                        {p.can_edit_stats ? "trusted for changes" : "untrusted for changes"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
    </>
  );

  return (
    <div className="min-h-screen bg-background pb-8">
      <div className="relative z-10">
        {/* Header */}
        <header className="sticky top-0 z-20 border-b border-foreground/10 backdrop-blur-md bg-slate-300">
          <div className="mx-auto flex h-12 max-w-2xl items-center justify-between px-3">
            <AppNavMenu currentFieldId={field.id} triggerClassName="text-primary-foreground hover:bg-foreground/20 hover:text-primary-foreground" />
            <div className="text-center">
              <button
                type="button"
                onClick={() => setFieldInfoOpen(true)}
                className="font-display text-lg leading-none text-primary-foreground hover:opacity-90 active:scale-95 transition-transform"
                title="Tap for field info"
              >{field.name}</button>
              {isAdmin && <Badge variant="secondary" className="mt-0.5 text-[9px]">ADMIN</Badge>}
            </div>
            <div className="flex items-center gap-1">
              <ShareInviteButton
                inviteToken={field.invite_token ?? null}
                whatsappGroupUrl={field.whatsapp_group_url ?? null}
                fieldName={field.name}
                iconClassName="h-5 w-5"
                className="text-primary-foreground hover:bg-foreground/20 h-9 w-9"
              />
              <Button variant="ghost" size="icon" onClick={() => setTossOpen(true)} className="text-primary-foreground hover:bg-foreground/20 hover:text-primary-foreground" aria-label="Coin toss">
                <Coins className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
          {showPreGame ? (
            <>
              <PreGameScreen
                field={field}
                parts={parts}
                nameOf={nameOf}
                phoneOf={phoneOf}
                eloOf={eloOf}
                canManage={canManage}
                isAdmin={isAdmin}
                isCollector={isCollector}
                currentUserId={user?.id ?? null}
                onApprove={(pid) => setStatus(pid, "approved")}
                onReject={(pid) => setStatus(pid, "rejected")}
                onEditField={() => setEditFieldOpen(true)}
                onStartGame={startGame}
                onOpenAdmin={() => { setShowGameplay(true); setActiveTab("admin"); }}
                adminContent={adminPanelContent}
                onAddManual={canEditStats ? () => setAddManualOpen(true) : undefined}
                onReload={load}
                onOpenRoles={() => setRolesOpen(true)}
              />
            </>
          ) : (
            <>
              {(field.status === "open" || field.status === "live") && canManage && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full bg-card"
                  onClick={() => setShowGameplay(false)}
                >
                  ← Back to pre-game screen
                </Button>
              )}
              {field.status === "closed" && canManage && (
                <Button
                  size="sm"
                  className="w-full bg-gradient-goal text-accent-foreground shadow-goal animate-pulse"
                  onClick={async () => {
                    const startedAt = new Date().toISOString();
                    await updateField({ status: "live", started_at: field.started_at ?? startedAt });
                    toast.success("Field reopened! ⚽");
                    setShowGameplay(true);
                  }}
                >
                  <Play className="mr-1 h-4 w-4" />Reopen field & start
                </Button>
              )}
          {/* Scoreboard */}
          <div className="rounded-3xl p-4 backdrop-blur-md ring-1 ring-primary-foreground/20 bg-slate-200">
            {canManage && (
              <div className="mb-2 flex items-center justify-end gap-1">
                <Button size="icon" variant="ghost" className="h-7 w-7 text-primary-foreground hover:bg-foreground/20 hover:text-primary-foreground" onClick={() => setTeamsOpen(true)} aria-label="Manage teams" title="Manage teams">
                  <Pencil className="h-4 w-4" />
                </Button>
                {teams.length > 2 && (
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-primary-foreground hover:bg-foreground/20 hover:text-primary-foreground" onClick={randomizePlayingTeams} aria-label="Randomize playing teams" title="Pick 2 random teams to play">
                    <Coins className="h-4 w-4" />
                  </Button>
                )}
              </div>
            )}
            {!approved.some((p) => p.team_key && p.team_key !== "none") ? (
              <div className="flex justify-center">
                <Button
                  size="lg"
                  onClick={() => setAutoTeamsOpen(true)}
                  className="w-full whitespace-normal rounded-2xl bg-gradient-goal py-8 text-lg text-accent-foreground shadow-goal animate-pulse"
                >
                  <Sparkles className="mr-2 h-6 w-6 shrink-0" />Auto-arrange teams
                </Button>
              </div>
            ) : (
            <div className={cn(
              "grid items-center gap-2",
              playingTeams.length <= 2 ? "grid-cols-3" : "grid-cols-2"
            )}>
              {playingTeams.length <= 2 ? (
                <>
                  {playingTeams[0] && (
                    <TeamScore team={playingTeams[0]} flash={!!scoreFlash[playingTeams[0].team_key]} count={approved.filter((p) => p.team_key === playingTeams[0].team_key).length} avgElo={avgEloForTeam(playingTeams[0].team_key)} avgStars={avgRatingForTeam(playingTeams[0].team_key)} canEdit={canEditStats && field.status !== "finished"} onPlus={() => bumpScore(playingTeams[0].id, 1)} onMinus={() => bumpScore(playingTeams[0].id, -1)} onTap={canManage ? () => handleTapPlayingTeam(playingTeams[0]) : undefined} />
                  )}
                  <div className="text-center">
                    <Timer ms={elapsedMs} />
                    {canEditStats && field.status !== "finished" && (
                      elapsedMs === 0 && !field.timer_running ? (
                        <Button size="sm" onClick={startPause} className="mt-2 w-full whitespace-normal rounded-full bg-gradient-goal px-2 text-accent-foreground shadow-goal animate-pulse">
                          <Play className="mr-1 h-4 w-4 shrink-0" />Start
                        </Button>
                      ) : (
                        <div className="mt-2 flex items-center justify-center gap-1.5">
                          <Button size="icon" variant="secondary" className="h-9 w-9 rounded-full" onClick={startPause}>
                            {field.timer_running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                          </Button>
                          <Button size="icon" variant="secondary" className="h-9 w-9 rounded-full" onClick={resetTimer}>
                            <RotateCcw className="h-4 w-4" />
                          </Button>
                        </div>
                      )
                    )}
                    {!canEditStats && field.timer_running && (
                      <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-primary-foreground/80">● Live</p>
                    )}
                  </div>
                  {playingTeams[1] && (
                    <TeamScore team={playingTeams[1]} flash={!!scoreFlash[playingTeams[1].team_key]} count={approved.filter((p) => p.team_key === playingTeams[1].team_key).length} avgElo={avgEloForTeam(playingTeams[1].team_key)} avgStars={avgRatingForTeam(playingTeams[1].team_key)} canEdit={canEditStats && field.status !== "finished"} onPlus={() => bumpScore(playingTeams[1].id, 1)} onMinus={() => bumpScore(playingTeams[1].id, -1)} align="right" onTap={canManage ? () => handleTapPlayingTeam(playingTeams[1]) : undefined} />
                  )}
                </>
              ) : (
                // 3 or 4 playing teams: stacked grid + timer above
                <>
                  <div className="col-span-2 mb-2 text-center">
                    <Timer ms={elapsedMs} />
                    {canEditStats && field.status !== "finished" && (
                      elapsedMs === 0 && !field.timer_running ? (
                        <Button size="lg" onClick={startPause} className="mt-2 w-full whitespace-normal rounded-full bg-gradient-goal text-accent-foreground shadow-goal animate-pulse">
                          <Play className="mr-1.5 h-5 w-5 shrink-0" />Start game
                        </Button>
                      ) : (
                        <div className="mt-2 flex items-center justify-center gap-1.5">
                          <Button size="icon" variant="secondary" className="h-8 w-8 rounded-full" onClick={startPause}>
                            {field.timer_running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                          </Button>
                          <Button size="icon" variant="secondary" className="h-8 w-8 rounded-full" onClick={resetTimer}>
                            <RotateCcw className="h-4 w-4" />
                          </Button>
                        </div>
                      )
                    )}
                  </div>
                  {playingTeams.map((t) => (
                    <TeamScore key={t.id} team={t} flash={!!scoreFlash[t.team_key]} count={approved.filter((p) => p.team_key === t.team_key).length} avgElo={avgEloForTeam(t.team_key)} avgStars={avgRatingForTeam(t.team_key)} canEdit={canEditStats && field.status !== "finished"} onPlus={() => bumpScore(t.id, 1)} onMinus={() => bumpScore(t.id, -1)} compact onTap={canManage ? () => handleTapPlayingTeam(t) : undefined} />
                  ))}
                </>
              )}
            </div>
            )}


            {canEditStats && field.status !== "finished" && approved.some((p) => p.team_key && p.team_key !== "none") && (
              <div className="mt-3 space-y-2">
                <div className="flex justify-center">
                  <Button
                    size="lg"
                    className="rounded-full bg-gradient-goal px-8 text-accent-foreground shadow-goal"
                    onClick={() => setLogGoalOpen(true)}
                  >
                    <GoalIcon className="mr-2 h-5 w-5" />GOAL!!
                  </Button>
                </div>
                <div className="flex justify-center">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-xs text-primary-foreground/80 hover:bg-foreground/10 hover:text-primary-foreground"
                    onClick={() => finishMatch({ closeField: false })}
                  >
                    <Trophy className="mr-1 h-3 w-3" />End match
                  </Button>
                </div>
              </div>
            )}
            {field.status === "finished" && isAdmin && (
              <div className="mt-3">
                <Button size="sm" className="w-full bg-gradient-goal text-accent-foreground shadow-goal" onClick={reopenField}>
                  <Play className="mr-1 h-3.5 w-3.5" />Reopen field & start new game
                </Button>
              </div>
            )}
          </div>

          {/* Bench (teams + unassigned players) — collapsible, beneath the scoreboard, above tabs. Always visible to all viewers. */}
          {(
            <div className="rounded-2xl bg-card p-2 shadow-card">
              <button
                type="button"
                onClick={() => setShowBench((v) => !v)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground hover:bg-muted/50"
                aria-expanded={showBench}
              >
                <span className="inline-flex items-center gap-1.5 text-destructive-foreground">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                    {/* Brown park bench */}
                    <rect x="2" y="10" width="20" height="2.5" rx="0.5" fill="#8B5A2B" stroke="#5C3A1E" strokeWidth="0.5" />
                    <rect x="2" y="13.5" width="20" height="2" rx="0.5" fill="#8B5A2B" stroke="#5C3A1E" strokeWidth="0.5" />
                    <rect x="3.5" y="15" width="1.5" height="6" fill="#5C3A1E" />
                    <rect x="19" y="15" width="1.5" height="6" fill="#5C3A1E" />
                    <rect x="3.5" y="4" width="1" height="7" fill="#5C3A1E" />
                    <rect x="19.5" y="4" width="1" height="7" fill="#5C3A1E" />
                  </svg>
                  Bench
                  <span className="text-[10px] font-mono opacity-70">
                    {benchTeams.length} team{benchTeams.length === 1 ? "" : "s"} · {unassigned.length} player{unassigned.length === 1 ? "" : "s"}
                  </span>
                </span>
                <span className="text-[10px]">{showBench ? "▲" : "▼"}</span>
              </button>
              {showBench && (
                <div className="space-y-2 px-1 py-2">
                  {benchTeams.length > 0 && (
                    <div>
                      <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">Bench teams · tap chevron to expand · tap name to swap</p>
                      <div className="flex flex-col gap-1.5">
                        {benchTeams.map((t) => {
                          const teamPlayers = approved.filter((p) => p.team_key === t.team_key);
                          const isExpanded = expandedBenchTeams.has(t.id);
                          return (
                            <div key={t.id} className="rounded-lg border border-border/40 bg-muted/30">
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => swapBenchWithLowest(t)}
                                  disabled={!canManage}
                                  className="flex-1 rounded-l-lg px-2 py-1 text-left text-[11px] font-bold uppercase tracking-wider text-white disabled:opacity-70"
                                  style={{ background: t.color }}
                                  title={canManage ? "Tap to swap with the lowest-score playing team" : ""}
                                >
                                  {t.name} · {teamPlayers.length}p
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedBenchTeams((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(t.id)) next.delete(t.id);
                                      else next.add(t.id);
                                      return next;
                                    })
                                  }
                                  className="px-2 py-1 text-[10px] text-muted-foreground hover:text-foreground"
                                  aria-expanded={isExpanded}
                                >
                                  {isExpanded ? "▲" : "▼"}
                                </button>
                              </div>
                              {isExpanded && (
                                <div className="flex flex-wrap gap-1 px-2 py-1.5">
                                  {teamPlayers.length === 0 ? (
                                    <span className="text-[10px] text-muted-foreground">No players</span>
                                  ) : (
                                    teamPlayers.map((p) => {
                                      const elo = eloOf(p);
                                      return (
                                        <button
                                          key={p.id}
                                          type="button"
                                          onClick={() => setStatsDialog({ user_id: p.user_id, manual_player_id: p.manual_player_id })}
                                          className="inline-flex items-center gap-1 rounded-full bg-background px-2 py-0.5 text-[11px] font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
                                          title="View player profile"
                                        >
                                          <span className="underline-offset-2 hover:underline">{nameOf(p.user_id, p.manual_player_id)}</span>
                                          <span className="font-mono text-[10px] text-muted-foreground">
                                            {elo ?? "—"}
                                          </span>
                                        </button>
                                      );
                                    })
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {unassigned.length > 0 && (
                    <div>
                      <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">Unassigned players</p>
                      <div className="flex flex-wrap gap-1.5">
                        {unassigned.map((p) => {
                          const elo = eloOf(p);
                          return (
                            <div
                              key={p.id}
                              className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors"
                            >
                              <button
                                type="button"
                                onClick={() => setStatsDialog({ user_id: p.user_id, manual_player_id: p.manual_player_id })}
                                className="inline-flex items-center gap-1 hover:text-accent-foreground"
                                title="View player profile"
                              >
                                <span className="underline-offset-2 hover:underline">{nameOf(p.user_id, p.manual_player_id)}</span>
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  {elo ?? "—"}
                                </span>
                              </button>
                              {canManage && playingTeams.length > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setAssignUnassigned(p); setAssignTargetTeam(null); }}
                                  className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
                                  title="Add to a playing team"
                                  aria-label="Add to a playing team"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            {(() => {
              const showHistory = goals.length > 0 || pastGames.length > 0;
              const tabsCfg = [
                { v: "teams", icon: <Users className="mr-1 h-3 w-3" />, label: "Teams", disabled: false, show: true },
                { v: "admin", icon: <Settings className="mr-1 h-3 w-3" />, label: "Admin", disabled: false, show: true },
                { v: "add", icon: <UserPlus className="mr-1 h-3 w-3" />, label: "Add", disabled: !canEditStats, show: true },
                { v: "history", icon: <History className="mr-1 h-3 w-3" />, label: "History", disabled: false, show: showHistory },
              ].filter((t) => t.show);
              const cols = tabsCfg.length;
              const colClass = cols === 4 ? "grid-cols-4" : cols === 3 ? "grid-cols-3" : "grid-cols-2";
              return (
                <TabsList className={`h-10 items-center justify-center rounded-md p-1 text-muted-foreground grid w-full ${colClass} backdrop-blur bg-[sidebar-accent-foreground] bg-slate-100`}>
                  {tabsCfg.map((t) => (
                    <TabsTrigger
                      key={t.v}
                      value={t.v}
                      disabled={t.disabled}
                      onPointerDown={(e) => {
                        if (t.v === "add") {
                          e.preventDefault();
                          setAddManualOpen(true);
                          return;
                        }
                        if (activeTab === t.v) {
                          e.preventDefault();
                          setActiveTab("");
                          return;
                        }
                        if (t.v === "teams") {
                          setShowTeamPlayers(true);
                          setTimeout(() => showPlayersBtnRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
                        }
                      }}
                      className="data-[state=active]:bg-card text-primary-foreground data-[state=active]:text-foreground px-1 text-xs"
                    >{t.icon}<span className="truncate">{t.label}</span></TabsTrigger>
                  ))}
                </TabsList>
              );
            })()}


            <TabsContent value="teams" className="mt-3 space-y-3">
              {canEditStats && (
                <div className="grid grid-cols-3 gap-2">
                  <Button variant="outline" onClick={() => setTeamsOpen(true)} className="bg-card">
                    <Settings className="mr-1 h-4 w-4" />Teams
                  </Button>
                  <Button variant="outline" onClick={() => setAutoTeamsOpen(true)} className="bg-card">
                    <Wand2 className="mr-1 h-4 w-4" />Auto
                  </Button>
                  <Button variant="outline" onClick={() => setAddManualOpen(true)} className="bg-card">
                    <UserPlus className="mr-1 h-4 w-4" />Add
                  </Button>
                </div>
              )}
              {field.timer_running && canEditStats && (
                <div className="rounded-xl border border-warning/40 bg-warning/10 p-2.5 text-xs text-foreground">
                  ⏱️ Timer is running — you can still send players to the bench, but team swaps are locked.
                </div>
              )}
              <Button
                ref={showPlayersBtnRef}
                variant="outline"
                className={cn("w-full", showTeamPlayers ? "bg-success text-success-foreground border-success/60" : "bg-card")}
                onClick={() => setShowTeamPlayers((v) => !v)}
              >
                <UsersRound className="mr-2 h-4 w-4" />
                {showTeamPlayers ? "Hide players in teams" : "Show players in teams"}
              </Button>
              {(showTeamPlayers || !!activeDragPid) && (
                <DndContext
                  sensors={sensors}
                  onDragStart={(e) => setActiveDragPid(String(e.active.id))}
                  onDragCancel={() => setActiveDragPid(null)}
                  onDragEnd={handleDragEnd}
                >
                  {teams.map((t) => (
                    <TeamPanel
                      key={t.id}
                      team={t}
                      players={approved.filter((p) => p.team_key === t.team_key)}
                      nameOf={nameOf}
                      ratingOf={ratingForPart}
                      eloOf={eloOf}
                      canEdit={canEditStats}
                      canManage={canManage}
                      timerRunning={field.timer_running}
                      onUnassign={(pid) => setTeam(pid, "none")}
                      onPlayerClick={(uid, mid) => setStatsDialog({ user_id: uid, manual_player_id: mid })}
                      onTogglePlaying={() => togglePlaying(t)}
                      activeDragPid={activeDragPid}
                      onRatingChanged={() => setRatingRefreshKey((k) => k + 1)}
                    />
                  ))}
                  {/* bench-section: drop zone for unassigning players to the bench */}
                  <UnassignedDropZone
                    isActive={!!activeDragPid}
                  >
                    {/* bench avg stats */}
                    {(() => {
                      let eSum = 0, eCount = 0;
                      for (const p of unassigned) {
                        const e = eloOf(p);
                        if (typeof e === "number") { eSum += e; eCount++; }
                      }
                      const benchAvgElo = eCount > 0 ? Math.round(eSum / eCount) : null;
                      return (
                        <div className="mb-2 flex items-center justify-between">
                          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            <BenchIcon className="h-4 w-4" />
                            Bench
                          </p>
                          <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground" title="Average ELO">
                            <span className="font-bold">ELO</span>
                            <span className="font-mono tabular-nums text-foreground">{benchAvgElo ?? "—"}</span>
                          </span>
                        </div>
                      );
                    })()}
                    {unassigned.length === 0 ? (
                      <p className="py-2 text-center text-xs text-muted-foreground">Drag players here to send to the bench</p>
                    ) : (
                      <div className="space-y-1.5">
                        {unassigned.map((p) => (
                          <DraggableRow
                            key={p.id}
                            pid={p.id}
                            enabled={canEditStats}
                          >
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                              <button
                                className="min-w-0 max-w-full whitespace-normal break-words text-left text-sm font-medium underline-offset-2 hover:underline hover:opacity-80"
                                onClick={() => setStatsDialog({ user_id: p.user_id, manual_player_id: p.manual_player_id })}
                              >
                                {nameOf(p.user_id, p.manual_player_id)}
                              </button>
                              <SubjectiveStarsRating
                                subjectUserId={p.user_id}
                                subjectManualId={p.manual_player_id}
                                value={ratingForPart(p)}
                                onChanged={() => setRatingRefreshKey((k) => k + 1)}
                              />
                              <span className="font-mono text-[10px] text-muted-foreground" title="ELO">
                                {eloOf(p) ?? "—"}
                              </span>
                              {p.manual_player_id && <span className="text-[9px] text-muted-foreground">(manual)</span>}
                            </div>
                            {canEditStats && (
                              <div className="flex flex-wrap gap-1">
                                {teams.map((t) => (
                                  <Button key={t.id} size="sm" variant="outline" className="h-7 px-2 border-2 text-white" style={{ background: t.color, borderColor: t.color }} onClick={() => setTeam(p.id, t.team_key)}>
                                    {t.team_key.toUpperCase()}
                                  </Button>
                                ))}
                              </div>
                            )}
                          </DraggableRow>
                        ))}
                      </div>
                    )}
                  </UnassignedDropZone>
                  <DragOverlay>
                    {activeDragPid ? (
                      <div className="rounded-lg bg-card px-3 py-2 text-sm font-medium shadow-glow ring-2 ring-primary">
                        {(() => {
                          const p = parts.find((x) => x.id === activeDragPid);
                          return p ? nameOf(p.user_id, p.manual_player_id) : "Player";
                        })()}
                      </div>
                    ) : null}
                  </DragOverlay>
                </DndContext>
              )}
            </TabsContent>


            <TabsContent value="admin" className="mt-3 space-y-3">
              {canManage && (
                <Button
                  variant="default"
                  className="w-full"
                  onClick={() => { setShowGameplay(false); setActiveTab(""); toast.success("Switched to pre-game view"); }}
                >
                  ← Change to pre-game view
                </Button>
              )}
              {adminPanelContent}
            </TabsContent>
            <TabsContent value="history" className="mt-3 space-y-3">
              {goals.length > 0 && (
                <Collapsible defaultOpen className="rounded-2xl bg-card shadow-card">
                  <CollapsibleTrigger className="group flex w-full items-center justify-between gap-2 p-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1">
                      <ListOrdered className="h-3 w-3" />Goals this game ({goals.length})
                    </p>
                    <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="px-3 pb-3">
                    <GoalLog goals={goals} teams={teams} nameOf={nameOf} canEdit={canEditStats && field.status !== "finished"} isAdmin={isAdmin} fieldId={field.id} onDeleted={load} />
                  </CollapsibleContent>
                </Collapsible>
              )}
              {pastGames.length > 0 && (
                <Collapsible className="rounded-2xl bg-card shadow-card">
                  <CollapsibleTrigger className="group flex w-full items-center justify-between gap-2 p-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Games this field ({pastGames.length})</p>
                    <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="px-3 pb-3">
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {teams.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => { setHistoryTeam(t); setHistoryOpen(true); }}
                          className="rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white hover:opacity-90"
                          style={{ background: t.color }}
                          title="See this team's game history"
                        >
                          {t.name}
                        </button>
                      ))}
                    </div>
                    <ul className="space-y-0.5">
                      {pastGames.slice(0, 6).map((pg) => {
                        const dur = pg.duration_ms ?? 0;
                        const mm = String(Math.floor(dur / 60000)).padStart(2, "0");
                        const ss = String(Math.floor((dur % 60000) / 1000)).padStart(2, "0");
                        return (
                          <li key={pg.id}>
                            <button
                              onClick={() => setPastGame(pg)}
                              className="flex w-full items-center justify-between gap-2 rounded px-1 py-1 text-left text-xs hover:bg-muted/50"
                            >
                              <span className="shrink-0 font-medium">Game {pg.game_index}</span>
                              <span className="ml-auto truncate text-[10px] text-muted-foreground">{dur > 0 ? `⏱ ${mm}:${ss}` : ""}</span>
                              <span className="font-mono tabular-nums">{pg.score_a}–{pg.score_b}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {pastGames.length > 6 && (
                      <Button variant="ghost" size="sm" className="mt-1 w-full text-xs" onClick={() => { setHistoryTeam(null); setHistoryOpen(true); }}>
                        See all {pastGames.length} games →
                      </Button>
                    )}
                  </CollapsibleContent>
                </Collapsible>
              )}
            </TabsContent>
          </Tabs>
            </>
          )}
        </main>
      </div>

      {/* Dialogs */}
      <LogGoalDialog
        open={logGoalOpen}
        onOpenChange={setLogGoalOpen}
        fieldId={field.id}
        teams={teams}
        roster={roster}
        matchTimeMs={elapsedMs}
        gameIndex={field.next_game_index ?? 1}
        onLogged={load}
      />
      <CoinTossDialog open={tossOpen} onOpenChange={setTossOpen} teams={teams} />
      <Dialog open={fieldInfoOpen} onOpenChange={setFieldInfoOpen}>
        <DialogContent className="rounded-3xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{field.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-sm">
            <p className="text-muted-foreground">
              {new Date(field.game_date).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </p>
            {field.location && (
              <p className="text-muted-foreground">📍 {field.location}</p>
            )}
            {field.whatsapp_group_url && (
              <p>
                <a href={field.whatsapp_group_url} target="_blank" rel="noreferrer" className="text-primary underline">WhatsApp group</a>
              </p>
            )}
            {field.admin_message && (
              <div className="rounded-xl bg-muted/60 px-3 py-2 whitespace-pre-wrap break-words">
                <p className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Field info</p>
                {(() => {
                  const parts = field.admin_message!.split(/(https?:\/\/\S+)/g);
                  return parts.map((part, i) =>
                    /^https?:\/\//.test(part)
                      ? <a key={i} href={part} target="_blank" rel="noreferrer" className="underline">{part}</a>
                      : <span key={i}>{part}</span>
                  );
                })()}
              </div>
            )}
            {!field.admin_message && !field.location && !field.whatsapp_group_url && (
              <p className="text-xs text-muted-foreground">No extra info for this field.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <ManageTeamsDialog open={teamsOpen} onOpenChange={setTeamsOpen} fieldId={field.id} teams={teams} onChanged={load} onShowPlayers={() => { setActiveTab("teams"); setShowTeamPlayers(true); setTimeout(() => showPlayersBtnRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120); }} />
      <AddManualPlayerDialog open={addManualOpen} onOpenChange={setAddManualOpen} fieldId={field.id} fieldName={field.name} gameDate={field.game_date} inviteToken={field.invite_token ?? null} whatsappGroupUrl={field.whatsapp_group_url ?? null} onAdded={load} autoApprove={canManage} />
      <AutoTeamsDialog
        open={autoTeamsOpen}
        onOpenChange={setAutoTeamsOpen}
        fieldId={field.id}
        fieldName={field.name}
        teams={teams}
        roster={roster}
        approved={approved}
        ratingByUser={ratingByUser}
        ratingByManual={ratingByManual}
        canApply={isTeamManager}
        currentUserName={user ? (profiles[user.id]?.nickname ?? "Someone") : "Someone"}
        onApplied={load}
        onRatingChanged={() => setRatingRefreshKey((k) => k + 1)}
      />
      <PlayerStatsDialog
        open={!!statsDialog}
        onOpenChange={(v) => { if (!v) setStatsDialog(null); }}
        userId={statsDialog?.user_id ?? null}
        manualPlayerId={statsDialog?.manual_player_id ?? null}
        fieldName={field.name}
        fieldDate={field.game_date}
        fieldId={field.id}
      />
      <RemindersDialog
        open={!!remindKind}
        onOpenChange={(v) => { if (!v) setRemindKind(null); }}
        kind={remindKind ?? "confirm"}
        fieldId={field.id}
        fieldName={field.name}
        fieldDate={field.game_date}
        onMarked={load}
        targets={
          remindKind
            ? approved
                .filter((p) => remindKind === "confirm" ? !p.confirmed : !p.paid)
                .map((p) => {
                  const phone = p.user_id ? profiles[p.user_id]?.phone ?? null : p.manual_player_id ? manuals[p.manual_player_id]?.phone ?? null : null;
                  return { participantId: p.id, name: nameOf(p.user_id, p.manual_player_id), phone, userId: p.user_id };
                })
            : []
        }
      />
      {editFieldOpen && (
        <EditFieldDialog
          open={editFieldOpen}
          onOpenChange={setEditFieldOpen}
          fieldId={field.id}
          currentName={field.name}
          currentDate={field.game_date}
          currentLocation={field.location}
          currentVisibility={field.visibility ?? "friends"}
          currentWhatsappGroupUrl={field.whatsapp_group_url ?? null}
          currentDesiredPlayerCount={field.desired_player_count ?? null}
          inviteToken={field.invite_token}
          onSaved={load}
        />
      )}
      <PastGameDialog
        open={!!pastGame}
        onOpenChange={(v) => !v && setPastGame(null)}
        fieldId={field.id}
        game={pastGame}
        teams={teams}
        nameOf={nameOf}
      />
      <NewGameSuggestDialog
        open={suggestSwapOpen}
        onOpenChange={setSuggestSwapOpen}
        assigned={approved.filter((p) => p.team_key && p.team_key !== "none").map((p) => ({ id: p.id, nickname: nameOf(p.user_id, p.manual_player_id), team_key: p.team_key }))}
        unassigned={unassigned.map((p) => ({ id: p.id, nickname: nameOf(p.user_id, p.manual_player_id), team_key: null }))}
        teams={teams}
        onContinue={() => { setSuggestSwapOpen(false); load(); }}
      />
      <TeamHistoryDialog
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        fieldId={field.id}
        focusTeam={historyTeam}
        teams={teams}
        onPickGame={(g) => { setHistoryOpen(false); setPastGame({ ...g, started_at: null, duration_ms: 0 }); }}
      />
      <ReplacePlayingTeamDialog
        open={!!replacePlayingTeam}
        onOpenChange={(v) => !v && setReplacePlayingTeam(null)}
        target={replacePlayingTeam}
        benchTeams={benchTeams}
        onReplace={performReplace}
        onCancel={() => setReplacePlayingTeam(null)}
      />
      <Dialog open={!!bringOnBenchTeam} onOpenChange={(v) => !v && setBringOnBenchTeam(null)}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              Bring on{" "}
              {bringOnBenchTeam && (
                <span className="rounded-md px-2 py-0.5 text-sm font-extrabold tracking-wider text-white" style={{ background: bringOnBenchTeam.color }}>
                  {bringOnBenchTeam.name}
                </span>
              )}
              ?
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Pick the playing team to send to the bench:</p>
          <div className="grid gap-2">
            {playingTeams.map((pt) => (
              <Button
                key={pt.id}
                variant="outline"
                className="justify-start"
                onClick={() => performBringOn(pt.id)}
              >
                <span className="mr-2 inline-block h-3 w-3 rounded-full" style={{ background: pt.color }} />
                Replace {pt.name} <span className="ml-2 text-xs text-muted-foreground">· score {pt.score}</span>
              </Button>
            ))}
          </div>
          <div className="flex justify-end">
            <Button variant="ghost" onClick={() => setBringOnBenchTeam(null)}>Cancel</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Assign unassigned player to a playing team (optionally swap with an existing player) */}
      <Dialog
        open={!!assignUnassigned}
        onOpenChange={(v) => { if (!v) { setAssignUnassigned(null); setAssignTargetTeam(null); } }}
      >
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              {assignUnassigned && (
                <>Add <span className="font-bold">{nameOf(assignUnassigned.user_id, assignUnassigned.manual_player_id)}</span> to a team</>
              )}
            </DialogTitle>
          </DialogHeader>
          {!assignTargetTeam ? (
            <>
              {field.timer_running && (
                <p className="text-sm text-destructive">Stop the timer first to move players between teams.</p>
              )}
              <p className="text-sm text-muted-foreground">Pick a playing team:</p>
              <div className="grid gap-2">
                {playingTeams.map((t) => (
                  <Button
                    key={t.id}
                    variant="outline"
                    className="justify-start"
                    disabled={field.timer_running}
                    onClick={() => setAssignTargetTeam(t)}
                  >
                    <span className="mr-2 inline-block h-3 w-3 rounded-full" style={{ background: t.color }} />
                    <span className="font-bold">{t.name}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {approved.filter((p) => p.team_key === t.team_key).length} players
                    </span>
                  </Button>
                ))}
              </div>
              <div className="flex justify-end">
                <Button variant="ghost" onClick={() => setAssignUnassigned(null)}>Cancel</Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Add to <span className="font-bold" style={{ color: assignTargetTeam.color }}>{assignTargetTeam.name}</span>{" "}
                directly, or replace an existing player (they'll go to unassigned):
              </p>
              <Button
                variant="default"
                className="justify-start"
                onClick={async () => {
                  if (!assignUnassigned) return;
                  await setTeam(assignUnassigned.id, assignTargetTeam!.team_key);
                  setAssignUnassigned(null);
                  setAssignTargetTeam(null);
                }}
              >
                <Plus className="mr-1 h-4 w-4" /> Just add to team
              </Button>
              <div className="mt-1">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Replace player</p>
                <div className="grid max-h-64 gap-1.5 overflow-y-auto">
                  {approved
                    .filter((p) => p.team_key === assignTargetTeam!.team_key)
                    .map((p) => (
                      <Button
                        key={p.id}
                        variant="outline"
                        className="justify-between"
                        onClick={async () => {
                          if (!assignUnassigned) return;
                          // Move existing player to bench, then move unassigned onto the team
                          await setTeam(p.id, null);
                          await setTeam(assignUnassigned.id, assignTargetTeam!.team_key);
                          setAssignUnassigned(null);
                          setAssignTargetTeam(null);
                        }}
                      >
                        <span>{nameOf(p.user_id, p.manual_player_id)}</span>
                        <span className="font-mono text-[10px] text-muted-foreground">{eloOf(p) ?? "—"}</span>
                      </Button>
                    ))}
                  {approved.filter((p) => p.team_key === assignTargetTeam!.team_key).length === 0 && (
                    <p className="text-xs text-muted-foreground">No players currently in this team.</p>
                  )}
                </div>
              </div>
              <div className="flex justify-between">
                <Button variant="ghost" onClick={() => setAssignTargetTeam(null)}>← Back</Button>
                <Button variant="ghost" onClick={() => { setAssignUnassigned(null); setAssignTargetTeam(null); }}>Cancel</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Roles management dialog */}
      {isAdmin && (
        <Dialog open={rolesOpen} onOpenChange={setRolesOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Manage roles</DialogTitle>
              <DialogDescription className="text-xs">
                Tap a player to grant or revoke co-admin / payment collector. Manual players can't hold roles.
              </DialogDescription>
            </DialogHeader>
            <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto">
              {approved.map((p) => {
                const isManual = !p.user_id;
                return (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{nameOf(p.user_id, p.manual_player_id)}</p>
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {p.is_co_admin && <Badge variant="secondary" className="h-4 px-1 text-[9px]">CO-ADMIN</Badge>}
                        {p.is_team_manager && <Badge variant="secondary" className="h-4 px-1 text-[9px]">TEAM MGR</Badge>}
                        {p.is_payment_collector && <Badge variant="secondary" className="h-4 px-1 text-[9px] bg-warning/20 text-warning">COLLECTOR</Badge>}
                        {isManual && <Badge variant="outline" className="h-4 px-1 text-[9px]">manual</Badge>}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap justify-end gap-1">
                      <Button
                        size="sm"
                        variant={p.is_co_admin ? "default" : "outline"}
                        className="h-7 px-2 text-[11px]"
                        disabled={isManual}
                        onClick={() => toggleCoAdmin(p)}
                      >
                        <ShieldCheck className="mr-1 h-3 w-3" />Co-admin
                      </Button>
                      <Button
                        size="sm"
                        variant={p.is_team_manager ? "default" : "outline"}
                        className="h-7 px-2 text-[11px]"
                        disabled={isManual}
                        onClick={() => toggleTeamManager(p)}
                      >
                        <Megaphone className="mr-1 h-3 w-3" />Team mgr
                      </Button>
                      <Button
                        size="sm"
                        variant={p.is_payment_collector ? "default" : "outline"}
                        className="h-7 px-2 text-[11px]"
                        disabled={isManual}
                        onClick={() => toggleCollector(p)}
                      >
                        <Wallet className="mr-1 h-3 w-3" />Collector
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function Timer({ ms }: { ms: number }) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return (
    <div className="scoreboard-digit grid grid-cols-[1fr_auto_1fr] items-baseline text-5xl font-bold tabular-nums text-primary-foreground sm:text-6xl">
      <span className="text-right">{m}</span>
      <span>:</span>
      <span className="text-left">{s}</span>
    </div>
  );
}

function TeamScore({
  team, flash, count, canEdit, onPlus, onMinus, align = "left", compact = false, onTap, avgElo, avgStars,
}: {
  team: Team; flash: boolean; count: number; canEdit: boolean; onPlus: () => void; onMinus: () => void; align?: "left" | "right"; compact?: boolean; onTap?: () => void; avgElo?: number | null; avgStars?: number | null;
}) {
  const NameTag = onTap ? "button" : "span";
  const [infoOpen, setInfoOpen] = useState(false);
  const [scoreOpen, setScoreOpen] = useState(false);
  return (
    <div className={cn(
      "flex flex-col gap-1 rounded-xl p-2",
      compact && "items-center bg-foreground/20",
      !compact && (align === "right" ? "items-end" : "items-start"),
    )}>
      <div className={cn(
        "flex flex-wrap items-center gap-1.5",
        !compact && align === "right" && "justify-end",
      )}>
        <NameTag
          type={onTap ? "button" : undefined}
          onClick={onTap}
          className={cn(
            "inline-block rounded-md px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white",
            onTap && "cursor-pointer hover:opacity-90 active:scale-95 transition-transform",
          )}
          style={{ background: team.color }}
          title={onTap ? "Tap to bench / swap" : undefined}
        >{team.name}</NameTag>
        {(typeof avgElo === "number" || typeof avgStars === "number") && (
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            className="inline-flex flex-col items-center gap-0.5 rounded bg-foreground/15 px-1.5 py-0.5 hover:bg-foreground/25 active:scale-95 transition-transform"
            title="Team rating details"
          >
            {typeof avgElo === "number" && (
              <span className="font-mono text-[10px] font-bold tabular-nums leading-none text-primary-foreground/80">{avgElo}</span>
            )}
            {typeof avgStars === "number" && (
              <span className="inline-flex items-center gap-0.5 leading-none">
                <Star className="h-2.5 w-2.5 fill-current text-warning" />
                <span className="font-mono text-[9px] font-bold tabular-nums text-primary-foreground/80">{avgStars.toFixed(1)}</span>
              </span>
            )}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => canEdit && setScoreOpen(true)}
        disabled={!canEdit}
        className={cn(
          "scoreboard-digit font-bold text-primary-foreground transition-transform",
          compact ? "text-4xl" : "text-6xl sm:text-7xl",
          flash && "animate-goal",
          canEdit && "cursor-pointer hover:opacity-90 active:scale-95",
        )}
      >{team.score}</button>

      {/* Rating details dialog */}
      <Dialog open={infoOpen} onOpenChange={setInfoOpen}>
        <DialogContent className="rounded-3xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              <span className="inline-block rounded-md px-2 py-0.5 text-xs font-extrabold tracking-wider text-white align-middle" style={{ background: team.color }}>{team.name}</span>
              <span className="ml-2 align-middle">team rating</span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            {typeof avgElo === "number" && (
              <div className="flex items-start justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2">
                <div>
                  <div className="font-bold">Average ELO rating</div>
                  <div className="text-xs text-muted-foreground">Computed from each player's ELO</div>
                </div>
                <div className="font-mono text-lg font-bold tabular-nums">{avgElo}</div>
              </div>
            )}
            {typeof avgStars === "number" && (
              <div className="flex items-start justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2">
                <div>
                  <div className="font-bold inline-flex items-center gap-1">
                    <Star className="h-4 w-4 fill-current text-warning" />
                    Average stars score
                  </div>
                  <div className="text-xs text-muted-foreground">Average stars score given by players</div>
                </div>
                <div className="font-mono text-lg font-bold tabular-nums">{avgStars.toFixed(1)}</div>
              </div>
            )}
            <div className="rounded-xl bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              {count} player{count === 1 ? "" : "s"} in this team
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Score edit dialog */}
      {canEdit && (
        <Dialog open={scoreOpen} onOpenChange={setScoreOpen}>
          <DialogContent className="rounded-3xl sm:max-w-xs">
            <DialogHeader>
              <DialogTitle className="font-display text-xl">
                <span className="inline-block rounded-md px-2 py-0.5 text-xs font-extrabold tracking-wider text-white align-middle" style={{ background: team.color }}>{team.name}</span>
                <span className="ml-2 align-middle">score</span>
              </DialogTitle>
            </DialogHeader>
            <div className="flex items-center justify-center gap-4 py-2">
              <Button size="icon" variant="secondary" className="h-12 w-12 rounded-full" onClick={onMinus}><Minus className="h-5 w-5" /></Button>
              <div className="scoreboard-digit text-5xl font-bold tabular-nums">{team.score}</div>
              <Button size="icon" variant="secondary" className="h-12 w-12 rounded-full" onClick={onPlus}><Plus className="h-5 w-5" /></Button>
            </div>
            <p className="text-center text-xs text-muted-foreground">Tap +/− to adjust the team's goal count.</p>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function TeamPanel({
  team, players, nameOf, ratingOf, eloOf, canEdit, canManage, timerRunning, onUnassign, onPlayerClick, onTogglePlaying, activeDragPid, onRatingChanged,
}: {
  team: Team;
  players: Participant[];
  nameOf: (uid: string | null, mid: string | null) => string;
  ratingOf: (p: Participant) => number | null;
  eloOf: (p: Participant) => number | null;
  canEdit: boolean;
  canManage: boolean;
  timerRunning: boolean;
  onUnassign: (pid: string) => void;
  onPlayerClick: (uid: string | null, mid: string | null) => void;
  onTogglePlaying: () => void;
  activeDragPid: string | null;
  onRatingChanged?: () => void;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: `team:${team.team_key}` });
  const showRing = !!activeDragPid;
  const isPlaying = team.is_playing !== false;

  // Avg subjective stars + avg ELO across players on this team
  const { avgStars, avgElo } = (() => {
    let sSum = 0, sCount = 0, eSum = 0, eCount = 0;
    for (const p of players) {
      const s = ratingOf(p);
      if (typeof s === "number") { sSum += s; sCount++; }
      const e = eloOf(p);
      if (typeof e === "number") { eSum += e; eCount++; }
    }
    return {
      avgStars: sCount > 0 ? sSum / sCount : null,
      avgElo: eCount > 0 ? Math.round(eSum / eCount) : null,
    };
  })();

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-2xl bg-card p-3 shadow-card transition-all",
        !isPlaying && "opacity-70",
        showRing && "ring-1 ring-primary/40",
        isOver && (timerRunning ? "ring-2 ring-warning" : "ring-2 ring-primary scale-[1.01]"),
      )}
      style={{ borderTop: `4px solid ${team.color}` }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="rounded-md px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white" style={{ background: team.color }}>{team.name}</span>
        <div className="flex items-center gap-2">
          {canManage && (
            <button
              onClick={onTogglePlaying}
              className={cn(
                "rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider transition-colors",
                isPlaying ? "bg-success/20 text-success" : "bg-muted text-muted-foreground",
              )}
              title={isPlaying ? "Tap to bench this team" : "Tap to send team to pitch"}
            >
              {isPlaying ? "● Playing" : "Bench"}
            </button>
          )}
          <span className="text-xs text-muted-foreground">{team.score}g · {players.length}p</span>
        </div>
      </div>
      <div className="mb-2 flex items-center gap-3 text-[10px] uppercase tracking-wider text-muted-foreground">
        <span className="inline-flex items-center gap-1" title="Average subjective rating">
          <Star className="h-3 w-3 fill-current text-warning" />
          <span className="font-mono tabular-nums text-foreground">{avgStars != null ? avgStars.toFixed(1) : "—"}</span>
        </span>
        <span className="inline-flex items-center gap-1" title="Average ELO">
          <span className="font-bold">ELO</span>
          <span className="font-mono tabular-nums text-foreground">{avgElo ?? "—"}</span>
        </span>
      </div>
      {players.length === 0 ? (
        <p className="py-3 text-center text-xs text-muted-foreground">{canEdit && !timerRunning ? "Drag players here" : "No players assigned"}</p>
      ) : (
        <ul className="space-y-1.5">
          {players.map((p) => (
            <DraggableRow key={p.id} pid={p.id} enabled={canEdit} asListItem>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                <button
                  className="min-w-0 max-w-full whitespace-normal break-words text-left text-sm font-medium underline-offset-2 hover:underline"
                  onClick={() => onPlayerClick(p.user_id, p.manual_player_id)}
                >
                  {nameOf(p.user_id, p.manual_player_id)}
                </button>
                <SubjectiveStarsRating
                  subjectUserId={p.user_id}
                  subjectManualId={p.manual_player_id}
                  value={ratingOf(p)}
                  onChanged={onRatingChanged}
                />
                <span className="font-mono text-[10px] text-muted-foreground" title="ELO">
                  {eloOf(p) ?? "—"}
                </span>
                {p.manual_player_id && <span className="text-[9px] text-muted-foreground">(manual)</span>}
              </div>
              {canEdit && (
                /* bench-unassign-button: send player from team to bench */
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-muted-foreground inline-flex items-center gap-1"
                  onClick={() => onUnassign(p.id)}
                  title="Send to bench"
                  aria-label="Send to bench"
                >
                  <BenchIcon className="h-4 w-4" />
                  <ArrowDown className="h-3 w-3" />
                </Button>
              )}
            </DraggableRow>
          ))}
        </ul>
      )}
    </div>
  );
}

/* bench-icon: shared brown park-bench glyph used across bench UI */
function BenchIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="2" y="10" width="20" height="2.5" rx="0.5" fill="#8B5A2B" stroke="#5C3A1E" strokeWidth="0.5" />
      <rect x="2" y="13.5" width="20" height="2" rx="0.5" fill="#8B5A2B" stroke="#5C3A1E" strokeWidth="0.5" />
      <rect x="3.5" y="15" width="1.5" height="6" fill="#5C3A1E" />
      <rect x="19" y="15" width="1.5" height="6" fill="#5C3A1E" />
      <rect x="3.5" y="4" width="1" height="7" fill="#5C3A1E" />
      <rect x="19.5" y="4" width="1" height="7" fill="#5C3A1E" />
    </svg>
  );
}

/* bench-dropzone: styled drop area showing this is the bench, not a team */
function UnassignedDropZone({ isActive, children }: { isActive: boolean; children: React.ReactNode }) {
  const { isOver, setNodeRef } = useDroppable({ id: "team:none", disabled: !isActive });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-2xl border border-dashed border-muted-foreground/30 p-3 shadow-card transition-all",
        "bg-muted/40",
        "bg-[repeating-linear-gradient(45deg,hsl(var(--muted))_0_8px,hsl(var(--background))_8px_16px)]",
        isActive && "ring-1 ring-primary/40",
        isOver && isActive && "ring-2 ring-primary",
      )}
    >
      {children}
    </div>
  );
}

function DraggableRow({
  pid, enabled, asListItem = false, children,
}: { pid: string; enabled: boolean; asListItem?: boolean; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: pid, disabled: !enabled });
  const Tag: React.ElementType = asListItem ? "li" : "div";
  return (
    <Tag
      ref={setNodeRef}
      className={cn(
        "flex items-center justify-between gap-2 rounded-lg px-1 py-1",
        enabled && "hover:bg-muted/50",
        isDragging && "opacity-30",
      )}
      
    >
      {enabled && (
        <button
          {...attributes}
          {...listeners}
          aria-label="Drag to move"
          className="grid h-7 w-6 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      )}
      <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
        {children}
      </div>
    </Tag>
  );
}

function FlagButton({ active, emoji, label, onClick, disabled, activeClass }: { active: boolean; emoji: string; label: string; onClick: () => void; disabled?: boolean; activeClass: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "grid h-8 w-8 place-items-center rounded-full border border-border text-xs transition-all disabled:cursor-default",
        active ? activeClass : "bg-muted text-muted-foreground",
        !disabled && "hover:scale-110"
      )}
      aria-label={label}
    >{emoji}</button>
  );
}

