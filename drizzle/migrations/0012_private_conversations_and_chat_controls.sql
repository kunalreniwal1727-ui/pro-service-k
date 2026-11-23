CREATE OR REPLACE FUNCTION public.ensure_booking_conversation()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_conversation uuid; v_professional_user uuid;
BEGIN
  SELECT p.user_id INTO v_professional_user FROM public.professionals p WHERE p.id=NEW.professional_id;
  SELECT c.id INTO v_conversation FROM public.conversations c
    WHERE c.customer_id=NEW.customer_id AND c.professional_id=NEW.professional_id AND c.booking_id IS NULL
    ORDER BY c.created_at DESC LIMIT 1 FOR UPDATE;
  IF v_conversation IS NOT NULL THEN
    UPDATE public.conversations SET booking_id=NEW.id WHERE id=v_conversation;
  ELSE
    INSERT INTO public.conversations(customer_id,professional_id,booking_id,created_by)
      VALUES(NEW.customer_id,NEW.professional_id,NEW.id,NEW.customer_id)
      ON CONFLICT (booking_id) WHERE booking_id IS NOT NULL DO NOTHING
      RETURNING id INTO v_conversation;
    IF v_conversation IS NULL THEN SELECT c.id INTO v_conversation FROM public.conversations c WHERE c.booking_id=NEW.id; END IF;
  END IF;
  INSERT INTO public.conversation_participants(conversation_id,user_id,participant_role)
    VALUES(v_conversation,NEW.customer_id,'customer') ON CONFLICT DO NOTHING;
  INSERT INTO public.conversation_participants(conversation_id,user_id,participant_role)
    VALUES(v_conversation,v_professional_user,'professional') ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_booking_conversation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER booking_conversation_after_insert AFTER INSERT ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.ensure_booking_conversation();

CREATE OR REPLACE FUNCTION public.create_or_get_conversation(_professional_id uuid DEFAULT NULL, _booking_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_user uuid:=auth.uid(); v_customer uuid; v_professional uuid; v_professional_user uuid; v_conversation uuid; v_booking uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to start a conversation' USING ERRCODE='42501'; END IF;
  IF _booking_id IS NOT NULL THEN
    SELECT b.customer_id,b.professional_id,c.id INTO v_customer,v_professional,v_conversation
    FROM public.bookings b LEFT JOIN public.conversations c ON c.booking_id=b.id WHERE b.id=_booking_id;
    IF v_customer IS NULL OR (v_user<>v_customer AND NOT EXISTS(SELECT 1 FROM public.professionals p WHERE p.id=v_professional AND p.user_id=v_user)) THEN
      RAISE EXCEPTION 'This booking conversation is not available' USING ERRCODE='42501';
    END IF;
    v_booking:=_booking_id;
    SELECT p.user_id INTO v_professional_user FROM public.professionals p WHERE p.id=v_professional;
    IF v_conversation IS NULL THEN
      INSERT INTO public.conversations(customer_id,professional_id,booking_id,created_by)
      VALUES(v_customer,v_professional,v_booking,v_user)
      ON CONFLICT (booking_id) WHERE booking_id IS NOT NULL DO NOTHING RETURNING id INTO v_conversation;
      IF v_conversation IS NULL THEN SELECT c.id INTO v_conversation FROM public.conversations c WHERE c.booking_id=v_booking; END IF;
    END IF;
  ELSE
    IF _professional_id IS NULL THEN RAISE EXCEPTION 'Choose a professional'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.professionals p WHERE p.id=_professional_id AND p.verification_status='approved' AND p.user_id<>v_user)
       OR public.professional_account_is_suspended(_professional_id) THEN RAISE EXCEPTION 'This professional is unavailable for chat'; END IF;
    SELECT p.user_id INTO v_professional_user FROM public.professionals p WHERE p.id=_professional_id;
    v_customer:=v_user; v_professional:=_professional_id;
    INSERT INTO public.conversations(customer_id,professional_id,created_by)
    VALUES(v_customer,v_professional,v_user)
    ON CONFLICT (customer_id,professional_id) WHERE booking_id IS NULL DO NOTHING RETURNING id INTO v_conversation;
    IF v_conversation IS NULL THEN SELECT c.id INTO v_conversation FROM public.conversations c WHERE c.customer_id=v_customer AND c.professional_id=v_professional AND c.booking_id IS NULL; END IF;
  END IF;
  IF EXISTS(SELECT 1 FROM public.chat_blocks cb WHERE (cb.blocker_id=v_user AND cb.blocked_id=CASE WHEN v_user=v_customer THEN v_professional_user ELSE v_customer END)
       OR (cb.blocker_id=CASE WHEN v_user=v_customer THEN v_professional_user ELSE v_customer END AND cb.blocked_id=v_user)) THEN
    RAISE EXCEPTION 'This conversation is blocked';
  END IF;
  INSERT INTO public.conversation_participants(conversation_id,user_id,participant_role) VALUES(v_conversation,v_customer,'customer') ON CONFLICT DO NOTHING;
  INSERT INTO public.conversation_participants(conversation_id,user_id,participant_role) VALUES(v_conversation,v_professional_user,'professional') ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('conversation_id',v_conversation,'booking_id',v_booking,'professional_id',v_professional);
