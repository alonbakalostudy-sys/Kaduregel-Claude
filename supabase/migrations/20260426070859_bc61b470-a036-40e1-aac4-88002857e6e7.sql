-- Recreate functions with explicit safe search_path (already had it, but linter flagged; redefine to be sure)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, nickname, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1), 'Player'),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- Replace permissive insert policies on games and game_players: only field admin can insert
DROP POLICY IF EXISTS "authenticated insert games" ON public.games;
DROP POLICY IF EXISTS "authenticated insert game_players" ON public.game_players;

CREATE POLICY "field admin inserts games" ON public.games
  FOR INSERT TO authenticated
  WITH CHECK (field_id IS NULL OR public.is_field_admin(field_id, auth.uid()));

CREATE POLICY "field admin inserts game_players" ON public.game_players
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.games g
      WHERE g.id = game_id
        AND (g.field_id IS NULL OR public.is_field_admin(g.field_id, auth.uid()))
    )
  );