
CREATE TABLE IF NOT EXISTS public.field_hides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id uuid NOT NULL,
  user_id uuid NOT NULL,
  hide_for_everyone boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (field_id, user_id)
);

ALTER TABLE public.field_hides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users see own hides or global hides"
  ON public.field_hides FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR hide_for_everyone = true);

CREATE POLICY "users insert own hides"
  ON public.field_hides FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND (hide_for_everyone = false OR public.is_field_admin(field_id, auth.uid()))
  );

CREATE POLICY "users update own hides"
  ON public.field_hides FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND (hide_for_everyone = false OR public.is_field_admin(field_id, auth.uid()))
  );

CREATE POLICY "users delete own hides"
  ON public.field_hides FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_field_hides_field ON public.field_hides(field_id);
CREATE INDEX IF NOT EXISTS idx_field_hides_user ON public.field_hides(user_id);
