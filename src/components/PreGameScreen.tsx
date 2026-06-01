import { ReactNode, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Play, MessageCircle, Phone, Check, X,
  Users, CheckCircle2, Wallet, Clock, MapPin, ArrowDown, ArrowUp, Pencil, UserPlus,
  Settings, Trash2, ChevronDown, ChevronUp,
} from "lucide-react";
import { whatsappLink, smsLink } from "@/lib/contacts";
import { PlayerStatsDialog } from "@/components/PlayerStatsDialog";
import { cn } from "@/lib/utils";

type Participant = {
  id: string;
  user_id: string | null;
  manual_player_id: string | null;
  status: string;            // "pending" | "approved" | "waiting" | "rejected"
  confirmed: boolean;
  paid: boolean;
  is_payment_collector?: boolean;
  is_co_admin?: boolean;
  requested_message?: string | null;
};

type Props = {
  field: {
    id: string;
    name: string;
    game_date: string;
    location: string | null;
    invite_token?: string;
    whatsapp_group_url?: string | null;
    desired_player_count?: number | null;
    status: string;
    admin_message?: string | null;
  };
  parts: Participant[];
  nameOf: (uid: string | null, mid: string | null) => string;
  phoneOf: (uid: string | null, mid: string | null) => string | null;
  eloOf?: (p: Participant) => number | null;
  canManage: boolean;
  isAdmin: boolean;
  isCollector?: boolean;
  currentUserId?: string | null;
  onApprove: (pid: string) => void;
  onReject: (pid: string) => void;
  onEditField: () => void;
  onStartGame: () => void;
  onOpenAdmin?: () => void;
  onAddManual?: () => void;
  onReload: () => void;
  adminContent?: ReactNode;
  onOpenRoles?: () => void;
};

