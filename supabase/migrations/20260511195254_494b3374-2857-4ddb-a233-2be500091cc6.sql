CREATE OR REPLACE FUNCTION public.can_view_field(_field_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.fields f
    WHERE f.id = _field_id
      AND (
        f.created_by = _user_id
        OR f.visibility = 'public'
        OR public.is_field_participant(f.id, _user_id)
        OR public.is_field_co_admin(f.id, _user_id)
        OR public.are_friends(f.created_by, _user_id)
        OR EXISTS (
          SELECT 1 FROM public.field_participants fp
          WHERE fp.field_id = f.id
            AND fp.user_id = _user_id
            AND fp.status IN ('pending', 'rejected')
        )
      )
  );
$function$;