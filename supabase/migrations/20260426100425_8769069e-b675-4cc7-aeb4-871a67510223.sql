ALTER TABLE public.fields
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'friends',
  ADD COLUMN IF NOT EXISTS invite_token uuid NOT NULL DEFAULT gen_random_uuid();

ALTER TABLE public.field_participants
  ADD COLUMN IF NOT EXISTS requested_message text,
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_co_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS adder_participant_id uuid;

ALTER TABLE public.manual_players
  ADD COLUMN IF NOT EXISTS last_added_field_id uuid,
  ADD COLUMN IF NOT EXISTS last_added_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS public.friend_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL,
  addressee_id uuid,
  addressee_phone text,
  message text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT friend_requests_target_check CHECK (addressee_id IS NOT NULL OR addressee_phone IS NOT NULL),
  CONSTRAINT friend_requests_status_check CHECK (status IN ('pending', 'accepted', 'rejected'))
);

ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users see their friend requests" ON public.friend_requests;
CREATE POLICY "users see their friend requests"
ON public.friend_requests
FOR SELECT
TO authenticated
USING (
  auth.uid() = requester_id
  OR auth.uid() = addressee_id
  OR (addressee_phone IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND regexp_replace(COALESCE(p.phone, ''), '[^0-9]+', '', 'g') = regexp_replace(friend_requests.addressee_phone, '[^0-9]+', '', 'g')
  ))
);

DROP POLICY IF EXISTS "users create friend requests" ON public.friend_requests;
CREATE POLICY "users create friend requests"
ON public.friend_requests
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = requester_id);

DROP POLICY IF EXISTS "request participants update friend requests" ON public.friend_requests;
CREATE POLICY "request participants update friend requests"
ON public.friend_requests
FOR UPDATE
TO authenticated
USING (
  auth.uid() = requester_id
  OR auth.uid() = addressee_id
  OR (addressee_phone IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND regexp_replace(COALESCE(p.phone, ''), '[^0-9]+', '', 'g') = regexp_replace(friend_requests.addressee_phone, '[^0-9]+', '', 'g')
  ))
);

CREATE TABLE IF NOT EXISTS public.friends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  friend_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, friend_id),
  CONSTRAINT no_self_friend CHECK (user_id <> friend_id)
);

ALTER TABLE public.friends ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users see own friends" ON public.friends;
CREATE POLICY "users see own friends"
ON public.friends
FOR SELECT
TO authenticated
USING (auth.uid() = user_id OR auth.uid() = friend_id);

DROP POLICY IF EXISTS "users create own friends" ON public.friends;
CREATE POLICY "users create own friends"
ON public.friends
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id OR auth.uid() = friend_id);

DROP POLICY IF EXISTS "users delete own friends" ON public.friends;
CREATE POLICY "users delete own friends"
ON public.friends
FOR DELETE
TO authenticated
USING (auth.uid() = user_id OR auth.uid() = friend_id);

CREATE OR REPLACE FUNCTION public.are_friends(_a uuid, _b uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.friends
    WHERE (user_id = _a AND friend_id = _b)
       OR (user_id = _b AND friend_id = _a)
  );
$$;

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

CREATE OR REPLACE FUNCTION public.can_view_field(_field_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_field(_field_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_field_admin(_field_id, _user_id) OR public.is_field_co_admin(_field_id, _user_id);
$$;

CREATE INDEX IF NOT EXISTS idx_friends_user_id ON public.friends(user_id);
CREATE INDEX IF NOT EXISTS idx_friends_friend_id ON public.friends(friend_id);
CREATE INDEX IF NOT EXISTS idx_friend_requests_requester ON public.friend_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_friend_requests_addressee ON public.friend_requests(addressee_id);
CREATE INDEX IF NOT EXISTS idx_fields_invite_token ON public.fields(invite_token);
CREATE INDEX IF NOT EXISTS idx_field_participants_approved_by ON public.field_participants(approved_by);
CREATE INDEX IF NOT EXISTS idx_manual_players_created_by ON public.manual_players(created_by);

DROP POLICY IF EXISTS "fields viewable by authenticated" ON public.fields;
DROP POLICY IF EXISTS "fields visible to field network" ON public.fields;
CREATE POLICY "fields visible to field network"
ON public.fields
FOR SELECT
TO authenticated
USING (public.can_view_field(id, auth.uid()));

DROP POLICY IF EXISTS "admin updates field" ON public.fields;
DROP POLICY IF EXISTS "field utilities update field" ON public.fields;
CREATE POLICY "field utilities update field"
ON public.fields
FOR UPDATE
TO authenticated
USING (public.can_manage_field(id, auth.uid()))
WITH CHECK (public.can_manage_field(id, auth.uid()));

DROP POLICY IF EXISTS "participants viewable by authenticated" ON public.field_participants;
DROP POLICY IF EXISTS "participants visible to field network" ON public.field_participants;
CREATE POLICY "participants visible to field network"
ON public.field_participants
FOR SELECT
TO authenticated
USING (public.can_view_field(field_id, auth.uid()) OR auth.uid() = user_id);

DROP POLICY IF EXISTS "admin updates participant" ON public.field_participants;
DROP POLICY IF EXISTS "field utilities update participants" ON public.field_participants;
CREATE POLICY "field utilities update participants"
ON public.field_participants
FOR UPDATE
TO authenticated
USING (public.can_manage_field(field_id, auth.uid()) OR auth.uid() = user_id)
WITH CHECK (public.can_manage_field(field_id, auth.uid()) OR auth.uid() = user_id);

DROP POLICY IF EXISTS "user requests join" ON public.field_participants;
DROP POLICY IF EXISTS "users request or utilities add participants" ON public.field_participants;
CREATE POLICY "users request or utilities add participants"
ON public.field_participants
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id OR public.can_manage_field(field_id, auth.uid()));

DROP POLICY IF EXISTS "teams viewable by authenticated" ON public.field_teams;
DROP POLICY IF EXISTS "teams visible to field network" ON public.field_teams;
CREATE POLICY "teams visible to field network"
ON public.field_teams
FOR SELECT
TO authenticated
USING (public.can_view_field(field_id, auth.uid()));

DROP POLICY IF EXISTS "goals viewable by authenticated" ON public.goals;
DROP POLICY IF EXISTS "goals visible to field network" ON public.goals;
CREATE POLICY "goals visible to field network"
ON public.goals
FOR SELECT
TO authenticated
USING (public.can_view_field(field_id, auth.uid()));

DROP POLICY IF EXISTS "events viewable by authenticated" ON public.player_events;
DROP POLICY IF EXISTS "events visible to field network" ON public.player_events;
CREATE POLICY "events visible to field network"
ON public.player_events
FOR SELECT
TO authenticated
USING (public.can_view_field(field_id, auth.uid()));

DROP POLICY IF EXISTS "deletions viewable by authenticated" ON public.goal_deletions;
DROP POLICY IF EXISTS "deletions visible to field network" ON public.goal_deletions;
CREATE POLICY "deletions visible to field network"
ON public.goal_deletions
FOR SELECT
TO authenticated
USING (public.can_view_field(field_id, auth.uid()));