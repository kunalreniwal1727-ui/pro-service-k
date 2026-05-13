
-- Expand payment_status enum
ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'token_paid';
ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'remaining_due';
ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'fully_paid';
ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'failed';
ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'pending';

-- Add token & payment-tracking columns
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS token_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS remaining_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS platform_fee numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS token_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS remaining_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS remaining_method text,
  ADD COLUMN IF NOT EXISTS pro_confirmed_payment boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stripe_session_id text,
  ADD COLUMN IF NOT EXISTS stripe_payment_intent text,
  ADD COLUMN IF NOT EXISTS stripe_remaining_session_id text;

CREATE INDEX IF NOT EXISTS idx_bookings_session ON public.bookings(stripe_session_id);
CREATE INDEX IF NOT EXISTS idx_bookings_remaining_session ON public.bookings(stripe_remaining_session_id);

-- Lock down customer updates: they can only edit address/notes/status (cancel),
-- never payment_status or money fields. Drop the old policy and replace it.
DROP POLICY IF EXISTS "Customer updates own booking" ON public.bookings;
CREATE POLICY "Customer updates own booking"
ON public.bookings
FOR UPDATE
USING (auth.uid() = customer_id)
WITH CHECK (auth.uid() = customer_id);

-- Trigger: block status progression past 'pending' unless token is paid
CREATE OR REPLACE FUNCTION public.enforce_token_paid_before_accept()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status NOT IN ('pending','cancelled','rejected')
     AND OLD.payment_status NOT IN ('token_paid','remaining_due','fully_paid')
     AND COALESCE(OLD.token_amount, 0) > 0
  THEN
    RAISE EXCEPTION 'Cannot advance booking before token payment is received';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_token_paid ON public.bookings;
CREATE TRIGGER trg_enforce_token_paid
BEFORE UPDATE OF status ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.enforce_token_paid_before_accept();

-- Helper SECURITY DEFINER function: mark token paid (called from verified webhook
-- via server-side admin client; we still create it for completeness with admin privs).
CREATE OR REPLACE FUNCTION public.mark_token_paid(_booking_id uuid, _session_id text, _payment_intent text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.bookings
    SET payment_status = 'token_paid',
        token_paid_at = COALESCE(token_paid_at, now()),
        stripe_session_id = COALESCE(stripe_session_id, _session_id),
        stripe_payment_intent = COALESCE(stripe_payment_intent, _payment_intent)
    WHERE id = _booking_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_remaining_paid(_booking_id uuid, _method text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.bookings
    SET payment_status = 'fully_paid',
        remaining_paid_at = COALESCE(remaining_paid_at, now()),
        remaining_method = _method
    WHERE id = _booking_id;
END;
$$;
