import { cn } from "@/lib/utils";

// Renders 0..2 stars in 0.5 steps. null => "?"
// Optionally shows Elo number next to the stars.
export function StarRating({
  value,
  elo,
  className,
}: {
  value: number | null;
  elo?: number | null;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {value === null ? (
        <span
          className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-muted text-[10px] font-bold text-muted-foreground"
          title="Not enough games"
        >
          ?
        </span>
      ) : (
        <span className="inline-flex items-center gap-0.5" title={`${value} stars`}>
          {[0, 1].map((i) => {
            const fill = Math.max(0, Math.min(1, value - i));
            return <Star key={i} fill={fill} />;
          })}
        </span>
      )}
      {typeof elo === "number" && (
        <span className="rounded bg-muted px-1 text-[10px] font-bold tabular-nums text-muted-foreground">
          {elo}
        </span>
      )}
    </span>
  );
}

function Star({ fill }: { fill: number }) {
  // fill: 0 (empty), 0.5 (half), 1 (full)
  const id = `star-${Math.random().toString(36).slice(2, 9)}`;
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" className="shrink-0">
      <defs>
        <linearGradient id={id}>
          <stop offset={`${fill * 100}%`} stopColor="hsl(var(--warning))" />
          <stop offset={`${fill * 100}%`} stopColor="hsl(var(--muted))" stopOpacity="1" />
        </linearGradient>
      </defs>
      <path
        d="M12 2l2.9 6.9L22 10l-5.5 4.8L18 22l-6-3.6L6 22l1.5-7.2L2 10l7.1-1.1L12 2z"
        fill={`url(#${id})`}
        stroke="hsl(var(--warning))"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}
