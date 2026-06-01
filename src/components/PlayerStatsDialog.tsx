import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/PhoneInput";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { MessageCircle, Phone, Copy, UserPlus, Check, Pencil, Plus, Lock, BadgeCheck } from "lucide-react";
import { whatsappLink, smsLink } from "@/lib/contacts";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { PlayerRatingPanel } from "@/components/PlayerRatingPanel";

type PlayerInfo = {
  nickname: string;
  phone: string | null;
  elo: number;
  wins: number;
  losses: number;
  ties: number;
  isManual: boolean;
  adderName?: string | null;
  adderPhone?: string | null;
  adderUserId?: string | null;
  adderManualId?: string | null;
};

type EventRow = {
  id: string;
  field_id: string;
  team_key: string;
  event_type: string;
  match_time_ms: number;
  real_time: string;
};

type SuggestionRow = {
  id: string;
  phone: string;
  suggested_by: string;
  approved_by_subject: boolean;
  created_at: string;
  suggester_name?: string;
};

type FriendRow = { id: string; nickname: string };
type MatchRow = { id: string; field_name: string; played_at: string; score_a: number; score_b: number };

const EVENT_LABEL: Record<string, { label: string; emoji: string; cls: string }> = {
  goal: { label: "Scored a goal", emoji: "⚽", cls: "text-success" },
  assist: { label: "Assist", emoji: "🅰️", cls: "text-success" },
  goal_by_teammate: { label: "Goal by teammate", emoji: "🤝", cls: "text-muted-foreground" },
  assist_by_teammate: { label: "Assist by teammate", emoji: "🤝", cls: "text-muted-foreground" },
  goal_conceded: { label: "Goal conceded", emoji: "🥅", cls: "text-destructive" },
  goal_unassigned: { label: "Team goal (unassigned)", emoji: "⚽", cls: "text-muted-foreground" },
  goal_conceded_unknown: { label: "Goal conceded (unknown)", emoji: "🥅", cls: "text-destructive" },
};

