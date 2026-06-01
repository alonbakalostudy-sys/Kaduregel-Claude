CREATE OR REPLACE FUNCTION public.create_field(
  _name text,
  _game_date timestamp with time zone,
  _location text DEFAULT NULL,
  _admin_message text DEFAULT NULL
)
RETURNS public.fields
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_field public.fields;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Must be signed in to create a field';
  END IF;

  INSERT INTO public.fields (name, game_date, location, admin_message, created_by)
  VALUES (btrim(_name), _game_date, nullif(btrim(coalesce(_location, '')), ''), nullif(btrim(coalesce(_admin_message, '')), ''), auth.uid())
  RETURNING * INTO new_field;

  RETURN new_field;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_field(text, timestamp with time zone, text, text) TO authenticated;