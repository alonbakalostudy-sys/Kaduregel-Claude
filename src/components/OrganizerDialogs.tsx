import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { MessageCircle, Phone, Copy, Link as LinkIcon } from "lucide-react";
import { whatsappLink, smsLink } from "@/lib/contacts";
import { pushNotifications } from "@/lib/notifications";
import { format } from "date-fns";

type Target = {
  participantId: string;
  name: string;
  phone: string | null;
  userId?: string | null;
};

export function RemindersDialog({
  open, onOpenChange, kind, targets, fieldId, fieldName, fieldDate, onMarked,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  kind: "confirm" | "pay";
  targets: Target[];
  fieldId: string;
  fieldName: string;
  fieldDate: string;
  onMarked: () => void;
}) {
  const dateStr = format(new Date(fieldDate), "EEE MMM d, HH:mm");
  const message =
    kind === "confirm"
      ? `Hey! Quick reminder to confirm you're playing in ${fieldName} on ${dateStr} ⚽ Tap ✅ in the app please 🙏`
      : `Hey! Friendly reminder about payment for ${fieldName} on ${dateStr} 💰 Thanks!`;

  const markAll = async () => {
    const ids = targets.map((t) => t.participantId);
    if (ids.length === 0) return;
    const patch = kind === "confirm"
      ? { reminded_confirm_at: new Date().toISOString() }
      : { reminded_pay_at: new Date().toISOString() };
    const { error } = await supabase
      .from("field_participants")
      .update(patch)
      .in("id", ids);
    if (error) { toast.error(error.message); return; }

    // Also push in-app notifications to real users (manual players have no inbox).
    const notifs = targets
      .filter((t) => t.userId)
      .map((t) => ({
        user_id: t.userId!,
        field_id: fieldId,
        kind: kind === "confirm" ? ("reminder_confirm" as const) : ("reminder_pay" as const),
        title: kind === "confirm" ? `Confirm you're playing` : `Payment reminder`,
        body: `${fieldName} · ${dateStr}`,
        link: `/field/${fieldId}`,
      }));
    await pushNotifications(notifs);

    toast.success(`Reminded ${ids.length}${notifs.length ? ` (${notifs.length} in-app)` : ""}`);
    onMarked();
    onOpenChange(false);
  };


  const withPhone = targets.filter((t) => t.phone);
  const withoutPhone = targets.filter((t) => !t.phone);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            Remind to {kind === "confirm" ? "confirm" : "pay"}
          </DialogTitle>
        </DialogHeader>
        {targets.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Everyone is already {kind === "confirm" ? "confirmed" : "paid"} 🎉
          </p>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl bg-muted/50 p-3 text-xs">
              <p className="mb-1 font-bold">Message preview:</p>
              <p className="text-muted-foreground">{message}</p>
            </div>
            {withPhone.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Tap to send ({withPhone.length})
                </p>
                {withPhone.map((t) => (
                  <div key={t.participantId} className="flex items-center gap-2 rounded-lg bg-card p-2 shadow-sm">
                    <span className="flex-1 truncate text-sm font-medium">{t.name}</span>
                    <Button asChild size="sm" variant="outline" className="h-8 bg-success/10 hover:bg-success/20">
                      <a href={whatsappLink(t.phone!, message)} target="_blank" rel="noreferrer">
                        <MessageCircle className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                    <Button asChild size="sm" variant="outline" className="h-8">
                      <a href={smsLink(t.phone!, message)}>
                        <Phone className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {withoutPhone.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-warning/40 bg-warning/10 p-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-warning">
                  No phone on file ({withoutPhone.length})
                </p>
                <p className="text-[11px] text-muted-foreground">
                  These players will only see the in-app reminder banner.
                </p>
                <ul className="text-xs">
                  {withoutPhone.map((t) => <li key={t.participantId}>• {t.name}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}
        <DialogFooter className="flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="w-full sm:w-auto">Close</Button>
          <Button onClick={markAll} disabled={targets.length === 0} className="w-full sm:flex-1">
            Mark all {targets.length} as reminded
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const FIELD_DEFAULTS_KEY = "fieldCreateDefaults";

export function EditFieldDialog({
  open, onOpenChange, fieldId, currentName, currentDate, currentLocation, currentVisibility,
  currentWhatsappGroupUrl, currentDesiredPlayerCount, inviteToken, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  fieldId: string;
  currentName: string;
  currentDate: string;
  currentLocation: string | null;
  currentVisibility?: "friends" | "public";
  currentWhatsappGroupUrl?: string | null;
  currentDesiredPlayerCount?: number | null;
  inviteToken?: string;
  onSaved: () => void;
}) {
  const [name, setName] = useState(currentName);
  const [date, setDate] = useState(currentDate.slice(0, 16));
  const [location, setLocation] = useState(currentLocation ?? "");
  const [isPublic, setIsPublic] = useState((currentVisibility ?? "friends") === "public");
  const [whatsappGroup, setWhatsappGroup] = useState(currentWhatsappGroupUrl ?? "");
  const [desiredCount, setDesiredCount] = useState<string>(
    currentDesiredPlayerCount ? String(currentDesiredPlayerCount) : "",
  );
  const [saving, setSaving] = useState(false);

  const inviteUrl = inviteToken ? `${window.location.origin}/join/${inviteToken}` : "";
  const copyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast.success("Invite link copied");
    } catch {
      toast.error("Couldn't copy — long-press to select");
    }
  };

  const save = async () => {
    if (name.trim().length < 2) return toast.error("Name too short");
    setSaving(true);
    const willResetConfirm =
      name.trim() !== currentName || new Date(date).toISOString() !== new Date(currentDate).toISOString();
    const wa = whatsappGroup.trim() || null;
    const desiredNum = desiredCount.trim() ? Math.max(2, Math.min(99, Number(desiredCount))) : null;
    const { error } = await supabase
      .from("fields")
      .update({
        name: name.trim(),
        game_date: new Date(date).toISOString(),
        location: location.trim() || null,
        visibility: isPublic ? "public" : "friends",
        whatsapp_group_url: wa,
        desired_player_count: desiredNum,
      } as never)
      .eq("id", fieldId);
    setSaving(false);
    if (error) return toast.error(error.message);
    // Persist as defaults for this admin's next field
    try {
      const cur = JSON.parse(localStorage.getItem(FIELD_DEFAULTS_KEY) || "{}");
      localStorage.setItem(FIELD_DEFAULTS_KEY, JSON.stringify({
        ...cur,
        name: name.trim(),
        location: location.trim() || "",
        whatsapp_group_url: wa ?? "",
        desired_player_count: desiredNum ?? undefined,
      }));
    } catch { /* noop */ }
    if (willResetConfirm) toast.success("Saved — confirmations cleared (date/name changed)");
    else toast.success("Saved");
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Edit field</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="fname">Name</Label>
            <Input id="fname" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          </div>
          <div>
            <Label htmlFor="fdate">Date & time</Label>
            <Input id="fdate" type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="floc">Location <span className="text-muted-foreground">(optional)</span></Label>
            <Input id="floc" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={80} />
          </div>
          <div>
            <Label htmlFor="fwa">WhatsApp group link <span className="text-muted-foreground">(optional)</span></Label>
            <Input id="fwa" value={whatsappGroup} onChange={(e) => setWhatsappGroup(e.target.value)} placeholder="https://chat.whatsapp.com/..." />
          </div>
          <div>
            <Label htmlFor="fdp">Desired player count <span className="text-muted-foreground">(optional)</span></Label>
            <Input id="fdp" type="number" min={2} max={99} value={desiredCount} onChange={(e) => setDesiredCount(e.target.value)} placeholder="e.g. 12" />
            <p className="mt-1 text-[11px] text-muted-foreground">When the list is full, new joiners go to the waiting list.</p>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3 py-2">
            <div>
              <Label htmlFor="vis-public" className="text-sm">Public field</Label>
              <p className="text-[11px] text-muted-foreground">
                Off (default): only your friends and approved players can see it.<br />On: anyone in the app can find it.
              </p>
            </div>
            <Switch id="vis-public" checked={isPublic} onCheckedChange={setIsPublic} />
          </div>
          {inviteUrl && (
            <div className="rounded-xl border border-border bg-muted/30 p-2.5">
              <p className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <LinkIcon className="h-3 w-3" /> Invite link
              </p>
              <p className="mb-2 break-all font-mono text-[11px]">{inviteUrl}</p>
              <Button type="button" size="sm" variant="outline" onClick={copyInvite} className="w-full">
                <Copy className="mr-1 h-3.5 w-3.5" />Copy invite link
              </Button>
            </div>
          )}
          <p className="rounded-lg bg-warning/10 p-2 text-[11px] text-foreground">
            ⚠️ Changing the name or date will reset every player's ✅ confirmed status.
          </p>
        </div>
        <DialogFooter className="sticky bottom-0 -mx-6 -mb-6 mt-2 flex-col gap-2 border-t border-border bg-background px-6 py-3 sm:flex-row">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="w-full sm:w-auto">Cancel</Button>
          <Button onClick={save} disabled={saving} className="w-full sm:flex-1">{saving ? "Saving..." : "Save changes"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