export function PlayerStatsDialog({
  open,
  onOpenChange,
  userId,
  manualPlayerId,
  fieldName,
  fieldDate,
  fieldId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  userId: string | null;
  manualPlayerId: string | null;
  fieldName?: string;
  fieldDate?: string;
  fieldId?: string | null;
}) {
  const { user } = useAuth();
  const [info, setInfo] = useState<PlayerInfo | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionRow[]>([]);
  const [verifications, setVerifications] = useState<{ phone: string; verified_by: string; created_at: string }[]>([]);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [canSeePhone, setCanSeePhone] = useState(false);
  const [isFriend, setIsFriend] = useState(false);
  const [pendingFriend, setPendingFriend] = useState(false);
  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState("");
  const [verifyPrompt, setVerifyPrompt] = useState<string | null>(null);

  const isSelf = userId === user?.id;
  const subjectKey = userId ?? manualPlayerId;

  // Normalize phone for comparison (digits only).
  const normPhone = (p: string | null | undefined) => (p ?? "").replace(/[^\d]/g, "");
  // Latest verified phone wins over the stored one.
  const latestVerifiedPhone = verifications.length > 0 ? verifications[0].phone : null;
  const displayedPhone = latestVerifiedPhone ?? info?.phone ?? null;
  // Has *anyone* already verified this phone? Then suppress further prompts.
  const phoneIsVerified = (phone: string) =>
    verifications.some((v) => normPhone(v.phone) === normPhone(phone));

  const loadAll = async () => {
    if (!subjectKey || !user) return;
    setInfo(null); setEvents([]); setSuggestions([]); setFriends([]); setMatches([]); setVerifications([]);

    if (userId) {
      const { data } = await supabase
        .from("profiles")
        .select("nickname, phone, elo, wins, losses, ties")
        .eq("id", userId)
        .maybeSingle();
      if (data) setInfo({ ...(data as PlayerInfo), isManual: false });
    } else if (manualPlayerId) {
      const { data } = await supabase
        .from("manual_players")
        .select("nickname, phone, elo, wins, losses, ties, created_by")
        .eq("id", manualPlayerId)
        .maybeSingle();
      if (data) {
        const base = data as PlayerInfo & { created_by?: string };
        let adderName: string | null = null;
        let adderPhone: string | null = null;
        let adderUserId: string | null = null;
        let adderManualId: string | null = null;

        // If we know which field this profile was opened from, prefer the
        // field-specific adder (different fields can have different adders).
        if (fieldId) {
          const { data: fp } = await supabase
            .from("field_participants")
            .select("adder_participant_id")
            .eq("field_id", fieldId)
            .eq("manual_player_id", manualPlayerId)
            .maybeSingle();
          const adderPid = (fp as { adder_participant_id: string | null } | null)?.adder_participant_id;
          if (adderPid) {
            const { data: adderP } = await supabase
              .from("field_participants")
              .select("user_id, manual_player_id")
              .eq("id", adderPid)
              .maybeSingle();
            const ap = adderP as { user_id: string | null; manual_player_id: string | null } | null;
            if (ap?.user_id) {
              const { data: prof } = await supabase
                .from("profiles").select("nickname, phone").eq("id", ap.user_id).maybeSingle();
              if (prof) {
                adderUserId = ap.user_id;
                adderName = (prof as { nickname: string }).nickname;
                adderPhone = (prof as { phone: string | null }).phone;
              }
            } else if (ap?.manual_player_id) {
              const { data: mp } = await supabase
                .from("manual_players").select("nickname, phone").eq("id", ap.manual_player_id).maybeSingle();
              if (mp) {
                adderManualId = ap.manual_player_id;
                adderName = (mp as { nickname: string }).nickname;
                adderPhone = (mp as { phone: string | null }).phone;
              }
            }
          }
        }

        // Fallback: the user who originally created the manual_player row.
        if (!adderName && base.created_by) {
          const { data: adder } = await supabase
            .from("profiles")
            .select("nickname, phone")
            .eq("id", base.created_by)
            .maybeSingle();
          if (adder) {
            adderUserId = base.created_by;
            adderName = (adder as { nickname: string }).nickname;
            adderPhone = (adder as { phone: string | null }).phone;
          }
        }
        setInfo({ ...base, isManual: true, adderName, adderPhone, adderUserId, adderManualId });
      }
    }

    // Phone visibility check (real users only)
    if (userId && userId !== user.id) {
      const { data: ok } = await supabase.rpc("can_see_phone", { _viewer: user.id, _subject: userId });
      setCanSeePhone(Boolean(ok));
    } else {
      setCanSeePhone(true);
    }

    // Recent events
    const evCol = userId ? "user_id" : "manual_player_id";
    const { data: ev } = await supabase
      .from("player_events")
      .select("id, field_id, team_key, event_type, match_time_ms, real_time")
      .eq(evCol, subjectKey)
      .order("real_time", { ascending: false })
      .limit(30);
    setEvents((ev as EventRow[]) ?? []);

    // Phone suggestions for this subject
    const sugCol = userId ? "subject_user_id" : "subject_manual_id";
    const { data: sugs } = await supabase
      .from("phone_suggestions")
      .select("id, phone, suggested_by, approved_by_subject, created_at")
      .eq(sugCol, subjectKey)
      .order("created_at", { ascending: false });
    if (sugs && sugs.length) {
      const ids = Array.from(new Set(sugs.map((s) => s.suggested_by)));
      const { data: profs } = await supabase.from("profiles").select("id, nickname").in("id", ids);
      const m: Record<string, string> = {};
      (profs ?? []).forEach((p: { id: string; nickname: string }) => (m[p.id] = p.nickname));
      setSuggestions(sugs.map((s) => ({ ...s, suggester_name: m[s.suggested_by] ?? "Player" })));
    }

    // Phone verifications for this subject (latest first → drives displayed phone)
    {
      const vCol = userId ? "subject_user_id" : "subject_manual_id";
      const { data: vers } = await supabase
        .from("phone_verifications")
        .select("phone, verified_by, created_at")
        .eq(vCol, subjectKey)
        .order("created_at", { ascending: false });
      setVerifications((vers as { phone: string; verified_by: string; created_at: string }[]) ?? []);
    }

    // Real-user extras: friends, matches, friendship status
    if (userId) {
      const { data: fr } = await supabase
        .from("friends")
        .select("user_id, friend_id")
        .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
      const friendIds = (fr ?? []).map((r: { user_id: string; friend_id: string }) =>
        r.user_id === userId ? r.friend_id : r.user_id,
      );
      if (friendIds.length) {
        const { data: profs } = await supabase.from("profiles").select("id, nickname").in("id", friendIds);
        setFriends(((profs ?? []) as FriendRow[]).slice(0, 12));
      }

      // Recent matches
      const { data: gp } = await supabase
        .from("game_players")
        .select("game_id")
        .eq("user_id", userId);
      const gids = (gp ?? []).map((g) => g.game_id);
      if (gids.length) {
        const { data: gs } = await supabase
          .from("games")
          .select("id, field_name, played_at, score_a, score_b")
          .in("id", gids)
          .order("played_at", { ascending: false })
          .limit(5);
        setMatches((gs as MatchRow[]) ?? []);
      }

      // Friendship state with viewer
      if (userId !== user.id) {
        const { data: fexist } = await supabase
          .from("friends")
          .select("id")
          .or(`and(user_id.eq.${user.id},friend_id.eq.${userId}),and(user_id.eq.${userId},friend_id.eq.${user.id})`)
          .limit(1);
        setIsFriend(!!(fexist && fexist.length));
        const { data: req } = await supabase
          .from("friend_requests")
          .select("id")
          .eq("requester_id", user.id)
          .eq("addressee_id", userId)
          .eq("status", "pending")
          .limit(1);
        setPendingFriend(!!(req && req.length));
      }
    }
  };

  useEffect(() => {
    if (!open) return;
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId, manualPlayerId, fieldId]);

  const [adderTarget, setAdderTarget] = useState<{ uid: string | null; mid: string | null } | null>(null);


  const total = info ? info.wins + info.losses + info.ties : 0;
  const winRate = total ? Math.round(((info!.wins + info!.ties * 0.5) / total) * 100) : 0;

  const sendFriendRequest = async () => {
    if (!user || !userId) return;
    const { error } = await supabase.from("friend_requests").insert({
      requester_id: user.id,
      addressee_id: userId,
      status: "pending",
    } as never);
    if (error) return toast.error(error.message);
    setPendingFriend(true);
    toast.success("Friend request sent");
  };

  const suggestPhone = async () => {
    if (!user || !subjectKey) return;
    const cleaned = phoneDraft.trim();
    if (cleaned.length < 5) return toast.error("Enter a valid phone");
    const payload: Record<string, unknown> = {
      phone: cleaned,
      suggested_by: user.id,
    };
    if (userId) payload.subject_user_id = userId;
    else payload.subject_manual_id = manualPlayerId;
    const { error } = await supabase.from("phone_suggestions").insert(payload as never);
    if (error) return toast.error(error.message);
    setEditingPhone(false);
    setPhoneDraft("");
    toast.success("Phone suggested");
    loadAll();
  };

  const approveSuggestion = async (s: SuggestionRow) => {
    if (!user || !isSelf || !info) return;
    await supabase.from("profiles").update({ phone: s.phone } as never).eq("id", user.id);
    await supabase.from("phone_suggestions").update({ approved_by_subject: true } as never).eq("id", s.id);
    toast.success("Phone approved as official");
    loadAll();
  };

  const verifySuggestionPhone = async (phone: string) => {
    if (!user || !subjectKey || isSelf) return;
    const payload: Record<string, unknown> = {
      phone,
      verified_by: user.id,
      method: "attestation",
    };
    if (userId) payload.subject_user_id = userId;
    else payload.subject_manual_id = manualPlayerId;
    await supabase.from("phone_verifications").insert(payload as never);
    // Optimistic local update so the prompt doesn't reappear and the displayed phone updates.
    setVerifications((prev) => [{ phone, verified_by: user.id, created_at: new Date().toISOString() }, ...prev]);
    toast.success("Marked as verified");
    setVerifyPrompt(null);
  };

  // Show the "vouch" prompt only the FIRST time anyone uses this phone, AND only when
  // the viewer isn't the original person who entered it (subject themselves, the manual-player
  // adder, or someone who already suggested this exact number).
  const onWhatsAppClick = (phone: string) => {
    if (!user || isSelf) return;
    if (phoneIsVerified(phone)) return; // one verification is enough
    const isAdder = info?.isManual && info.adderUserId === user.id;
    const isOwnSuggestion = suggestions.some(
      (s) => s.suggested_by === user.id && normPhone(s.phone) === normPhone(phone),
    );
    if (isAdder || isOwnSuggestion) return;
    setVerifyPrompt(phone);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl flex items-center gap-2">
            {info?.nickname ?? "Player"}
            {info && !info.isManual && userId && userId !== user?.id && (
              isFriend ? (
                <span className="text-xs font-normal rounded-full bg-success/15 text-success px-2 py-0.5">Friend</span>
              ) : pendingFriend ? (
                <span className="text-xs font-normal rounded-full bg-muted px-2 py-0.5 text-muted-foreground">Requested</span>
              ) : (
                <Button size="sm" variant="outline" className="ml-auto h-7" onClick={sendFriendRequest}>
                  <UserPlus className="h-3.5 w-3.5 mr-1" />Add friend
                </Button>
              )
            )}
          </DialogTitle>
        </DialogHeader>
        {!info ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="space-y-4">
            {/* Stats */}
            <div className="flex items-center justify-between rounded-2xl bg-muted p-3">
              <div>
                <p className="text-xs text-muted-foreground">Elo</p>
                <div className="flex items-center gap-2">
                  <p className="scoreboard-digit text-3xl font-bold">{info.elo}</p>
                  <PlayerRatingPanel subjectUserId={userId} subjectManualId={manualPlayerId} />
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">{total} games · {winRate}%</p>
                <p className="text-sm font-bold">
                  <span className="text-success">{info.wins}W</span>{" · "}
                  <span className="text-warning">{info.ties}T</span>{" · "}
                  <span className="text-destructive">{info.losses}L</span>
                </p>
              </div>
            </div>

            {/* Added by (manual players only) */}
            {info.isManual && info.adderName && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Added by</p>
                  <button
                    type="button"
                    className="font-semibold underline-offset-2 hover:underline truncate"
                    onClick={() => {
                      if (info.adderUserId || info.adderManualId) {
                        setAdderTarget({ uid: info.adderUserId ?? null, mid: info.adderManualId ?? null });
                      }
                    }}
                  >
                    {info.adderName}
                  </button>
                </div>
                {info.adderPhone && (
                  <div className="flex gap-1.5 shrink-0">
                    <Button asChild size="icon" variant="outline" className="h-8 w-8 bg-success/10 hover:bg-success/20">
                      <a
                        href={whatsappLink(
                          info.adderPhone,
                          `Hi ${info.adderName}! About ${info.nickname}${fieldName ? ` for ${fieldName}` : ""} ⚽`,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="WhatsApp adder"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </a>
                    </Button>
                    <Button asChild size="icon" variant="outline" className="h-8 w-8">
                      <a href={smsLink(info.adderPhone)} aria-label="SMS adder">
                        <Phone className="h-4 w-4" />
                      </a>
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* PHONE SECTION */}
            <PhoneSection
              info={{ ...info, phone: displayedPhone }}
              isVerified={!!displayedPhone && phoneIsVerified(displayedPhone)}
              canSeePhone={canSeePhone}
              isSelf={isSelf}
              editingPhone={editingPhone}
              setEditingPhone={setEditingPhone}
              phoneDraft={phoneDraft}
              setPhoneDraft={setPhoneDraft}
              suggestPhone={suggestPhone}
              fieldName={fieldName}
              fieldDate={fieldDate}
              onWhatsAppClick={onWhatsAppClick}
            />

            {/* Suggested phones */}
            {suggestions.length > 0 && (
              <div className="rounded-2xl border border-border bg-muted/30 p-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Suggested phones</p>
                <ul className="space-y-2">
                  {suggestions.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-mono">{s.phone} {s.approved_by_subject && <BadgeCheck className="inline h-3 w-3 text-success" />}</p>
                        <p className="text-[10px] text-muted-foreground">by {s.suggester_name}</p>
                      </div>
                      {isSelf && !s.approved_by_subject && (
                        <Button size="sm" variant="outline" className="h-7" onClick={() => approveSuggestion(s)}>
                          <Check className="h-3 w-3 mr-1" />Make official
                        </Button>
                      )}
                      {!isSelf && canSeePhone && (
                        <Button size="sm" variant="ghost" className="h-7" asChild>
                          <a href={whatsappLink(s.phone)} target="_blank" rel="noreferrer" onClick={() => onWhatsAppClick(s.phone)}>
                            <MessageCircle className="h-3 w-3" />
                          </a>
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Verify prompt after WhatsApp click */}
            {verifyPrompt && (
              <div className="rounded-2xl border border-warning/40 bg-warning/10 p-3 text-xs">
                <p className="mb-2">Did this number reach <b>{info.nickname}</b>? Vouch to mark it verified.</p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => verifySuggestionPhone(verifyPrompt)} className="flex-1">
                    <BadgeCheck className="mr-1 h-3.5 w-3.5" />Yes, verify
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setVerifyPrompt(null)}>Skip</Button>
                </div>
              </div>
            )}



            {/* Friends preview */}
            {userId && friends.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Friends ({friends.length})</p>
                <div className="flex flex-wrap gap-1.5">
                  {friends.map((f) => (
                    <span key={f.id} className="rounded-full bg-muted px-2.5 py-1 text-xs">{f.nickname}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Recent matches */}
            {userId && matches.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Recent matches</p>
                <ul className="space-y-1">
                  {matches.map((m) => (
                    <li key={m.id} className="flex items-center justify-between rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs">
                      <span className="truncate">{m.field_name}</span>
                      <span className="ml-2 tabular-nums">{m.score_a}–{m.score_b} · {format(new Date(m.played_at), "MMM d")}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Recent events */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Recent events</p>
              {events.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">No events yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {events.map((e) => {
                    const meta = EVENT_LABEL[e.event_type] ?? { label: e.event_type, emoji: "•", cls: "" };
                    const total = Math.floor(e.match_time_ms / 1000);
                    const m = String(Math.floor(total / 60)).padStart(2, "0");
                    const s = String(total % 60).padStart(2, "0");
                    return (
                      <li key={e.id} className="flex items-center gap-2 rounded-lg bg-muted/40 p-2 text-xs">
                        <span className="text-base">{meta.emoji}</span>
                        <span className={cn("font-semibold", meta.cls)}>{meta.label}</span>
                        <span className="ml-auto text-muted-foreground">⏱️ {m}:{s} · 🕓 {format(new Date(e.real_time), "MMM d, HH:mm")}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </DialogContent>
      {adderTarget && (
        <PlayerStatsDialog
          open={!!adderTarget}
          onOpenChange={(v) => { if (!v) setAdderTarget(null); }}
          userId={adderTarget.uid}
          manualPlayerId={adderTarget.mid}
          fieldName={fieldName}
          fieldDate={fieldDate}
          fieldId={fieldId ?? null}
        />
      )}
    </Dialog>
  );
}

function PhoneSection({
  info, isVerified, canSeePhone, isSelf, editingPhone, setEditingPhone, phoneDraft, setPhoneDraft,
  suggestPhone, fieldName, fieldDate, onWhatsAppClick,
}: {
  info: PlayerInfo;
  isVerified?: boolean;
  canSeePhone: boolean;
  isSelf: boolean;
  editingPhone: boolean;
  setEditingPhone: (v: boolean) => void;
  phoneDraft: string;
  setPhoneDraft: (v: string) => void;
  suggestPhone: () => void;
  fieldName?: string;
  fieldDate?: string;
  onWhatsAppClick: (phone: string) => void;
}) {
  // Locked: viewer is not allowed to see this phone
  if (!isSelf && !canSeePhone) {
    return (
      <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs text-muted-foreground flex items-center gap-2">
        <Lock className="h-3.5 w-3.5" />
        Phone hidden — visible only to friends or people from a shared field.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {info.phone ? (
        <>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(info.phone!);
                toast.success("Phone copied");
              } catch {
                toast.error("Couldn't copy");
              }
            }}
            className="flex w-full items-center justify-between rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm hover:bg-muted"
          >
            <span className="font-mono flex items-center gap-1">{info.phone}{isVerified && <BadgeCheck className="h-3.5 w-3.5 text-success" aria-label="Verified" />}</span>
            <Copy className="h-4 w-4 text-muted-foreground" />
          </button>
          <div className="grid grid-cols-2 gap-2">
            <Button asChild variant="outline" className="bg-success/10 hover:bg-success/20">
              <a
                href={whatsappLink(
                  info.phone,
                  fieldName ? `Hi ${info.nickname}! About ${fieldName}${fieldDate ? ` on ${format(new Date(fieldDate), "EEE MMM d, HH:mm")}` : ""} ⚽` : `Hey ${info.nickname}!`,
                )}
                target="_blank"
                rel="noreferrer"
                onClick={() => onWhatsAppClick(info.phone!)}
              >
                <MessageCircle className="mr-1 h-4 w-4" />WhatsApp
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href={smsLink(info.phone)}>
                <Phone className="mr-1 h-4 w-4" />SMS
              </a>
            </Button>
          </div>
          {!isSelf && (
            <button
              type="button"
              onClick={() => setEditingPhone(true)}
              className="text-[11px] text-muted-foreground hover:underline"
            >
              <Pencil className="inline h-3 w-3 mr-1" />Suggest a different phone
            </button>
          )}
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-muted/40 p-3 text-xs">
          <p className="text-center text-muted-foreground mb-2">No phone on file.</p>
          {info.isManual && info.adderPhone && (
            <div className="grid grid-cols-2 gap-2">
              <Button asChild size="sm" variant="outline" className="bg-success/10 hover:bg-success/20">
                <a
                  href={whatsappLink(
                    info.adderPhone,
                    `Hi ${info.adderName ?? ""}! About ${info.nickname}${fieldName ? ` for ${fieldName}` : ""} ⚽`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => onWhatsAppClick(info.adderPhone!)}
                >
                  <MessageCircle className="mr-1 h-3.5 w-3.5" />WA adder
                </a>
              </Button>
              <Button asChild size="sm" variant="outline">
                <a href={smsLink(info.adderPhone)}>
                  <Phone className="mr-1 h-3.5 w-3.5" />SMS adder
                </a>
              </Button>
            </div>
          )}
        </div>
      )}

      {editingPhone ? (
        <div className="rounded-xl border border-border bg-card p-2 space-y-2">
          <PhoneInput value={phoneDraft} onChange={setPhoneDraft} placeholder="50 123 4567" />
          <div className="flex gap-2">
            <Button size="sm" onClick={suggestPhone} className="flex-1"><Check className="h-3.5 w-3.5 mr-1" />Suggest</Button>
            <Button size="sm" variant="ghost" onClick={() => setEditingPhone(false)}>Cancel</Button>
          </div>
        </div>
      ) : !info.phone && !isSelf ? (
        <Button size="sm" variant="outline" className="w-full" onClick={() => setEditingPhone(true)}>
          <Plus className="h-3.5 w-3.5 mr-1" />Suggest a phone for {info.nickname}
        </Button>
      ) : null}
    </div>
  );
}