export function PreGameScreen({
  field, parts, nameOf, phoneOf, eloOf, canManage, isAdmin, isCollector, currentUserId,
  onApprove, onReject, onEditField, onStartGame, onOpenAdmin, onAddManual, onReload,
  adminContent, onOpenRoles,
}: Props) {
  const [adminOpen, setAdminOpen] = useState(false);
  const dateStr = format(new Date(field.game_date), "EEE MMM d · HH:mm");

  const approved = useMemo(() => parts.filter((p) => p.status === "approved"), [parts]);
  const pending  = useMemo(() => parts.filter((p) => p.status === "pending"),  [parts]);
  const waiting  = useMemo(() => parts.filter((p) => p.status === "waiting"),  [parts]);

  const confirmedCount = approved.filter((p) => p.confirmed).length;
  const paidCount      = approved.filter((p) => p.paid).length;

  const desired = field.desired_player_count ?? null;
  const desiredHit = desired ? approved.length >= desired : false;

  const avgElo = (list: Participant[]): number | null => {
    if (!eloOf) return null;
    const elos = list.map(eloOf).filter((e): e is number => e !== null);
    if (elos.length === 0) return null;
    return Math.round(elos.reduce((s, x) => s + x, 0) / elos.length);
  };
  const listedAvgElo = useMemo(() => avgElo(approved), [approved, eloOf]);
  const confirmedAvgElo = useMemo(() => avgElo(approved.filter((p) => p.confirmed)), [approved, eloOf]);
  const paidAvgElo = useMemo(() => avgElo(approved.filter((p) => p.paid)), [approved, eloOf]);
  const waitingAvgElo = useMemo(() => avgElo(waiting), [waiting, eloOf]);

  // Profile dialog
  const [profileTarget, setProfileTarget] = useState<{ uid: string | null; mid: string | null } | null>(null);
  // Collapsible sections
  const [openList, setOpenList] = useState<null | "listed" | "confirmed" | "paid">(null);
  const [waitingOpen, setWaitingOpen] = useState(false);
  // Roster list expansion toggle (all rows expand/collapse together)
  const [rosterExpanded, setRosterExpanded] = useState(false);
  useEffect(() => { setRosterExpanded(false); }, [openList]);


  const moveToWaiting = async (pid: string) => {
    if (!canManage) return;
    const { error } = await supabase.from("field_participants").update({ status: "waiting" } as never).eq("id", pid);
    if (error) toast.error(error.message); else { toast.success("Moved to waiting list"); onReload(); }
  };
  const moveToApproved = async (pid: string) => {
    if (!canManage) return;
    if (desired && approved.length >= desired) {
      if (!confirm(`Already at ${desired} players. Promote anyway?`)) return;
    }
    const { error } = await supabase.from("field_participants").update({ status: "approved" } as never).eq("id", pid);
    if (error) toast.error(error.message); else { toast.success("Promoted"); onReload(); }
  };

  const removeParticipant = async (p: Participant) => {
    const isSelf = !!currentUserId && p.user_id === currentUserId;
    const allowed = canManage || isCollector || isSelf;
    if (!allowed) return toast.error("Not allowed");
    const label = isSelf ? "Remove yourself from this field?" : `Remove ${nameOf(p.user_id, p.manual_player_id)} from this field?`;
    if (!confirm(label)) return;
    const { error } = await supabase.from("field_participants").delete().eq("id", p.id);
    if (error) toast.error(error.message);
    else { toast.success("Removed"); onReload(); }
  };

  const togglePaid = async (p: Participant) => {
    if (!isAdmin && !isCollector) return toast.error("Only admin or payment collector can change paid status.");
    const { error } = await supabase.from("field_participants").update({ paid: !p.paid } as never).eq("id", p.id);
    if (error) toast.error(error.message); else onReload();
  };
  const toggleConfirmed = async (p: Participant) => {
    const isSelf = !!currentUserId && p.user_id === currentUserId;
    if (!canManage && !isSelf) return toast.error("Only the player or organizer can change this.");
    if (isSelf && p.confirmed && !canManage) return toast.error("Once confirmed, only an organizer can undo it.");
    const { error } = await supabase.from("field_participants").update({ confirmed: !p.confirmed } as never).eq("id", p.id);
    if (error) toast.error(error.message); else onReload();
  };


  const openProfile = (p: Participant) => {
    if (!p.user_id && !p.manual_player_id) return;
    setProfileTarget({ uid: p.user_id, mid: p.manual_player_id });
  };

  return (
    <div className="space-y-3">
      {/* Top action bar: Start game + Admin (admins & co-admins only) */}
      {canManage && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="lg"
              onClick={onStartGame}
              disabled={approved.length < 2}
              className="h-12 rounded-2xl text-sm font-bold bg-gradient-goal text-accent-foreground shadow-goal px-2"
            >
              <Play className="mr-1 h-4 w-4 shrink-0" /><span className="truncate">Start</span>
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => {
                if (adminContent !== undefined) {
                  setAdminOpen((v) => !v);
                } else {
                  onOpenAdmin?.();
                }
              }}
              className={cn(
                "h-12 rounded-2xl text-sm font-bold bg-card px-2",
                adminOpen && "ring-2 ring-primary"
              )}
            >
              <Settings className="mr-1 h-4 w-4 shrink-0" />
              <span className="truncate">{adminOpen ? "Close" : "Admin"}</span>
            </Button>
          </div>
          {approved.length < 2 && (
            <p className="-mt-2 text-center text-[11px] text-muted-foreground">
              Need at least 2 listed players to start.
            </p>
          )}
          {adminOpen && adminContent && (
            <div className="rounded-2xl border border-primary/30 bg-card/60 p-3 shadow-card space-y-3">
              {adminContent}
            </div>
          )}
        </>
      )}

      {/* Header card: when + where + chip */}
      <div className="rounded-3xl bg-card p-4 shadow-card">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-display text-2xl leading-tight">{field.name}</h1>
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" /> {dateStr}
            </p>
            {field.location && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="h-3 w-3" /> {field.location}
              </p>
            )}
            {field.admin_message && (
              <div className="mt-2 rounded-xl bg-muted/60 px-3 py-2 text-xs whitespace-pre-wrap break-words">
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
          </div>
          <div className="flex shrink-0 gap-1">
            {isAdmin && (
              <Button variant="ghost" size="icon" onClick={() => onOpenRoles?.()} aria-label="Manage roles" title="Manage co-admins & collectors">
                <Settings className="h-4 w-4" />
              </Button>
            )}
            {canManage && (
              <>
                {onAddManual && (
                  <Button variant="ghost" size="icon" onClick={onAddManual} aria-label="Add player" title="Add player">
                    <UserPlus className="h-4 w-4" />
                  </Button>
                )}
                <Button variant="ghost" size="icon" onClick={onEditField} aria-label="Edit field">
                  <Pencil className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Summary tiles (click to expand list) */}
      <div className="grid grid-cols-3 gap-2">
        <SummaryTile
          icon={<Users className="h-4 w-4" />}
          label="Listed"
          value={`${approved.length}${desired ? ` / ${desired}` : ""}`}
          tone={desiredHit ? "warn" : "default"}
          active={openList === "listed"}
          onClick={() => setOpenList(openList === "listed" ? null : "listed")}
          extra={
            <span className="avg-elo mt-0.5 block text-[10px] font-medium opacity-80">
              avg ELO: <span className="avg-elo-value tabular-nums">{listedAvgElo ?? "—"}</span>
            </span>
          }
        />
        <SummaryTile
          icon={<CheckCircle2 className="h-4 w-4" />}
          label="Confirmed"
          value={`${confirmedCount}/${approved.length}`}
          tone="success"
          active={openList === "confirmed"}
          onClick={() => setOpenList(openList === "confirmed" ? null : "confirmed")}
        />
        <SummaryTile
          icon={<Wallet className="h-4 w-4" />}
          label="Paid"
          value={`${paidCount}/${approved.length}`}
          tone="warn"
          active={openList === "paid"}
          onClick={() => setOpenList(openList === "paid" ? null : "paid")}
        />
      </div>

      {/* Pending join requests */}
      {canManage && pending.length > 0 && (
        <div className="rounded-2xl border-2 border-primary/40 bg-card p-3 shadow-card">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-primary">
            Join requests · {pending.length}
          </p>
          <ul className="space-y-2">
            {pending.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2">
                <button className="min-w-0 text-left" onClick={() => openProfile(p)}>
                  <p className="truncate text-sm font-medium underline-offset-2 hover:underline">{nameOf(p.user_id, p.manual_player_id)}</p>
                  {p.requested_message && (
                    <p className="truncate text-[11px] italic text-muted-foreground">"{p.requested_message}"</p>
                  )}
                </button>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" className="h-8 bg-success text-success-foreground hover:bg-success/90" onClick={() => onApprove(p.id)}>
                    <Check className="h-3.5 w-3.5" />
                  </Button>
                  {desired && approved.length >= desired && (
                    <Button size="sm" variant="outline" className="h-8" title="Send to waiting list" onClick={() => moveToWaiting(p.id)}>
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button size="sm" variant="destructive" className="h-8" onClick={() => onReject(p.id)}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Roster — shown only when a summary tile is clicked */}
      {openList && (() => {
        const filtered =
          openList === "confirmed" ? approved.filter((p) => p.confirmed) :
          openList === "paid" ? approved.filter((p) => p.paid) :
          approved;
        const headerLabel =
          openList === "confirmed" ? "Confirmed players" :
          openList === "paid" ? "Paid players" :
          "Listed players";
        const headerAvg =
          openList === "confirmed" ? confirmedAvgElo :
          openList === "paid" ? paidAvgElo :
          listedAvgElo;
        return (
          <div className="rounded-2xl bg-card p-3 shadow-card">
            <div
              className="mb-2 flex cursor-pointer items-center justify-between gap-2"
              onClick={() => setRosterExpanded((v) => !v)}
            >
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {headerLabel} · {filtered.length}{openList === "listed" && desired ? ` / ${desired}` : ""}
                </p>
                <p className="avg-elo mt-0.5 text-[10px] text-muted-foreground">
                  avg ELO: <span className="avg-elo-value tabular-nums font-semibold text-foreground">{headerAvg ?? "—"}</span>
                </p>
              </div>
              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                {canManage && onAddManual && openList === "listed" && (
                  <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={onAddManual}>
                    <UserPlus className="mr-1 h-3.5 w-3.5" />Add
                  </Button>
                )}
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setOpenList(null)} aria-label="Close">
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            {filtered.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                {openList === "listed"
                  ? "Nobody on the list yet — share the invite link above."
                  : `No ${openList} players yet.`}
              </p>
            ) : (
              <ul className="divide-y divide-border" onClick={() => setRosterExpanded((v) => !v)}>
                {filtered.map((p) => {
                  const phone = phoneOf(p.user_id, p.manual_player_id);
                  const isSelf = !!currentUserId && p.user_id === currentUserId;
                  const canRemove = canManage || isCollector || isSelf;
                  const canTogglePaid = isAdmin || !!isCollector;
                  const canToggleConfirmed = canManage || isSelf;
                  const playerElo = eloOf ? eloOf(p) : null;
                  const expanded = rosterExpanded;
                  return (
                    <li
                      key={p.id}
                      className={cn(
                        "gap-2 py-2",
                        expanded ? "flex flex-col items-stretch" : "flex items-center justify-between",
                      )}
                    >
                      <button
                        className={cn(
                          "flex min-w-0 items-center gap-1.5 text-left",
                          expanded && "w-full",
                        )}
                        onClick={(e) => { e.stopPropagation(); openProfile(p); }}
                      >
                        <span className={cn("text-sm font-medium underline-offset-2 hover:underline", expanded ? "break-words" : "truncate")}>
                          {nameOf(p.user_id, p.manual_player_id)}
                        </span>
                        <span className="player-elo shrink-0 rounded-md bg-muted/60 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
                          {playerElo ?? "—"}
                        </span>
                        {p.is_co_admin && <Badge variant="secondary" className="h-4 px-1 text-[9px]">CO</Badge>}
                        {p.is_payment_collector && <Badge variant="secondary" className="h-4 px-1 text-[9px] bg-warning/20 text-warning">PC</Badge>}
                      </button>
                      <div
                        className={cn(
                          "flex shrink-0 items-center gap-1",
                          expanded && "justify-end",
                        )}
                      >
                        <button
                          type="button"
                          title={p.confirmed ? "Confirmed" : "Mark confirmed"}
                          onClick={(e) => { e.stopPropagation(); if (canToggleConfirmed) toggleConfirmed(p); }}
                          disabled={!canToggleConfirmed}
                          className={cn(
                            "h-7 w-7 rounded-md text-[12px] leading-none ring-1 ring-border transition",
                            p.confirmed ? "bg-success/20" : "bg-muted/30 opacity-60",
                            canToggleConfirmed ? "hover:opacity-100" : "cursor-default",
                          )}
                        >
                          ✅
                        </button>
                        <button
                          type="button"
                          title={p.paid ? "Paid" : "Mark paid"}
                          onClick={(e) => { e.stopPropagation(); if (canTogglePaid) togglePaid(p); }}
                          disabled={!canTogglePaid}
                          className={cn(
                            "h-7 w-7 rounded-md text-[12px] leading-none ring-1 ring-border transition",
                            p.paid ? "bg-warning/20" : "bg-muted/30 opacity-60",
                            canTogglePaid ? "hover:opacity-100" : "cursor-default",
                          )}
                        >
                          💰
                        </button>
                        {phone ? (
                          <>
                            <Button asChild size="icon" variant="outline" className="h-7 w-7 bg-success/10 hover:bg-success/20">
                              <a href={whatsappLink(phone)} target="_blank" rel="noreferrer" aria-label="WhatsApp" onClick={(e) => e.stopPropagation()}>
                                <MessageCircle className="h-3.5 w-3.5" />
                              </a>
                            </Button>
                            <Button asChild size="icon" variant="outline" className="h-7 w-7">
                              <a href={smsLink(phone)} aria-label="SMS" onClick={(e) => e.stopPropagation()}>
                                <Phone className="h-3.5 w-3.5" />
                              </a>
                            </Button>
                          </>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">no phone</span>
                        )}
                        {canManage && (
                          <Button size="icon" variant="ghost" className="h-7 w-7" title="Move to waiting list" onClick={(e) => { e.stopPropagation(); moveToWaiting(p.id); }}>
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {canRemove && (
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:bg-destructive/10" title={isSelf ? "Leave field" : "Remove from field"} onClick={(e) => { e.stopPropagation(); removeParticipant(p); }}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })()}

      {/* Waiting list — collapsed by default, summary always shown */}
      {(waiting.length > 0 || canManage) && (
        <div className={cn(
          "rounded-2xl bg-card p-3 shadow-card",
          waiting.length > 0 && "border border-warning/40",
        )}>
          <button
            type="button"
            onClick={() => setWaitingOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-2 text-left"
            aria-expanded={waitingOpen}
          >
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Waiting list · {waiting.length}
              </p>
              {waiting.length > 0 && (
                <p className="avg-elo mt-0.5 text-[10px] text-muted-foreground">
                  avg ELO: <span className="avg-elo-value tabular-nums font-semibold text-foreground">{waitingAvgElo ?? "—"}</span>
                </p>
              )}
            </div>
            {waitingOpen ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
          </button>

          {waitingOpen && (
            waiting.length === 0 ? (
              <p className="py-2 text-center text-[11px] text-muted-foreground">No one waiting.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {waiting.map((p) => {
                  const phone = phoneOf(p.user_id, p.manual_player_id);
                  const isSelf = !!currentUserId && p.user_id === currentUserId;
                  const canRemove = canManage || isCollector || isSelf;
                  const playerElo = eloOf ? eloOf(p) : null;
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                      <button className="flex min-w-0 items-center gap-1.5 text-left" onClick={() => openProfile(p)}>
                        <span className="truncate text-sm underline-offset-2 hover:underline">{nameOf(p.user_id, p.manual_player_id)}</span>
                        <span className="player-elo shrink-0 rounded-md bg-muted/60 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
                          {playerElo ?? "—"}
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        {phone && (
                          <Button asChild size="icon" variant="outline" className="h-7 w-7 bg-success/10 hover:bg-success/20">
                            <a href={whatsappLink(phone)} target="_blank" rel="noreferrer" aria-label="WhatsApp">
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                        )}
                        {canManage && (
                          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => moveToApproved(p.id)}>
                            <ArrowUp className="mr-1 h-3 w-3" />Promote
                          </Button>
                        )}
                        {canRemove && (
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:bg-destructive/10" title={isSelf ? "Leave" : "Remove"} onClick={() => removeParticipant(p)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          )}
        </div>
      )}


      {/* Player profile / stats dialog */}
      <PlayerStatsDialog
        open={!!profileTarget}
        onOpenChange={(v) => { if (!v) setProfileTarget(null); }}
        userId={profileTarget?.uid ?? null}
        manualPlayerId={profileTarget?.mid ?? null}
        fieldName={field.name}
        fieldDate={field.game_date}
        fieldId={field.id}
      />
    </div>
  );
}

function SummaryTile({
  icon, label, value, tone, onClick, active, extra,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone: "default" | "success" | "warn";
  onClick?: () => void;
  active?: boolean;
  extra?: React.ReactNode;
}) {
  const toneClasses =
    tone === "success" ? "bg-success/10 text-success ring-success/30" :
    tone === "warn"    ? "bg-warning/10 text-warning ring-warning/30" :
    "bg-muted/40 text-foreground ring-border";
  const Comp: any = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "rounded-2xl p-2.5 ring-1 text-left transition",
        toneClasses,
        onClick && "hover:opacity-90 active:scale-[0.99]",
        active && "ring-2 ring-primary/60",
      )}
    >
      <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider opacity-80">
        {icon}{label}
      </div>
      <p className="mt-0.5 font-display text-xl tabular-nums">{value}</p>
      {extra}
    </Comp>
  );
}

function StartGameButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <Button
      size="lg"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "w-full h-14 rounded-2xl text-base font-bold shadow-goal",
        "bg-gradient-goal text-accent-foreground",
        !disabled && "animate-pulse",
      )}
    >
      <Play className="mr-2 h-5 w-5" />Start the game
    </Button>
  );
}
