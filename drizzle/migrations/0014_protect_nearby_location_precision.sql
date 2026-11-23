ALTER TABLE public.professional_live_locations
  ADD COLUMN discovery_offset_m double precision,
  ADD COLUMN discovery_bearing_radians double precision;

UPDATE public.professional_live_locations
SET discovery_offset_m = 300 + random() * 400,
    discovery_bearing_radians = random() * (2 * pi());

ALTER TABLE public.professional_live_locations
  ALTER COLUMN discovery_offset_m SET DEFAULT (300 + random() * 400),
  ALTER COLUMN discovery_offset_m SET NOT NULL,
  ALTER COLUMN discovery_bearing_radians SET DEFAULT (random() * (2 * pi())),
  ALTER COLUMN discovery_bearing_radians SET NOT NULL,
  ADD CONSTRAINT professional_live_locations_discovery_offset_check CHECK (discovery_offset_m BETWEEN 300 AND 700),
  ADD CONSTRAINT professional_live_locations_discovery_bearing_check CHECK (discovery_bearing_radians >= 0 AND discovery_bearing_radians < (2 * pi()));

CREATE OR REPLACE FUNCTION public.offset_discovery_location(_latitude double precision, _longitude double precision, _distance_m double precision, _bearing_radians double precision)
RETURNS TABLE(latitude double precision, longitude double precision)
LANGUAGE sql IMMUTABLE STRICT
SET search_path = public, pg_temp
AS $$
  WITH angular AS (
    SELECT _distance_m / 6371000.0 AS value
  ), shifted AS (
    SELECT asin(LEAST(1.0, GREATEST(-1.0,
      sin(radians(_latitude)) * cos(value)
      + cos(radians(_latitude)) * sin(value) * cos(_bearing_radians)
    ))) AS latitude_radians, value
    FROM angular
  )
  SELECT degrees(latitude_radians),
    degrees(radians(_longitude) + atan2(
      sin(_bearing_radians) * sin(value) * cos(radians(_latitude)),
      cos(value) - sin(radians(_latitude)) * sin(latitude_radians)
    ))
  FROM shifted;
$$;
REVOKE ALL ON FUNCTION public.offset_discovery_location(double precision,double precision,double precision,double precision) FROM PUBLIC, anon, authenticated;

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
    INSERT INTO public.professional_live_locations(professional_id,user_id,latitude,longitude,accuracy_m,updated_at,discovery_offset_m,discovery_bearing_radians)
    VALUES(v_pro.id,auth.uid(),_latitude,_longitude,_accuracy_m,now(),300+random()*400,random()*(2*pi()))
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
    p.is_online,p.quick_service_enabled,round(public.location_distance_km(_latitude,_longitude,d.latitude,d.longitude)::numeric,0),
    GREATEST(0,floor(extract(epoch FROM now()-l.updated_at))::integer)
  FROM public.professionals p
  JOIN public.professional_live_locations l ON l.professional_id=p.id
  CROSS JOIN LATERAL public.offset_discovery_location(l.latitude,l.longitude,l.discovery_offset_m,l.discovery_bearing_radians) AS d
  LEFT JOIN public.profiles pr ON pr.id=p.user_id
  WHERE p.verification_status='approved' AND NOT COALESCE(pr.suspended,true) AND p.available AND p.is_online AND p.online_until>now()
    AND p.online_until<=now()+make_interval(secs=>v_presence_fresh) AND p.location_sharing_enabled
    AND l.updated_at>=now()-make_interval(secs=>v_loc_fresh) AND (l.accuracy_m IS NULL OR l.accuracy_m<=v_accuracy)
    AND (_category IS NULL OR p.category=_category)
    AND (NOT COALESCE(_quick_only,false) OR (v_has_settings AND v_settings.enabled AND p.quick_service_enabled AND p.category=ANY(v_categories)))
    AND public.location_distance_km(_latitude,_longitude,d.latitude,d.longitude)<=LEAST(v_radius,p.working_radius_km)
    AND (NOT COALESCE(_quick_only,false) OR NOT EXISTS(SELECT 1 FROM public.bookings b WHERE b.professional_id=p.id AND b.status IN ('accepted','confirmed','on_the_way','arriving','reached','started','in_progress')))
  ORDER BY round(public.location_distance_km(_latitude,_longitude,d.latitude,d.longitude)::numeric,0),p.rating DESC,p.reviews_count DESC
  LIMIT 100;
END;
$$;
REVOKE ALL ON FUNCTION public.get_nearby_professionals(double precision,double precision,text,boolean,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_nearby_professionals(double precision,double precision,text,boolean,integer) TO anon, authenticated;