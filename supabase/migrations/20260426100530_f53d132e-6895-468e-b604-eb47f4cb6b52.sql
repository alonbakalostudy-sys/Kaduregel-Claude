CREATE OR REPLACE FUNCTION public.get_field_by_invite(_token uuid)
RETURNS TABLE (
  id uuid,
  name text,
  game_date timestamptz,
  location text,
  created_by uuid,
  status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT f.id, f.name, f.game_date, f.location, f.created_by, f.status
  FROM public.fields f
  WHERE f.invite_token = _token
  LIMIT 1;
$$;