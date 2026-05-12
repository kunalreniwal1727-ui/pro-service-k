
-- OTP table (kept separate so pros cannot read the code via bookings table)
CREATE TABLE public.booking_otps (
  booking_id uuid PRIMARY KEY,
  code text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  verified_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.booking_otps ENABLE ROW LEVEL SECURITY;

-- Only the customer of the booking may view their OTP
CREATE POLICY "Customer views own OTP"
ON public.booking_otps FOR SELECT
USING (EXISTS (
  SELECT 1 FROM public.bookings b
  WHERE b.id = booking_otps.booking_id AND b.customer_id = auth.uid()
));

-- Auto-generate OTP on new booking
CREATE OR REPLACE FUNCTION public.create_booking_otp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.booking_otps (booking_id, code)
  VALUES (NEW.id, lpad((floor(random() * 1000000))::int::text, 6, '0'))
  ON CONFLICT (booking_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_create_booking_otp
AFTER INSERT ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.create_booking_otp();

-- Backfill OTPs for existing bookings
INSERT INTO public.booking_otps (booking_id, code)
SELECT id, lpad((floor(random() * 1000000))::int::text, 6, '0') FROM public.bookings
ON CONFLICT (booking_id) DO NOTHING;

-- Verification function callable by the assigned professional
CREATE OR REPLACE FUNCTION public.verify_booking_otp(_booking_id uuid, _code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec public.booking_otps%ROWTYPE;
  is_pro boolean;
  current_status booking_status;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.bookings b
    JOIN public.professionals p ON p.id = b.professional_id
    WHERE b.id = _booking_id AND p.user_id = auth.uid()
  ) INTO is_pro;

  IF NOT is_pro THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Not authorized');
  END IF;

  SELECT * INTO rec FROM public.booking_otps WHERE booking_id = _booking_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'OTP not found');
  END IF;

  IF rec.verified_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;

  IF rec.attempts >= 5 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Too many attempts. Contact support.');
  END IF;

  IF rec.expires_at < now() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'OTP expired');
  END IF;

  SELECT status INTO current_status FROM public.bookings WHERE id = _booking_id;
  IF current_status NOT IN ('reached','arriving','on_the_way','accepted','confirmed') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking not ready for verification');
  END IF;

  IF rec.code <> _code THEN
    UPDATE public.booking_otps SET attempts = attempts + 1 WHERE booking_id = _booking_id;
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid code', 'attempts_left', 5 - (rec.attempts + 1));
  END IF;

  UPDATE public.booking_otps
    SET verified_at = now(), attempts = attempts + 1
    WHERE booking_id = _booking_id;

  UPDATE public.bookings SET status = 'started' WHERE id = _booking_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Chat messages
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_messages_booking ON public.messages(booking_id, created_at);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Booking parties view messages"
ON public.messages FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.bookings b
    LEFT JOIN public.professionals p ON p.id = b.professional_id
    WHERE b.id = messages.booking_id
      AND (b.customer_id = auth.uid() OR p.user_id = auth.uid())
  )
);

CREATE POLICY "Booking parties send messages"
ON public.messages FOR INSERT
WITH CHECK (
  sender_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.bookings b
    LEFT JOIN public.professionals p ON p.id = b.professional_id
    WHERE b.id = messages.booking_id
      AND (b.customer_id = auth.uid() OR p.user_id = auth.uid())
  )
);

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.booking_otps;
ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.booking_otps REPLICA IDENTITY FULL;
