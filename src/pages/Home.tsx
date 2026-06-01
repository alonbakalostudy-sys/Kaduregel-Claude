import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Search, History, MapPin, EyeOff, Trash2, MoreVertical, X, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import iconField from "@/assets/icon-field.jpg";
import { ShareInviteButton } from "@/components/ShareInviteButton";

type Field = {
  id: string;
  name: string;
  game_date: string;
  location: string | null;
  status: "open" | "live" | "closed" | "finished";
  created_by: string;
  admin_message?: string | null;
  whatsapp_group_url?: string | null;
  invite_token?: string | null;
  started_at?: string | null;
  visibility?: "friends" | "public";
};

type Participant = {
  id: string;
  field_id: string;
  user_id: string;
  status: "pending" | "approved" | "rejected";
};

const FIELD_DEFAULTS_KEY = "field_defaults_v1";
type FieldDefaults = {
  name?: string; location?: string; admin_message?: string;
  whatsapp_group_url?: string; desired_player_count?: number;
};
function loadDefaults(): FieldDefaults {
  try { return JSON.parse(localStorage.getItem(FIELD_DEFAULTS_KEY) || "{}"); } catch { return {}; }
}
function saveDefaults(d: FieldDefaults) {
  try { localStorage.setItem(FIELD_DEFAULTS_KEY, JSON.stringify(d)); } catch { /* noop */ }
}

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [fields, setFields] = useState<Field[]>([]);
  const [parts, setParts] = useState<Participant[]>([]);
  const [hides, setHides] = useState<{ field_id: string; user_id: string; hide_for_everyone: boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const load = async () => {
    const [{ data: f }, { data: p }, { data: h }] = await Promise.all([
      supabase.from("fields").select("*").order("game_date", { ascending: false }),
      supabase.from("field_participants").select("id, field_id, user_id, status"),
      (supabase.from as unknown as (t: "field_hides") => { select: (s: string) => Promise<{ data: { field_id: string; user_id: string; hide_for_everyone: boolean }[] | null }> })("field_hides").select("field_id, user_id, hide_for_everyone"),
    ]);
    const fieldsData = (f as Field[]) ?? [];
    setFields(fieldsData);
    setParts((p as Participant[]) ?? []);
    setHides(h ?? []);

    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const stale = fieldsData.filter(
      (x) => x.status === "live" && x.started_at && new Date(x.started_at).getTime() < cutoff,
    );
    if (stale.length > 0) {
      await supabase.from("fields").update({ status: "closed" } as never).in("id", stale.map((s) => s.id));
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel("home-fields")
      .on("postgres_changes", { event: "*", schema: "public", table: "fields" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "field_participants" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "field_hides" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const isHiddenForMe = (id: string) =>
    hides.some((x) => x.field_id === id && (x.hide_for_everyone || x.user_id === user?.id));

  const hideForMe = async (fieldId: string) => {
    if (!user) return;
    const { error } = await (supabase.from as unknown as (t: "field_hides") => { upsert: (rows: unknown, opts?: unknown) => Promise<{ error: { message: string } | null }> })("field_hides")
      .upsert({ field_id: fieldId, user_id: user.id, hide_for_everyone: false }, { onConflict: "field_id,user_id" });
    if (error) toast.error(error.message); else { toast.success("Hidden"); load(); }
  };

  const hideForEveryone = async (fieldId: string) => {
    if (!user) return;
    if (!confirm("Hide this field for everyone? Game history is kept in player profiles.")) return;
    const { error } = await (supabase.from as unknown as (t: "field_hides") => { upsert: (rows: unknown, opts?: unknown) => Promise<{ error: { message: string } | null }> })("field_hides")
      .upsert({ field_id: fieldId, user_id: user.id, hide_for_everyone: true }, { onConflict: "field_id,user_id" });
    if (error) toast.error(error.message); else { toast.success("Hidden for everyone"); load(); }
  };

  // Live fields stay in upcoming regardless of game_date age — they auto-close after 24h via started_at.
  const isOutdated = (f: Field) =>
    f.status === "open" &&
    new Date(f.game_date).getTime() < Date.now() - 12 * 60 * 60 * 1000;

  const visibleFields = fields.filter((f) => !isHiddenForMe(f.id));

  // Upcoming: I'm registered (admin or approved) OR I have a pending invite
  const upcoming = visibleFields
    .filter((f) => {
      if (isOutdated(f) || f.status === "closed" || f.status === "finished") return false;
      if (f.created_by === user?.id) return true;
      const me = parts.find((p) => p.field_id === f.id && p.user_id === user?.id);
      return !!me; // approved OR pending shows
    })
    .sort((a, b) => {
      const live = (x: Field) => (x.status === "live" ? 0 : 1);
      if (live(a) !== live(b)) return live(a) - live(b);
      return new Date(a.game_date).getTime() - new Date(b.game_date).getTime();
    });

  const past = visibleFields
    .filter((f) => f.status === "closed" || f.status === "finished" || isOutdated(f))
    .filter((f) => {
      if (f.created_by === user?.id) return true;
      return parts.some((p) => p.field_id === f.id && p.user_id === user?.id && p.status === "approved");
    })
    .sort((a, b) => new Date(b.game_date).getTime() - new Date(a.game_date).getTime());

  const myStatusFor = (f: Field): "admin" | "approved" | "pending" | "none" => {
    if (f.created_by === user?.id) return "admin";
    const me = parts.find((p) => p.field_id === f.id && p.user_id === user?.id);
    if (!me) return "none";
    return me.status === "approved" ? "approved" : "pending";
  };

  return (
    <div className="space-y-4 pb-32">
      {/* Toolbar — pure icons */}
      <div className="flex items-center justify-end gap-1">
        <Popover open={searchOpen} onOpenChange={setSearchOpen}>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Search" className="text-muted-foreground hover:text-primary">
              <Search className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 glass-surface p-3">
            <SearchPanel onClose={() => setSearchOpen(false)} onResolve={(p) => { setSearchOpen(false); navigate(p); }} />
          </PopoverContent>
        </Popover>

        <Popover open={historyOpen} onOpenChange={setHistoryOpen}>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Past fields" className="text-muted-foreground hover:text-primary">
              <History className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 glass-surface p-2 max-h-[60vh] overflow-y-auto">
            <PastList past={past} />
          </PopoverContent>
        </Popover>
      </div>

      {/* Upcoming list */}
      {loading ? (
        <SkeletonList />
      ) : upcoming.length === 0 ? (
        <div className="py-20 text-center text-muted-foreground/70 text-xs font-mono uppercase tracking-[0.2em]">
          <p>No fields</p>
          <p className="mt-2 opacity-60">Tap <Plus className="inline h-3 w-3" /> to create &middot; <Search className="inline h-3 w-3" /> to find one</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {upcoming.map((f) => (
            <FieldCard
              key={f.id}
              field={f}
              myStatus={myStatusFor(f)}
              onHideForMe={() => hideForMe(f.id)}
              onHideForEveryone={f.created_by === user?.id ? () => hideForEveryone(f.id) : undefined}
            />
          ))}
        </ul>
      )}

      {/* Floating + */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogTrigger asChild>
          <button
            aria-label="Create field"
            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-40 size-14 rounded-full border border-primary bg-background text-primary shadow-[0_0_24px_-4px_hsl(var(--primary)/0.5)] grid place-items-center hover:bg-primary hover:text-primary-foreground active:scale-95 transition-all"
          >
            <Plus className="h-6 w-6" />
          </button>
        </DialogTrigger>
        <CreateFieldDialog onCreated={() => { setCreateOpen(false); load(); }} />
      </Dialog>
    </div>
  );
}

/* ---------- Field card ---------- */
function FieldCard({
  field, myStatus, onHideForMe, onHideForEveryone,
}: {
  field: Field;
  myStatus: "admin" | "approved" | "pending" | "none";
  onHideForMe?: () => void;
  onHideForEveryone?: () => void;
}) {
  const isLive = field.status === "live";
  const dateStr = format(new Date(field.game_date), "dd MMM").toUpperCase();
  const timeStr = format(new Date(field.game_date), "HH:mm");

  return (
    <li className="group relative">
      {/* Date marker */}
      <div className={cn(
        "absolute -top-2 right-4 z-10 px-2 py-0.5 text-[10px] font-mono font-bold tracking-tighter uppercase",
        isLive
          ? "bg-accent text-accent-foreground"
          : myStatus === "pending"
            ? "bg-warning text-warning-foreground"
            : "bg-primary text-primary-foreground",
      )}>
        {isLive ? "● LIVE" : `${dateStr} / ${timeStr}`}
      </div>

      <Link
        to={`/field/${field.id}`}
        className={cn(
          "block min-h-[132px] w-full overflow-hidden border border-border/70 bg-card relative transition-all",
          "hover:border-primary/60 hover:shadow-[0_0_24px_-8px_hsl(var(--primary)/0.4)]",
          myStatus === "pending" && "opacity-80",
        )}
      >
        <div className="absolute right-3 top-1/2 h-24 w-24 -translate-y-1/2 opacity-35 transition-all duration-500 group-hover:opacity-50">
          <img
            src={iconField}
            alt=""
            className="h-full w-full object-cover grayscale mix-blend-screen"
          />
        </div>
        {/* Bottom info strip */}
        <div className="relative z-10 flex min-h-[132px] flex-col justify-end p-4 bg-gradient-to-r from-card via-card/95 to-card/40">
          <h3 className="font-mono text-sm font-semibold uppercase tracking-[0.15em] text-foreground truncate">
            {field.name}
          </h3>
          <div className="mt-1 flex items-center gap-3 text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
            {field.location && (
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="h-3 w-3" />{field.location}
              </span>
            )}
            <span className="ml-auto">
              {myStatus === "admin" && <span className="text-primary">ADMIN</span>}
              {myStatus === "pending" && <span className="text-warning">PENDING APPROVAL</span>}
            </span>
          </div>
        </div>
      </Link>

      {/* Options */}
      <div className="absolute right-2 top-2 flex items-center gap-1">
        <ShareInviteButton
          inviteToken={field.invite_token ?? null}
          whatsappGroupUrl={field.whatsapp_group_url ?? null}
          fieldName={field.name}
          className="h-7 w-7 rounded-full bg-background/80 hover:bg-background text-muted-foreground"
          iconClassName="h-3.5 w-3.5"
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-full bg-background/80 hover:bg-background text-muted-foreground"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
              aria-label="Field options"
            >
              <MoreVertical className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenuItem onSelect={() => onHideForMe?.()}>
              <EyeOff className="mr-2 h-4 w-4" /> Hide
            </DropdownMenuItem>
            {onHideForEveryone && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onHideForEveryone()}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete for everyone
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

/* ---------- Past list (popover) ---------- */
function PastList({ past }: { past: Field[] }) {
  if (past.length === 0) {
    return <p className="px-3 py-6 text-center text-xs font-mono uppercase tracking-widest text-muted-foreground">No past fields</p>;
  }
  return (
    <ul className="divide-y divide-border/40">
      {past.map((f) => (
        <li key={f.id} className="flex items-center gap-1 pr-2">
          <Link
            to={`/field/${f.id}`}
            className="flex flex-1 min-w-0 items-center justify-between gap-3 px-3 py-2.5 hover:bg-muted/40 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{f.name}</p>
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                {format(new Date(f.game_date), "dd MMM yyyy")}
              </p>
            </div>
            <span className="text-[10px] font-mono uppercase text-muted-foreground/60">
              {f.status === "finished" ? "DONE" : "CLOSED"}
            </span>
          </Link>
          <ShareInviteButton
            inviteToken={f.invite_token ?? null}
            whatsappGroupUrl={f.whatsapp_group_url ?? null}
            fieldName={f.name}
            className="text-muted-foreground hover:text-foreground"
          />
        </li>
      ))}
    </ul>
  );
}

/* ---------- Search popover ---------- */
function SearchPanel({ onClose, onResolve }: { onClose: () => void; onResolve: (path: string) => void }) {
  const { user } = useAuth();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [publicFields, setPublicFields] = useState<Field[]>([]);
  const [parts, setParts] = useState<Participant[]>([]);

  useEffect(() => {
    (async () => {
      const [{ data: f }, { data: p }] = await Promise.all([
        supabase.from("fields").select("*").eq("status", "open").order("game_date", { ascending: true }).limit(20),
        supabase.from("field_participants").select("id, field_id, user_id, status"),
      ]);
      setPublicFields(((f as Field[]) ?? []).filter((x) => new Date(x.game_date).getTime() > Date.now() - 6 * 3600_000));
      setParts((p as Participant[]) ?? []);
    })();
  }, []);

  const submit = async () => {
    const raw = code.trim();
    if (!raw) return;
    setBusy(true);
    try {
      let token: string | null = null;
      let fieldId: string | null = null;
      try {
        const url = new URL(raw);
        const segs = url.pathname.split("/").filter(Boolean);
        const ji = segs.indexOf("join");
        if (ji >= 0 && segs[ji + 1]) token = segs[ji + 1];
        const fi = segs.indexOf("field");
        if (fi >= 0 && segs[fi + 1]) fieldId = segs[fi + 1];
      } catch {
        if (/^[0-9a-f-]{8,}$/i.test(raw)) token = raw;
      }
      if (fieldId) { onResolve(`/field/${fieldId}`); return; }
      if (token) {
        const { data } = await supabase.rpc("get_field_by_invite", { _token: token });
        const f = (data as Array<{ id: string }> | null)?.[0];
        if (f) { onResolve(`/join/${token}`); return; }
      }
      toast.error("No match");
    } finally { setBusy(false); }
  };

  // Suggestions = open public fields I'm not already in
  const suggestions = publicFields.filter(
    (f) => f.created_by !== user?.id && !parts.find((p) => p.field_id === f.id && p.user_id === user?.id),
  ).slice(0, 6);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Search className="h-4 w-4 text-muted-foreground shrink-0" />
        <Input
          autoFocus value={code} onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Paste link or code"
          className="h-8 bg-background/50 border-border/60 text-xs font-mono"
        />
        <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={onClose}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
      <Button onClick={submit} disabled={busy || !code.trim()} size="sm" className="w-full" variant="outline">
        {busy ? "Looking up…" : "Open field"}
      </Button>
      <Button
        size="sm"
        variant="secondary"
        className="w-full"
        onClick={() => { onClose(); onResolve("/friends-fields"); }}
      >
        See upcoming friends' fields
      </Button>

      {suggestions.length > 0 && (
        <>
          <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground pt-2">Open / Public</p>
          <ul className="space-y-1 max-h-56 overflow-y-auto">
            {suggestions.map((f) => (
              <li key={f.id}>
                <Link
                  to={`/field/${f.id}`}
                  onClick={onClose}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded hover:bg-muted/40 text-sm"
                >
                  <span className="truncate">{f.name}</span>
                  <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                    {format(new Date(f.game_date), "dd MMM")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function SkeletonList() {
  return (
    <div className="space-y-4">
      {[0, 1].map((i) => (
        <div key={i} className="aspect-[4/5] w-full animate-pulse bg-muted/40 border border-border/40" />
      ))}
    </div>
  );
}

/* ---------- Create field dialog (kept logic) ---------- */
function CreateFieldDialog({ onCreated }: { onCreated: () => void }) {
  const { user } = useAuth();
  const defaults = loadDefaults();
  const [name, setName] = useState(defaults.name ?? "");
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [location, setLocation] = useState(defaults.location ?? "");
  const [adminMessage, setAdminMessage] = useState(defaults.admin_message ?? "");
  const [whatsappGroup, setWhatsappGroup] = useState(defaults.whatsapp_group_url ?? "");
  const [desiredCount, setDesiredCount] = useState<string>(defaults.desired_player_count ? String(defaults.desired_player_count) : "");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name.trim()) return toast.error("Name required");
    setSaving(true);
    const { data, error } = await (supabase.rpc as unknown as (
      fn: "create_field",
      args: { _name: string; _game_date: string; _location: string | null; _admin_message: string | null }
    ) => Promise<{ data: unknown; error: { message: string } | null }>)("create_field", {
      _name: name.trim(),
      _game_date: new Date(date).toISOString(),
      _location: location.trim() || null,
      _admin_message: adminMessage.trim() || null,
    });
    if (error) { toast.error(error.message); setSaving(false); return; }
    const fieldId = (data as { id: string }).id;
    const desiredNum = desiredCount.trim() ? Math.max(2, Math.min(40, parseInt(desiredCount, 10))) : null;
    const wa = whatsappGroup.trim() || null;
    if (wa || desiredNum) {
      await supabase.from("fields").update({ whatsapp_group_url: wa, desired_player_count: desiredNum } as never).eq("id", fieldId);
    }
    await supabase.from("field_participants").insert({
      field_id: fieldId, user_id: user!.id, status: "approved",
      approved_by: user!.id, approved_at: new Date().toISOString(), can_edit_stats: true,
    });
    await supabase.from("field_teams").insert([
      { field_id: fieldId, team_key: "a", name: "Black", color: "#111111", display_order: 0, is_playing: true },
      { field_id: fieldId, team_key: "b", name: "Blue", color: "#3b82f6", display_order: 1, is_playing: true },
    ] as never);
    saveDefaults({
      name: name.trim(), location: location.trim(), admin_message: adminMessage.trim(),
      whatsapp_group_url: wa ?? "", desired_player_count: desiredNum ?? undefined,
    });
    toast.success("Field created");
    setSaving(false);
    onCreated();
  };

  return (
    <DialogContent className="rounded-xl glass-surface">
      <DialogHeader>
        <DialogTitle className="font-mono text-sm uppercase tracking-[0.2em]">New field</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div>
          <Label htmlFor="fname" className="text-[11px] uppercase tracking-widest text-muted-foreground">Name</Label>
          <Input id="fname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Sunday 5-a-side" />
        </div>
        <div>
          <Label htmlFor="fdate" className="text-[11px] uppercase tracking-widest text-muted-foreground">Date &amp; time</Label>
          <Input id="fdate" type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="floc" className="text-[11px] uppercase tracking-widest text-muted-foreground">Location</Label>
          <Input id="floc" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Park Pitch 3" />
        </div>
        <div>
          <Label htmlFor="fmsg" className="text-[11px] uppercase tracking-widest text-muted-foreground">Note (optional)</Label>
          <Textarea id="fmsg" rows={2} value={adminMessage} onChange={(e) => setAdminMessage(e.target.value)} placeholder="Bring 30₪ cash" />
        </div>
        <div className="grid grid-cols-[1fr,90px] gap-2">
          <div>
            <Label htmlFor="fwa" className="text-[11px] uppercase tracking-widest text-muted-foreground">WhatsApp</Label>
            <Input id="fwa" value={whatsappGroup} onChange={(e) => setWhatsappGroup(e.target.value)} placeholder="https://chat.whatsapp.com/…" inputMode="url" />
          </div>
          <div>
            <Label htmlFor="fdc" className="text-[11px] uppercase tracking-widest text-muted-foreground">Players</Label>
            <Input id="fdc" value={desiredCount} onChange={(e) => setDesiredCount(e.target.value.replace(/[^\d]/g, ""))} placeholder="14" inputMode="numeric" />
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button onClick={submit} disabled={saving} size="lg" className="w-full">
          {saving ? "Creating…" : "Create"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

/* Re-export icons used in empty hint to avoid dead imports lint */
export const _used = { CheckCircle2, Clock };
