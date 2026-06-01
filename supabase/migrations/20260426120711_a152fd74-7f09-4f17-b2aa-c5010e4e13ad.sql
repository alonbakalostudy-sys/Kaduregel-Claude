-- 1. Drop the restrictive team check that blocked 3rd/4th teams
ALTER TABLE public.field_participants
  DROP CONSTRAINT IF EXISTS field_participants_team_check;

-- Re-add a permissive check that supports up to 4 teams + "none"
ALTER TABLE public.field_participants
  ADD CONSTRAINT field_participants_team_check
  CHECK (team = ANY (ARRAY['a','b','c','d','none']));

-- 2. Add is_playing flag on field_teams (which teams are currently on the pitch)
ALTER TABLE public.field_teams
  ADD COLUMN IF NOT EXISTS is_playing boolean NOT NULL DEFAULT true;

-- 3. Update any "Team A" still on the legacy red color → black (match current default)
UPDATE public.field_teams
SET color = '#111111'
WHERE team_key = 'a'
  AND lower(color) IN ('#dc2626','#ef4444','#e11d48','#f00','#ff0000','#1f9d55','red');