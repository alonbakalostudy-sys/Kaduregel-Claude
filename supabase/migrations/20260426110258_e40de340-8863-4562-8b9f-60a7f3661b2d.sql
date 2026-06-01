-- 1. user_trust: per (admin -> target) trust flag, persisted across fields
CREATE TABLE IF NOT EXISTS public.user_trust (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL,
  target_user_id uuid,
  target_manual_id uuid,
  trusted boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_trust_target_chk CHECK (
    (target_user_id IS NOT NULL AND target_manual_id IS NULL) OR
    (target_user_id IS NULL AND target_manual_id IS NOT NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS user_trust_admin_user_uq
  ON public.user_trust(admin_id, target_user_id) WHERE target_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS user_trust_admin_manual_uq
  ON public.user_trust(admin_id, target_manual_id) WHERE target_manual_id IS NOT NULL;

ALTER TABLE public.user_trust ENABLE ROW LEVEL SECURITY;

CREATE POLICY "trust visible to admin"
  ON public.user_trust FOR SELECT TO authenticated
  USING (auth.uid() = admin_id);

CREATE POLICY "admin sets trust"
  ON public.user_trust FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = admin_id);

CREATE POLICY "admin updates trust"
  ON public.user_trust FOR UPDATE TO authenticated
  USING (auth.uid() = admin_id);

CREATE POLICY "admin deletes trust"
  ON public.user_trust FOR DELETE TO authenticated
  USING (auth.uid() = admin_id);

-- 2. phone_suggestions: anyone can suggest phones for a profile/manual player; subject can promote
CREATE TABLE IF NOT EXISTS public.phone_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_user_id uuid,
  subject_manual_id uuid,
  phone text NOT NULL,
  suggested_by uuid NOT NULL,
  approved_by_subject boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT phone_suggestions_subject_chk CHECK (
    (subject_user_id IS NOT NULL AND subject_manual_id IS NULL) OR
    (subject_user_id IS NULL AND subject_manual_id IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS phone_suggestions_subject_user_idx ON public.phone_suggestions(subject_user_id);
CREATE INDEX IF NOT EXISTS phone_suggestions_subject_manual_idx ON public.phone_suggestions(subject_manual_id);

ALTER TABLE public.phone_suggestions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "suggestions readable by authed"
  ON public.phone_suggestions FOR SELECT TO authenticated USING (true);

CREATE POLICY "users suggest phones"
  ON public.phone_suggestions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = suggested_by AND auth.uid() <> COALESCE(subject_user_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE POLICY "subject or suggester updates"
  ON public.phone_suggestions FOR UPDATE TO authenticated
  USING (auth.uid() = subject_user_id OR auth.uid() = suggested_by);

CREATE POLICY "subject or suggester deletes"
  ON public.phone_suggestions FOR DELETE TO authenticated
  USING (auth.uid() = subject_user_id OR auth.uid() = suggested_by);

-- 3. shared_field helper: have two users been approved in the same field?
CREATE OR REPLACE FUNCTION public.shared_field(_a uuid, _b uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.field_participants pa
    JOIN public.field_participants pb
      ON pa.field_id = pb.field_id
    WHERE pa.user_id = _a AND pb.user_id = _b
      AND pa.status = 'approved' AND pb.status = 'approved'
  );
$$;

-- 4. can_see_phone: viewer is self, friend, or shared-field with subject
CREATE OR REPLACE FUNCTION public.can_see_phone(_viewer uuid, _subject uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT _viewer = _subject
      OR public.are_friends(_viewer, _subject)
      OR public.shared_field(_viewer, _subject);
$$;

-- 5. multi-game support on fields / games
ALTER TABLE public.fields
  ADD COLUMN IF NOT EXISTS next_game_index integer NOT NULL DEFAULT 1;

ALTER TABLE public.games
  ADD COLUMN IF NOT EXISTS game_index integer NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS games_field_id_idx ON public.games(field_id);