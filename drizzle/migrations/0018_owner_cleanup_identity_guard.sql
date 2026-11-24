CREATE OR REPLACE FUNCTION public.admin_clean_platform_data(
  _delete_users boolean DEFAULT true,
  _delete_professionals boolean DEFAULT true,
  _delete_bookings boolean DEFAULT true,
  _delete_reviews boolean DEFAULT true,
  _delete_disputes boolean DEFAULT true,
  _delete_messages boolean DEFAULT true
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  protected_users uuid[];
  result jsonb := '{}'::jsonb;
BEGIN
  IF public.is_platform_owner(auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Only platform owners can clean platform data';
  END IF;

  SELECT array_agg(user_id) INTO protected_users
  FROM public.user_roles WHERE role = 'super_admin';
  IF protected_users IS NULL THEN protected_users := ARRAY[]::uuid[]; END IF;

  IF _delete_messages THEN
    DELETE FROM public.messages;
    result := result || jsonb_build_object('messages', 'cleared');
  END IF;
  IF _delete_disputes THEN
    DELETE FROM public.dispute_timeline;
    DELETE FROM public.disputes;
    result := result || jsonb_build_object('disputes', 'cleared');
  END IF;
  IF _delete_reviews THEN
    DELETE FROM public.reviews;
    result := result || jsonb_build_object('reviews', 'cleared');
  END IF;
  IF _delete_bookings THEN
    DELETE FROM public.booking_otps;
    DELETE FROM public.bookings;
    result := result || jsonb_build_object('bookings', 'cleared');
  END IF;
  IF _delete_professionals THEN
    DELETE FROM public.service_packages;
    DELETE FROM public.professionals WHERE user_id <> ALL(protected_users);
    result := result || jsonb_build_object('professionals', 'cleared');
  END IF;
  IF _delete_users THEN
    DELETE FROM public.transactions WHERE user_id <> ALL(protected_users);
    DELETE FROM public.notifications WHERE user_id <> ALL(protected_users);
    DELETE FROM auth.users WHERE id <> ALL(protected_users);
    DELETE FROM public.profiles WHERE id <> ALL(protected_users);
    DELETE FROM public.wallets WHERE user_id <> ALL(protected_users);
    result := result || jsonb_build_object('users', 'cleared');
  END IF;

  RETURN result || jsonb_build_object('ok', true, 'protected_admins', array_length(protected_users, 1));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_clean_platform_data(boolean, boolean, boolean, boolean, boolean, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_clean_platform_data(boolean, boolean, boolean, boolean, boolean, boolean) TO authenticated;