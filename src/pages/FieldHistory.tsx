import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, History as HistoryIcon } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { ShareInviteButton } from "@/components/ShareInviteButton";

type Row = {
  id: string;
  name: string;
  game_date: string;
  status: string;
  invite_token: string | null;
  whatsapp_group_url: string | null;
};

const FIELD_COLS = "id, name, game_date, status, invite_token, whatsapp_group_url";

export default function FieldHistory() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      const [{ data: parts }, { data: mine }] = await Promise.all([
        supabase.from("field_participants").select("field_id").eq("user_id", user.id),
        supabase.from("fields").select(FIELD_COLS).eq("created_by", user.id),
      ]);
      const partIds = Array.from(new Set((parts ?? []).map((p) => p.field_id)));
      let participating: Row[] = [];
      if (partIds.length) {
        const { data: f } = await supabase.from("fields").select(FIELD_COLS).in("id", partIds);
        participating = (f as Row[]) ?? [];
      }
      const map = new Map<string, Row>();
      [...((mine as Row[]) ?? []), ...participating].forEach((f) => map.set(f.id, f));
      const past = Array.from(map.values())
        .filter((f) => f.status === "closed" || f.status === "finished")
        .sort((a, b) => b.game_date.localeCompare(a.game_date));
      setRows(past);
      setLoading(false);
    })();
  }, [user]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon"><Link to="/"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <h1 className="font-display text-2xl flex items-center gap-2"><HistoryIcon className="h-5 w-5" /> Field history</h1>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-border bg-card/50 p-8 text-center">
          <p className="text-4xl">📜</p>
          <p className="mt-2 font-display text-xl">No past fields</p>
          <p className="text-sm text-muted-foreground">Closed and finished fields will appear here.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((f) => (
            <li key={f.id} className="flex items-stretch gap-2 rounded-2xl bg-card pr-2 shadow-card transition hover:bg-muted/40">
              <Link
                to={`/field/${f.id}`}
                className="block flex-1 min-w-0 p-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate font-display text-base">{f.name}</p>
                  <span className="text-[11px] text-muted-foreground">
                    {format(new Date(f.game_date), "MMM d, yyyy")}
                  </span>
                </div>
              </Link>
              <div className="flex items-center">
                <ShareInviteButton
                  inviteToken={f.invite_token}
                  whatsappGroupUrl={f.whatsapp_group_url}
                  fieldName={f.name}
                  className="text-muted-foreground hover:text-foreground"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
