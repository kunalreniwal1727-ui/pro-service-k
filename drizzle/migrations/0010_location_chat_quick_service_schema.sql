ALTER TABLE public.professionals
  ADD COLUMN is_online boolean NOT NULL DEFAULT false,
  ADD COLUMN online_until timestamptz,
  ADD COLUMN quick_service_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN location_sharing_enabled boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.professionals.is_online IS 'Whether the professional has explicitly enabled Online mode; use with online_until to determine fresh presence.';

ALTER TABLE public.bookings
  ADD COLUMN request_type text NOT NULL DEFAULT 'standard';
ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_request_type_check CHECK (request_type IN ('standard', 'quick'));
COMMENT ON COLUMN public.bookings.request_type IS 'Booking request channel: standard or Quick Service; existing bookings remain standard.';

GRANT SELECT (is_online, online_until, quick_service_enabled)
  ON public.professionals TO anon, authenticated;

CREATE TABLE public.customer_saved_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Home' CHECK (length(btrim(label)) BETWEEN 1 AND 40),
  address text NOT NULL CHECK (length(btrim(address)) BETWEEN 1 AND 300),
  city text NOT NULL CHECK (length(btrim(city)) BETWEEN 1 AND 80),
  latitude double precision,
  longitude double precision,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_saved_locations TO authenticated;
GRANT ALL ON public.customer_saved_locations TO service_role;
ALTER TABLE public.customer_saved_locations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customers manage their saved locations"
  ON public.customer_saved_locations FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
CREATE UNIQUE INDEX customer_saved_locations_one_default
  ON public.customer_saved_locations (user_id) WHERE is_default;
CREATE INDEX customer_saved_locations_user_created
  ON public.customer_saved_locations (user_id, created_at DESC);

CREATE TABLE public.professional_live_locations (
  professional_id uuid PRIMARY KEY REFERENCES public.professionals(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy_m double precision CHECK (accuracy_m IS NULL OR accuracy_m BETWEEN 0 AND 10000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.professional_live_locations TO authenticated;
GRANT ALL ON public.professional_live_locations TO service_role;
ALTER TABLE public.professional_live_locations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Professionals and assigned active customers read live locations"
  ON public.professional_live_locations FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1
      FROM public.bookings b
      JOIN public.professionals p ON p.id = b.professional_id
      WHERE b.professional_id = professional_live_locations.professional_id
        AND b.customer_id = auth.uid()
        AND b.status IN ('accepted', 'confirmed', 'on_the_way', 'arriving', 'reached', 'started', 'in_progress')
        AND p.location_sharing_enabled
        AND p.is_online
        AND p.online_until > now()
    )
  );
CREATE INDEX professional_live_locations_updated
  ON public.professional_live_locations (updated_at DESC);
ALTER PUBLICATION supabase_realtime ADD TABLE public.professional_live_locations;

CREATE TABLE public.booking_location_snapshots (
  booking_id uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES public.professionals(id) ON DELETE CASCADE,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy_m double precision CHECK (accuracy_m IS NULL OR accuracy_m BETWEEN 0 AND 10000),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_location_snapshots TO authenticated;
GRANT ALL ON public.booking_location_snapshots TO service_role;
ALTER TABLE public.booking_location_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customers and accepted assigned professionals read booking locations"
  ON public.booking_location_snapshots FOR SELECT TO authenticated
  USING (
    auth.uid() = customer_id
    OR EXISTS (
      SELECT 1 FROM public.bookings b
      JOIN public.professionals p ON p.id = b.professional_id
      WHERE b.id = booking_location_snapshots.booking_id
        AND p.user_id = auth.uid()
        AND b.status IN ('accepted', 'confirmed', 'on_the_way', 'arriving', 'reached', 'started', 'in_progress')
    )
  );
CREATE INDEX booking_location_snapshots_professional
  ON public.booking_location_snapshots (professional_id, created_at DESC);

CREATE TABLE public.quick_service_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  enabled boolean NOT NULL DEFAULT true,
  eligible_categories text[] NOT NULL DEFAULT ARRAY['cleaning','plumbing','electrical','painting','ac-repair','carpentry','salon','pest']::text[],
  max_distance_km integer NOT NULL DEFAULT 10 CHECK (max_distance_km BETWEEN 1 AND 100),
  location_freshness_seconds integer NOT NULL DEFAULT 120 CHECK (location_freshness_seconds BETWEEN 30 AND 600),
  presence_freshness_seconds integer NOT NULL DEFAULT 120 CHECK (presence_freshness_seconds BETWEEN 30 AND 600),
  max_accuracy_m integer NOT NULL DEFAULT 500 CHECK (max_accuracy_m BETWEEN 25 AND 5000),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.quick_service_settings TO service_role;
ALTER TABLE public.quick_service_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Platform owner reads Quick Service settings"
  ON public.quick_service_settings FOR SELECT TO authenticated
  USING (public.is_platform_owner(auth.uid()));

CREATE TABLE public.quick_service_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  action text NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
  previous_settings jsonb NOT NULL,
  new_settings jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.quick_service_audit TO authenticated;
GRANT ALL ON public.quick_service_audit TO service_role;
ALTER TABLE public.quick_service_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Platform owner reads Quick Service audit"
  ON public.quick_service_audit FOR SELECT TO authenticated
  USING (public.is_platform_owner(auth.uid()));
CREATE INDEX quick_service_audit_created
  ON public.quick_service_audit (created_at DESC);

CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES public.professionals(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX conversations_one_per_booking
  ON public.conversations (booking_id) WHERE booking_id IS NOT NULL;
CREATE UNIQUE INDEX conversations_one_prebooking_per_pair
  ON public.conversations (customer_id, professional_id) WHERE booking_id IS NULL;
CREATE INDEX conversations_customer_recent
  ON public.conversations (customer_id, last_message_at DESC);
CREATE INDEX conversations_professional_recent
  ON public.conversations (professional_id, last_message_at DESC);

CREATE TABLE public.conversation_participants (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  participant_role text NOT NULL CHECK (participant_role IN ('customer', 'professional')),
  last_read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);
GRANT SELECT ON public.conversation_participants TO authenticated;
GRANT UPDATE (last_read_at) ON public.conversation_participants TO authenticated;
GRANT ALL ON public.conversation_participants TO service_role;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their own conversation participation"
  ON public.conversation_participants FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "Users update only their own read position"
  ON public.conversation_participants FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Participants read conversations"
  ON public.conversations FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.conversation_participants cp
    WHERE cp.conversation_id = conversations.id AND cp.user_id = auth.uid()
  ));

CREATE TABLE public.chat_blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
GRANT SELECT, INSERT, DELETE ON public.chat_blocks TO authenticated;
GRANT ALL ON public.chat_blocks TO service_role;
ALTER TABLE public.chat_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own chat blocks"
  ON public.chat_blocks FOR ALL TO authenticated
  USING (auth.uid() = blocker_id)
  WITH CHECK (auth.uid() = blocker_id);

CREATE TABLE public.chat_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('spam', 'abuse', 'fraud', 'safety', 'other')),
  details text NOT NULL CHECK (length(btrim(details)) BETWEEN 3 AND 1000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved', 'rejected')),
  admin_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.chat_reports TO authenticated;
GRANT ALL ON public.chat_reports TO service_role;
ALTER TABLE public.chat_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users report conversations they participate in"
  ON public.chat_reports FOR INSERT TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND reporter_id <> reported_user_id
    AND EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id = chat_reports.conversation_id AND cp.user_id = auth.uid()
    )
  );
