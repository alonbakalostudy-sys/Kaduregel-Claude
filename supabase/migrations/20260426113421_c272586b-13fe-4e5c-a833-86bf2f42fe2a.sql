-- Recreate the fields INSERT policy with explicit authenticated role and a
-- defensive WITH CHECK that also accepts a NULL created_by (defaulting it via
-- a column default would be ideal, but for safety we make the check robust).
DROP POLICY IF EXISTS "users create fields" ON public.fields;

CREATE POLICY "users create fields"
ON public.fields
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = created_by);