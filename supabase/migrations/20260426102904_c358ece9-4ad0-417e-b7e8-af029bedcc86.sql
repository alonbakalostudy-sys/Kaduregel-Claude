
-- ============= In-app notifications =============
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  field_id uuid,
  kind text NOT NULL, -- 'reminder_confirm' | 'reminder_pay' | 'friend_request' | 'join_request' | 'request_approved' | 'phone_verify_request'
  title text NOT NULL,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users see own notifications" ON public.notifications
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "authed insert notifications" ON public.notifications
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "users update own notifications" ON public.notifications
  FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "users delete own notifications" ON public.notifications
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, read_at, created_at DESC);

-- ============= Phone verifications =============
-- Community-trust verification: friends/admins can attest a phone belongs to a user.
CREATE TABLE public.phone_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Either a real user...
  subject_user_id uuid,
  -- ...or a manual player
  subject_manual_id uuid,
  phone text NOT NULL,
  verified_by uuid NOT NULL, -- user who attests
  method text NOT NULL DEFAULT 'attestation', -- 'attestation' | 'self'
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (subject_user_id IS NOT NULL OR subject_manual_id IS NOT NULL)
);
ALTER TABLE public.phone_verifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "verifications viewable by authed" ON public.phone_verifications
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "users attest phones" ON public.phone_verifications
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = verified_by);
CREATE POLICY "verifier removes attestation" ON public.phone_verifications
  FOR DELETE TO authenticated USING (auth.uid() = verified_by);

CREATE INDEX idx_phone_ver_user ON public.phone_verifications(subject_user_id);
CREATE INDEX idx_phone_ver_manual ON public.phone_verifications(subject_manual_id);
