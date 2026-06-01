import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, MapPin, Users } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";

type Field = {
  id: string;
  name: string;
  game_date: string;
  location: string | null;
  created_by: string;
  status: string;
  visibility?: "friends" | "public";
};

type Profile = { id: string; nickname: string; avatar_url: string | null };

export default function FriendsFields() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [fields, setFields] = useState<Field[]>([]);
  const [hosts, setHosts] = useState<Record<string, Profile>>({});
  const [sharedCount, setSharedCount] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);

      // 1) Fields where I'm an approved participant
      const { data: mine } = await supabase
        .from("field_participants")
        .select("field_id")
        .eq("user_id", user.id)
        .eq("status", "approved");
      const myFieldIds = Array.from(new Set((mine ?? []).map((r) => r.field_id))).filter(Boolean);

      // 2) Other approved participants in those fields = past teammates
      const teammateIds = new Set<string>();
      const sharedByUser: Record<string, Set<string>> = {};
      if (myFieldIds.length > 0) {
        const { data: mates } = await supabase
          .from("field_participants")
          .select("user_id, field_id")
          .in("field_id", myFieldIds)
          .eq("status", "approved");
        for (const m of mates ?? []) {
          if (!m.user_id || m.user_id === user.id) continue;
          teammateIds.add(m.user_id);
          if (!sharedByUser[m.user_id]) sharedByUser[m.user_id] = new Set();
          sharedByUser[m.user_id].add(m.field_id);
        }
      }

      // 3) Upcoming open fields hosted by those teammates (RLS filters what I can see)
      let upcoming: Field[] = [];
      if (teammateIds.size > 0) {
        const cutoff = new Date(Date.now() - 6 * 3600_000).toISOString();
        const { data: f } = await supabase
          .from("fields")
          .select("id, name, game_date, location, created_by, status, visibility")
          .in("created_by", Array.from(teammateIds))
          .eq("status", "open")
          .gte("game_date", cutoff)
          .order("game_date", { ascending: true })
          .limit(50);
        upcoming = ((f as Field[]) ?? []).filter((x) => x.created_by !== user.id);
      }

      // 4) Exclude fields I'm already participating in
      let excludeSet = new Set<string>();
      if (upcoming.length > 0) {
        const { data: myParts } = await supabase
          .from("field_participants")
          .select("field_id")
          .eq("user_id", user.id)
          .in("field_id", upcoming.map((f) => f.id));
        excludeSet = new Set((myParts ?? []).map((r) => r.field_id));
      }
      const filtered = upcoming.filter((f) => !excludeSet.has(f.id));

      // 5) Host profiles
      const hostMap: Record<string, Profile> = {};
      const hostIds = Array.from(new Set(filtered.map((f) => f.created_by)));
      if (hostIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, nickname, avatar_url")
          .in("id", hostIds);
        for (const p of (profs as Profile[]) ?? []) hostMap[p.id] = p;
      }

      // 6) Shared match counts per host
      const counts: Record<string, number> = {};
      for (const [uid, set] of Object.entries(sharedByUser)) counts[uid] = set.size;

      if (cancelled) return;
      setFields(filtered);
      setHosts(hostMap);
      setSharedCount(counts);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border/50 bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} aria-label="Back">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="font-display text-lg leading-tight">Friends' fields</h1>
            <p className="text-[11px] text-muted-foreground">
              Upcoming fields hosted by players you've shared a match with
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-4">
        {loading ? (
          <ul className="space-y-3">
            {[0, 1, 2].map((i) => (
              <li key={i} className="h-20 animate-pulse rounded-2xl bg-muted/40" />
            ))}
          </ul>
        ) : fields.length === 0 ? (
          <div className="mt-12 text-center">
            <Users className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              No upcoming fields from players you've matched with yet.
            </p>
            <p className="mt-1 text-xs text-muted-foreground/70">
              Join more games — past teammates' upcoming fields will show up here.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {fields.map((f) => {
              const host = hosts[f.created_by];
              const shared = sharedCount[f.created_by] ?? 0;
              return (
                <li key={f.id}>
                  <Link
                    to={`/field/${f.id}`}
                    className="block rounded-2xl border border-border/60 bg-card p-3 transition-colors hover:border-primary/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-display text-base">{f.name}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Hosted by{" "}
                          <span className="font-medium text-foreground">
                            {host?.nickname ?? "Player"}
                          </span>
                          {" · "}
                          {shared} shared match{shared === 1 ? "" : "es"}
                        </p>
                        {f.location && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                            <MapPin className="h-3 w-3" />
                            <span className="truncate">{f.location}</span>
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-md bg-muted px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                        {format(new Date(f.game_date), "dd MMM · HH:mm")}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
