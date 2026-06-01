-- Add phone + elo to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS elo integer NOT NULL DEFAULT 1000;

-- Add phone to manual players (email becomes optional, already nullable)
ALTER TABLE public.manual_players
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS elo integer NOT NULL DEFAULT 1000;

-- Per-player event timeline (covers logged + unassigned goals/assists, plus conceded/own-team-scored)
CREATE TABLE IF NOT EXISTS public.player_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id uuid NOT NULL,
  goal_id uuid,
  user_id uuid,
  manual_player_id uuid,
  team_key text NOT NULL,
  -- event_type: 'goal','assist','goal_by_teammate','assist_by_teammate','goal_conceded','goal_unassigned','assist_unassigned','goal_conceded_unknown'
  event_type text NOT NULL,
  match_time_ms bigint NOT NULL DEFAULT 0,
  real_time timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_player_events_user ON public.player_events(user_id);
CREATE INDEX IF NOT EXISTS idx_player_events_manual ON public.player_events(manual_player_id);
CREATE INDEX IF NOT EXISTS idx_player_events_field ON public.player_events(field_id);
CREATE INDEX IF NOT EXISTS idx_player_events_goal ON public.player_events(goal_id);

ALTER TABLE public.player_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "events viewable by authenticated"
  ON public.player_events FOR SELECT TO authenticated USING (true);

CREATE POLICY "approved players insert events"
  ON public.player_events FOR INSERT TO authenticated
  WITH CHECK (public.is_field_admin(field_id, auth.uid()) OR public.is_field_participant(field_id, auth.uid()));

CREATE POLICY "approved players delete events"
  ON public.player_events FOR DELETE TO authenticated
  USING (public.is_field_admin(field_id, auth.uid()) OR public.is_field_participant(field_id, auth.uid()));
