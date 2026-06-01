DROP POLICY IF EXISTS "signed in users create fields" ON public.fields;

CREATE POLICY "signed in users create fields"
ON public.fields
FOR INSERT
TO authenticated
WITH CHECK (created_by = auth.uid());