DROP TRIGGER IF EXISTS trg_enforce_token_paid ON public.bookings;
DROP FUNCTION IF EXISTS public.enforce_token_paid_before_accept();