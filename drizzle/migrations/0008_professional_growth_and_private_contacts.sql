CREATE OR REPLACE FUNCTION public.business_growth_defaults()
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT '{"tiers":[{"id":"starter","name":"Starter","min_completed":0,"min_repeat_bookings":0,"min_reviews":0,"min_rating":0,"benefits":["Standard profile visibility","Basic dashboard analytics"]},{"id":"rising","name":"Rising Pro","min_completed":5,"min_repeat_bookings":1,"min_reviews":1,"min_rating":4.0,"benefits":["Growth badge","Promotional opportunities","Repeat customer insights"]},{"id":"trusted","name":"Trusted Pro","min_completed":15,"min_repeat_bookings":3,"min_reviews":5,"min_rating":4.5,"benefits":["Featured placement eligibility","Special campaigns","Repeat customer insights"]},{"id":"elite","name":"Elite Pro","min_completed":30,"min_repeat_bookings":8,"min_reviews":10,"min_rating":4.8,"benefits":["Premium promotional eligibility","Advanced analytics","Growth recognition"]}],"default_commission_rate":5,"category_commission_rates":{}}'::jsonb;
$$;
REVOKE ALL ON FUNCTION public.business_growth_defaults() FROM PUBLIC, anon, authenticated;

CREATE TABLE public.professional_growth_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  tiers jsonb NOT NULL DEFAULT (public.business_growth_defaults()->'tiers'),
  default_commission_rate numeric NOT NULL DEFAULT 5 CHECK (default_commission_rate BETWEEN 0 AND 100),
  category_commission_rates jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.professional_growth_settings TO authenticated;
GRANT ALL ON public.professional_growth_settings TO service_role;
ALTER TABLE public.professional_growth_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads professional growth settings"
  ON public.professional_growth_settings FOR SELECT TO authenticated
  USING (public.is_platform_owner(auth.uid()));

CREATE TABLE public.professional_growth_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 500),
  benefit_type text NOT NULL CHECK (benefit_type IN ('recognition', 'promotional_eligibility')),
  benefit text NOT NULL CHECK (length(btrim(benefit)) BETWEEN 1 AND 300),
  eligible_categories text[] NOT NULL DEFAULT '{}',
  minimum_completed_bookings integer NOT NULL DEFAULT 0 CHECK (minimum_completed_bookings BETWEEN 0 AND 1000000),
  minimum_repeat_bookings integer NOT NULL DEFAULT 0 CHECK (minimum_repeat_bookings BETWEEN 0 AND 1000000),
  minimum_rating numeric NOT NULL DEFAULT 0 CHECK (minimum_rating BETWEEN 0 AND 5),
  minimum_reviews integer NOT NULL DEFAULT 0 CHECK (minimum_reviews BETWEEN 0 AND 1000000),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
GRANT SELECT ON public.professional_growth_campaigns TO authenticated;
GRANT ALL ON public.professional_growth_campaigns TO service_role;
ALTER TABLE public.professional_growth_campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner or active professionals read growth campaigns"
  ON public.professional_growth_campaigns FOR SELECT TO authenticated
  USING (
    public.is_platform_owner(auth.uid())
    OR (active AND starts_at <= now() AND ends_at > now())
  );

CREATE TABLE public.business_growth_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  action text NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.business_growth_audit TO authenticated;
GRANT ALL ON public.business_growth_audit TO service_role;
ALTER TABLE public.business_growth_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads business growth audit"
  ON public.business_growth_audit FOR SELECT TO authenticated
  USING (public.is_platform_owner(auth.uid()));
CREATE INDEX business_growth_audit_created_at_idx ON public.business_growth_audit (created_at DESC);
CREATE INDEX professional_growth_campaigns_active_dates_idx ON public.professional_growth_campaigns (active, starts_at, ends_at);

ALTER TABLE public.bookings ADD COLUMN commission_rate numeric;
COMMENT ON COLUMN public.bookings.commission_rate IS 'Rate applied when this booking was created; NULL denotes historical rate snapshot unavailable. Existing platform_fee amounts are not changed.';

