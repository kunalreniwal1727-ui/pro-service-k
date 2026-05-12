GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.is_booking_pro(uuid, uuid) TO anon, authenticated, public;