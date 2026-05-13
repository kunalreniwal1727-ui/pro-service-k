
REVOKE EXECUTE ON FUNCTION public.mark_token_paid(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.mark_remaining_paid(uuid, text) FROM PUBLIC, anon, authenticated;
