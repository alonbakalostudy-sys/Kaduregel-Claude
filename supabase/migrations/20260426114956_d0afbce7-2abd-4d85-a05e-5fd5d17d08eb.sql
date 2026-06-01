-- 1. Extend games with started_at + duration so we can display per-game stopwatch info.
ALTER TABLE public.games
  ADD COLUMN IF NOT EXISTS started_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS duration_ms bigint NOT NULL DEFAULT 0;

-- 2. Per-game stopwatch event log.
CREATE TABLE IF NOT EXISTS public.timer_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id uuid NOT NULL REFERENCES public.fields(id) ON DELETE CASCADE,
  game_index integer NOT NULL DEFAULT 1,
  user_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('start','pause','reset')),
  accumulated_ms bigint NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS timer_events_field_game_idx
  ON public.timer_events (field_id, game_index, created_at);

ALTER TABLE public.timer_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "timer events visible to field network" ON public.timer_events;
CREATE POLICY "timer events visible to field network"
ON public.timer_events
FOR SELECT
TO authenticated
USING (public.can_view_field(field_id, auth.uid()));

DROP POLICY IF EXISTS "trusted players insert timer events" ON public.timer_events;
CREATE POLICY "trusted players insert timer events"
ON public.timer_events
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND public.can_end_game(field_id, auth.uid())
);