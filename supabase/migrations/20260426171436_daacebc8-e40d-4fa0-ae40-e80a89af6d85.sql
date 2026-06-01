-- 1) Table
CREATE TABLE public.player_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rater_id uuid NOT NULL,
  subject_user_id uuid,
  subject_manual_id uuid REFERENCES public.manual_players(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT player_ratings_subject_chk CHECK (
    (subject_user_id IS NOT NULL)::int + (subject_manual_id IS NOT NULL)::int = 1
  )
);

-- One active rating per (rater, subject)
CREATE UNIQUE INDEX player_ratings_unique_user
  ON public.player_ratings (rater_id, subject_user_id)
  WHERE subject_user_id IS NOT NULL;
CREATE UNIQUE INDEX player_ratings_unique_manual
  ON public.player_ratings (rater_id, subject_manual_id)
  WHERE subject_manual_id IS NOT NULL;

CREATE INDEX player_ratings_subject_user_idx ON public.player_ratings (subject_user_id);
CREATE INDEX player_ratings_subject_manual_idx ON public.player_ratings (subject_manual_id);

-- 2) Trigger to bump updated_at
CREATE TRIGGER player_ratings_touch
  BEFORE UPDATE ON public.player_ratings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 3) Helper: is the rater an admin/co-admin of any field shared with the subject?
CREATE OR REPLACE FUNCTION public.can_rate_subject(_rater uuid, _subject_user uuid, _subject_manual uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.field_participants fp_subject
    JOIN public.fields f ON f.id = fp_subject.field_id
    LEFT JOIN public.field_participants fp_rater
      ON fp_rater.field_id = f.id
     AND fp_rater.user_id = _rater
     AND fp_rater.status = 'approved'
    WHERE
      (
        (_subject_user IS NOT NULL AND fp_subject.user_id = _subject_user)
        OR (_subject_manual IS NOT NULL AND fp_subject.manual_player_id = _subject_manual)
      )
      AND (
        f.created_by = _rater
        OR (fp_rater.is_co_admin = true)
      )
  );
$$;

-- 4) RLS
ALTER TABLE public.player_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone signed in can view ratings"
  ON public.player_ratings FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "Admins/co-admins can add ratings"
  ON public.player_ratings FOR INSERT
  TO authenticated
  WITH CHECK (
    rater_id = auth.uid()
    AND public.can_rate_subject(auth.uid(), subject_user_id, subject_manual_id)
  );

CREATE POLICY "Raters can update their own ratings"
  ON public.player_ratings FOR UPDATE
  TO authenticated
  USING (rater_id = auth.uid())
  WITH CHECK (rater_id = auth.uid());

CREATE POLICY "Raters can delete their own ratings"
  ON public.player_ratings FOR DELETE
  TO authenticated
  USING (rater_id = auth.uid());