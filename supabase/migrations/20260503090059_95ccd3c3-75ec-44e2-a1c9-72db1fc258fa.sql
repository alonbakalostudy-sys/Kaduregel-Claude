-- Allow any authenticated user to rate any other player (subject must not be the rater themselves)
DROP POLICY IF EXISTS "Admins/co-admins can add ratings" ON public.player_ratings;

CREATE POLICY "Authenticated users can add ratings"
ON public.player_ratings
FOR INSERT
TO authenticated
WITH CHECK (
  rater_id = auth.uid()
  AND (subject_user_id IS NULL OR subject_user_id <> auth.uid())
);