CREATE OR REPLACE FUNCTION public.can_access_booking_chat(_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    auth.uid() IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.conversations c
      JOIN public.bookings b ON b.id = c.booking_id
      JOIN public.professionals p ON p.id = b.professional_id
      WHERE c.id = _conversation_id
        AND c.booking_id IS NOT NULL
        AND c.customer_id = b.customer_id
        AND c.professional_id = b.professional_id
        AND b.status::text IN (
          'accepted', 'confirmed', 'on_the_way', 'arriving',
          'reached', 'started', 'in_progress', 'completed'
        )
        AND (auth.uid() = b.customer_id OR auth.uid() = p.user_id)
    ),
    false
  );
$$;
REVOKE ALL ON FUNCTION public.can_access_booking_chat(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_access_booking_chat(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.ensure_booking_conversation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_conversation uuid;
  v_professional_user uuid;
BEGIN
  SELECT p.user_id INTO v_professional_user
  FROM public.professionals p
  WHERE p.id = NEW.professional_id;

  INSERT INTO public.conversations(customer_id, professional_id, booking_id, created_by)
  VALUES (NEW.customer_id, NEW.professional_id, NEW.id, NEW.customer_id)
  ON CONFLICT (booking_id) WHERE booking_id IS NOT NULL DO NOTHING
  RETURNING id INTO v_conversation;

  IF v_conversation IS NULL THEN
    SELECT c.id INTO v_conversation
    FROM public.conversations c
    WHERE c.booking_id = NEW.id;
  END IF;

  INSERT INTO public.conversation_participants(conversation_id, user_id, participant_role)
  VALUES (v_conversation, NEW.customer_id, 'customer')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.conversation_participants(conversation_id, user_id, participant_role)
  VALUES (v_conversation, v_professional_user, 'professional')
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_or_get_conversation(_professional_id uuid DEFAULT NULL, _booking_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_customer uuid;
  v_professional uuid;
  v_professional_user uuid;
  v_conversation uuid;
  v_status text;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Sign in to open a booking conversation' USING ERRCODE = '42501';
  END IF;
  IF _booking_id IS NULL THEN
    RAISE EXCEPTION 'Chat is available only through an eligible booking' USING ERRCODE = '42501';
  END IF;

  SELECT b.customer_id, b.professional_id, c.id, b.status::text
  INTO v_customer, v_professional, v_conversation, v_status
  FROM public.bookings b
  LEFT JOIN public.conversations c ON c.booking_id = b.id
  WHERE b.id = _booking_id;

  IF v_customer IS NULL
    OR v_status NOT IN ('accepted', 'confirmed', 'on_the_way', 'arriving', 'reached', 'started', 'in_progress', 'completed')
    OR (v_user <> v_customer AND NOT EXISTS (
      SELECT 1 FROM public.professionals p
      WHERE p.id = v_professional AND p.user_id = v_user
    ))
  THEN
    RAISE EXCEPTION 'This booking conversation is not available' USING ERRCODE = '42501';
  END IF;

  SELECT p.user_id INTO v_professional_user
  FROM public.professionals p
  WHERE p.id = v_professional;

  IF v_conversation IS NULL THEN
    INSERT INTO public.conversations(customer_id, professional_id, booking_id, created_by)
    VALUES (v_customer, v_professional, _booking_id, v_user)
    ON CONFLICT (booking_id) WHERE booking_id IS NOT NULL DO NOTHING
    RETURNING id INTO v_conversation;
    IF v_conversation IS NULL THEN
      SELECT c.id INTO v_conversation
      FROM public.conversations c
      WHERE c.booking_id = _booking_id;
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.chat_blocks cb
    WHERE (cb.blocker_id = v_user AND cb.blocked_id = CASE WHEN v_user = v_customer THEN v_professional_user ELSE v_customer END)
       OR (cb.blocker_id = CASE WHEN v_user = v_customer THEN v_professional_user ELSE v_customer END AND cb.blocked_id = v_user)
  ) THEN
    RAISE EXCEPTION 'This conversation is blocked';
  END IF;

  INSERT INTO public.conversation_participants(conversation_id, user_id, participant_role)
  VALUES (v_conversation, v_customer, 'customer') ON CONFLICT DO NOTHING;
  INSERT INTO public.conversation_participants(conversation_id, user_id, participant_role)
  VALUES (v_conversation, v_professional_user, 'professional') ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object('conversation_id', v_conversation, 'booking_id', _booking_id, 'professional_id', v_professional);
END;
$$;
REVOKE ALL ON FUNCTION public.create_or_get_conversation(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_or_get_conversation(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_conversations()
RETURNS TABLE (
  conversation_id uuid, booking_id uuid, professional_id uuid, customer_id uuid,
  counterpart_id uuid, counterpart_name text, counterpart_avatar_url text,
  category text, booking_status text, booking_date date, booking_time text,
  last_message text, last_message_at timestamptz, unread_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT c.id, c.booking_id, c.professional_id, c.customer_id,
    CASE WHEN c.customer_id = auth.uid() THEN p.user_id ELSE c.customer_id END,
    CASE WHEN c.customer_id = auth.uid() THEN p.name ELSE cp.name END,
    CASE WHEN c.customer_id = auth.uid() THEN p.photo_url ELSE cp.avatar_url END,
    COALESCE(b.category, p.category), b.status::text, b.date, b.time,
    COALESCE(latest.body, CASE WHEN latest.attachment_path IS NOT NULL THEN 'Photo attachment' ELSE NULL END),
    COALESCE(latest.created_at, c.last_message_at),
    (SELECT count(*) FROM public.messages m
      WHERE m.conversation_id = c.id AND m.sender_id <> auth.uid()
        AND (own.last_read_at IS NULL OR m.created_at > own.last_read_at))
  FROM public.conversations c
  JOIN public.conversation_participants own ON own.conversation_id = c.id AND own.user_id = auth.uid()
  JOIN public.professionals p ON p.id = c.professional_id
  JOIN public.profiles cp ON cp.id = c.customer_id
  JOIN public.bookings b ON b.id = c.booking_id
  LEFT JOIN LATERAL (
    SELECT m.body, m.attachment_path, m.created_at
    FROM public.messages m
    WHERE m.conversation_id = c.id
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT 1
  ) latest ON true
  WHERE public.can_access_booking_chat(c.id)
  ORDER BY COALESCE(latest.created_at, c.last_message_at) DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_conversations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_conversations() TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_conversation_read(_conversation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_access_booking_chat(_conversation_id) THEN
    RAISE EXCEPTION 'Conversation access denied' USING ERRCODE = '42501';
  END IF;
  UPDATE public.conversation_participants
  SET last_read_at = now()
  WHERE conversation_id = _conversation_id AND user_id = auth.uid();
END;
$$;
REVOKE ALL ON FUNCTION public.mark_conversation_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_conversation_read(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_chat_report(_conversation_id uuid, _category text, _details text, _message_id uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_other uuid;
  v_report uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_access_booking_chat(_conversation_id) THEN
    RAISE EXCEPTION 'Conversation access denied' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(COALESCE(_details, ''))) NOT BETWEEN 3 AND 1000
    OR _category NOT IN ('spam', 'abuse', 'fraud', 'safety', 'other')
  THEN
    RAISE EXCEPTION 'Choose a report reason and add between 3 and 1000 characters of detail';
  END IF;
  SELECT cp.user_id INTO v_other
  FROM public.conversation_participants cp
  WHERE cp.conversation_id = _conversation_id AND cp.user_id <> auth.uid()
  LIMIT 1;
  IF v_other IS NULL THEN
    RAISE EXCEPTION 'Conversation participant not found';
  END IF;
  IF _message_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.messages m
    WHERE m.id = _message_id AND m.conversation_id = _conversation_id
  ) THEN
    RAISE EXCEPTION 'Message does not belong to this conversation';
  END IF;
  INSERT INTO public.chat_reports(conversation_id, message_id, reporter_id, reported_user_id, category, details)
  VALUES (_conversation_id, _message_id, auth.uid(), v_other, _category, btrim(_details))
  RETURNING id INTO v_report;
  RETURN v_report;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_chat_report(uuid, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_chat_report(uuid, text, text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.validate_conversation_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage, pg_temp
AS $$
DECLARE
  v_customer uuid;
  v_booking uuid;
  v_professional_user uuid;
BEGIN
  IF auth.uid() IS NULL OR NEW.sender_id <> auth.uid() THEN
    RAISE EXCEPTION 'Message sender does not match the signed-in account' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(COALESCE(NEW.body, ''))) > 2000
    OR (btrim(COALESCE(NEW.body, '')) = '' AND NEW.attachment_path IS NULL)
  THEN
    RAISE EXCEPTION 'Messages need text or a photo and must be no more than 2000 characters';
  END IF;
  SELECT c.customer_id, c.booking_id, p.user_id
  INTO v_customer, v_booking, v_professional_user
  FROM public.conversations c
  JOIN public.professionals p ON p.id = c.professional_id
  WHERE c.id = NEW.conversation_id;
  IF v_customer IS NULL
    OR NOT public.can_access_booking_chat(NEW.conversation_id)
    OR NOT EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id = NEW.conversation_id AND cp.user_id = auth.uid()
    )
  THEN
    RAISE EXCEPTION 'Conversation access denied' USING ERRCODE = '42501';
  END IF;
  IF NEW.booking_id IS NOT NULL AND NEW.booking_id IS DISTINCT FROM v_booking THEN
    RAISE EXCEPTION 'Message booking does not match its conversation';
  END IF;
  NEW.booking_id := v_booking;
  IF EXISTS (
    SELECT 1 FROM public.chat_blocks cb
    WHERE (cb.blocker_id = auth.uid() AND cb.blocked_id = CASE WHEN auth.uid() = v_customer THEN v_professional_user ELSE v_customer END)
       OR (cb.blocker_id = CASE WHEN auth.uid() = v_customer THEN v_professional_user ELSE v_customer END AND cb.blocked_id = auth.uid())
  ) THEN
    RAISE EXCEPTION 'Messaging is blocked for this conversation';
  END IF;
  IF NEW.attachment_path IS NOT NULL AND (
    split_part(NEW.attachment_path, '/', 1) <> NEW.conversation_id::text
    OR split_part(NEW.attachment_path, '/', 2) <> auth.uid()::text
    OR NOT EXISTS (
      SELECT 1 FROM storage.objects o
      WHERE o.bucket_id = 'chat-attachments' AND o.name = NEW.attachment_path
    )
  ) THEN
    RAISE EXCEPTION 'Chat attachment is not available to this conversation';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_conversation_message() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Users read their own conversation participation" ON public.conversation_participants;
CREATE POLICY "Users read their own conversation participation"
  ON public.conversation_participants FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND public.can_access_booking_chat(conversation_id));

DROP POLICY IF EXISTS "Users update only their own read position" ON public.conversation_participants;
CREATE POLICY "Users update only their own read position"
  ON public.conversation_participants FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND public.can_access_booking_chat(conversation_id))
  WITH CHECK (auth.uid() = user_id AND public.can_access_booking_chat(conversation_id));

DROP POLICY IF EXISTS "Participants read conversations" ON public.conversations;
CREATE POLICY "Participants read conversations"
  ON public.conversations FOR SELECT TO authenticated
  USING (public.can_access_booking_chat(id));

DROP POLICY IF EXISTS "Conversation participants read messages" ON public.messages;
CREATE POLICY "Conversation participants read messages"
  ON public.messages FOR SELECT TO authenticated
  USING (
    public.can_access_booking_chat(conversation_id)
    AND EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Conversation participants send messages" ON public.messages;
CREATE POLICY "Conversation participants send messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.can_access_booking_chat(conversation_id)
    AND EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users report conversations they participate in" ON public.chat_reports;
CREATE POLICY "Users report conversations they participate in"
  ON public.chat_reports FOR INSERT TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND reporter_id <> reported_user_id
    AND public.can_access_booking_chat(conversation_id)
    AND EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id = chat_reports.conversation_id AND cp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Chat participants read private attachments" ON storage.objects;
CREATE POLICY "Chat participants read private attachments"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.can_access_booking_chat(split_part(name, '/', 1)::uuid)
    AND EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id::text = split_part(name, '/', 1) AND cp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Chat participants upload their private attachments" ON storage.objects;
CREATE POLICY "Chat participants upload their private attachments"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'chat-attachments'
    AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND split_part(name, '/', 2) = auth.uid()::text
    AND public.can_access_booking_chat(split_part(name, '/', 1)::uuid)
    AND EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id::text = split_part(name, '/', 1) AND cp.user_id = auth.uid()
    )
  );