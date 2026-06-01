-- Payment collector role on field_participants
ALTER TABLE public.field_participants
  ADD COLUMN IF NOT EXISTS is_payment_collector boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reminded_confirm_at timestamptz,
  ADD COLUMN IF NOT EXISTS reminded_pay_at timestamptz;

-- Audit log of goal deletions, so admin can restore
CREATE TABLE IF NOT EXISTS public.goal_deletions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id uuid NOT NULL,
  deleted_by uuid NOT NULL,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  restored boolean NOT NULL DEFAULT false,
  restored_at timestamptz,
  -- snapshot of original goal so we can recreate it
  team_key text NOT NULL,
  scorer_id uuid,
  scorer_manual_id uuid,
  assist_id uuid,
  assist_manual_id uuid,
  goalkeeper_id uuid,
  goalkeeper_manual_id uuid,
  match_time_ms bigint NOT NULL DEFAULT 0,
  real_time timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid NOT NULL,
  scorer_name text,
  assist_name text
);

ALTER TABLE public.goal_deletions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "deletions viewable by authenticated"
  ON public.goal_deletions FOR SELECT TO authenticated USING (true);

CREATE POLICY "approved players insert deletions"
  ON public.goal_deletions FOR INSERT TO authenticated
  WITH CHECK (is_field_admin(field_id, auth.uid()) OR is_field_participant(field_id, auth.uid()));

CREATE POLICY "admin updates deletions"
  ON public.goal_deletions FOR UPDATE TO authenticated
  USING (is_field_admin(field_id, auth.uid()));

-- When admin edits field name or date, clear all confirmations
CREATE OR REPLACE FUNCTION public.clear_confirmations_on_field_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name OR NEW.game_date IS DISTINCT FROM OLD.game_date THEN
    UPDATE public.field_participants
      SET confirmed = false
      WHERE field_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS field_change_clears_confirmations ON public.fields;
CREATE TRIGGER field_change_clears_confirmations
  AFTER UPDATE ON public.fields
  FOR EACH ROW EXECUTE FUNCTION public.clear_confirmations_on_field_change();

-- Helper: payment collector OR admin
CREATE OR REPLACE FUNCTION public.is_field_collector(_field_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_field_admin(_field_id, _user_id) OR EXISTS (
    SELECT 1 FROM public.field_participants
     WHERE field_id = _field_id AND user_id = _user_id
       AND status = 'approved' AND is_payment_collector = true
  );
$$;