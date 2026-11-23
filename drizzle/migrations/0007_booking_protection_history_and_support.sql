ALTER TYPE public.dispute_category ADD VALUE IF NOT EXISTS 'incorrect_service';
ALTER TYPE public.dispute_category ADD VALUE IF NOT EXISTS 'booking_problem';
ALTER TYPE public.dispute_status ADD VALUE IF NOT EXISTS 'awaiting_customer_response';
ALTER TYPE public.dispute_status ADD VALUE IF NOT EXISTS 'closed';

ALTER TABLE public.bookings ADD COLUMN completed_at timestamptz;
ALTER TABLE public.disputes ADD COLUMN submission_key uuid;
ALTER TABLE public.dispute_timeline ADD COLUMN customer_visible boolean NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS disputes_reporter_submission_key
  ON public.disputes (reporter_id, submission_key)
  WHERE submission_key IS NOT NULL;

CREATE TABLE public.booking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  actor_id uuid,
  event_type text NOT NULL,
  previous_status text,
  new_status text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_events TO authenticated;
GRANT ALL ON public.booking_events TO service_role;
ALTER TABLE public.booking_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY booking_events_participants_read
  ON public.booking_events FOR SELECT TO authenticated
  USING (
    public.is_platform_owner((SELECT auth.uid()))
    OR EXISTS (
      SELECT 1 FROM public.bookings AS b
      WHERE b.id = booking_events.booking_id
        AND b.customer_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.bookings AS b
      JOIN public.professionals AS p ON p.id = b.professional_id
      WHERE b.id = booking_events.booking_id
        AND p.user_id = (SELECT auth.uid())
    )
  );
CREATE INDEX IF NOT EXISTS booking_events_booking_created
  ON public.booking_events (booking_id, created_at DESC);

CREATE TABLE public.booking_protection_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  enabled boolean NOT NULL DEFAULT true,
  eligible_categories text[] NOT NULL DEFAULT ARRAY['cleaning','plumbing','electrical','painting','ac-repair','carpentry','salon','pest']::text[],
  support_window_days integer NOT NULL DEFAULT 7 CHECK (support_window_days BETWEEN 1 AND 365),
  issue_categories text[] NOT NULL DEFAULT ARRAY['no_show','poor_quality','incorrect_service','fake_behavior','wrong_pricing','abuse','payment_issue','spam_fraud','booking_problem','other']::text[],
  resolution_options text[] NOT NULL DEFAULT ARRAY['Payment review','Service follow-up','Professional guidance','Close without further action']::text[],
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_protection_settings TO authenticated;
GRANT ALL ON public.booking_protection_settings TO service_role;
ALTER TABLE public.booking_protection_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY booking_protection_settings_owner_read
  ON public.booking_protection_settings FOR SELECT TO authenticated
  USING (public.is_platform_owner((SELECT auth.uid())));

CREATE TABLE public.booking_protection_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  action text NOT NULL,
  previous_settings jsonb NOT NULL,
  new_settings jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_protection_audit TO authenticated;
GRANT ALL ON public.booking_protection_audit TO service_role;
ALTER TABLE public.booking_protection_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY booking_protection_audit_owner_read
  ON public.booking_protection_audit FOR SELECT TO authenticated
  USING (public.is_platform_owner((SELECT auth.uid())));

CREATE INDEX IF NOT EXISTS disputes_booking_created
  ON public.disputes (booking_id, created_at DESC);
CREATE INDEX IF NOT EXISTS dispute_timeline_case_created
  ON public.dispute_timeline (dispute_id, created_at);

DROP POLICY IF EXISTS "Users create disputes" ON public.disputes;
DROP POLICY IF EXISTS "Platform owner updates disputes" ON public.disputes;
DROP POLICY IF EXISTS "Timeline insert by parties" ON public.dispute_timeline;
DROP POLICY IF EXISTS "Timeline viewable by dispute parties" ON public.dispute_timeline;
CREATE POLICY dispute_timeline_visible_to_parties
  ON public.dispute_timeline FOR SELECT TO authenticated
  USING (
    public.is_platform_owner((SELECT auth.uid()))
    OR (
      customer_visible
      AND EXISTS (
        SELECT 1 FROM public.disputes AS d
        WHERE d.id = dispute_timeline.dispute_id
          AND (d.reporter_id = (SELECT auth.uid()) OR d.reported_user_id = (SELECT auth.uid()))
      )
    )
  );

