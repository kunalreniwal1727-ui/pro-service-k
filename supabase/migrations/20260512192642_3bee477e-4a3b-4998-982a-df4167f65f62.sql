
REVOKE EXECUTE ON FUNCTION public.verify_booking_otp(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_booking_otp(uuid, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.create_booking_otp() FROM PUBLIC, anon, authenticated;
