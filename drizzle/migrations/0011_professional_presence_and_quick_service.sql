ALTER TABLE public.customer_saved_locations
  ADD COLUMN accuracy_m double precision CHECK (accuracy_m IS NULL OR accuracy_m BETWEEN 0 AND 10000);

REVOKE SELECT (online_until) ON public.professionals FROM anon, authenticated;
GRANT SELECT (is_online, quick_service_enabled) ON public.professionals TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.location_distance_km(_lat1 double precision, _lng1 double precision, _lat2 double precision, _lng2 double precision)
RETURNS double precision
LANGUAGE sql
IMMUTABLE STRICT
SET search_path = public, pg_temp
AS $$
  SELECT 6371.0 * 2.0 * asin(sqrt(LEAST(1.0, GREATEST(0.0,
    power(sin(radians(_lat2 - _lat1) / 2.0), 2)
    + cos(radians(_lat1)) * cos(radians(_lat2))
    * power(sin(radians(_lng2 - _lng1) / 2.0), 2)
  ))));
$$;
REVOKE ALL ON FUNCTION public.location_distance_km(double precision,double precision,double precision,double precision) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.can_customer_view_live_professional_location(_professional_id uuid, _customer_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(_customer_id = auth.uid() AND EXISTS (
    SELECT 1
    FROM public.bookings b
    JOIN public.professionals p ON p.id = b.professional_id
    JOIN public.professional_live_locations l ON l.professional_id = p.id
    WHERE b.professional_id = _professional_id
      AND b.customer_id = _customer_id
      AND b.status IN ('accepted','confirmed','on_the_way','arriving','reached','started','in_progress')
      AND p.location_sharing_enabled AND p.is_online AND p.online_until > now()
      AND l.updated_at >= now() - make_interval(secs => COALESCE(
        (SELECT location_freshness_seconds FROM public.quick_service_settings WHERE id = true), 120
      ))
  ), false);
$$;
REVOKE ALL ON FUNCTION public.can_customer_view_live_professional_location(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_customer_view_live_professional_location(uuid,uuid) TO authenticated;
DROP POLICY IF EXISTS "Professionals and assigned active customers read live locations" ON public.professional_live_locations;
CREATE POLICY "Professionals and fresh assigned customers read live locations"
  ON public.professional_live_locations FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.can_customer_view_live_professional_location(professional_id, auth.uid()));

CREATE OR REPLACE FUNCTION public.set_my_professional_presence(_online boolean, _quick_service_enabled boolean, _location_sharing_enabled boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_pro public.professionals%ROWTYPE;
  v_online boolean := COALESCE(_online, false);
  v_quick boolean := COALESCE(_quick_service_enabled, false);
  v_share boolean := COALESCE(_location_sharing_enabled, false);
  v_freshness integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v_pro FROM public.professionals WHERE user_id = auth.uid() LIMIT 1 FOR UPDATE;
  IF v_pro.id IS NULL THEN RAISE EXCEPTION 'Professional profile not found'; END IF;
  IF v_online AND (v_pro.verification_status <> 'approved' OR public.professional_account_is_suspended(v_pro.id)) THEN
    RAISE EXCEPTION 'Only an approved, active professional can go Online';
  END IF;
  IF NOT v_online THEN v_quick := false; v_share := false; END IF;
  IF v_quick AND NOT v_pro.available THEN RAISE EXCEPTION 'Enable booking availability before Quick Service'; END IF;
  SELECT COALESCE((SELECT presence_freshness_seconds FROM public.quick_service_settings WHERE id = true), 120) INTO v_freshness;
  UPDATE public.professionals
  SET is_online = v_online,
      quick_service_enabled = v_quick,
      location_sharing_enabled = v_share,
      online_until = CASE WHEN v_online THEN now() + make_interval(secs => v_freshness) ELSE NULL END
  WHERE id = v_pro.id;
  IF NOT v_online OR NOT v_share THEN DELETE FROM public.professional_live_locations WHERE professional_id = v_pro.id; END IF;
  RETURN jsonb_build_object('is_online',v_online,'quick_service_enabled',v_quick,'location_sharing_enabled',v_share,
    'online_until',CASE WHEN v_online THEN now()+make_interval(secs=>v_freshness) ELSE NULL END);
END;
$$;
REVOKE ALL ON FUNCTION public.set_my_professional_presence(boolean,boolean,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_professional_presence(boolean,boolean,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_professional_presence()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  SELECT jsonb_build_object('professional_id',p.id,'is_online',p.is_online,'online_until',p.online_until,
    'quick_service_enabled',p.quick_service_enabled,'location_sharing_enabled',p.location_sharing_enabled,'available',p.available)
  INTO v_result FROM public.professionals p WHERE p.user_id=auth.uid() LIMIT 1;
  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_professional_presence() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_professional_presence() TO authenticated;

CREATE OR REPLACE FUNCTION public.refresh_my_professional_presence(_latitude double precision DEFAULT NULL,_longitude double precision DEFAULT NULL,_accuracy_m double precision DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_pro public.professionals%ROWTYPE; v_presence integer; v_location integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  IF (_latitude IS NULL) <> (_longitude IS NULL) OR (_latitude IS NOT NULL AND (_latitude NOT BETWEEN -90 AND 90 OR _longitude NOT BETWEEN -180 AND 180)) THEN RAISE EXCEPTION 'Location coordinates are invalid'; END IF;
  IF _accuracy_m IS NOT NULL AND (_accuracy_m < 0 OR _accuracy_m > 10000) THEN RAISE EXCEPTION 'Location accuracy is invalid'; END IF;
  SELECT * INTO v_pro FROM public.professionals WHERE user_id=auth.uid() LIMIT 1 FOR UPDATE;
  IF v_pro.id IS NULL OR NOT v_pro.is_online THEN RAISE EXCEPTION 'Go Online before refreshing presence'; END IF;
  IF v_pro.location_sharing_enabled AND _latitude IS NULL THEN RAISE EXCEPTION 'Location permission is needed while location sharing is enabled'; END IF;
  IF NOT v_pro.location_sharing_enabled AND _latitude IS NOT NULL THEN RAISE EXCEPTION 'Enable location sharing before sending coordinates'; END IF;
  SELECT COALESCE((SELECT presence_freshness_seconds FROM public.quick_service_settings WHERE id=true),120),
         COALESCE((SELECT location_freshness_seconds FROM public.quick_service_settings WHERE id=true),120)
    INTO v_presence,v_location;
  UPDATE public.professionals SET online_until=now()+make_interval(secs=>v_presence) WHERE id=v_pro.id;
  DELETE FROM public.professional_live_locations WHERE updated_at < now()-interval '1 day';
  IF _latitude IS NOT NULL THEN
    INSERT INTO public.professional_live_locations(professional_id,user_id,latitude,longitude,accuracy_m,updated_at)
    VALUES(v_pro.id,auth.uid(),_latitude,_longitude,_accuracy_m,now())
    ON CONFLICT (professional_id) DO UPDATE SET latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude,accuracy_m=EXCLUDED.accuracy_m,updated_at=now();
  END IF;
  RETURN jsonb_build_object('is_online',true,'location_sharing_enabled',v_pro.location_sharing_enabled,
    'presence_freshness_seconds',v_presence,'location_freshness_seconds',v_location,'updated_at',CASE WHEN _latitude IS NULL THEN NULL ELSE now() END);
END;
$$;
REVOKE ALL ON FUNCTION public.refresh_my_professional_presence(double precision,double precision,double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refresh_my_professional_presence(double precision,double precision,double precision) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_nearby_professionals(_latitude double precision,_longitude double precision,_category text DEFAULT NULL,_quick_only boolean DEFAULT false,_radius_km integer DEFAULT NULL)
RETURNS TABLE (
  professional_id uuid,name text,category text,city text,experience integer,rate numeric,bio text,skills text[],rating numeric,reviews_count integer,
  available boolean,photo_url text,verification_status text,is_online boolean,quick_service_enabled boolean,approximate_distance_km numeric,location_age_seconds integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_settings public.quick_service_settings%ROWTYPE; v_has_settings boolean; v_radius integer; v_loc_fresh integer; v_presence_fresh integer; v_accuracy integer; v_categories text[];
BEGIN
  IF _latitude IS NULL OR _longitude IS NULL OR _latitude NOT BETWEEN -90 AND 90 OR _longitude NOT BETWEEN -180 AND 180 THEN RAISE EXCEPTION 'Choose a valid location'; END IF;
  IF _category IS NOT NULL AND _category NOT IN ('cleaning','plumbing','electrical','painting','ac-repair','carpentry','salon','pest') THEN RAISE EXCEPTION 'Choose a supported service category'; END IF;
  SELECT * INTO v_settings FROM public.quick_service_settings WHERE id=true;
  v_has_settings := FOUND;
  v_radius := LEAST(COALESCE(_radius_km,v_settings.max_distance_km,10),COALESCE(v_settings.max_distance_km,10));
  v_loc_fresh := COALESCE(v_settings.location_freshness_seconds,120);
  v_presence_fresh := COALESCE(v_settings.presence_freshness_seconds,120);
  v_accuracy := COALESCE(v_settings.max_accuracy_m,500);
  v_categories := COALESCE(v_settings.eligible_categories,ARRAY['cleaning','plumbing','electrical','painting','ac-repair','carpentry','salon','pest']::text[]);
  IF COALESCE(_quick_only,false) AND v_has_settings AND NOT v_settings.enabled THEN RETURN; END IF;
  RETURN QUERY
  SELECT p.id,p.name,p.category,p.city,p.experience,p.rate,p.bio,p.skills,p.rating,p.reviews_count,p.available,p.photo_url,p.verification_status::text,
    p.is_online,p.quick_service_enabled,round(public.location_distance_km(_latitude,_longitude,l.latitude,l.longitude)::numeric,1),
    GREATEST(0,floor(extract(epoch FROM now()-l.updated_at))::integer)
  FROM public.professionals p
  JOIN public.professional_live_locations l ON l.professional_id=p.id
  LEFT JOIN public.profiles pr ON pr.id=p.user_id
  WHERE p.verification_status='approved' AND NOT COALESCE(pr.suspended,true) AND p.available AND p.is_online AND p.online_until>now()
    AND p.online_until<=now()+make_interval(secs=>v_presence_fresh) AND p.location_sharing_enabled
    AND l.updated_at>=now()-make_interval(secs=>v_loc_fresh) AND (l.accuracy_m IS NULL OR l.accuracy_m<=v_accuracy)
    AND (_category IS NULL OR p.category=_category)
    AND (NOT COALESCE(_quick_only,false) OR (v_has_settings AND v_settings.enabled AND p.quick_service_enabled AND p.category=ANY(v_categories)))
    AND public.location_distance_km(_latitude,_longitude,l.latitude,l.longitude)<=LEAST(v_radius,p.working_radius_km)
    AND (NOT COALESCE(_quick_only,false) OR NOT EXISTS(SELECT 1 FROM public.bookings b WHERE b.professional_id=p.id AND b.status IN ('accepted','confirmed','on_the_way','arriving','reached','started','in_progress')))
  ORDER BY public.location_distance_km(_latitude,_longitude,l.latitude,l.longitude),p.rating DESC,p.reviews_count DESC
  LIMIT 100;
END;
$$;
REVOKE ALL ON FUNCTION public.get_nearby_professionals(double precision,double precision,text,boolean,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_nearby_professionals(double precision,double precision,text,boolean,integer) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_quick_service_settings()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_owner(auth.uid()) THEN RAISE EXCEPTION 'Only the platform owner can view Quick Service settings' USING ERRCODE = '42501'; END IF;
  SELECT to_jsonb(s) INTO v_result FROM public.quick_service_settings s WHERE s.id=true;
  RETURN COALESCE(v_result,jsonb_build_object('id',true,'enabled',true,'eligible_categories',ARRAY['cleaning','plumbing','electrical','painting','ac-repair','carpentry','salon','pest'],'max_distance_km',10,'location_freshness_seconds',120,'presence_freshness_seconds',120,'max_accuracy_m',500,'updated_by',NULL,'updated_at',NULL));
END;
$$;
REVOKE ALL ON FUNCTION public.get_quick_service_settings() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_quick_service_settings() TO authenticated;

CREATE OR REPLACE FUNCTION public.manage_quick_service_settings(_input jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_user uuid:=auth.uid(); v_reason text:=btrim(COALESCE(_input->>'reason','')); v_categories text[]; v_before jsonb; v_after jsonb;
  v_allowed constant text[]:=ARRAY['cleaning','plumbing','electrical','painting','ac-repair','carpentry','salon','pest'];
BEGIN
  IF v_user IS NULL OR NOT public.is_platform_owner(v_user) THEN RAISE EXCEPTION 'Only the platform owner can manage Quick Service' USING ERRCODE = '42501'; END IF;
  IF length(v_reason) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'A reason of 3 to 500 characters is required'; END IF;
  IF jsonb_typeof(_input->'eligible_categories')<>'array' THEN RAISE EXCEPTION 'Choose supported Quick Service categories'; END IF;
  SELECT array_agg(value ORDER BY value) INTO v_categories FROM jsonb_array_elements_text(_input->'eligible_categories') AS items(value);
  IF EXISTS(SELECT 1 FROM unnest(COALESCE(v_categories,'{}')) AS items(category) WHERE NOT(category=ANY(v_allowed))) THEN RAISE EXCEPTION 'One or more categories are not supported'; END IF;
  IF COALESCE((_input->>'max_distance_km')::integer,0) NOT BETWEEN 1 AND 100 OR COALESCE((_input->>'location_freshness_seconds')::integer,0) NOT BETWEEN 30 AND 600 OR COALESCE((_input->>'presence_freshness_seconds')::integer,0) NOT BETWEEN 30 AND 600 OR COALESCE((_input->>'max_accuracy_m')::integer,0) NOT BETWEEN 25 AND 5000 THEN RAISE EXCEPTION 'Quick Service thresholds are outside the allowed range'; END IF;
  SELECT to_jsonb(s) INTO v_before FROM public.quick_service_settings s WHERE s.id=true;
  INSERT INTO public.quick_service_settings(id,enabled,eligible_categories,max_distance_km,location_freshness_seconds,presence_freshness_seconds,max_accuracy_m,updated_by,updated_at)
  VALUES(true,COALESCE((_input->>'enabled')::boolean,true),COALESCE(v_categories,'{}'),(_input->>'max_distance_km')::integer,(_input->>'location_freshness_seconds')::integer,(_input->>'presence_freshness_seconds')::integer,(_input->>'max_accuracy_m')::integer,v_user,now())
  ON CONFLICT(id) DO UPDATE SET enabled=EXCLUDED.enabled,eligible_categories=EXCLUDED.eligible_categories,max_distance_km=EXCLUDED.max_distance_km,location_freshness_seconds=EXCLUDED.location_freshness_seconds,presence_freshness_seconds=EXCLUDED.presence_freshness_seconds,max_accuracy_m=EXCLUDED.max_accuracy_m,updated_by=EXCLUDED.updated_by,updated_at=now();
  SELECT to_jsonb(s) INTO v_after FROM public.quick_service_settings s WHERE s.id=true;
  INSERT INTO public.quick_service_audit(actor_id,action,reason,previous_settings,new_settings) VALUES(v_user,'settings_updated',v_reason,COALESCE(v_before,'{}'::jsonb),v_after);
  RETURN v_after;
END;
$$;
REVOKE ALL ON FUNCTION public.manage_quick_service_settings(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_quick_service_settings(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_admin_quick_service_summary()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_owner(auth.uid()) THEN RAISE EXCEPTION 'Only the platform owner can view Quick Service activity' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'online_professionals',(SELECT count(*) FROM public.professionals p JOIN public.profiles pr ON pr.id=p.user_id WHERE p.is_online AND p.online_until>now() AND p.verification_status='approved' AND NOT pr.suspended),
    'quick_service_professionals',(SELECT count(*) FROM public.professionals p JOIN public.profiles pr ON pr.id=p.user_id WHERE p.is_online AND p.online_until>now() AND p.quick_service_enabled AND p.available AND p.verification_status='approved' AND NOT pr.suspended),
    'sharing_locations',(SELECT count(*) FROM public.professional_live_locations l JOIN public.professionals p ON p.id=l.professional_id WHERE p.location_sharing_enabled AND p.is_online AND p.online_until>now()),
    'active_tracking_bookings',(SELECT count(*) FROM public.bookings b JOIN public.professionals p ON p.id=b.professional_id JOIN public.professional_live_locations l ON l.professional_id=p.id WHERE b.status IN ('accepted','confirmed','on_the_way','arriving','reached','started','in_progress') AND p.location_sharing_enabled AND l.updated_at>=now()-make_interval(secs=>COALESCE((SELECT location_freshness_seconds FROM public.quick_service_settings WHERE id=true),120)))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_admin_quick_service_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_quick_service_summary() TO authenticated;

CREATE OR REPLACE FUNCTION public.ensure_online_professional_for_booking()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_pro public.professionals%ROWTYPE;
BEGIN
  IF NEW.request_type<>'quick' THEN RETURN NEW; END IF;
  SELECT * INTO v_pro FROM public.professionals WHERE id=NEW.professional_id;
  IF v_pro.id IS NULL OR NOT v_pro.is_online OR v_pro.online_until IS NULL OR v_pro.online_until<=now() OR NOT v_pro.quick_service_enabled THEN
    RAISE EXCEPTION 'This professional is not currently eligible for Quick Service';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_online_professional_for_booking() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER booking_online_presence_gate BEFORE INSERT ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.ensure_online_professional_for_booking();
REVOKE INSERT ON public.bookings FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.create_reward_booking(_input jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  u uuid:=auth.uid(); b uuid; request_id uuid:=(_input->>'request_id')::uuid;
  v_type text:=COALESCE(NULLIF(_input->>'request_type',''),'standard');
  v_location_id uuid:=NULLIF(_input->>'customer_location_id','')::uuid;
  v_location public.customer_saved_locations%ROWTYPE;
  v_pro public.professionals%ROWTYPE;
  v_settings public.quick_service_settings%ROWTYPE;
  v_address text:=left(COALESCE(_input->>'address',''),300);
  v_distance double precision; v_existing jsonb;
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'Sign in to book'; END IF;
  IF request_id IS NULL THEN RAISE EXCEPTION 'Booking request ID required'; END IF;
  IF v_type NOT IN ('standard','quick') THEN RAISE EXCEPTION 'Booking request type is invalid'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(u::text||request_id::text,0));
  SELECT id INTO b FROM public.bookings WHERE customer_id=u AND reward_request_id=request_id;
  IF b IS NOT NULL THEN RETURN (SELECT jsonb_build_object('id',id,'discount',reward_discount,'price',price,'request_type',request_type) FROM public.bookings WHERE id=b); END IF;
  IF v_location_id IS NOT NULL THEN
    SELECT * INTO v_location FROM public.customer_saved_locations WHERE id=v_location_id AND user_id=u;
    IF v_location.id IS NULL THEN RAISE EXCEPTION 'Choose one of your saved service locations'; END IF;
    v_address:=left(v_location.address,300);
  END IF;
  IF v_type='quick' AND (v_location_id IS NULL OR v_location.latitude IS NULL OR v_location.longitude IS NULL) THEN RAISE EXCEPTION 'Quick Service needs a saved location with GPS coordinates'; END IF;
  SELECT * INTO v_pro FROM public.professionals WHERE id=(_input->>'professional_id')::uuid;
  IF v_pro.id IS NULL THEN RAISE EXCEPTION 'Professional not found'; END IF;
  IF v_type='quick' THEN
    SELECT * INTO v_settings FROM public.quick_service_settings WHERE id=true;
    IF NOT COALESCE(v_settings.enabled,true) THEN RAISE EXCEPTION 'Quick Service is temporarily unavailable'; END IF;
    IF NOT (v_pro.category=ANY(COALESCE(v_settings.eligible_categories,ARRAY['cleaning','plumbing','electrical','painting','ac-repair','carpentry','salon','pest']::text[]))) THEN RAISE EXCEPTION 'This service category is not enabled for Quick Service'; END IF;
    IF NOT v_pro.is_online OR v_pro.online_until IS NULL OR v_pro.online_until<=now() OR NOT v_pro.available OR NOT v_pro.quick_service_enabled OR NOT v_pro.location_sharing_enabled THEN RAISE EXCEPTION 'This professional is not currently eligible for Quick Service'; END IF;
    IF v_pro.verification_status<>'approved' OR public.professional_account_is_suspended(v_pro.id) THEN RAISE EXCEPTION 'This professional is not available'; END IF;
    IF EXISTS(SELECT 1 FROM public.bookings active WHERE active.professional_id=v_pro.id AND active.status IN ('accepted','confirmed','on_the_way','arriving','reached','started','in_progress')) THEN RAISE EXCEPTION 'This professional has an active job and cannot accept a Quick Service request'; END IF;
    IF v_location.accuracy_m IS NOT NULL AND v_location.accuracy_m>COALESCE(v_settings.max_accuracy_m,500) THEN RAISE EXCEPTION 'The saved location accuracy is too low for Quick Service'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.professional_live_locations l WHERE l.professional_id=v_pro.id AND l.updated_at>=now()-make_interval(secs=>COALESCE(v_settings.location_freshness_seconds,120)) AND (l.accuracy_m IS NULL OR l.accuracy_m<=COALESCE(v_settings.max_accuracy_m,500))) THEN RAISE EXCEPTION 'Professional location is stale or not precise enough for Quick Service'; END IF;
    SELECT public.location_distance_km(v_location.latitude,v_location.longitude,l.latitude,l.longitude) INTO v_distance FROM public.professional_live_locations l WHERE l.professional_id=v_pro.id;
    IF v_distance IS NULL OR v_distance>LEAST(COALESCE(v_settings.max_distance_km,10),v_pro.working_radius_km) THEN RAISE EXCEPTION 'This professional is outside the eligible service distance'; END IF;
    IF (_input->>'date')::date<current_date OR length(btrim(COALESCE(_input->>'time','')))=0 THEN RAISE EXCEPTION 'Quick Service request time is invalid'; END IF;
  END IF;
  INSERT INTO public.bookings(customer_id,professional_id,category,date,time,address,notes,price,remaining_amount,platform_fee,duration_minutes,package_id,reward_option_id,reward_request_id,request_type)
  VALUES(u,(_input->>'professional_id')::uuid,'',(_input->>'date')::date,_input->>'time',v_address,left(_input->>'notes',500),0,0,0,(_input->>'duration_minutes')::integer,NULLIF(_input->>'package_id','')::uuid,NULLIF(_input->>'option_id',''),request_id,v_type)
  RETURNING id INTO b;
  IF v_location_id IS NOT NULL AND v_location.latitude IS NOT NULL THEN
    INSERT INTO public.booking_location_snapshots(booking_id,customer_id,professional_id,latitude,longitude,accuracy_m)
    VALUES(b,u,(_input->>'professional_id')::uuid,v_location.latitude,v_location.longitude,v_location.accuracy_m);
  END IF;
  INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(u,'booking_created','Booking requested','Your professional will confirm shortly.','/dashboard');
  RETURN (SELECT jsonb_build_object('id',id,'discount',reward_discount,'price',price,'request_type',request_type) FROM public.bookings WHERE id=b);
END;
$$;
REVOKE ALL ON FUNCTION public.create_reward_booking(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_reward_booking(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_professional_booking_context_v2(_booking_ids uuid[])
RETURNS TABLE (booking_id uuid,customer_id uuid,customer_name text,customer_avatar_url text,is_repeat_booking boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  SELECT b.id,b.customer_id,pr.name,pr.avatar_url,
    EXISTS(SELECT 1 FROM public.bookings prior WHERE prior.professional_id=b.professional_id AND prior.customer_id=b.customer_id AND prior.status='completed' AND (prior.date,prior.time,prior.created_at)<(b.date,b.time,b.created_at))
  FROM public.bookings b JOIN public.professionals p ON p.id=b.professional_id JOIN public.profiles pr ON pr.id=b.customer_id
  WHERE b.id=ANY(COALESCE(_booking_ids,ARRAY[]::uuid[])) AND p.user_id=auth.uid();
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_professional_booking_context_v2(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_professional_booking_context_v2(uuid[]) TO authenticated;
REVOKE ALL ON FUNCTION public.get_pro_booking_context(uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_customer_booking_contacts(uuid[]) FROM PUBLIC, anon, authenticated;
