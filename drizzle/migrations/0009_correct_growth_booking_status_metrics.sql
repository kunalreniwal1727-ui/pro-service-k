CREATE OR REPLACE FUNCTION public.get_business_growth_report(_from date, _to date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result jsonb;
  v_cancelled bigint;
  v_pending bigint;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Only the platform owner can view business growth analytics' USING ERRCODE = '42501';
  END IF;
  IF _from IS NULL OR _to IS NULL OR _from > _to OR _to - _from > 365 THEN
    RAISE EXCEPTION 'Choose a date range of 1 to 366 days';
  END IF;

  v_result := public.get_business_growth_analytics(_from, _to);
  SELECT count(*) FILTER (WHERE b.status = 'cancelled'),
         count(*) FILTER (WHERE b.status = 'pending')
    INTO v_cancelled, v_pending
  FROM public.bookings b
  WHERE b.date BETWEEN _from AND _to;

  RETURN v_result || jsonb_build_object(
    'cancelled_bookings', COALESCE(v_cancelled, 0),
    'pending_bookings', COALESCE(v_pending, 0)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_business_growth_analytics(date,date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_business_growth_report(date,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_business_growth_report(date,date) TO authenticated;