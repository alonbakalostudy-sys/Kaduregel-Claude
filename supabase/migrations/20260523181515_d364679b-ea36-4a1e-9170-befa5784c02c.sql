-- Add is_team_manager role to field participants
ALTER TABLE public.field_participants
  ADD COLUMN IF NOT EXISTS is_team_manager boolean NOT NULL DEFAULT false;

-- Helper to check team manager (or higher)
CREATE OR REPLACE FUNCTION public.is_field_team_manager(_field_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.is_field_admin(_field_id, _user_id)
      OR public.is_field_co_admin(_field_id, _user_id)
      OR EXISTS (
        SELECT 1 FROM public.field_participants
        WHERE field_id = _field_id
          AND user_id = _user_id
          AND status = 'approved'
          AND is_team_manager = true
      );
$$;

-- Extend can_manage_field to include team managers (so RLS lets them edit teams & participants' team assignments)
CREATE OR REPLACE FUNCTION public.can_manage_field(_field_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.is_field_admin(_field_id, _user_id)
      OR public.is_field_co_admin(_field_id, _user_id)
      OR public.is_field_collector(_field_id, _user_id)
      OR public.is_field_team_manager(_field_id, _user_id);
$$;

-- Allow team managers to add/remove/edit teams (currently restricted to admin only)
DROP POLICY IF EXISTS "admin manages teams insert" ON public.field_teams;
DROP POLICY IF EXISTS "admin manages teams update" ON public.field_teams;
DROP POLICY IF EXISTS "admin manages teams delete" ON public.field_teams;

CREATE POLICY "managers insert teams"
ON public.field_teams FOR INSERT TO authenticated
WITH CHECK (public.can_manage_field(field_id, auth.uid()));

CREATE POLICY "managers update teams"
ON public.field_teams FOR UPDATE TO authenticated
USING (public.can_manage_field(field_id, auth.uid()));

CREATE POLICY "managers delete teams"
ON public.field_teams FOR DELETE TO authenticated
USING (public.can_manage_field(field_id, auth.uid()));