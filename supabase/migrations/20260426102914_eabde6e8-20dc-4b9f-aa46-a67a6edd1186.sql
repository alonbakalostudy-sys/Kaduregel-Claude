
DROP POLICY IF EXISTS "authed insert notifications" ON public.notifications;

CREATE POLICY "scoped insert notifications" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    OR public.are_friends(auth.uid(), user_id)
    OR (
      field_id IS NOT NULL
      AND public.is_field_participant(field_id, auth.uid())
      AND public.is_field_participant(field_id, user_id)
    )
    OR (
      field_id IS NOT NULL
      AND public.can_manage_field(field_id, auth.uid())
    )
  );
