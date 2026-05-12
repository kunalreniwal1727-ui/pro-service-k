
REVOKE EXECUTE ON FUNCTION public.notify_booking_status_change() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.notify_admins_new_pro() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated, public;
