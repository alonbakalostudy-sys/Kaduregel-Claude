import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

/**
 * Compact 5-star subjective-rating trigger.
 * Shows filled/half/empty stars based on `value` (the field-wide avg/official).
 * Click → opens a dialog with one-click quick stars (halves) and a free-form
 * numeric input for precise values like 3.5.
 */
export function SubjectiveStarsRating({
  subjectUserId,
  subjectManualId,
  value,
  onChanged,
}: {
  subjectUserId: string | null;
  subjectManualId: string | null;
  /** average / official rating to display (1..5, halves allowed). null = unrated */
  value: number | null;
  onChanged?: () => void;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [myRating, setMyRating] = useState<number | null>(null);
  const [draft, setDraft] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const isSelf = !!subjectUserId && subjectUserId === user?.id;

  useEffect(() => {
    if (!open || !user || isSelf) return;
    (async () => {
      const col = subjectUserId ? "subject_user_id" : "subject_manual_id";
      const id = subjectUserId ?? subjectManualId!;
      const { data } = await supabase
        .from("player_ratings" as never)
        .select("rating")
        .eq(col, id)
        .eq("rater_id", user.id)
        .maybeSingle();
      const r = (data as { rating: number } | null)?.rating ?? null;
      setMyRating(r);
      setDraft(r != null ? String(r) : "");
    })();
  }, [open, user, isSelf, subjectUserId, subjectManualId]);

  const submit = async (v: number) => {
    if (!user || isSelf) return;
    if (!(v >= 0.5 && v <= 5)) {
      toast.error("Rating must be between 0.5 and 5");
      return;
    }
    // snap to nearest 0.5
    const snapped = Math.round(v * 2) / 2;
    setSaving(true);
    const col = subjectUserId ? "subject_user_id" : "subject_manual_id";
    const id = subjectUserId ?? subjectManualId!;
    const { data: existing } = await supabase
      .from("player_ratings" as never)
      .select("id")
      .eq(col, id)
      .eq("rater_id", user.id)
      .maybeSingle();
    let error: { message: string } | null = null;
    if (existing) {
      const res = await supabase
        .from("player_ratings" as never)
        .update({ rating: snapped } as never)
        .eq("id", (existing as { id: string }).id);
      error = res.error;
    } else {
      const res = await supabase
        .from("player_ratings" as never)
        .insert({
          rater_id: user.id,
          subject_user_id: subjectUserId,
          subject_manual_id: subjectManualId,
          rating: snapped,
        } as never);
      error = res.error;
    }
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    setMyRating(snapped);
    setDraft(String(snapped));
    toast.success(`Rated ${snapped}/5`);
    onChanged?.();
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 hover:bg-muted/50 active:scale-95 transition-transform"
        title={value != null ? `Subjective rating: ${value.toFixed(1)}/5` : "Tap to rate"}
        aria-label="Subjective rating"
      >
        <StarsBar value={value} />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-3xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Subjective rating</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="rounded-xl bg-muted/50 p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Current average</p>
              <div className="mt-1 flex items-center justify-center gap-2">
                <StarsBar value={value} size={20} />
                <span className="font-bold tabular-nums">{value != null ? value.toFixed(1) : "—"}/5</span>
              </div>
              {myRating != null && (
                <p className="mt-1 text-[11px] text-muted-foreground">your rating: <span className="font-semibold text-foreground">{myRating}/5</span></p>
              )}
            </div>

            {isSelf ? (
              <p className="text-[11px] italic text-muted-foreground text-center">You can't rate yourself.</p>
            ) : !user ? (
              <p className="text-[11px] italic text-muted-foreground text-center">Sign in to rate.</p>
            ) : (
              <>
                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Quick rate (tap to save)</p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((n) => (
                      <button
                        key={n}
                        disabled={saving}
                        onClick={() => submit(n)}
                        className={cn(
                          "rounded-lg border px-2 py-2 text-xs font-bold tabular-nums transition-all hover:scale-105",
                          myRating === n ? "border-warning bg-warning/20 text-foreground" : "border-border bg-background text-muted-foreground",
                        )}
                      >
                        {n}★
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Or enter precise (0.5 steps)</p>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="5"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="e.g. 3.5"
                      className="h-9"
                    />
                    <Button
                      size="sm"
                      disabled={saving || !draft}
                      onClick={() => {
                        const n = parseFloat(draft);
                        if (!Number.isFinite(n)) { toast.error("Enter a number"); return; }
                        submit(n);
                      }}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function StarsBar({ value, size = 14 }: { value: number | null; size?: number }) {
  // value 0..5 in 0.5 steps. null => 5 empty.
  const v = value ?? 0;
  return (
    <span className="inline-flex items-center gap-[1px]">
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, v - i));
        return <HalfStar key={i} fill={fill} size={size} muted={value == null} />;
      })}
    </span>
  );
}

function HalfStar({ fill, size, muted }: { fill: number; size: number; muted: boolean }) {
  // fill: 0, 0.5, or 1 (we snap to halves)
  const snap = fill >= 0.75 ? 1 : fill >= 0.25 ? 0.5 : 0;
  if (snap === 0) {
    return <Star style={{ width: size, height: size }} className={cn("shrink-0", muted ? "text-muted-foreground/40" : "text-muted-foreground/60")} />;
  }
  if (snap === 1) {
    return <Star style={{ width: size, height: size }} className="shrink-0 fill-warning text-warning" />;
  }
  // half: layer a clipped filled star over an empty star
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <Star style={{ width: size, height: size }} className="absolute inset-0 text-muted-foreground/60" />
      <span className="absolute inset-0 overflow-hidden" style={{ width: size / 2 }}>
        <Star style={{ width: size, height: size }} className="fill-warning text-warning" />
      </span>
    </span>
  );
}
