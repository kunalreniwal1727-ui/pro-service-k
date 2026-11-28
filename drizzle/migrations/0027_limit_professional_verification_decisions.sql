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

  PERFORM public.enforce_admin_action_limit('admin_decide_professional_verification');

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