END;
$$;
REVOKE ALL ON FUNCTION public.create_or_get_conversation(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_or_get_conversation(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_conversations()
RETURNS TABLE (
  conversation_id uuid, booking_id uuid, professional_id uuid, customer_id uuid,
  counterpart_id uuid, counterpart_name text, counterpart_avatar_url text,
  category text, booking_status text, booking_date date, booking_time text,
  last_message text, last_message_at timestamptz, unread_count bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
  RETURN QUERY
  SELECT c.id,c.booking_id,c.professional_id,c.customer_id,
    CASE WHEN c.customer_id=auth.uid() THEN p.user_id ELSE c.customer_id END,
    CASE WHEN c.customer_id=auth.uid() THEN p.name ELSE cp.name END,
    CASE WHEN c.customer_id=auth.uid() THEN p.photo_url ELSE cp.avatar_url END,
    COALESCE(b.category,p.category),b.status::text,b.date,b.time,
    COALESCE(latest.body,CASE WHEN latest.attachment_path IS NOT NULL THEN 'Photo attachment' ELSE NULL END),
    COALESCE(latest.created_at,c.last_message_at),
    (SELECT count(*) FROM public.messages m WHERE m.conversation_id=c.id AND m.sender_id<>auth.uid() AND (own.last_read_at IS NULL OR m.created_at>own.last_read_at))
  FROM public.conversations c
  JOIN public.conversation_participants own ON own.conversation_id=c.id AND own.user_id=auth.uid()
  JOIN public.professionals p ON p.id=c.professional_id
  JOIN public.profiles cp ON cp.id=c.customer_id
  LEFT JOIN public.bookings b ON b.id=c.booking_id
  LEFT JOIN LATERAL (SELECT m.body,m.attachment_path,m.created_at FROM public.messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC,m.id DESC LIMIT 1) latest ON true
  ORDER BY COALESCE(latest.created_at,c.last_message_at) DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_conversations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_conversations() TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_conversation_read(_conversation_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.conversation_participants cp WHERE cp.conversation_id=_conversation_id AND cp.user_id=auth.uid()) THEN
    RAISE EXCEPTION 'Conversation access denied' USING ERRCODE='42501';
  END IF;
  UPDATE public.conversation_participants SET last_read_at=now() WHERE conversation_id=_conversation_id AND user_id=auth.uid();
END;
$$;
REVOKE ALL ON FUNCTION public.mark_conversation_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_conversation_read(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_chat_block(_other_user_id uuid, _blocked boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR _other_user_id IS NULL OR _other_user_id=auth.uid() THEN RAISE EXCEPTION 'Choose a valid account to block'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_other_user_id) THEN RAISE EXCEPTION 'Account not found'; END IF;
  IF COALESCE(_blocked,false) THEN
    INSERT INTO public.chat_blocks(blocker_id,blocked_id) VALUES(auth.uid(),_other_user_id) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.chat_blocks WHERE blocker_id=auth.uid() AND blocked_id=_other_user_id;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_chat_block(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_chat_block(uuid,boolean) TO authenticated;

REVOKE INSERT ON public.chat_reports FROM authenticated;
CREATE OR REPLACE FUNCTION public.submit_chat_report(_conversation_id uuid,_category text,_details text,_message_id uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_other uuid; v_report uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
  IF length(btrim(COALESCE(_details,''))) NOT BETWEEN 3 AND 1000 OR _category NOT IN ('spam','abuse','fraud','safety','other') THEN RAISE EXCEPTION 'Choose a report reason and add between 3 and 1000 characters of detail'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.conversation_participants cp WHERE cp.conversation_id=_conversation_id AND cp.user_id=auth.uid()) THEN RAISE EXCEPTION 'Conversation access denied' USING ERRCODE='42501'; END IF;
  SELECT cp.user_id INTO v_other FROM public.conversation_participants cp WHERE cp.conversation_id=_conversation_id AND cp.user_id<>auth.uid() LIMIT 1;
  IF v_other IS NULL THEN RAISE EXCEPTION 'Conversation participant not found'; END IF;
  IF _message_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.messages m WHERE m.id=_message_id AND m.conversation_id=_conversation_id) THEN RAISE EXCEPTION 'Message does not belong to this conversation'; END IF;
  INSERT INTO public.chat_reports(conversation_id,message_id,reporter_id,reported_user_id,category,details)
  VALUES(_conversation_id,_message_id,auth.uid(),v_other,_category,btrim(_details)) RETURNING id INTO v_report;
  RETURN v_report;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_chat_report(uuid,text,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_chat_report(uuid,text,text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_get_chat_reports()
RETURNS TABLE (
  report_id uuid, conversation_id uuid, reporter_id uuid, reported_user_id uuid,
  category text, details text, status text, admin_notes text, created_at timestamptz, message_context jsonb
)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_owner(auth.uid()) THEN RAISE EXCEPTION 'Only the platform owner can review chat reports' USING ERRCODE='42501'; END IF;
  INSERT INTO public.chat_report_audit(report_id,actor_id,action,details)
    SELECT r.id,auth.uid(),'report_viewed',jsonb_build_object('category',r.category) FROM public.chat_reports r WHERE r.status IN ('open','under_review');
  RETURN QUERY
  SELECT r.id,r.conversation_id,r.reporter_id,r.reported_user_id,r.category,r.details,r.status,r.admin_notes,r.created_at,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('sender_id',m.sender_id,'body',m.body,'has_attachment',m.attachment_path IS NOT NULL,'created_at',m.created_at) ORDER BY m.created_at DESC)
      FROM (SELECT m.* FROM public.messages m WHERE m.conversation_id=r.conversation_id ORDER BY m.created_at DESC LIMIT 10) m),'[]'::jsonb)
  FROM public.chat_reports r ORDER BY CASE WHEN r.status='open' THEN 0 WHEN r.status='under_review' THEN 1 ELSE 2 END,r.created_at DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_get_chat_reports() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_chat_reports() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_manage_chat_report(_report_id uuid,_status text,_notes text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_before jsonb; v_after jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_owner(auth.uid()) THEN RAISE EXCEPTION 'Only the platform owner can manage chat reports' USING ERRCODE='42501'; END IF;
  IF _status NOT IN ('open','under_review','resolved','rejected') OR length(COALESCE(_notes,''))>2000 THEN RAISE EXCEPTION 'Chat report update is invalid'; END IF;
  SELECT to_jsonb(r) INTO v_before FROM public.chat_reports r WHERE r.id=_report_id FOR UPDATE;
  IF v_before IS NULL THEN RAISE EXCEPTION 'Chat report not found'; END IF;
  UPDATE public.chat_reports SET status=_status,admin_notes=NULLIF(btrim(COALESCE(_notes,'')),''),reviewed_by=auth.uid(),reviewed_at=now() WHERE id=_report_id;
  SELECT to_jsonb(r) INTO v_after FROM public.chat_reports r WHERE r.id=_report_id;
  INSERT INTO public.chat_report_audit(report_id,actor_id,action,details) VALUES(_report_id,auth.uid(),'report_updated',jsonb_build_object('previous',v_before,'new',v_after));
END;
$$;
REVOKE ALL ON FUNCTION public.admin_manage_chat_report(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_manage_chat_report(uuid,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.validate_conversation_message()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, storage, pg_temp
AS $$
DECLARE v_customer uuid; v_booking uuid; v_professional_user uuid;
BEGIN
  IF auth.uid() IS NULL OR NEW.sender_id<>auth.uid() THEN RAISE EXCEPTION 'Message sender does not match the signed-in account' USING ERRCODE='42501'; END IF;
  IF length(btrim(COALESCE(NEW.body,'')))>2000 OR (btrim(COALESCE(NEW.body,''))='' AND NEW.attachment_path IS NULL) THEN RAISE EXCEPTION 'Messages need text or a photo and must be no more than 2000 characters'; END IF;
  SELECT c.customer_id,c.booking_id,p.user_id INTO v_customer,v_booking,v_professional_user
  FROM public.conversations c JOIN public.professionals p ON p.id=c.professional_id WHERE c.id=NEW.conversation_id;
  IF v_customer IS NULL OR NOT EXISTS(SELECT 1 FROM public.conversation_participants cp WHERE cp.conversation_id=NEW.conversation_id AND cp.user_id=auth.uid()) THEN RAISE EXCEPTION 'Conversation access denied' USING ERRCODE='42501'; END IF;
  IF NEW.booking_id IS NOT NULL AND NEW.booking_id IS DISTINCT FROM v_booking THEN RAISE EXCEPTION 'Message booking does not match its conversation'; END IF;
  NEW.booking_id:=v_booking;
  IF EXISTS(SELECT 1 FROM public.chat_blocks cb WHERE
    (cb.blocker_id=auth.uid() AND cb.blocked_id=CASE WHEN auth.uid()=v_customer THEN v_professional_user ELSE v_customer END)
    OR (cb.blocker_id=CASE WHEN auth.uid()=v_customer THEN v_professional_user ELSE v_customer END AND cb.blocked_id=auth.uid())) THEN RAISE EXCEPTION 'Messaging is blocked for this conversation'; END IF;
  IF NEW.attachment_path IS NOT NULL AND (
    split_part(NEW.attachment_path,'/',1)<>NEW.conversation_id::text
    OR split_part(NEW.attachment_path,'/',2)<>auth.uid()::text
    OR NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='chat-attachments' AND o.name=NEW.attachment_path)
  ) THEN RAISE EXCEPTION 'Chat attachment is not available to this conversation'; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_conversation_message() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER messages_validate_conversation BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.validate_conversation_message();

CREATE OR REPLACE FUNCTION public.notify_conversation_message()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_customer uuid; v_professional uuid; v_recipient uuid;
BEGIN
  SELECT c.customer_id,p.user_id INTO v_customer,v_professional FROM public.conversations c JOIN public.professionals p ON p.id=c.professional_id WHERE c.id=NEW.conversation_id;
  UPDATE public.conversations SET last_message_at=NEW.created_at WHERE id=NEW.conversation_id;
  v_recipient:=CASE WHEN NEW.sender_id=v_customer THEN v_professional ELSE v_customer END;
  IF v_recipient IS NOT NULL THEN
    INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(v_recipient,'system','New ProService message','You have a new message.','/dashboard?tab=messages');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_conversation_message() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER messages_notify_conversation_participant AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.notify_conversation_message();

CREATE OR REPLACE FUNCTION public.notify_professional_booking_request()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_user uuid; v_title text; v_body text;
BEGIN
  SELECT p.user_id INTO v_user FROM public.professionals p WHERE p.id=NEW.professional_id;
  v_title:=CASE WHEN NEW.request_type='quick' THEN 'Quick Service request' ELSE 'New booking request' END;
  v_body:=CASE WHEN NEW.request_type='quick' THEN 'An urgent customer request is ready for your response.' ELSE 'A customer has requested your service.' END;
  INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(v_user,'booking_created',v_title,v_body,'/dashboard?tab=incoming');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_professional_booking_request() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER booking_request_notify_professional AFTER INSERT ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.notify_professional_booking_request();

CREATE OR REPLACE FUNCTION public.cleanup_booking_location_snapshot()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status IN ('completed','cancelled','rejected') AND NEW.status IS DISTINCT FROM OLD.status THEN DELETE FROM public.booking_location_snapshots WHERE booking_id=NEW.id; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.cleanup_booking_location_snapshot() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER booking_location_cleanup_after_terminal_status AFTER UPDATE OF status ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.cleanup_booking_location_snapshot();