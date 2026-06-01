-- Admin message on a field
ALTER TABLE public.fields
  ADD COLUMN IF NOT EXISTS admin_message text;

-- Theme color preference (CSS HSL string e.g. "142 71% 45%")
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS theme_color text;

-- Stamp player_events with the game_index they belonged to, for per-game lookups
ALTER TABLE public.player_events
  ADD COLUMN IF NOT EXISTS game_index integer NOT NULL DEFAULT 1;

-- Same for goals (so reopened games still keep their game number)
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS game_index integer NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS player_events_field_game_idx
  ON public.player_events(field_id, game_index);

CREATE INDEX IF NOT EXISTS goals_field_game_idx
  ON public.goals(field_id, game_index);