CREATE POLICY "Owners remove unattached support photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'dispute-evidence'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND NOT EXISTS (
      SELECT 1 FROM public.disputes AS d
      WHERE d.evidence_urls @> ARRAY[storage.objects.name]
    )
  );

CREATE OR REPLACE FUNCTION public.booking_protection_config()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_build_object(
        'enabled', s.enabled,
        'eligible_categories', to_jsonb(s.eligible_categories),
        'support_window_days', s.support_window_days,
        'issue_categories', to_jsonb(s.issue_categories),
        'resolution_options', to_jsonb(s.resolution_options),
        'updated_at', s.updated_at
      )
      FROM public.booking_protection_settings AS s
      WHERE s.id = true
    ),
    jsonb_build_object(
      'enabled', true,
      'eligible_categories', to_jsonb(ARRAY['cleaning','plumbing','electrical','painting','ac-repair','carpentry','salon','pest']::text[]),
      'support_window_days', 7,
      'issue_categories', to_jsonb(ARRAY['no_show','poor_quality','incorrect_service','fake_behavior','wrong_pricing','abuse','payment_issue','spam_fraud','booking_problem','other']::text[]),
      'resolution_options', to_jsonb(ARRAY['Payment review','Service follow-up','Professional guidance','Close without further action']::text[]),
      'updated_at', NULL
    )
  );
$$;
REVOKE ALL ON FUNCTION public.booking_protection_config() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_protection_config() TO service_role;

CREATE OR REPLACE FUNCTION public.get_booking_protection_settings()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT COALESCE(public.is_platform_owner(auth.uid()), false) THEN
    RAISE EXCEPTION 'Only the platform owner can view booking protection settings' USING ERRCODE = '42501';
  END IF;
  RETURN public.booking_protection_config();
END;
$$;
REVOKE ALL ON FUNCTION public.get_booking_protection_settings() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_booking_protection_settings() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.save_booking_protection_settings(_input jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_enabled boolean;
  v_days integer;
  v_categories text[];
  v_issue_categories text[];
  v_resolution_options text[];
  v_allowed_categories text[] := ARRAY['cleaning','plumbing','electrical','painting','ac-repair','carpentry','salon','pest']::text[];
  v_before jsonb;
  v_after jsonb;
BEGIN
  IF NOT COALESCE(public.is_platform_owner(auth.uid()), false) THEN
    RAISE EXCEPTION 'Only the platform owner can change booking protection settings' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(_input) IS DISTINCT FROM 'object'
    OR jsonb_typeof(_input->'enabled') IS DISTINCT FROM 'boolean'
    OR jsonb_typeof(_input->'eligible_categories') IS DISTINCT FROM 'array'
    OR jsonb_typeof(_input->'issue_categories') IS DISTINCT FROM 'array'
    OR jsonb_typeof(_input->'resolution_options') IS DISTINCT FROM 'array'
    OR COALESCE(_input->>'support_window_days','') !~ '^[0-9]+$'
  THEN
    RAISE EXCEPTION 'Booking protection settings are incomplete or invalid';
  END IF;

  v_enabled := (_input->>'enabled')::boolean;
  v_days := (_input->>'support_window_days')::integer;
  IF v_days < 1 OR v_days > 365 THEN
    RAISE EXCEPTION 'Support window must be between 1 and 365 days';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT btrim(value)), ARRAY[]::text[])
    INTO v_categories
    FROM jsonb_array_elements_text(_input->'eligible_categories') AS category_items(value);
  IF EXISTS (
    SELECT 1 FROM unnest(v_categories) AS requested(value)
    WHERE NOT (requested.value = ANY(v_allowed_categories))
  ) THEN
    RAISE EXCEPTION 'One or more eligible service categories are not supported';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT btrim(value)), ARRAY[]::text[])
    INTO v_issue_categories
    FROM jsonb_array_elements_text(_input->'issue_categories') AS issue_items(value);
  IF cardinality(v_issue_categories) < 1 OR cardinality(v_issue_categories) > 10
    OR EXISTS (
      SELECT 1 FROM unnest(v_issue_categories) AS requested(value)
      WHERE NOT EXISTS (
        SELECT 1 FROM unnest(enum_range(NULL::public.dispute_category)) AS allowed(value)
        WHERE allowed.value::text = requested.value
      )
    )
  THEN
    RAISE EXCEPTION 'Select one or more valid support issue categories';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT btrim(value)), ARRAY[]::text[])
    INTO v_resolution_options
    FROM jsonb_array_elements_text(_input->'resolution_options') AS option_items(value);
  IF cardinality(v_resolution_options) < 1 OR cardinality(v_resolution_options) > 8
    OR EXISTS (
      SELECT 1 FROM unnest(v_resolution_options) AS resolution_values(value)
      WHERE length(resolution_values.value) < 1 OR length(resolution_values.value) > 100
    )
  THEN
    RAISE EXCEPTION 'Add between one and eight resolution labels of up to 100 characters';
  END IF;

  v_before := public.booking_protection_config();
  INSERT INTO public.booking_protection_settings (
    id, enabled, eligible_categories, support_window_days,
    issue_categories, resolution_options, updated_by
  ) VALUES (
    true, v_enabled, v_categories, v_days,
    v_issue_categories, v_resolution_options, auth.uid()
  )
  ON CONFLICT (id) DO UPDATE SET
    enabled = EXCLUDED.enabled,
    eligible_categories = EXCLUDED.eligible_categories,
    support_window_days = EXCLUDED.support_window_days,
    issue_categories = EXCLUDED.issue_categories,
    resolution_options = EXCLUDED.resolution_options,
    updated_by = EXCLUDED.updated_by,
    updated_at = now();

  v_after := public.booking_protection_config();
  INSERT INTO public.booking_protection_audit (actor_id, action, previous_settings, new_settings)
  VALUES (auth.uid(), 'settings_updated', v_before, v_after);
  RETURN v_after;
