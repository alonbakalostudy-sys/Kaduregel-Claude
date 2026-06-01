CREATE OR REPLACE FUNCTION public.is_field_co_admin(_field_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_field_admin(_field_id, _user_id) OR EXISTS (
    SELECT 1 FROM public.field_participants
    WHERE field_id = _field_id
      AND user_id = _user_id
      AND status = 'approved'
      AND is_co_admin = true
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_field(_field_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_field_admin(_field_id, _user_id)
    OR public.is_field_co_admin(_field_id, _user_id)
    OR public.is_field_collector(_field_id, _user_id);
$$;

DROP TRIGGER IF EXISTS clear_confirmations_on_field_change_trigger ON public.fields;
CREATE TRIGGER clear_confirmations_on_field_change_trigger
BEFORE UPDATE ON public.fields
FOR EACH ROW
EXECUTE FUNCTION public.clear_confirmations_on_field_change();