CREATE POLICY "Users read their own chat reports"
  ON public.chat_reports FOR SELECT TO authenticated
  USING (reporter_id = auth.uid());
CREATE INDEX chat_reports_status_created
  ON public.chat_reports (status, created_at DESC);

CREATE TABLE public.chat_report_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid REFERENCES public.chat_reports(id) ON DELETE SET NULL,
  actor_id uuid NOT NULL,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.chat_report_audit TO authenticated;
GRANT ALL ON public.chat_report_audit TO service_role;
ALTER TABLE public.chat_report_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Platform owner reads chat report audit"
  ON public.chat_report_audit FOR SELECT TO authenticated
  USING (public.is_platform_owner(auth.uid()));
CREATE INDEX chat_report_audit_created
  ON public.chat_report_audit (created_at DESC);

ALTER TABLE public.messages
  ADD COLUMN conversation_id uuid REFERENCES public.conversations(id) ON DELETE CASCADE,
  ADD COLUMN attachment_path text;
ALTER TABLE public.messages ALTER COLUMN booking_id DROP NOT NULL;
CREATE INDEX messages_conversation_created
  ON public.messages (conversation_id, created_at, id);

INSERT INTO public.conversations (customer_id, professional_id, booking_id, created_by, created_at, last_message_at)
SELECT b.customer_id, b.professional_id, b.id, b.customer_id, b.created_at, COALESCE(max(m.created_at), b.created_at)
FROM public.messages m
JOIN public.bookings b ON b.id = m.booking_id
GROUP BY b.customer_id, b.professional_id, b.id, b.created_at
ON CONFLICT (booking_id) WHERE booking_id IS NOT NULL DO NOTHING;

INSERT INTO public.conversation_participants (conversation_id, user_id, participant_role)
SELECT c.id, c.customer_id, 'customer'
FROM public.conversations c
ON CONFLICT DO NOTHING;
INSERT INTO public.conversation_participants (conversation_id, user_id, participant_role)
SELECT c.id, p.user_id, 'professional'
FROM public.conversations c
JOIN public.professionals p ON p.id = c.professional_id
ON CONFLICT DO NOTHING;

UPDATE public.messages m
SET conversation_id = c.id
FROM public.conversations c
WHERE c.booking_id = m.booking_id AND m.conversation_id IS NULL;
ALTER TABLE public.messages ALTER COLUMN conversation_id SET NOT NULL;

DROP POLICY IF EXISTS "Booking parties view messages" ON public.messages;
DROP POLICY IF EXISTS "Booking parties send messages" ON public.messages;
CREATE POLICY "Conversation participants read messages"
  ON public.messages FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.conversation_participants cp
    WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
  ));
CREATE POLICY "Conversation participants send messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
    )
  );

CREATE POLICY "Chat participants read private attachments"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id::text = split_part(name, '/', 1)
        AND cp.user_id = auth.uid()
    )
  );
CREATE POLICY "Chat participants upload their private attachments"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'chat-attachments'
    AND split_part(name, '/', 2) = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id::text = split_part(name, '/', 1)
        AND cp.user_id = auth.uid()
    )
  );