END;
$$;
REVOKE ALL ON FUNCTION public.save_booking_protection_settings(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_booking_protection_settings(jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_my_booking_protection(_booking_ids uuid[])
RETURNS TABLE (booking_id uuid, eligible boolean, window_ends_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_config jsonb := public.booking_protection_config();
  v_window_days integer := COALESCE((v_config->>'support_window_days')::integer, 7);
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Sign in to view booking protection status' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(cardinality(_booking_ids), 0) > 100 THEN
    RAISE EXCEPTION 'Too many bookings requested';
  END IF;

  RETURN QUERY
  SELECT
    b.id,
    COALESCE((v_config->>'enabled')::boolean, false)
      AND (v_config->'eligible_categories' ? b.category)
      AND b.status::text IN ('confirmed','completed')
      AND (
        b.status::text = 'confirmed'
        OR (
          b.completed_at IS NOT NULL
          AND now() <= b.completed_at + make_interval(days => v_window_days)
        )
      ) AS eligible,
    CASE WHEN b.completed_at IS NOT NULL
      THEN b.completed_at + make_interval(days => v_window_days)
      ELSE NULL
    END AS window_ends_at
  FROM public.bookings AS b
  WHERE b.id = ANY(_booking_ids)
    AND (
      b.customer_id = v_actor
      OR EXISTS (
        SELECT 1 FROM public.professionals AS p
        WHERE p.id = b.professional_id AND p.user_id = v_actor
      )
      OR public.is_platform_owner(v_actor)
    );
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_booking_protection(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_booking_protection(uuid[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_booking_completed_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status::text = 'completed'
    AND OLD.status IS DISTINCT FROM NEW.status
    AND NEW.completed_at IS NULL
  THEN
    NEW.completed_at := now();
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.set_booking_completed_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_booking_completed_at() TO service_role;
CREATE TRIGGER booking_completed_at_before_update
  BEFORE UPDATE OF status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_booking_completed_at();

CREATE OR REPLACE FUNCTION public.log_booking_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.booking_events (booking_id, actor_id, event_type, new_status, details)
    VALUES (
      NEW.id, auth.uid(), 'booking_created', NEW.status::text,
      jsonb_build_object('date', NEW.date, 'time', NEW.time, 'category', NEW.category)
    );
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.booking_events (
      booking_id, actor_id, event_type, previous_status, new_status, details
    ) VALUES (
      NEW.id, auth.uid(), 'status_changed', OLD.status::text, NEW.status::text,
      CASE WHEN NEW.rejection_reason IS NOT NULL
        THEN jsonb_build_object('rejection_reason', NEW.rejection_reason)
        ELSE '{}'::jsonb
      END
    );
  END IF;
  IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    INSERT INTO public.booking_events (booking_id, actor_id, event_type, details)
    VALUES (
      NEW.id, auth.uid(), 'payment_status_changed',
      jsonb_build_object('payment_status', NEW.payment_status::text)
    );
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.log_booking_event() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_booking_event() TO service_role;
CREATE TRIGGER booking_event_on_insert
  AFTER INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.log_booking_event();
CREATE TRIGGER booking_event_on_update
  AFTER UPDATE OF status, payment_status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.log_booking_event();

INSERT INTO public.booking_events (booking_id, actor_id, event_type, details, created_at)
SELECT b.id, NULL, 'booking_created', jsonb_build_object('source', 'existing booking record'), b.created_at
FROM public.bookings AS b;

CREATE OR REPLACE FUNCTION public.submit_booking_support_case(
  _request_id uuid,
  _booking_id uuid,
  _category public.dispute_category,
  _description text,
  _evidence_paths text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_booking public.bookings%ROWTYPE;
  v_professional_user_id uuid;
  v_reported_user_id uuid;
  v_config jsonb;
  v_paths text[] := COALESCE(_evidence_paths, ARRAY[]::text[]);
  v_path text;
  v_case public.disputes%ROWTYPE;
  v_admin_id uuid;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Sign in to submit a support case' USING ERRCODE = '42501';
  END IF;
  IF _request_id IS NULL OR _booking_id IS NULL THEN
    RAISE EXCEPTION 'A booking and request reference are required';
  END IF;
  SELECT * INTO v_case
    FROM public.disputes
    WHERE reporter_id = v_actor AND submission_key = _request_id;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'id', v_case.id,
      'reference', 'PSC-' || upper(replace(v_case.id::text, '-', '')),
      'created', false
    );
  END IF;
  IF length(btrim(COALESCE(_description, ''))) < 10 OR length(_description) > 2000 THEN
    RAISE EXCEPTION 'Describe the issue in 10 to 2000 characters';
  END IF;
  IF cardinality(v_paths) > 5 THEN
    RAISE EXCEPTION 'You can attach up to five photos';
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = _booking_id FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;
  SELECT p.user_id INTO v_professional_user_id
    FROM public.professionals AS p WHERE p.id = v_booking.professional_id;
  IF v_professional_user_id IS NULL
    OR (v_actor <> v_booking.customer_id AND v_actor <> v_professional_user_id)
  THEN
    RAISE EXCEPTION 'You can report only a booking you are part of' USING ERRCODE = '42501';
  END IF;

  v_config := public.booking_protection_config();
  IF NOT (v_config->'issue_categories' ? _category::text) THEN
    RAISE EXCEPTION 'This support issue category is not currently available';
  END IF;
  IF cardinality(v_paths) > 0 THEN
    FOREACH v_path IN ARRAY v_paths LOOP
      IF v_path IS NULL
        OR split_part(v_path, '/', 1) <> v_actor::text
        OR split_part(v_path, '/', 2) = ''
        OR v_path LIKE '%..%'
        OR NOT EXISTS (
          SELECT 1 FROM storage.objects AS o
          WHERE o.bucket_id = 'dispute-evidence' AND o.name = v_path
        )
      THEN
        RAISE EXCEPTION 'An attached photo is invalid or unavailable';
      END IF;
    END LOOP;
  END IF;

  v_reported_user_id := CASE
    WHEN v_actor = v_booking.customer_id THEN v_professional_user_id
    ELSE v_booking.customer_id
  END;
  INSERT INTO public.disputes (
    booking_id, reporter_id, reported_user_id, category, description,
    evidence_urls, status, priority, submission_key
  ) VALUES (
    _booking_id, v_actor, v_reported_user_id, _category, btrim(_description),
    v_paths, 'open'::public.dispute_status, 'medium'::public.dispute_priority, _request_id
  )
  ON CONFLICT (reporter_id, submission_key) WHERE submission_key IS NOT NULL DO NOTHING
  RETURNING * INTO v_case;

  IF v_case.id IS NULL THEN
    SELECT * INTO v_case
      FROM public.disputes
      WHERE reporter_id = v_actor AND submission_key = _request_id;
    RETURN jsonb_build_object(
      'id', v_case.id,
      'reference', 'PSC-' || upper(replace(v_case.id::text, '-', '')),
      'created', false
    );
  END IF;

  INSERT INTO public.dispute_timeline (dispute_id, actor_id, action, note, customer_visible)
  VALUES (v_case.id, v_actor, 'submitted', 'Support case submitted.', true);
  IF v_reported_user_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (v_reported_user_id, 'system', 'Booking support case opened', 'A support case has been opened for a booking you are part of.', '/dashboard');
  END IF;
  FOR v_admin_id IN
    SELECT DISTINCT ur.user_id FROM public.user_roles AS ur WHERE ur.role = 'super_admin'::public.app_role
  LOOP
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (v_admin_id, 'system', 'New booking support case', 'A booking support case is ready for review.', '/admin/disputes');
  END LOOP;

  RETURN jsonb_build_object(
    'id', v_case.id,
    'reference', 'PSC-' || upper(replace(v_case.id::text, '-', '')),
    'created', true
  );
END;
$$;
REVOKE ALL ON FUNCTION public.submit_booking_support_case(uuid, uuid, public.dispute_category, text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_booking_support_case(uuid, uuid, public.dispute_category, text, text[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reply_booking_support_case(_case_id uuid, _message text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_case public.disputes%ROWTYPE;
  v_other_user uuid;
  v_admin_id uuid;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Sign in to reply to a support case' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(COALESCE(_message, ''))) < 1 OR length(_message) > 2000 THEN
    RAISE EXCEPTION 'A response must be between 1 and 2000 characters';
  END IF;
  SELECT * INTO v_case FROM public.disputes WHERE id = _case_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Support case not found'; END IF;
  IF v_actor <> v_case.reporter_id AND v_actor <> v_case.reported_user_id THEN
    RAISE EXCEPTION 'You cannot reply to this support case' USING ERRCODE = '42501';
  END IF;
  IF v_case.status::text IN ('resolved','closed','rejected') THEN
    RAISE EXCEPTION 'This support case is closed';
  END IF;

  INSERT INTO public.dispute_timeline (dispute_id, actor_id, action, note, customer_visible)
  VALUES (v_case.id, v_actor, 'response', btrim(_message), true);
  IF v_case.status::text = 'awaiting_customer_response' THEN
    UPDATE public.disputes SET status = 'under_review'::public.dispute_status WHERE id = v_case.id;
    INSERT INTO public.dispute_timeline (dispute_id, actor_id, action, note, customer_visible)
    VALUES (v_case.id, v_actor, 'status_changed', 'A response was received; the case is back under review.', true);
  END IF;

  v_other_user := CASE WHEN v_actor = v_case.reporter_id THEN v_case.reported_user_id ELSE v_case.reporter_id END;
  IF v_other_user IS NOT NULL AND v_other_user <> v_actor THEN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (v_other_user, 'system', 'Booking support case updated', 'A new response was added to a support case.', '/dashboard');
  END IF;
  FOR v_admin_id IN
    SELECT DISTINCT ur.user_id FROM public.user_roles AS ur
    WHERE ur.role = 'super_admin'::public.app_role AND ur.user_id <> v_actor
  LOOP
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (v_admin_id, 'system', 'Booking support case response', 'A party added a response to a support case.', '/admin/disputes');
  END LOOP;
  RETURN jsonb_build_object('id', v_case.id, 'status', CASE WHEN v_case.status::text = 'awaiting_customer_response' THEN 'under_review' ELSE v_case.status::text END);
END;
$$;
REVOKE ALL ON FUNCTION public.reply_booking_support_case(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reply_booking_support_case(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_manage_support_case(
  _case_id uuid,
  _status public.dispute_status,
  _priority public.dispute_priority,
  _customer_update text,
  _internal_note text,
  _resolution text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_case public.disputes%ROWTYPE;
  v_old_status text;
  v_old_priority text;
  v_old_resolution text;
  v_recipient uuid;
BEGIN
  IF NOT COALESCE(public.is_platform_owner(v_actor), false) THEN
    RAISE EXCEPTION 'Only the platform owner can manage support cases' USING ERRCODE = '42501';
  END IF;
  IF length(COALESCE(_customer_update, '')) > 2000
    OR length(COALESCE(_internal_note, '')) > 2000
    OR length(COALESCE(_resolution, '')) > 2000
  THEN
    RAISE EXCEPTION 'Case notes and updates are limited to 2000 characters';
  END IF;
  SELECT * INTO v_case FROM public.disputes WHERE id = _case_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Support case not found'; END IF;
  v_old_status := v_case.status::text;
  v_old_priority := v_case.priority::text;
  v_old_resolution := v_case.resolution;

  UPDATE public.disputes
  SET status = _status,
      priority = _priority,
      resolution = NULLIF(btrim(_resolution), ''),
      resolved_at = CASE
        WHEN _status::text IN ('resolved','closed','rejected') THEN COALESCE(v_case.resolved_at, now())
        ELSE NULL
      END
  WHERE id = _case_id
  RETURNING * INTO v_case;

  IF v_old_status IS DISTINCT FROM v_case.status::text THEN
    INSERT INTO public.dispute_timeline (dispute_id, actor_id, action, note, customer_visible)
    VALUES (v_case.id, v_actor, 'status_changed', 'Case status changed to ' || v_case.status::text || '.', true);
  END IF;
  IF v_old_priority IS DISTINCT FROM v_case.priority::text THEN
    INSERT INTO public.dispute_timeline (dispute_id, actor_id, action, note, customer_visible)
    VALUES (v_case.id, v_actor, 'priority_changed', 'Case priority changed to ' || v_case.priority::text || '.', false);
  END IF;
  IF NULLIF(btrim(_internal_note), '') IS NOT NULL THEN
    INSERT INTO public.dispute_timeline (dispute_id, actor_id, action, note, customer_visible)
    VALUES (v_case.id, v_actor, 'internal_note', btrim(_internal_note), false);
  END IF;
  IF NULLIF(btrim(_customer_update), '') IS NOT NULL THEN
    INSERT INTO public.dispute_timeline (dispute_id, actor_id, action, note, customer_visible)
    VALUES (v_case.id, v_actor, 'support_update', btrim(_customer_update), true);
  END IF;
  IF v_old_resolution IS DISTINCT FROM v_case.resolution AND v_case.resolution IS NOT NULL THEN
    INSERT INTO public.dispute_timeline (dispute_id, actor_id, action, note, customer_visible)
    VALUES (v_case.id, v_actor, 'resolution_recorded', v_case.resolution, true);
  ELSIF v_old_resolution IS DISTINCT FROM v_case.resolution THEN
    INSERT INTO public.dispute_timeline (dispute_id, actor_id, action, note, customer_visible)
    VALUES (v_case.id, v_actor, 'resolution_cleared', 'Resolution details were updated.', false);
  END IF;

  IF v_old_status IS DISTINCT FROM v_case.status::text
    OR NULLIF(btrim(_customer_update), '') IS NOT NULL
    OR v_old_resolution IS DISTINCT FROM v_case.resolution
  THEN
    FOR v_recipient IN
      SELECT DISTINCT party_id
      FROM unnest(ARRAY[v_case.reporter_id, v_case.reported_user_id]) AS parties(party_id)
      WHERE party_id IS NOT NULL AND party_id <> v_actor
    LOOP
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (v_recipient, 'system', 'Booking support case updated', 'A support case has a status or customer-visible update.', '/dashboard');
    END LOOP;
  END IF;
  RETURN jsonb_build_object('id', v_case.id, 'status', v_case.status::text, 'resolved_at', v_case.resolved_at);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_manage_support_case(uuid, public.dispute_status, public.dispute_priority, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_manage_support_case(uuid, public.dispute_status, public.dispute_priority, text, text, text) TO authenticated, service_role;
