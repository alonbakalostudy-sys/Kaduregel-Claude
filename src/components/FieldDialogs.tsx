import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Plus, Trash2, BookUser, Users, GripVertical, Pencil, MessageCircle, Phone as PhoneIcon, Clock } from "lucide-react";
import { pickContact, contactPickerStatus } from "@/lib/contacts";
import { whatsappLink, smsLink } from "@/lib/contacts";
import { PhoneInput } from "@/components/PhoneInput";
import { AddFromAppDialog } from "@/components/AddFromAppDialog";
import { ShareInviteButton } from "@/components/ShareInviteButton";
import {
  DndContext, useDraggable, useDroppable,
  TouchSensor, MouseSensor, useSensor, useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { cn } from "@/lib/utils";

type RecentManualPlayer = {
  id: string;
  nickname: string;
  email: string | null;
  phone: string | null;
};

type Team = { id: string; team_key: string; name: string; color: string; display_order: number; is_playing?: boolean };

const PALETTE = ["#111111", "#3b82f6", "#facc15", "#a855f7", "#14b8a6", "#f97316"];
const KEYS = ["a", "b", "c", "d"];

export function ManageTeamsDialog({
  open, onOpenChange, fieldId, teams, onChanged, onShowPlayers,
}: { open: boolean; onOpenChange: (v: boolean) => void; fieldId: string; teams: Team[]; onChanged: () => void; onShowPlayers?: () => void }) {
  const [saving, setSaving] = useState(false);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  const addTeam = async () => {
    if (teams.length >= 4) return toast.error("Max 4 teams");
    const usedKeys = new Set(teams.map((t) => t.team_key));
    const key = KEYS.find((k) => !usedKeys.has(k))!;
    setSaving(true);
    const { error } = await supabase.from("field_teams").insert({
      field_id: fieldId,
      team_key: key,
      name: `Team ${key.toUpperCase()}`,
      color: PALETTE[teams.length % PALETTE.length],
      display_order: teams.length,
      is_playing: false, // new teams land on the bench by default
    });
    setSaving(false);
    if (error) toast.error(error.message);
    else onChanged();
  };

  const updateTeam = async (id: string, patch: Partial<Team>) => {
    const { error } = await supabase.from("field_teams").update(patch).eq("id", id);
    if (error) toast.error(error.message);
    else onChanged();
  };

  const removeTeam = async (id: string) => {
    if (teams.length <= 2) return toast.error("Need at least 2 teams");
    const { error } = await supabase.from("field_teams").delete().eq("id", id);
    if (error) toast.error(error.message);
    else onChanged();
  };

  const setPlaying = async (id: string, playing: boolean) => {
    const playingCount = teams.filter((t) => t.is_playing !== false).length;
    if (!playing && playingCount <= 2) return toast.error("Need at least 2 teams playing");
    const { error } = await supabase.from("field_teams").update({ is_playing: playing } as never).eq("id", id);
    if (error) toast.error(error.message);
    else onChanged();
  };

  const handleDragEnd = (e: DragEndEvent) => {
    const id = String(e.active.id);
    const overId = e.over?.id;
    if (overId == null) return;
    const target = String(overId);
    if (target === "zone:playing") setPlaying(id, true);
    else if (target === "zone:bench") setPlaying(id, false);
  };

  const playing = teams.filter((t) => t.is_playing !== false);
  const bench = teams.filter((t) => t.is_playing === false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Manage teams</DialogTitle>
        </DialogHeader>

        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="space-y-3">
            <DropZone id="zone:playing" label="● Playing" tone="success">
              {playing.length === 0 ? (
                <p className="py-2 text-center text-xs text-muted-foreground">Drag teams here</p>
              ) : (
                playing.map((t) => (
                  <TeamRow key={t.id} team={t} onColor={(c) => updateTeam(t.id, { color: c })} onName={(n) => updateTeam(t.id, { name: n })} onRemove={() => removeTeam(t.id)} canRemove={teams.length > 2} />
                ))
              )}
            </DropZone>

            <DropZone id="zone:bench" label="Bench" tone="muted">
              {bench.length === 0 ? (
                <p className="py-2 text-center text-xs text-muted-foreground">Drag teams here to bench</p>
              ) : (
                bench.map((t) => (
                  <TeamRow key={t.id} team={t} onColor={(c) => updateTeam(t.id, { color: c })} onName={(n) => updateTeam(t.id, { name: n })} onRemove={() => removeTeam(t.id)} canRemove={teams.length > 2} />
                ))
              )}
            </DropZone>
          </div>
        </DndContext>

        {teams.length < 4 && (
          <Button variant="outline" onClick={addTeam} disabled={saving} className="w-full">
            <Plus className="mr-1 h-4 w-4" /> Add team
          </Button>
        )}

        {onShowPlayers && (
          <Button variant="outline" onClick={() => { onOpenChange(false); onShowPlayers(); }} className="w-full active:scale-95 transition-transform">
            <Users className="mr-1 h-4 w-4" /> Show players
          </Button>
        )}

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} className="w-full">Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DropZone({ id, label, tone, children }: { id: string; label: string; tone: "success" | "muted"; children: React.ReactNode }) {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-2xl border-2 border-dashed p-2 transition-all",
        tone === "success" ? "border-success/40 bg-success/5" : "border-border bg-muted/30",
        isOver && "ring-2 ring-primary scale-[1.005]",
      )}
    >
      <p className={cn("mb-2 px-1 text-[11px] font-bold uppercase tracking-wider", tone === "success" ? "text-success" : "text-muted-foreground")}>{label}</p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function TeamRow({ team, onColor, onName, onRemove, canRemove }: { team: Team; onColor: (c: string) => void; onName: (n: string) => void; onRemove: () => void; canRemove: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: team.id });
  const [colorOpen, setColorOpen] = useState(false);
  const [draftColor, setDraftColor] = useState(team.color);
  useEffect(() => { setDraftColor(team.color); }, [team.color]);
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex items-center gap-2 rounded-xl border border-border bg-card p-2",
        isDragging && "opacity-30",
      )}
      style={{ touchAction: "none" }}
    >
      <button
        {...attributes}
        {...listeners}
        aria-label="Drag team"
        className="grid h-9 w-6 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => { setDraftColor(team.color); setColorOpen(true); }}
        className="h-9 w-9 shrink-0 rounded-lg border border-border"
        style={{ background: team.color }}
        aria-label="Change team color"
        title="Change team color"
      />
      <Input
        value={team.name}
        onChange={(e) => onName(e.target.value)}
        maxLength={20}
        className="flex-1"
      />
      <Button size="icon" variant="ghost" onClick={onRemove} disabled={!canRemove}>
        <Trash2 className="h-4 w-4 text-destructive" />
      </Button>

      <Dialog open={colorOpen} onOpenChange={setColorOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Team color · {team.name}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="h-16 w-16 rounded-xl border border-border" style={{ background: draftColor }} />
            <input
              type="color"
              value={draftColor}
              onChange={(e) => setDraftColor(e.target.value)}
              className="h-12 w-24 cursor-pointer rounded-lg border-0 bg-transparent"
              aria-label="Pick color"
            />
            <div className="flex flex-wrap justify-center gap-2">
              {PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setDraftColor(c)}
                  className={cn("h-7 w-7 rounded-full border-2", draftColor.toLowerCase() === c.toLowerCase() ? "border-foreground" : "border-transparent")}
                  style={{ background: c }}
                  aria-label={`Pick ${c}`}
                />
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setColorOpen(false)}>Cancel</Button>
            <Button onClick={() => { onColor(draftColor); setColorOpen(false); }}>OK</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function AddManualPlayerDialog({
  open, onOpenChange, fieldId, fieldName, gameDate, inviteToken, whatsappGroupUrl, onAdded, autoApprove = true,
}: { open: boolean; onOpenChange: (v: boolean) => void; fieldId: string; fieldName?: string; gameDate?: string | null; inviteToken?: string | null; whatsappGroupUrl?: string | null; onAdded: () => void; autoApprove?: boolean }) {
  const { user } = useAuth();
  const [nickname, setNickname] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  // Mode: "email" (default — just email + nickname) or "manual" (full phone/email entry)
  const [mode, setMode] = useState<"email" | "manual">("email");
  const [recent, setRecent] = useState<RecentManualPlayer[]>([]);
  const [alreadyAddedIds, setAlreadyAddedIds] = useState<Set<string>>(new Set());
  const [fromAppOpen, setFromAppOpen] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [armed, setArmed] = useState(false);
  const [myPid, setMyPid] = useState<string | null>(null);
  const [pendingAdds, setPendingAdds] = useState<{ id: string; nickname: string }[]>([]);
  const [admins, setAdmins] = useState<{ id: string; nickname: string; phone: string | null }[]>([]);


  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      setNickname(""); setPhone(""); setEmail(""); setMode("email"); setShowManual(false);
      setArmed(false);
      const t = setTimeout(() => setArmed(true), 350);
      void loadRecent();
      void loadPendingAndAdmins();
      return () => clearTimeout(t);
    }
  }, [open]);

  const loadRecent = async () => {
    if (!user) return;
    const [{ data: mps }, { data: parts }] = await Promise.all([
      supabase
        .from("manual_players")
        .select("id, nickname, email, phone")
        .eq("created_by", user.id)
        .order("last_added_at" as never, { ascending: false })
        .limit(20),
      supabase
        .from("field_participants")
        .select("manual_player_id")
        .eq("field_id", fieldId),
    ]);
    setRecent((mps as RecentManualPlayer[] | null) ?? []);
    setAlreadyAddedIds(new Set(((parts as { manual_player_id: string | null }[] | null) ?? [])
      .map((p) => p.manual_player_id)
      .filter(Boolean) as string[]));
  };

  const loadPendingAndAdmins = async () => {
    if (!user) return;
    // Find my participant id on this field (if any)
    const { data: meRow } = await supabase
      .from("field_participants")
      .select("id")
      .eq("field_id", fieldId)
      .eq("user_id", user.id)
      .maybeSingle();
    const pid = (meRow as { id: string } | null)?.id ?? null;
    setMyPid(pid);

    // Pending players added by me on this field
    if (pid) {
      const { data: pend } = await supabase
        .from("field_participants")
        .select("id, user_id, manual_player_id")
        .eq("field_id", fieldId)
        .eq("status", "pending")
        .eq("adder_participant_id", pid);
      const rows = (pend as { id: string; user_id: string | null; manual_player_id: string | null }[] | null) ?? [];
      const uids = rows.map((r) => r.user_id).filter(Boolean) as string[];
      const mids = rows.map((r) => r.manual_player_id).filter(Boolean) as string[];
      const [{ data: profs }, { data: mans }] = await Promise.all([
        uids.length ? supabase.from("profiles").select("id, nickname").in("id", uids) : Promise.resolve({ data: [] as { id: string; nickname: string }[] }),
        mids.length ? supabase.from("manual_players").select("id, nickname").in("id", mids) : Promise.resolve({ data: [] as { id: string; nickname: string }[] }),
      ]);
      const pmap = new Map(((profs as { id: string; nickname: string }[] | null) ?? []).map((p) => [p.id, p.nickname]));
      const mmap = new Map(((mans as { id: string; nickname: string }[] | null) ?? []).map((p) => [p.id, p.nickname]));
      setPendingAdds(rows.map((r) => ({
        id: r.id,
        nickname: (r.user_id ? pmap.get(r.user_id) : r.manual_player_id ? mmap.get(r.manual_player_id) : null) ?? "Player",
      })));
    } else {
      setPendingAdds([]);
    }

    // Admins (creator + co-admins) for contact buttons
    const { data: fRow } = await supabase
      .from("fields").select("created_by").eq("id", fieldId).maybeSingle();
    const creatorId = (fRow as { created_by: string } | null)?.created_by;
    const { data: coAdmins } = await supabase
      .from("field_participants")
      .select("user_id")
      .eq("field_id", fieldId)
      .eq("status", "approved")
      .eq("is_co_admin", true);
    const adminIds = Array.from(new Set([
      creatorId,
      ...((coAdmins as { user_id: string | null }[] | null) ?? []).map((r) => r.user_id),
    ].filter(Boolean) as string[])).filter((id) => id !== user.id);
    if (adminIds.length) {
      const { data: aProfs } = await supabase
        .from("profiles").select("id, nickname, phone").in("id", adminIds);
      setAdmins(((aProfs as { id: string; nickname: string; phone: string | null }[] | null) ?? [])
        .filter((p) => !!p.phone));
    } else {
      setAdmins([]);
    }
  };

  const addExisting = async (mp: RecentManualPlayer) => {
    setSaving(true);
    const { error } = await supabase.from("field_participants").insert({
      field_id: fieldId,
      manual_player_id: mp.id,
      user_id: null as never,
      status: autoApprove ? "approved" : "pending",
      adder_participant_id: myPid ?? undefined,
    } as never);
    if (!error) {
      await supabase
        .from("manual_players")
        .update({ last_added_field_id: fieldId, last_added_at: new Date().toISOString() } as never)
        .eq("id", mp.id);
    }
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(autoApprove ? `${mp.nickname} added` : `${mp.nickname} added as a join request — waiting for admin/co-admin approval`);
    onAdded();
    onOpenChange(false);
  };

  const importContact = async () => {
    const status = contactPickerStatus();
    if (status !== "ok") {
      const messages: Record<string, string> = {
        "no-navigator": "Contacts aren't available here.",
        "no-api": "Your browser doesn't support phone contacts. Use Chrome on Android, or add manually.",
        "insecure": "Contacts only work on HTTPS. Open the published site instead.",
        "iframe": "Contacts can't open inside the preview. Open the app in a new tab (top-right ↗) and try again.",
      };
      toast.error(messages[status] ?? "Contacts unavailable", { duration: 6000 });
      return;
    }
    try {
      const c = await pickContact();
      if (!c) {
        toast.error("No contact selected.");
        return;
      }
      // Got a contact → switch to manual mode so user sees prefilled fields
      setMode("manual");
      setShowManual(true);
      if (c.name) setNickname(c.name.slice(0, 24));
      if (c.tel) setPhone(c.tel);
      if (c.email) setEmail(c.email);
      toast.success("Contact imported — review and add");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast.error(`Couldn't open contacts: ${msg}`, { duration: 6000 });
    }
  };

  const submit = async () => {
    if (nickname.trim().length < 2) return toast.error("Nickname required");
    const cleanedPhone = phone.trim() && phone.trim() !== "+972" ? phone.trim() : null;
    const cleanedEmail = email.trim() ? email.trim().toLowerCase() : null;
    if (mode === "email" && !cleanedEmail) {
      return toast.error("Add an email so they can claim their stats later");
    }
    if (mode === "manual" && !cleanedPhone && !cleanedEmail) {
      return toast.error("Add a phone or email so they can be contacted / claim stats later");
    }
    setSaving(true);
    const { data: mp, error } = await supabase
      .from("manual_players")
      .insert({
        nickname: nickname.trim(),
        email: cleanedEmail,
        phone: cleanedPhone,
        created_by: user!.id,
        last_added_field_id: fieldId,
        last_added_at: new Date().toISOString(),
      } as never)
      .select()
      .single();
    if (error || !mp) {
      setSaving(false);
      toast.error(error?.message ?? "Failed");
      return;
    }
    const { error: pErr } = await supabase.from("field_participants").insert({
      field_id: fieldId,
      manual_player_id: mp.id,
      user_id: null as never,
      status: autoApprove ? "approved" : "pending",
      adder_participant_id: myPid ?? undefined,
    } as never);
    setSaving(false);
    if (pErr) {
      toast.error(pErr.message);
      return;
    }
    toast.success(autoApprove ? "Player added" : "Player added as a join request — waiting for admin/co-admin approval");
    onAdded();
    onOpenChange(false);
  };

  // Build approval-request message for admins
  const approvalMessage = (() => {
    const dateStr = gameDate
      ? new Date(gameDate).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
      : "";
    const names = pendingAdds.map((p) => `• ${p.nickname}`).join("\n");
    return `Hi! I added ${pendingAdds.length === 1 ? "a player" : `${pendingAdds.length} players`} to ${fieldName ?? "the field"}${dateStr ? ` (${dateStr})` : ""} — pending your approval:\n${names}\nThanks!`;
  })();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl">
        <div aria-hidden={armed} style={{ pointerEvents: armed ? "none" : "auto", position: "absolute", inset: 0, zIndex: 50, display: armed ? "none" : "block" }} />
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Add a player</DialogTitle>
        </DialogHeader>
        {!autoApprove && pendingAdds.length > 0 && (
          <div className="space-y-2 rounded-2xl border border-warning/30 bg-warning/5 p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-warning">
              <Clock className="h-3.5 w-3.5" /> Pending admin approval
            </div>
            <ul className="space-y-0.5 text-sm">
              {pendingAdds.map((p) => (
                <li key={p.id} className="truncate">• {p.nickname}</li>
              ))}
            </ul>
            {admins.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">No admin contact available to ping.</p>
            ) : (
              <div className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">Ping an admin to approve:</p>
                {admins.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium">{a.nickname}</span>
                    <div className="flex shrink-0 gap-1.5">
                      <a
                        href={whatsappLink(a.phone!, approvalMessage)}
                        target="_blank" rel="noreferrer"
                        className="inline-flex h-7 items-center gap-1 rounded-md bg-[#25D366] px-2 text-[11px] font-medium text-white"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                      </a>
                      <a
                        href={smsLink(a.phone!, approvalMessage)}
                        className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2 text-[11px] font-medium text-primary-foreground"
                      >
                        <PhoneIcon className="h-3.5 w-3.5" /> SMS
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {recent.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Recent players
            </p>
            <div className="flex flex-wrap gap-1.5">
              {recent.map((mp) => {
                const already = alreadyAddedIds.has(mp.id);
                return (
                  <Button
                    key={mp.id}
                    type="button"
                    size="sm"
                    variant={already ? "secondary" : "outline"}
                    disabled={already || saving}
                    onClick={() => addExisting(mp)}
                    className="h-7 rounded-full px-2.5 text-xs"
                  >
                    {already ? "✓ " : "+ "}{mp.nickname}
                  </Button>
                );
              })}
            </div>
            <div className="my-2 flex items-center gap-2 text-[10px] uppercase tracking-wider text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
            </div>
          </div>
        )}
        {showManual && (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3 py-2">
            <Label htmlFor="manual-mode" className="text-sm">Enter phone too</Label>
            <Switch id="manual-mode" checked={mode === "manual"} onCheckedChange={(v) => setMode(v ? "manual" : "email")} />
          </div>

          <div>
            <Label htmlFor="mname">Nickname</Label>
            <Input id="mname" value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={24} placeholder="e.g. Yossi" />
          </div>

          {mode === "email" ? (
            <div>
              <Label htmlFor="memail">Email</Label>
              <Input id="memail" value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="player@email.com" />
              <p className="mt-1 text-[11px] text-muted-foreground">When they sign up with this email, they can claim their stats.</p>
            </div>
          ) : (
            <>
              <div>
                <Label htmlFor="mphone">Phone</Label>
                <PhoneInput value={phone} onChange={setPhone} placeholder="50 123 4567" />
                <p className="mt-1 text-[11px] text-muted-foreground">Used for WhatsApp/SMS contact.</p>
              </div>
              <div>
                <Label htmlFor="memail2">Email <span className="text-muted-foreground">(optional)</span></Label>
                <Input id="memail2" value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="player@email.com" />
              </div>
            </>
          )}
        </div>
        )}
        <DialogFooter className="flex-col gap-2 sm:flex-row sm:gap-2">
          <div className="grid grid-cols-2 gap-2 sm:contents">
            <Button variant="outline" onClick={() => setFromAppOpen(true)} className="w-full sm:w-auto min-w-0 px-2 h-auto py-2">
              <Users className="mr-1 h-4 w-4 shrink-0" />
              <span className="text-xs whitespace-normal leading-tight">From app</span>
            </Button>
            <Button variant="outline" onClick={importContact} className="w-full sm:w-auto min-w-0 px-2 h-auto py-2">
              <BookUser className="mr-1 h-4 w-4 shrink-0" />
              <span className="text-xs whitespace-normal leading-tight">From contacts</span>
            </Button>
            <Button variant={showManual ? "secondary" : "outline"} onClick={() => setShowManual((v) => !v)} className="w-full sm:w-auto min-w-0 px-2 h-auto py-2">
              <Pencil className="mr-1 h-4 w-4 shrink-0" />
              <span className="text-xs whitespace-normal leading-tight">Manual add</span>
            </Button>
            <ShareInviteButton
              inviteToken={inviteToken}
              whatsappGroupUrl={whatsappGroupUrl}
              fieldName={fieldName}
              label="Invite"
              ariaLabel="Open invite link"
              className="w-full sm:w-auto rounded-md px-2 text-xs h-auto py-2"
            />
          </div>
          {showManual && (
            <Button onClick={submit} disabled={saving} className="w-full sm:flex-1">{saving ? "Adding..." : "Add player"}</Button>
          )}
        </DialogFooter>
        <AddFromAppDialog
          open={fromAppOpen}
          onOpenChange={setFromAppOpen}
          fieldId={fieldId}
          onAdded={() => { onAdded(); }}
          autoApprove={autoApprove}
          adderParticipantId={myPid}
        />
      </DialogContent>
    </Dialog>
  );
}
