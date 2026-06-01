import { useEffect, useState } from "react";
import confetti from "canvas-confetti";

/**
 * Center-screen "GOAL!!" splash + a focused confetti burst.
 * Subscribe via the global event `kr:goal` (dispatched after a goal is logged).
 * Keeps the rest of the screen unobstructed — splash is ~1.6s, confetti ~1.2s.
 */
export function GoalCelebration() {
  const [active, setActive] = useState<{ color: string; key: number } | null>(null);

  useEffect(() => {
    const onGoal = (e: Event) => {
      const detail = (e as CustomEvent<{ color?: string }>).detail ?? {};
      const color = detail.color || "hsl(8 78% 62%)";
      setActive({ color, key: Date.now() });

      // Centered burst, not full-screen
      const origin = { x: 0.5, y: 0.5 };
      confetti({
        particleCount: 80,
        spread: 70,
        startVelocity: 35,
        ticks: 120,
        origin,
        colors: [color, "#f4c95d", "#2f8f63", "#ffffff"],
        scalar: 0.9,
        disableForReducedMotion: true,
      });
      window.setTimeout(() => {
        confetti({
          particleCount: 50,
          spread: 100,
          startVelocity: 25,
          ticks: 100,
          origin,
          colors: [color, "#f4c95d", "#2f8f63"],
          scalar: 0.8,
          disableForReducedMotion: true,
        });
      }, 220);

      window.setTimeout(() => setActive(null), 1700);
    };
    window.addEventListener("kr:goal", onGoal as EventListener);
    return () => window.removeEventListener("kr:goal", onGoal as EventListener);
  }, []);

  if (!active) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[100] grid place-items-center">
      <div
        key={active.key}
        className="animate-goal-splash absolute left-1/2 top-1/2 select-none rounded-3xl px-8 py-5 text-center shadow-goal"
        style={{
          background: `linear-gradient(135deg, ${active.color}, hsl(18 88% 64%))`,
        }}
      >
        <p className="font-display text-5xl tracking-wide text-white drop-shadow-md sm:text-6xl">
          GOAL!!
        </p>
      </div>
    </div>
  );
}

/** Helper used by callers — fires the event with optional team color. */
export function fireGoalCelebration(color?: string) {
  window.dispatchEvent(new CustomEvent("kr:goal", { detail: { color } }));
}
