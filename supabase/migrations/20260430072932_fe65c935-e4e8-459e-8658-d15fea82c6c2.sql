-- Allow trusted approved participants of a field to add other players as pending join requests.
-- Existing policy only allowed self-requests or field managers. We add an OR-clause for trusted participants
-- that constrains the insert to status='pending' (so admin/co-admin still must approve).

DROP POLICY IF EXISTS "users request or utilities add participants" ON public.field_participants;

CREATE POLICY "users request or utilities add participants"
ON public.field_participants
FOR INSERT
TO authenticated
WITH CHECK (
  (auth.uid() = user_id)
  OR can_manage_field(field_id, auth.uid())
  OR (
    -- Trusted approved participants can add others, but only as pending join requests
    status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.field_participants fp
      WHERE fp.field_id = field_participants.field_id
        AND fp.user_id = auth.uid()
        AND fp.status = 'approved'
        AND fp.can_edit_stats = true
    )
  )
);