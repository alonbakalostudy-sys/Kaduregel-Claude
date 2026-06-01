-- ============ field_teams ============
CREATE TABLE public.field_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id uuid NOT NULL REFERENCES public.fields(id) ON DELETE CASCADE,
  team_key text NOT NULL,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#1f9d55',
  score integer NOT NULL DEFAULT 0,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(field_id, team_key)
);
ALTER TABLE public.field_teams ENABLE ROW LEVEL SECURITY;

CREATE POLICY "teams viewable by authenticated" ON public.field_teams FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manages teams insert" ON public.field_teams FOR INSERT TO authenticated WITH CHECK (public.is_field_admin(field_id, auth.uid()));
CREATE POLICY "admin manages teams update" ON public.field_teams FOR UPDATE TO authenticated USING (public.is_field_admin(field_id, auth.uid()));
CREATE POLICY "admin manages teams delete" ON public.field_teams FOR DELETE TO authenticated USING (public.is_field_admin(field_id, auth.uid()));

-- Backfill default teams for existing fields
INSERT INTO public.field_teams (field_id, team_key, name, color, score, display_order)
SELECT id, 'a', 'Team A', '#ef4444', score_a, 0 FROM public.fields
ON CONFLICT DO NOTHING;
INSERT INTO public.field_teams (field_id, team_key, name, color, score, display_order)
SELECT id, 'b', 'Team B', '#3b82f6', score_b, 1 FROM public.fields
ON CONFLICT DO NOTHING;

-- ============ fields additions ============
ALTER TABLE public.fields ADD COLUMN IF NOT EXISTS team_count integer NOT NULL DEFAULT 2;

-- ============ field_participants additions ============
ALTER TABLE public.field_participants
  ADD COLUMN IF NOT EXISTS manual_player_id uuid,
  ADD COLUMN IF NOT EXISTS can_edit_stats boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS team_key text;

-- copy existing team a/b into team_key
UPDATE public.field_participants SET team_key = team WHERE team_key IS NULL;

-- Allow user_id to be null when manual_player_id is set
ALTER TABLE public.field_participants ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.field_participants ADD CONSTRAINT participant_user_or_manual CHECK (
  (user_id IS NOT NULL AND manual_player_id IS NULL) OR
  (user_id IS NULL AND manual_player_id IS NOT NULL)
);

-- ============ manual_players ============
CREATE TABLE public.manual_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text,
  nickname text NOT NULL,
  created_by uuid NOT NULL,
  claimed_by uuid,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  ties integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX manual_players_email_idx ON public.manual_players (lower(email));
ALTER TABLE public.manual_players ENABLE ROW LEVEL SECURITY;

CREATE POLICY "manual players viewable by authenticated" ON public.manual_players FOR SELECT TO authenticated USING (true);
CREATE POLICY "users create manual players" ON public.manual_players FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "creator updates manual players" ON public.manual_players FOR UPDATE TO authenticated USING (auth.uid() = created_by OR auth.uid() = claimed_by);
CREATE POLICY "creator deletes manual players" ON public.manual_players FOR DELETE TO authenticated USING (auth.uid() = created_by);

-- ============ goals ============
CREATE TABLE public.goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id uuid NOT NULL REFERENCES public.fields(id) ON DELETE CASCADE,
  team_key text NOT NULL,
  scorer_id uuid,
  scorer_manual_id uuid REFERENCES public.manual_players(id) ON DELETE SET NULL,
  assist_id uuid,
  assist_manual_id uuid REFERENCES public.manual_players(id) ON DELETE SET NULL,
  goalkeeper_id uuid,
  goalkeeper_manual_id uuid REFERENCES public.manual_players(id) ON DELETE SET NULL,
  match_time_ms bigint NOT NULL DEFAULT 0,
  real_time timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;

-- helper: is approved participant of field
CREATE OR REPLACE FUNCTION public.is_field_participant(_field_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.field_participants
    WHERE field_id = _field_id AND user_id = _user_id AND status = 'approved'
  );
$$;

CREATE POLICY "goals viewable by authenticated" ON public.goals FOR SELECT TO authenticated USING (true);
CREATE POLICY "approved players insert goals" ON public.goals FOR INSERT TO authenticated WITH CHECK (
  public.is_field_admin(field_id, auth.uid()) OR public.is_field_participant(field_id, auth.uid())
);
CREATE POLICY "approved players update goals" ON public.goals FOR UPDATE TO authenticated USING (
  public.is_field_admin(field_id, auth.uid()) OR public.is_field_participant(field_id, auth.uid())
);
CREATE POLICY "approved players delete goals" ON public.goals FOR DELETE TO authenticated USING (
  public.is_field_admin(field_id, auth.uid()) OR public.is_field_participant(field_id, auth.uid())
);

-- ============ stat_claims ============
CREATE TABLE public.stat_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manual_player_id uuid NOT NULL REFERENCES public.manual_players(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
ALTER TABLE public.stat_claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users see own claims" ON public.stat_claims FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "system inserts claims" ON public.stat_claims FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users resolve own claims" ON public.stat_claims FOR UPDATE TO authenticated USING (auth.uid() = user_id);

-- ============ realtime ============
ALTER PUBLICATION supabase_realtime ADD TABLE public.field_teams;
ALTER PUBLICATION supabase_realtime ADD TABLE public.goals;