REVOKE SELECT ON TABLE public.professionals FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, user_id, name, category, city, experience, rate, bio, skills, rating, reviews_count, available, photo_url, created_at, updated_at, verification_status, working_radius_km)
  ON public.professionals TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_professional_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_build_object('verification_status', p.verification_status::text, 'rejected_reason', p.rejected_reason)
    INTO v_result
  FROM public.professionals p
  WHERE p.user_id = auth.uid()
  LIMIT 1;
  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_professional_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_professional_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_professional_private_data(_professional_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.professionals p
    WHERE p.id = _professional_id AND p.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not authorized to view this professional profile' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_build_object(
    'phone', p.phone,
    'address', p.address,
    'id_document_type', p.id_document_type::text,
    'id_document_url', p.id_document_url,
    'rejected_reason', p.rejected_reason
  ) INTO v_result
  FROM public.professionals p WHERE p.id = _professional_id;
  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_professional_private_data(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_professional_private_data(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_get_professionals_for_verification(_status text)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  name text,
  category text,
  city text,
  phone text,
  experience integer,
  rate numeric,
  bio text,
  address text,
  working_radius_km integer,
  id_document_url text,
  id_document_type text,
  photo_url text,
  verification_status text,
  admin_notes text,
  rejected_reason text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Only the platform owner can view verification records' USING ERRCODE = '42501';
  END IF;
  IF _status NOT IN ('pending', 'approved', 'rejected', 'resubmit') THEN
    RAISE EXCEPTION 'Invalid verification status';
  END IF;
  RETURN QUERY
  SELECT p.id, p.user_id, p.name, p.category, p.city, p.phone, p.experience, p.rate, p.bio,
         p.address, p.working_radius_km, p.id_document_url, p.id_document_type::text,
         p.photo_url, p.verification_status::text, p.admin_notes, p.rejected_reason, p.created_at
  FROM public.professionals p
  WHERE p.verification_status::text = _status
  ORDER BY p.created_at DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_get_professionals_for_verification(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_professionals_for_verification(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_pro_booking_context(_booking_ids uuid[])
RETURNS TABLE (
  booking_id uuid,
  customer_id uuid,
  customer_name text,
  customer_avatar_url text,
  customer_phone text,
  is_repeat_booking boolean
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
  SELECT b.id, b.customer_id, pr.name, pr.avatar_url,
         CASE WHEN b.status IN ('accepted', 'confirmed', 'on_the_way', 'arriving', 'reached', 'started', 'in_progress') THEN pr.phone ELSE NULL END,
         EXISTS (
           SELECT 1 FROM public.bookings prior
           WHERE prior.professional_id = b.professional_id
             AND prior.customer_id = b.customer_id
             AND prior.status = 'completed'
             AND (prior.date, prior.time, prior.created_at) < (b.date, b.time, b.created_at)
         )
  FROM public.bookings b
  JOIN public.professionals p ON p.id = b.professional_id
  JOIN public.profiles pr ON pr.id = b.customer_id
  WHERE b.id = ANY(COALESCE(_booking_ids, ARRAY[]::uuid[]))
    AND p.user_id = auth.uid();
END;
$$;
REVOKE ALL ON FUNCTION public.get_pro_booking_context(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_pro_booking_context(uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_customer_booking_contacts(_booking_ids uuid[])
RETURNS TABLE (booking_id uuid, professional_phone text)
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
  SELECT b.id, p.phone
  FROM public.bookings b
  JOIN public.professionals p ON p.id = b.professional_id
  WHERE b.id = ANY(COALESCE(_booking_ids, ARRAY[]::uuid[]))
    AND b.customer_id = auth.uid()
    AND b.status IN ('accepted', 'confirmed', 'on_the_way', 'arriving', 'reached', 'started', 'in_progress');
END;
$$;
REVOKE ALL ON FUNCTION public.get_customer_booking_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_customer_booking_contacts(uuid[]) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_booking_customer_contacts(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.apply_booking_commission_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_default_rate numeric;
  v_override text;
  v_rate numeric;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.commission_rate IS DISTINCT FROM OLD.commission_rate THEN
      RAISE EXCEPTION 'The commission snapshot cannot be changed after booking creation';
    END IF;
    RETURN NEW;
  END IF;

  SELECT s.default_commission_rate, s.category_commission_rates ->> NEW.category
    INTO v_default_rate, v_override
  FROM public.professional_growth_settings s
  WHERE s.id = true;
  v_default_rate := COALESCE(v_default_rate, 5);
  v_rate := CASE WHEN v_override IS NULL THEN v_default_rate ELSE v_override::numeric END;
  IF v_rate < 0 OR v_rate > 100 THEN
    RAISE EXCEPTION 'Configured commission rate is invalid';
  END IF;
  NEW.commission_rate := v_rate;
  NEW.platform_fee := round(NEW.service_value * v_rate / 100);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_booking_commission_snapshot() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zzz_booking_commission_snapshot
  BEFORE INSERT OR UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.apply_booking_commission_snapshot();

CREATE OR REPLACE FUNCTION public.get_my_professional_growth(
  _from date DEFAULT (current_date - 89),
  _to date DEFAULT current_date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_pro public.professionals%ROWTYPE;
  v_tiers jsonb;
  v_tier jsonb;
  v_next_tier jsonb;
  v_tier_order bigint;
  v_completed bigint := 0;
  v_pending bigint := 0;
  v_active bigint := 0;
  v_cancelled bigint := 0;
  v_rejected bigint := 0;
  v_repeat_customers bigint := 0;
  v_repeat_bookings bigint := 0;
  v_reviews bigint := 0;
  v_rating numeric := 0;
  v_period_completed bigint := 0;
  v_period_repeat bigint := 0;
  v_gross numeric := 0;
  v_commission numeric := 0;
  v_estimated_net numeric := 0;
  v_commission_incomplete bigint := 0;
  v_monthly jsonb := '[]'::jsonb;
  v_campaigns jsonb := '[]'::jsonb;
  v_suspended boolean := false;
  v_days integer;
  v_tier_entry record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  IF _from IS NULL OR _to IS NULL OR _from > _to OR _to - _from > 365 THEN
    RAISE EXCEPTION 'Choose a date range of 1 to 366 days';
  END IF;
  SELECT p.* INTO v_pro FROM public.professionals p WHERE p.user_id = v_user LIMIT 1;
  IF v_pro.id IS NULL THEN
    RAISE EXCEPTION 'Professional profile not found' USING ERRCODE = 'P0002';
  END IF;
  SELECT COALESCE(pr.suspended, false) INTO v_suspended FROM public.profiles pr WHERE pr.id = v_user;
  SELECT COALESCE(s.tiers, public.business_growth_defaults()->'tiers') INTO v_tiers
  FROM public.professional_growth_settings s WHERE s.id = true;
  IF v_tiers IS NULL THEN v_tiers := public.business_growth_defaults()->'tiers'; END IF;

  SELECT count(*) FILTER (WHERE b.status = 'completed'),
         count(*) FILTER (WHERE b.status = 'pending'),
         count(*) FILTER (WHERE b.status IN ('accepted','confirmed','on_the_way','arriving','reached','started','in_progress')),
         count(*) FILTER (WHERE b.status = 'cancelled'),
         count(*) FILTER (WHERE b.status = 'rejected')
    INTO v_completed, v_pending, v_active, v_cancelled, v_rejected
  FROM public.bookings b WHERE b.professional_id = v_pro.id;

  SELECT count(*) INTO v_repeat_customers FROM (
    SELECT b.customer_id FROM public.bookings b
    WHERE b.professional_id = v_pro.id AND b.status = 'completed'
    GROUP BY b.customer_id HAVING count(*) > 1
  ) repeated_customers;
  SELECT count(*) INTO v_repeat_bookings FROM (
    SELECT row_number() OVER (PARTITION BY b.customer_id ORDER BY b.date, b.time, b.created_at) AS visit_number
    FROM public.bookings b WHERE b.professional_id = v_pro.id AND b.status = 'completed'
  ) completed_visits WHERE completed_visits.visit_number > 1;
  SELECT count(*), COALESCE(avg(r.rating), 0) INTO v_reviews, v_rating
  FROM public.reviews r WHERE r.professional_id = v_pro.id;

  SELECT count(*), COALESCE(sum(b.service_value), 0), COALESCE(sum(b.platform_fee), 0),
         COALESCE(sum(b.service_value - b.platform_fee), 0),
         count(*) FILTER (WHERE b.service_value > 0 AND b.platform_fee = 0 AND b.commission_rate IS NULL)
    INTO v_period_completed, v_gross, v_commission, v_estimated_net, v_commission_incomplete
  FROM public.bookings b
  WHERE b.professional_id = v_pro.id AND b.status = 'completed' AND b.date BETWEEN _from AND _to;

  WITH period_bookings AS (
    SELECT b.*, EXISTS (
      SELECT 1 FROM public.bookings prior
      WHERE prior.professional_id = b.professional_id AND prior.customer_id = b.customer_id
        AND prior.status = 'completed'
        AND (prior.date, prior.time, prior.created_at) < (b.date, b.time, b.created_at)
    ) AS repeat_booking
    FROM public.bookings b
    WHERE b.professional_id = v_pro.id AND b.status = 'completed' AND b.date BETWEEN _from AND _to
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'month', to_char(month_start, 'YYYY-MM'),
    'completed_bookings', completed_bookings,
    'repeat_bookings', repeat_bookings,
    'service_value', service_value,
    'platform_commission', platform_commission
  ) ORDER BY month_start), '[]'::jsonb)
  INTO v_monthly
  FROM (
    SELECT date_trunc('month', pb.date)::date AS month_start,
           count(*) AS completed_bookings,
           count(*) FILTER (WHERE pb.repeat_booking) AS repeat_bookings,
           COALESCE(sum(pb.service_value), 0) AS service_value,
           COALESCE(sum(pb.platform_fee), 0) AS platform_commission
    FROM period_bookings pb GROUP BY date_trunc('month', pb.date)::date
  ) monthly_data;

  IF v_pro.verification_status = 'approved' AND NOT v_suspended THEN
    FOR v_tier_entry IN
      SELECT value, ordinality FROM jsonb_array_elements(v_tiers) WITH ORDINALITY ORDER BY ordinality DESC
    LOOP
      IF v_completed >= COALESCE((v_tier_entry.value->>'min_completed')::integer, 0)
         AND v_repeat_bookings >= COALESCE((v_tier_entry.value->>'min_repeat_bookings')::integer, 0)
         AND v_reviews >= COALESCE((v_tier_entry.value->>'min_reviews')::integer, 0)
         AND v_rating >= COALESCE((v_tier_entry.value->>'min_rating')::numeric, 0) THEN
        v_tier := v_tier_entry.value;
        v_tier_order := v_tier_entry.ordinality;
        EXIT;
      END IF;
    END LOOP;
    IF v_tier_order IS NOT NULL THEN
      SELECT value INTO v_next_tier FROM jsonb_array_elements(v_tiers) WITH ORDINALITY AS t(value, ordinality)
      WHERE ordinality > v_tier_order ORDER BY ordinality LIMIT 1;
    END IF;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'description', c.description,
    'benefit_type', c.benefit_type, 'benefit', c.benefit,
    'ends_at', c.ends_at
  ) ORDER BY c.ends_at), '[]'::jsonb)
  INTO v_campaigns
  FROM public.professional_growth_campaigns c
  WHERE c.active AND c.starts_at <= now() AND c.ends_at > now()
    AND (cardinality(c.eligible_categories) = 0 OR v_pro.category = ANY(c.eligible_categories))
    AND v_completed >= c.minimum_completed_bookings
    AND v_repeat_bookings >= c.minimum_repeat_bookings
    AND v_reviews >= c.minimum_reviews
    AND v_rating >= c.minimum_rating
    AND v_pro.verification_status = 'approved' AND NOT v_suspended;

  RETURN jsonb_build_object(
    'professional_id', v_pro.id,
    'verification_status', v_pro.verification_status::text,
    'tier', v_tier,
    'next_tier', v_next_tier,
    'metrics', jsonb_build_object(
      'completed_bookings_all_time', v_completed,
      'pending_bookings', v_pending,
      'active_bookings', v_active,
      'cancelled_bookings', v_cancelled,
      'rejected_bookings', v_rejected,
      'repeat_customers', v_repeat_customers,
      'repeat_bookings_all_time', v_repeat_bookings,
      'average_rating', round(v_rating, 2),
      'review_count', v_reviews,
      'period_completed_bookings', v_period_completed,
      'gross_service_value', v_gross,
      'platform_commission', v_commission,
      'estimated_net_before_settlement', v_estimated_net,
      'commission_data_incomplete_count', v_commission_incomplete,
      'period_from', _from,
      'period_to', _to
    ),
    'monthly', v_monthly,
    'eligible_campaigns', v_campaigns
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_professional_growth(date,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_professional_growth(date,date) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_business_growth_settings()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_settings jsonb; v_campaigns jsonb; v_audit jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Only the platform owner can view business growth controls' USING ERRCODE = '42501';
  END IF;
  SELECT to_jsonb(s) INTO v_settings FROM public.professional_growth_settings s WHERE s.id = true;
  IF v_settings IS NULL THEN v_settings := public.business_growth_defaults(); END IF;
  SELECT COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.created_at DESC), '[]'::jsonb)
    INTO v_campaigns FROM public.professional_growth_campaigns c;
  SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC), '[]'::jsonb)
    INTO v_audit FROM (
      SELECT id, actor_id, action, reason, details, created_at
      FROM public.business_growth_audit ORDER BY created_at DESC LIMIT 50
    ) a;
  RETURN jsonb_build_object('settings', v_settings, 'campaigns', v_campaigns, 'audit', v_audit);
END;
$$;
REVOKE ALL ON FUNCTION public.get_business_growth_settings() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_business_growth_settings() TO authenticated;

CREATE OR REPLACE FUNCTION public.manage_business_growth(_action text, _input jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_reason text := btrim(COALESCE(_input->>'reason', ''));
  v_tier jsonb;
  v_rate record;
  v_campaign_id uuid;
  v_categories text[];
  v_name text;
  v_action text;
  v_settings jsonb;
  v_category text;
  v_allowed_categories constant text[] := ARRAY['cleaning','plumbing','electrical','painting','ac-repair','carpentry','salon','pest'];
BEGIN
  IF v_user IS NULL OR NOT public.is_platform_owner(v_user) THEN
    RAISE EXCEPTION 'Only the platform owner can manage business growth' USING ERRCODE = '42501';
  END IF;
  IF length(v_reason) < 3 OR length(v_reason) > 500 THEN
    RAISE EXCEPTION 'A reason of 3 to 500 characters is required for every change';
  END IF;

  IF _action = 'settings' THEN
    IF jsonb_typeof(_input->'tiers') <> 'array' OR jsonb_array_length(_input->'tiers') <> 4 THEN
      RAISE EXCEPTION 'Configure all four professional growth tiers';
    END IF;
    IF (SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(_input->'tiers')) <> 4
       OR EXISTS (
         SELECT 1 FROM jsonb_array_elements(_input->'tiers') t(value)
         WHERE value->>'id' NOT IN ('starter','rising','trusted','elite')
           OR length(btrim(COALESCE(value->>'name',''))) NOT BETWEEN 1 AND 60
           OR COALESCE((value->>'min_completed')::integer, -1) NOT BETWEEN 0 AND 1000000
           OR COALESCE((value->>'min_repeat_bookings')::integer, -1) NOT BETWEEN 0 AND 1000000
           OR COALESCE((value->>'min_reviews')::integer, -1) NOT BETWEEN 0 AND 1000000
           OR COALESCE((value->>'min_rating')::numeric, -1) NOT BETWEEN 0 AND 5
           OR jsonb_typeof(value->'benefits') <> 'array'
           OR jsonb_array_length(value->'benefits') NOT BETWEEN 1 AND 8
       ) THEN
      RAISE EXCEPTION 'Tier rules or benefits are invalid';
    END IF;
    IF COALESCE((_input->>'default_commission_rate')::numeric, -1) NOT BETWEEN 0 AND 100
       OR jsonb_typeof(_input->'category_commission_rates') <> 'object' THEN
      RAISE EXCEPTION 'Commission rates must be between 0 and 100 percent';
    END IF;
    FOR v_rate IN SELECT key, value FROM jsonb_each(_input->'category_commission_rates') LOOP
      IF NOT (v_rate.key = ANY(v_allowed_categories))
         OR jsonb_typeof(v_rate.value) <> 'number'
         OR (v_rate.value #>> '{}')::numeric NOT BETWEEN 0 AND 100 THEN
        RAISE EXCEPTION 'A service category commission rate is invalid';
      END IF;
    END LOOP;
    INSERT INTO public.professional_growth_settings(id, tiers, default_commission_rate, category_commission_rates, updated_by, updated_at)
    VALUES (true, _input->'tiers', (_input->>'default_commission_rate')::numeric, _input->'category_commission_rates', v_user, now())
    ON CONFLICT (id) DO UPDATE SET tiers = EXCLUDED.tiers,
      default_commission_rate = EXCLUDED.default_commission_rate,
      category_commission_rates = EXCLUDED.category_commission_rates,
      updated_by = EXCLUDED.updated_by, updated_at = now();
    INSERT INTO public.business_growth_audit(actor_id, action, reason, details)
    VALUES (v_user, 'settings_updated', v_reason, jsonb_build_object('tiers', _input->'tiers', 'default_commission_rate', _input->'default_commission_rate', 'category_commission_rates', _input->'category_commission_rates'));

  ELSIF _action = 'campaign' THEN
    v_campaign_id := COALESCE(NULLIF(_input->>'id','')::uuid, gen_random_uuid());
    v_name := btrim(COALESCE(_input->>'name',''));
    v_action := CASE WHEN NULLIF(_input->>'id','') IS NULL THEN 'campaign_created' ELSE 'campaign_updated' END;
    IF length(v_name) NOT BETWEEN 1 AND 100
       OR length(COALESCE(_input->>'description','')) > 500
       OR length(btrim(COALESCE(_input->>'benefit',''))) NOT BETWEEN 1 AND 300
       OR _input->>'benefit_type' NOT IN ('recognition','promotional_eligibility')
       OR (_input->>'starts_at')::timestamptz >= (_input->>'ends_at')::timestamptz
       OR COALESCE((_input->>'minimum_completed_bookings')::integer, -1) NOT BETWEEN 0 AND 1000000
       OR COALESCE((_input->>'minimum_repeat_bookings')::integer, -1) NOT BETWEEN 0 AND 1000000
       OR COALESCE((_input->>'minimum_rating')::numeric, -1) NOT BETWEEN 0 AND 5
       OR COALESCE((_input->>'minimum_reviews')::integer, -1) NOT BETWEEN 0 AND 1000000
       OR jsonb_typeof(COALESCE(_input->'eligible_categories','[]'::jsonb)) <> 'array' THEN
      RAISE EXCEPTION 'Campaign details or eligibility rules are invalid';
    END IF;
    SELECT array_agg(value) INTO v_categories
    FROM jsonb_array_elements_text(COALESCE(_input->'eligible_categories','[]'::jsonb)) AS value;
    IF COALESCE(array_length(v_categories,1),0) > 0 AND EXISTS (
      SELECT 1 FROM unnest(v_categories) c WHERE NOT (c = ANY(v_allowed_categories))
    ) THEN
      RAISE EXCEPTION 'Campaign contains an unsupported service category';
    END IF;
    INSERT INTO public.professional_growth_campaigns(
      id, name, description, benefit_type, benefit, eligible_categories,
      minimum_completed_bookings, minimum_repeat_bookings, minimum_rating, minimum_reviews,
      starts_at, ends_at, active, created_by, updated_at
    ) VALUES (
      v_campaign_id, v_name, COALESCE(_input->>'description',''), _input->>'benefit_type', btrim(_input->>'benefit'),
      COALESCE(v_categories,'{}'), (_input->>'minimum_completed_bookings')::integer,
      (_input->>'minimum_repeat_bookings')::integer, (_input->>'minimum_rating')::numeric,
      (_input->>'minimum_reviews')::integer, (_input->>'starts_at')::timestamptz,
      (_input->>'ends_at')::timestamptz, COALESCE((_input->>'active')::boolean,true), v_user, now()
    ) ON CONFLICT (id) DO UPDATE SET
      name=EXCLUDED.name, description=EXCLUDED.description, benefit_type=EXCLUDED.benefit_type,
      benefit=EXCLUDED.benefit, eligible_categories=EXCLUDED.eligible_categories,
      minimum_completed_bookings=EXCLUDED.minimum_completed_bookings,
      minimum_repeat_bookings=EXCLUDED.minimum_repeat_bookings, minimum_rating=EXCLUDED.minimum_rating,
      minimum_reviews=EXCLUDED.minimum_reviews, starts_at=EXCLUDED.starts_at,
      ends_at=EXCLUDED.ends_at, active=EXCLUDED.active, updated_at=now();
    INSERT INTO public.business_growth_audit(actor_id, action, reason, details)
    VALUES (v_user, v_action, v_reason, jsonb_build_object('campaign_id',v_campaign_id,'campaign',_input - 'reason'));
  ELSE
    RAISE EXCEPTION 'Unknown business growth action';
  END IF;

  RETURN public.get_business_growth_settings();
END;
$$;
REVOKE ALL ON FUNCTION public.manage_business_growth(text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_business_growth(text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_business_growth_analytics(_from date, _to date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_customers bigint;
  v_professionals bigint;
  v_verified bigint;
  v_active_professionals bigint;
  v_completed bigint;
  v_cancelled bigint;
  v_pending bigint;
  v_first_time bigint;
  v_returning bigint;
  v_repeat_customers bigint;
  v_repeat_bookings bigint;
  v_repeat_rate numeric;
  v_repeat_value numeric;
  v_commission numeric;
  v_commission_incomplete bigint;
  v_rewards_issued bigint;
  v_rewards_redeemed bigint;
  v_reward_campaigns bigint;
  v_growth_campaigns bigint;
  v_monthly jsonb;
  v_categories jsonb;
  v_top_professionals jsonb;
  v_tiers jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Only the platform owner can view business growth analytics' USING ERRCODE = '42501';
  END IF;
  IF _from IS NULL OR _to IS NULL OR _from > _to OR _to - _from > 365 THEN
    RAISE EXCEPTION 'Choose a date range of 1 to 366 days';
  END IF;

  SELECT count(DISTINCT r.user_id) INTO v_customers FROM public.user_roles r WHERE r.role = 'customer'::public.app_role;
  SELECT count(*) INTO v_professionals FROM public.professionals;
  SELECT count(*) INTO v_verified FROM public.professionals p WHERE p.verification_status = 'approved';
  SELECT count(*) INTO v_active_professionals
  FROM public.professionals p LEFT JOIN public.profiles pr ON pr.id = p.user_id
  WHERE p.verification_status = 'approved' AND p.available AND NOT COALESCE(pr.suspended,false);

  WITH all_completed AS (
    SELECT b.*,
      row_number() OVER (PARTITION BY b.professional_id,b.customer_id ORDER BY b.date,b.time,b.created_at) AS pro_visit,
      row_number() OVER (PARTITION BY b.customer_id ORDER BY b.date,b.time,b.created_at) AS customer_visit
    FROM public.bookings b WHERE b.status = 'completed'
  ), period_completed AS (
    SELECT * FROM all_completed WHERE date BETWEEN _from AND _to
  )
  SELECT count(*),
         count(*) FILTER (WHERE pc.status = 'cancelled'),
         count(*) FILTER (WHERE pc.status = 'pending'),
         count(DISTINCT pc.customer_id) FILTER (WHERE pc.customer_visit = 1),
         count(DISTINCT pc.customer_id) FILTER (WHERE pc.customer_visit > 1),
         count(DISTINCT pc.customer_id) FILTER (WHERE pc.pro_visit > 1),
         count(*) FILTER (WHERE pc.pro_visit > 1),
         COALESCE(sum(pc.price) FILTER (WHERE pc.pro_visit > 1),0),
         COALESCE(sum(pc.platform_fee),0),
         count(*) FILTER (WHERE pc.service_value > 0 AND pc.platform_fee = 0 AND pc.commission_rate IS NULL)
    INTO v_completed, v_cancelled, v_pending, v_first_time, v_returning,
         v_repeat_customers, v_repeat_bookings, v_repeat_value, v_commission, v_commission_incomplete
  FROM period_completed pc;

  SELECT count(*) INTO v_repeat_customers
  FROM (
    SELECT b.customer_id FROM public.bookings b
    WHERE b.status = 'completed' AND b.date BETWEEN _from AND _to
    GROUP BY b.customer_id HAVING count(*) > 1
  ) period_repeat_customers;
  SELECT CASE WHEN COALESCE(count(DISTINCT b.customer_id),0) = 0 THEN 0
      ELSE round(100.0 * (SELECT count(*) FROM (
        SELECT customer_id FROM public.bookings
        WHERE status='completed' AND date BETWEEN _from AND _to
        GROUP BY customer_id HAVING count(*) > 1
      ) returning_in_period) / count(DISTINCT b.customer_id), 2) END
    INTO v_repeat_rate
  FROM public.bookings b WHERE b.status='completed' AND b.date BETWEEN _from AND _to;

  SELECT COALESCE(sum(GREATEST(t.points,0)),0) INTO v_rewards_issued
  FROM public.reward_transactions t WHERE t.kind IN ('earn','campaign') AND t.created_at >= _from AND t.created_at < (_to + 1);
  SELECT COALESCE(sum(r.points),0) INTO v_rewards_redeemed
  FROM public.reward_redemptions r WHERE r.status IN ('applied','forfeited') AND r.created_at >= _from AND r.created_at < (_to + 1);
  SELECT count(*) INTO v_reward_campaigns FROM public.reward_campaigns c WHERE c.active AND c.starts_at <= now() AND c.ends_at > now();
  SELECT count(*) INTO v_growth_campaigns FROM public.professional_growth_campaigns c WHERE c.active AND c.starts_at <= now() AND c.ends_at > now();
  SELECT COALESCE(s.tiers, public.business_growth_defaults()->'tiers') INTO v_tiers FROM public.professional_growth_settings s WHERE s.id=true;
  IF v_tiers IS NULL THEN v_tiers := public.business_growth_defaults()->'tiers'; END IF;

  WITH all_completed AS (
    SELECT b.*,
      row_number() OVER (PARTITION BY b.professional_id,b.customer_id ORDER BY b.date,b.time,b.created_at) AS pro_visit
    FROM public.bookings b WHERE b.status='completed'
  ), period_completed AS (SELECT * FROM all_completed WHERE date BETWEEN _from AND _to)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'month',to_char(month_start,'YYYY-MM'),'completed_bookings',completed_bookings,
    'repeat_bookings',repeat_bookings,'platform_commission',platform_commission
  ) ORDER BY month_start),'[]'::jsonb) INTO v_monthly
  FROM (
    SELECT date_trunc('month',pc.date)::date month_start,count(*) completed_bookings,
      count(*) FILTER (WHERE pc.pro_visit>1) repeat_bookings,COALESCE(sum(pc.platform_fee),0) platform_commission
    FROM period_completed pc GROUP BY date_trunc('month',pc.date)::date
  ) m;

  WITH all_completed AS (
    SELECT b.*,
      row_number() OVER (PARTITION BY b.professional_id,b.customer_id ORDER BY b.date,b.time,b.created_at) AS pro_visit
    FROM public.bookings b WHERE b.status='completed'
  ), period_completed AS (SELECT * FROM all_completed WHERE date BETWEEN _from AND _to)
  SELECT COALESCE(jsonb_agg(jsonb_build_object('category',category,'completed_bookings',completed,'repeat_bookings',repeat,'repeat_service_value',value) ORDER BY repeat DESC,category),'[]'::jsonb)
    INTO v_categories
  FROM (
    SELECT pc.category,count(*) completed,count(*) FILTER (WHERE pc.pro_visit>1) repeat,
      COALESCE(sum(pc.price) FILTER (WHERE pc.pro_visit>1),0) value
    FROM period_completed pc GROUP BY pc.category
  ) c;

  WITH all_completed AS (
    SELECT b.*,
      row_number() OVER (PARTITION BY b.professional_id,b.customer_id ORDER BY b.date,b.time,b.created_at) AS pro_visit
    FROM public.bookings b WHERE b.status='completed'
  ), repeat_counts AS (
    SELECT professional_id,count(*) FILTER (WHERE pro_visit>1) repeat_bookings
    FROM all_completed WHERE date BETWEEN _from AND _to GROUP BY professional_id
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object('professional_id',p.id,'name',p.name,'repeat_bookings',r.repeat_bookings) ORDER BY r.repeat_bookings DESC),'[]'::jsonb)
    INTO v_top_professionals
  FROM (SELECT professional_id,repeat_bookings FROM repeat_counts WHERE repeat_bookings>0 ORDER BY repeat_bookings DESC LIMIT 5) r
  JOIN public.professionals p ON p.id=r.professional_id;

  RETURN jsonb_build_object(
    'period_from',_from,'period_to',_to,
    'registered_customers',v_customers,'registered_professionals',v_professionals,
    'verified_professionals',v_verified,'active_professionals',v_active_professionals,
    'completed_bookings',v_completed,'cancelled_bookings',v_cancelled,'pending_bookings',v_pending,
    'first_time_customers',v_first_time,'returning_customers',v_returning,
    'repeat_customers_in_period',v_repeat_customers,'repeat_bookings',v_repeat_bookings,
    'repeat_booking_rate',COALESCE(v_repeat_rate,0),'repeat_booking_value',v_repeat_value,
    'platform_commission',v_commission,'commission_data_incomplete_count',v_commission_incomplete,
    'loyalty_points_issued',v_rewards_issued,'loyalty_points_redeemed',v_rewards_redeemed,
    'active_customer_reward_campaigns',v_reward_campaigns,'active_professional_growth_campaigns',v_growth_campaigns,
    'monthly',v_monthly,'category_breakdown',v_categories,'top_repeat_professionals',v_top_professionals,
    'tier_names',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',t->>'id','name',t->>'name') ORDER BY ordinality)
      FROM jsonb_array_elements(v_tiers) WITH ORDINALITY AS tiers(t,ordinality)),'[]'::jsonb)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_business_growth_analytics(date,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_business_growth_analytics(date,date) TO authenticated;