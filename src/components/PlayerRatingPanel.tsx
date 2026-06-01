import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { computeOfficialRank, computeAverageRank } from "@/lib/officialRank";

type Rating = {
  id: string;
  rater_id: string;
  rating: number;
  updated_at: string;
  rater_name?: string;
};

const RATING_LABELS: Record<number, string> = {
  1: "not that good",
  2: "below average",
  3: "decent",
  4: "very good",
  5: "amazing",
};

// Tailwind color classes per star count (1..5)
const RATING_COLOR: Record<number, string> = {
  1: "text-destructive fill-destructive",
  2: "text-orange-500 fill-orange-500",
  3: "text-warning fill-warning",
  4: "text-lime-500 fill-lime-500",
  5: "text-success fill-success",
};

/**
 * Subjective 1–5 skill rating for a player.
 * Any signed-in user can rate any other player (not themselves).
 * Shows average, who rated and when, and lets you submit/change your rating.
 */
export function PlayerRatingPanel({
  subjectUserId,
  subjectManualId,
  size = "sm",
}: {
  subjectUserId: string | null;
  subjectManualId: string | null;
  size?: "sm" | "lg";
}) {
  const { user } = useAuth();
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [myRating, setMyRating] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const isSelf = !!subjectUserId && subjectUserId === user?.id;

  const load = async () => {
    if (!subjectUserId && !subjectManualId) return;
    const col = subjectUserId ? "subject_user_id" : "subject_manual_id";
    const id = subjectUserId ?? subjectManualId!;
    const { data } = await supabase
      .from("player_ratings" as never)
      .select("id, rater_id, rating, updated_at")
      .eq(col, id)
      .order("updated_at", { ascending: false });
    const rows = ((data as unknown) as Rating[]) ?? [];
    const raterIds = Array.from(new Set(rows.map((r) => r.rater_id)));
    if (raterIds.length) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, nickname")
        .in("id", raterIds);
      const nameById = new Map((profs ?? []).map((p) => [p.id as string, p.nickname as string]));
      for (const r of rows) r.rater_name = nameById.get(r.rater_id) ?? "Someone";
    }
    setRatings(rows);
    const mine = rows.find((r) => r.rater_id === user?.id);
    setMyRating(mine ? mine.rating : null);
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [subjectUserId, subjectManualId, user?.id]);

  const submit = async (value: number) => {
    if (!user || isSelf) return;
    setSaving(true);
    const existing = ratings.find((r) => r.rater_id === user.id);
    let error: { message: string } | null = null;
    if (existing) {
      const res = await supabase
        .from("player_ratings" as never)
        .update({ rating: value } as never)
        .eq("id", existing.id);
      error = res.error;
    } else {
      const res = await supabase
        .from("player_ratings" as never)
        .insert({
          rater_id: user.id,
          subject_user_id: subjectUserId,
          subject_manual_id: subjectManualId,
          rating: value,
        } as never);
      error = res.error;
    }
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setMyRating(value);
    toast.success("Rating saved");
    load();
  };

  const avg = computeAverageRank(ratings);
  const official = computeOfficialRank(ratings, user?.id ?? null);
  const showingMine = official !== null && myRating !== null && official === myRating;

  const display = hover ?? myRating ?? 0;
  const activeColor = display ? RATING_COLOR[display] : "";

  const [open, setOpen] = useState(false);

  const isLg = size === "lg";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex items-center justify-center rounded-full",
          isLg
            ? "w-full gap-2 bg-transparent p-0 text-primary-foreground hover:bg-primary-foreground/10"
            : "gap-1 bg-background/60 px-2 py-1 text-xs hover:bg-background",
        )}
        title="Subjective rank"
      >
        <Star className={cn(
          isLg ? "h-9 w-9" : "h-4 w-4",
          official !== null ? "fill-warning text-warning" : "text-muted-foreground/60",
        )} />
        {official !== null ? (
          <>
            <span className={cn("font-bold tabular-nums", isLg ? "scoreboard-digit text-4xl" : "")}>{official}</span>
            {!isLg && <span className="text-muted-foreground">· {ratings.length}</span>}
          </>
        ) : (
          <span className={cn("text-muted-foreground italic", isLg && "text-2xl text-primary-foreground/80")}>rate</span>
        )}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Subjective rank</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Official</p>
                <span className="mt-1 inline-flex items-center gap-1.5">
                  {official !== null ? (
                    <>
                      <Star className="h-4 w-4 fill-warning text-warning" />
                      <span className="font-bold text-lg tabular-nums">{official}</span>
                    </>
                  ) : (
                    <span className="text-xs italic text-muted-foreground">none</span>
                  )}
                </span>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  {showingMine ? "your rating" : official !== null ? "average" : ""}
                </p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Average</p>
                <span className="mt-1 inline-flex items-center gap-1.5">
                  {avg !== null ? (
                    <>
                      <Star className="h-4 w-4 fill-warning text-warning" />
                      <span className="font-bold text-lg tabular-nums">{avg}</span>
                    </>
                  ) : (
                    <span className="text-xs italic text-muted-foreground">none</span>
                  )}
                </span>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  {ratings.length} {ratings.length === 1 ? "rating" : "ratings"}
                </p>
              </div>
            </div>


            {!isSelf && user && (
              <div className="rounded-xl border border-border bg-background p-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {myRating ? "Update your rating" : "Give a rating"}
                </p>
                <div className="flex flex-col items-center gap-1.5">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        disabled={saving}
                        onMouseEnter={() => setHover(n)}
                        onMouseLeave={() => setHover(null)}
                        onClick={() => submit(n)}
                        aria-label={`Rate ${n} star${n > 1 ? "s" : ""} — ${RATING_LABELS[n]}`}
                        className="p-0.5 transition-transform hover:scale-110"
                      >
                        <Star
                          className={cn(
                            "h-8 w-8",
                            n <= display ? activeColor : "text-muted-foreground/40",
                          )}
                        />
                      </button>
                    ))}
                  </div>
                  <div className="flex w-full items-center justify-between px-1">
                    <span className="text-[10px] italic text-muted-foreground">not that good</span>
                    <span className="text-[10px] italic text-muted-foreground">amazing</span>
                  </div>
                </div>
                <p className="mt-2 text-center text-[11px] text-muted-foreground">
                  {display ? (
                    <>
                      <span className="font-bold text-foreground">{display}/5</span> — {RATING_LABELS[display]}
                    </>
                  ) : myRating ? (
                    <>your rating: <span className="font-bold text-foreground">{myRating}/5</span> — {RATING_LABELS[myRating]}</>
                  ) : (
                    "tap a star to rate"
                  )}
                </p>
              </div>
            )}

            {isSelf && (
              <p className="text-[11px] italic text-muted-foreground">You can't rate yourself.</p>
            )}

            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Who rated ({ratings.length})
              </p>
              {ratings.length === 0 ? (
                <p className="text-xs italic text-muted-foreground">No one has rated yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {ratings.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-foreground">{r.rater_name}</span>
                      <span className="tabular-nums text-muted-foreground">
                        <span className={cn(RATING_COLOR[r.rating]?.split(" ")[0])}>{"★".repeat(r.rating)}</span>
                        <span className="opacity-30">{"★".repeat(5 - r.rating)}</span>
                        <span className="ml-2">{format(new Date(r.updated_at), "MMM d, yyyy")}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
