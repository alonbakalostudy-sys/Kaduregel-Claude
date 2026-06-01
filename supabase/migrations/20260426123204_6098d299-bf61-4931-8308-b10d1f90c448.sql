-- Add 'live' as a valid field status (open → live → finished/closed)
ALTER TABLE public.fields DROP CONSTRAINT IF EXISTS fields_status_check;
ALTER TABLE public.fields ADD CONSTRAINT fields_status_check
  CHECK (status = ANY (ARRAY['open'::text, 'live'::text, 'closed'::text, 'finished'::text]));

-- Add 'waiting' as valid participant status
ALTER TABLE public.field_participants DROP CONSTRAINT IF EXISTS field_participants_status_check;
ALTER TABLE public.field_participants ADD CONSTRAINT field_participants_status_check
  CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'waiting'::text, 'rejected'::text]));

-- New optional fields on fields: WhatsApp group link, desired player count, and started_at timestamp
ALTER TABLE public.fields
  ADD COLUMN IF NOT EXISTS whatsapp_group_url text,
  ADD COLUMN IF NOT EXISTS desired_player_count integer,
  ADD COLUMN IF NOT EXISTS started_at timestamptz;

-- Default new field_teams.is_playing to FALSE so admin must opt teams in.
-- (Existing rows are unaffected.)
ALTER TABLE public.field_teams ALTER COLUMN is_playing SET DEFAULT false;