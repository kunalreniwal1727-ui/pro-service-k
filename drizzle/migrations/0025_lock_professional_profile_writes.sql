REVOKE ALL ON TABLE public.professionals FROM anon, authenticated;
GRANT SELECT (id, user_id, name, category, city, experience, rate, bio, skills, rating, reviews_count, available, photo_url, created_at, updated_at, verification_status, working_radius_km)
  ON public.professionals TO anon, authenticated;
GRANT UPDATE (name, category, city, phone, experience, rate, working_radius_km, bio, photo_url)
  ON public.professionals TO authenticated;
GRANT ALL ON public.professionals TO service_role;

CREATE OR REPLACE FUNCTION public.is_valid_indian_mobile(p_phone text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $$
  SELECT p_phone IS NOT NULL
    AND length(p_phone) = 13
    AND left(p_phone, 3) = '+91'
    AND substring(p_phone FROM 4) ~ '^[0-9]{10}$';
$$;
REVOKE ALL ON FUNCTION public.is_valid_indian_mobile(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.enforce_verified_professional_phone()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_phone text;
  v_confirmed_at timestamptz;
BEGIN
  IF v_actor IS NULL OR NEW.user_id IS DISTINCT FROM v_actor THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.phone IS NOT DISTINCT FROM OLD.phone THEN
    RETURN NEW;
  END IF;

  IF NOT coalesce(public.is_valid_indian_mobile(NEW.phone), false) THEN
    RAISE EXCEPTION 'Verify a 10-digit Indian mobile number before saving' USING ERRCODE = '42501';
  END IF;

  SELECT u.phone, u.phone_confirmed_at
    INTO v_phone, v_confirmed_at
    FROM auth.users u
    WHERE u.id = v_actor;

  IF v_confirmed_at IS NULL OR v_phone IS DISTINCT FROM NEW.phone THEN
    RAISE EXCEPTION 'The professional phone number must match the verified account phone' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_verified_professional_phone() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_professional_application(
  p_name text,
  p_category text,
  p_city text,
  p_address text,
  p_phone text,
  p_experience integer,
  p_rate numeric,
  p_working_radius_km integer,
  p_bio text,
  p_skills text[],
  p_photo_url text,
  p_id_document_path text,
  p_id_document_type public.id_doc_type
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_verified_phone text;
  v_phone_confirmed_at timestamptz;
  v_photo_path text;
  v_professional_id uuid;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;

  IF length(btrim(coalesce(p_name, ''))) NOT BETWEEN 2 AND 80
     OR p_category IS NULL OR p_category NOT IN ('cleaning', 'plumbing', 'electrical', 'painting', 'ac-repair', 'carpentry', 'salon', 'pest')
     OR length(btrim(coalesce(p_city, ''))) NOT BETWEEN 1 AND 60
     OR length(btrim(coalesce(p_address, ''))) NOT BETWEEN 5 AND 200
     OR NOT coalesce(public.is_valid_indian_mobile(p_phone), false)
     OR p_experience IS NULL OR p_experience < 1
     OR p_rate IS NULL OR p_rate <= 0
     OR p_working_radius_km IS NULL OR p_working_radius_km NOT BETWEEN 1 AND 100
     OR length(btrim(coalesce(p_bio, ''))) NOT BETWEEN 20 AND 200
     OR p_skills IS NULL OR cardinality(p_skills) > 6
     OR NOT (p_skills <@ ARRAY['Punctual', 'Friendly', 'Trained', 'Insured', 'Eco-friendly', '5+ years']::text[])
     OR p_id_document_type IS NULL THEN
    RAISE EXCEPTION 'Application details are invalid' USING ERRCODE = '22023';
  END IF;

  SELECT u.phone, u.phone_confirmed_at
    INTO v_verified_phone, v_phone_confirmed_at
    FROM auth.users u
    WHERE u.id = v_actor;
  IF v_phone_confirmed_at IS NULL OR v_verified_phone IS DISTINCT FROM p_phone THEN
    RAISE EXCEPTION 'Verify this mobile number before submitting the application' USING ERRCODE = '42501';
  END IF;

  IF p_id_document_path IS NULL
     OR length(p_id_document_path) > 512
     OR p_id_document_path !~ ('^' || v_actor::text || '/id-[A-Za-z0-9._-]+$')
     OR NOT EXISTS (
       SELECT 1 FROM storage.objects o
       WHERE o.bucket_id = 'documents' AND o.name = p_id_document_path
     ) THEN
    RAISE EXCEPTION 'Upload your own identity document before submitting' USING ERRCODE = '42501';
  END IF;

  v_photo_path := NULL;
  IF p_photo_url IS NOT NULL AND btrim(p_photo_url) <> '' THEN
    IF length(p_photo_url) > 2048
       OR p_photo_url !~ '^https?://'
       OR p_photo_url ~ '[?#]'
       OR split_part(p_photo_url, '/storage/v1/object/public/pros/', 2) NOT LIKE (v_actor::text || '/%') THEN
      RAISE EXCEPTION 'Profile photo must be uploaded to your own profile folder' USING ERRCODE = '42501';
    END IF;
    v_photo_path := split_part(p_photo_url, '/storage/v1/object/public/pros/', 2);
    IF NOT EXISTS (
      SELECT 1 FROM storage.objects o
      WHERE o.bucket_id = 'pros' AND o.name = v_photo_path
    ) THEN
      RAISE EXCEPTION 'Upload the profile photo before submitting' USING ERRCODE = '42501';
    END IF;
  END IF;

  INSERT INTO public.professionals (
    user_id, name, category, city, address, phone, experience, rate,
    working_radius_km, bio, skills, photo_url, id_document_url,
    id_document_type, available
  ) VALUES (
    v_actor, btrim(p_name), p_category, btrim(p_city), btrim(p_address), p_phone,
    p_experience, p_rate, p_working_radius_km, btrim(p_bio), p_skills,
    nullif(btrim(p_photo_url), ''), p_id_document_path, p_id_document_type, false
  )
  ON CONFLICT (user_id) DO UPDATE SET
    name = EXCLUDED.name,
    category = EXCLUDED.category,
    city = EXCLUDED.city,
    address = EXCLUDED.address,
    phone = EXCLUDED.phone,
    experience = EXCLUDED.experience,
    rate = EXCLUDED.rate,
    working_radius_km = EXCLUDED.working_radius_km,
    bio = EXCLUDED.bio,
    skills = EXCLUDED.skills,
    photo_url = EXCLUDED.photo_url,
    id_document_url = EXCLUDED.id_document_url,
    id_document_type = EXCLUDED.id_document_type,
    available = false,
    verification_status = 'pending',
    rejected_reason = NULL
  WHERE public.professionals.verification_status IN ('rejected', 'resubmit')
  RETURNING id INTO v_professional_id;

  IF v_professional_id IS NULL THEN
    RAISE EXCEPTION 'A professional application is already pending or approved' USING ERRCODE = '23505';
  END IF;

  RETURN v_professional_id;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_professional_application(text, text, text, text, text, integer, numeric, integer, text, text[], text, text, public.id_doc_type) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_professional_application(text, text, text, text, text, integer, numeric, integer, text, text[], text, text, public.id_doc_type) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_decide_professional_verification(
  _professional_id uuid,
  _status public.verification_status,
  _notes text,
  _reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_user_id uuid;
BEGIN
  IF v_actor IS NULL OR public.is_platform_owner(v_actor) IS NOT TRUE THEN
    RAISE EXCEPTION 'Only the platform owner can decide professional verification' USING ERRCODE = '42501';
  END IF;

  IF _status NOT IN ('approved', 'rejected', 'resubmit')
     OR length(coalesce(_notes, '')) > 500
     OR length(coalesce(_reason, '')) > 500 THEN
    RAISE EXCEPTION 'Verification decision is invalid' USING ERRCODE = '22023';
  END IF;

  UPDATE public.professionals
  SET verification_status = _status,
      admin_notes = nullif(btrim(_notes), ''),
      rejected_reason = CASE WHEN _status = 'approved' THEN NULL ELSE nullif(btrim(_reason), '') END,
      verified_at = CASE WHEN _status = 'approved' THEN now() ELSE NULL END,
      available = (_status = 'approved'),
      updated_at = now()
  WHERE id = _professional_id
  RETURNING user_id INTO v_user_id;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Professional profile not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_decide_professional_verification(uuid, public.verification_status, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_decide_professional_verification(uuid, public.verification_status, text, text) TO authenticated;