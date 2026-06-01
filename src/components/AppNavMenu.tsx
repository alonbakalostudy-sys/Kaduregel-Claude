import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Menu, Home as HomeIcon, UserPlus, CalendarClock, History, User as UserIcon, ArrowRight, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { ShareInviteButton } from "@/components/ShareInviteButton";

type NavField = {
  id: string;
  name: string;
  game_date: string;
  status: string;
  role: "admin" | "co-admin" | "collector" | "player" | "pending";
  approvedCount: number;
  invite_token: string | null;
  whatsapp_group_url: string | null;
};

export function AppNavMenu({
  currentFieldId,
  triggerClassName,
}: {
  currentFieldId?: string;
  triggerClassName?: string;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [upcoming, setUpcoming] = useState<NavField[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setLoading(true);
    (async () => {
      // 1. Fields I created + my participant rows (with roles)
      const [{ data: mine }, { data: myParts }] = await Promise.all([
        supabase.from("fields").select("id, name, game_date, status, created_by, invite_token, whatsapp_group_url").eq("created_by", user.id),
        supabase
          .from("field_participants")
          .select("field_id, status, is_co_admin, is_payment_collector")
          .eq("user_id", user.id)
          .in("status", ["approved", "pending"]),
      ]);

      const partIds = Array.from(new Set(((myParts as { field_id: string }[] | null) ?? []).map((p) => p.field_id)));
      type FRow = { id: string; name: string; game_date: string; status: string; created_by: string; invite_token: string | null; whatsapp_group_url: string | null };
      let participatingFields: FRow[] = [];
      if (partIds.length) {
        const { data: f } = await supabase
          .from("fields")
          .select("id, name, game_date, status, created_by, invite_token, whatsapp_group_url")
          .in("id", partIds);
        participatingFields = (f as FRow[]) ?? [];
      }

      // 2. Merge & dedupe by id
      const map = new Map<string, FRow>();
      ((mine as FRow[] | null) ?? []).forEach((f) => map.set(f.id, f));
      participatingFields.forEach((f) => { if (!map.has(f.id)) map.set(f.id, f); });
      const allFields = Array.from(map.values());
      const upcomingFields = allFields.filter((f) => f.status === "open" || f.status === "live");

      if (upcomingFields.length === 0) {
        setUpcoming([]);
        setLoading(false);
        return;
      }

      // 3. Fetch approved-participant counts per field
      const ids = upcomingFields.map((f) => f.id);
      const { data: counts } = await supabase
        .from("field_participants")
        .select("field_id, status")
        .in("field_id", ids)
        .eq("status", "approved");
      const countByField: Record<string, number> = {};
      ((counts as { field_id: string }[] | null) ?? []).forEach((c) => {
        countByField[c.field_id] = (countByField[c.field_id] ?? 0) + 1;
      });

      // 4. Resolve my role per field
      const partByField: Record<string, { is_co_admin: boolean; is_payment_collector: boolean; status: string }> = {};
      ((myParts as { field_id: string; is_co_admin: boolean; is_payment_collector: boolean; status: string }[] | null) ?? []).forEach((p) => {
        partByField[p.field_id] = { is_co_admin: p.is_co_admin, is_payment_collector: p.is_payment_collector, status: p.status };
      });

      const out: NavField[] = upcomingFields.map((f) => {
        let role: NavField["role"] = "player";
        if (f.created_by === user.id) role = "admin";
        else if (partByField[f.id]?.status === "pending") role = "pending";
        else if (partByField[f.id]?.is_co_admin) role = "co-admin";
        else if (partByField[f.id]?.is_payment_collector) role = "collector";
        return {
          id: f.id,
          name: f.name,
          game_date: f.game_date,
          status: f.status,
          role,
          approvedCount: countByField[f.id] ?? 0,
          invite_token: f.invite_token ?? null,
          whatsapp_group_url: f.whatsapp_group_url ?? null,
        };
      }).sort((a, b) => a.game_date.localeCompare(b.game_date));

      setUpcoming(out);
      setLoading(false);
    })();
  }, [open, user]);

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  const roleBadge = (role: NavField["role"]) => {
    if (role === "admin") return <Badge className="bg-primary text-primary-foreground text-[9px]">ADMIN</Badge>;
    if (role === "co-admin") return <Badge className="bg-accent text-accent-foreground text-[9px]">CO</Badge>;
    if (role === "collector") return <Badge className="bg-warning text-warning-foreground text-[9px]">PAY</Badge>;
    if (role === "pending") return <Badge className="bg-warning text-warning-foreground text-[9px]">PENDING</Badge>;
    return null;
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("h-9 w-9", triggerClassName)}
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-80 overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>
        <div className="mt-4 space-y-1">
          <button onClick={() => go("/")} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-muted">
            <HomeIcon className="h-4 w-4" /> Home
          </button>
          <button onClick={() => go("/profile")} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-muted">
            <UserIcon className="h-4 w-4" /> Profile
          </button>
          <button onClick={() => go("/profile?tab=friends")} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-muted">
            <UserPlus className="h-4 w-4" /> Add friend
          </button>
        </div>

        <div className="mt-6">
          <p className="flex items-center gap-2 px-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            <CalendarClock className="h-3.5 w-3.5" /> Registered fields
          </p>
          <div className="mt-2 space-y-1">
            {loading ? (
              <p className="px-3 py-2 text-xs text-muted-foreground">Loading…</p>
            ) : upcoming.length === 0 ? (
              <p className="px-3 py-2 text-xs text-muted-foreground">None upcoming</p>
            ) : (
              upcoming.map((f) => {
                const isLive = f.status === "live";
                const isCurrent = f.id === currentFieldId;
                return (
                  <div
                    key={f.id}
                    className={cn(
                      "flex w-full items-start gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted",
                      isCurrent && "bg-muted opacity-60"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => !isCurrent && go(`/field/${f.id}`)}
                      disabled={isCurrent}
                      className="flex flex-1 min-w-0 flex-col gap-1 text-left disabled:cursor-default"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{f.name}</span>
                        {isLive && <Badge className="bg-success text-success-foreground text-[9px]">LIVE</Badge>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                        {roleBadge(f.role)}
                        <span>
                          {(() => {
                            const d = new Date(f.game_date);
                            const dd = String(d.getDate()).padStart(2, "0");
                            const mm = String(d.getMonth() + 1).padStart(2, "0");
                            const hh = String(d.getHours()).padStart(2, "0");
                            const mi = String(d.getMinutes()).padStart(2, "0");
                            return `${dd}/${mm} ${hh}:${mi}`;
                          })()}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <Users className="h-3 w-3" /> {f.approvedCount}
                        </span>
                      </div>
                    </button>
                    <ShareInviteButton
                      inviteToken={f.invite_token}
                      whatsappGroupUrl={f.whatsapp_group_url}
                      fieldName={f.name}
                      className="shrink-0 text-muted-foreground hover:text-foreground"
                    />
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="mt-6">
          <button
            onClick={() => go("/field-history")}
            className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted"
          >
            <span className="inline-flex items-center gap-2">
              <History className="h-4 w-4" /> Field history
            </span>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
