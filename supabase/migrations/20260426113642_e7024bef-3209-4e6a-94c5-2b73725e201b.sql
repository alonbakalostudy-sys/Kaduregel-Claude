-- Fields are open to any signed-in user, but the database always forces
-- the creator to be the signed-in user so it cannot be spoofed by the client.
CREATE OR REPLACE FUNCTION public.force_field_creator()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Must be signed in to create a field';
  END IF;

  NEW.created_by := auth.uid();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS force_field_creator_before_insert ON public.fields;
CREATE TRIGGER force_field_creator_before_insert
BEFORE INSERT ON public.fields
FOR EACH ROW
EXECUTE FUNCTION public.force_field_creator();

DROP POLICY IF EXISTS "users create fields" ON public.fields;
DROP POLICY IF EXISTS "signed in users create fields" ON public.fields;

CREATE POLICY "signed in users create fields"
ON public.fields
FOR INSERT
TO authenticated
WITH CHECK (true);

-- Games remain separate from fields. Ending/creating a game within a field
-- requires either field admin ownership or a trusted approved participant flag.
CREATE OR REPLACE FUNCTION public.can_end_game(_field_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_field_admin(_field_id, _user_id)
    OR EXISTS (
      SELECT 1
      FROM public.field_participants fp
      WHERE fp.field_id = _field_id
        AND fp.user_id = _user_id
        AND fp.status = 'approved'
        AND fp.can_edit_stats = true
    );
$$;

DROP POLICY IF EXISTS "field admin inserts games" ON public.games;
DROP POLICY IF EXISTS "trusted field players insert games" ON public.games;

CREATE POLICY "trusted field players insert games"
ON public.games
FOR INSERT
TO authenticated
WITH CHECK (field_id IS NULL OR public.can_end_game(field_id, auth.uid()));

DROP POLICY IF EXISTS "field admin inserts game_players" ON public.game_players;
DROP POLICY IF EXISTS "trusted field players insert game_players" ON public.game_players;

CREATE POLICY "trusted field players insert game_players"
ON public.game_players
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.games g
    WHERE g.id = game_players.game_id
      AND (g.field_id IS NULL OR public.can_end_game(g.field_id, auth.uid()))
  )
);