DROP POLICY IF EXISTS "authenticated users create fields" ON public.fields;
DROP POLICY IF EXISTS "signed in users create fields" ON public.fields;

CREATE POLICY "signed in users create fields"
ON public.fields
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() IS NOT NULL AND created_by = auth.uid());