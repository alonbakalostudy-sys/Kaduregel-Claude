-- Profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  avatar_url TEXT,
  wins INT NOT NULL DEFAULT 0,
  losses INT NOT NULL DEFAULT 0,
  ties INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles viewable by authenticated" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

-- Fields (rooms)
CREATE TABLE public.fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  game_date TIMESTAMPTZ NOT NULL,
  location TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','finished')),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  score_a INT NOT NULL DEFAULT 0,
  score_b INT NOT NULL DEFAULT 0,
  timer_started_at TIMESTAMPTZ,
  timer_accumulated_ms BIGINT NOT NULL DEFAULT 0,
  timer_running BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fields ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fields viewable by authenticated" ON public.fields FOR SELECT TO authenticated USING (true);
CREATE POLICY "users create fields" ON public.fields FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "admin updates field" ON public.fields FOR UPDATE TO authenticated USING (auth.uid() = created_by);
CREATE POLICY "admin deletes field" ON public.fields FOR DELETE TO authenticated USING (auth.uid() = created_by);

-- Participants
CREATE TABLE public.field_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id UUID NOT NULL REFERENCES public.fields(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  team TEXT NOT NULL DEFAULT 'none' CHECK (team IN ('a','b','none')),
  confirmed BOOLEAN NOT NULL DEFAULT false,
  paid BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (field_id, user_id)
);
ALTER TABLE public.field_participants ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_field_admin(_field_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.fields WHERE id = _field_id AND created_by = _user_id);
$$;

CREATE POLICY "participants viewable by authenticated" ON public.field_participants FOR SELECT TO authenticated USING (true);
CREATE POLICY "user requests join" ON public.field_participants FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "admin updates participant" ON public.field_participants FOR UPDATE TO authenticated USING (public.is_field_admin(field_id, auth.uid()));
CREATE POLICY "admin or self deletes participant" ON public.field_participants FOR DELETE TO authenticated USING (public.is_field_admin(field_id, auth.uid()) OR user_id = auth.uid());

-- Games (finished history)
CREATE TABLE public.games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id UUID REFERENCES public.fields(id) ON DELETE SET NULL,
  field_name TEXT NOT NULL,
  played_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  score_a INT NOT NULL,
  score_b INT NOT NULL
);
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
CREATE POLICY "games viewable by authenticated" ON public.games FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated insert games" ON public.games FOR INSERT TO authenticated WITH CHECK (true);

CREATE TABLE public.game_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  team TEXT NOT NULL CHECK (team IN ('a','b')),
  result TEXT NOT NULL CHECK (result IN ('win','loss','tie'))
);
ALTER TABLE public.game_players ENABLE ROW LEVEL SECURITY;
CREATE POLICY "game_players viewable by authenticated" ON public.game_players FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated insert game_players" ON public.game_players FOR INSERT TO authenticated WITH CHECK (true);

-- Auto-create profile trigger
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
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER fields_touch BEFORE UPDATE ON public.fields FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Enable realtime
ALTER TABLE public.fields REPLICA IDENTITY FULL;
ALTER TABLE public.field_participants REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.fields;
ALTER PUBLICATION supabase_realtime ADD TABLE public.field_participants;