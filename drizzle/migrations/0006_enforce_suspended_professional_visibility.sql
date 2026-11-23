CREATE OR REPLACE FUNCTION public.professional_account_is_suspended(_professional_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (
      SELECT pr.suspended
      FROM public.professionals AS p
      JOIN public.profiles AS pr ON pr.id = p.user_id
      WHERE p.id = _professional_id
    ),
    true
  );
$$;
REVOKE ALL ON FUNCTION public.professional_account_is_suspended(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.professional_account_is_suspended(uuid) TO anon, authenticated;

DROP POLICY IF EXISTS "Approved pros viewable by everyone" ON public.professionals;
CREATE POLICY "Approved pros viewable by everyone"
ON public.professionals FOR SELECT TO public
USING (
  (verification_status = 'approved'::public.verification_status AND NOT public.professional_account_is_suspended(id))
  OR auth.uid() = user_id
  OR public.is_platform_owner(auth.uid())
);

DROP POLICY IF EXISTS "Active approved professional packages" ON public.service_packages;
CREATE POLICY "Active approved professional packages"
ON public.service_packages FOR SELECT TO anon, authenticated
USING (
  (
    is_active
    AND EXISTS (
      SELECT 1
      FROM public.professionals AS p
      WHERE p.id = professional_id
        AND p.verification_status = 'approved'::public.verification_status
        AND NOT public.professional_account_is_suspended(p.id)
    )
  )
  OR public.is_platform_owner((SELECT auth.uid()))
);

CREATE OR REPLACE FUNCTION public.loyalty_booking_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  p record;
  pack record;
  c jsonb;
  opt jsonb;
  actor uuid := auth.uid();
  owner boolean := COALESCE(public.is_platform_owner(auth.uid()), false);
  gross numeric;
  discount numeric := 0;
BEGIN
  SELECT * INTO p FROM public.professionals WHERE id = NEW.professional_id;
  IF TG_OP = 'INSERT' THEN
    IF actor IS NOT NULL AND NEW.customer_id <> actor AND NOT owner THEN
      RAISE EXCEPTION 'Booking customer mismatch';
    END IF;
    IF p.id IS NULL
      OR p.user_id = NEW.customer_id
      OR p.verification_status <> 'approved'
      OR NOT p.available
      OR NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = p.user_id AND suspended = false
      )
    THEN
      RAISE EXCEPTION 'Choose an available verified professional other than yourself';
    END IF;
    IF NEW.date < current_date OR length(btrim(NEW.address)) = 0 OR NEW.duration_minutes IS NULL OR NEW.duration_minutes <= 0 THEN
      RAISE EXCEPTION 'Invalid booking details';
    END IF;
    IF NEW.package_id IS NOT NULL THEN
      SELECT * INTO pack FROM public.service_packages
      WHERE id = NEW.package_id AND professional_id = NEW.professional_id AND is_active;
      IF pack.id IS NULL THEN RAISE EXCEPTION 'Package is unavailable'; END IF;
      gross := round(pack.price);
      NEW.duration_minutes := pack.duration_minutes;
    ELSE
      IF NEW.duration_minutes NOT BETWEEN 60 AND 480 OR NEW.duration_minutes % 60 <> 0 THEN
        RAISE EXCEPTION 'Select between 1 and 8 whole hours';
      END IF;
      gross := round(p.rate * NEW.duration_minutes / 60.0);
    END IF;
    IF gross <= 0 THEN RAISE EXCEPTION 'Invalid service value'; END IF;
    NEW.platform_fee := round(gross * 0.05);
    NEW.service_value := gross;
    NEW.category := p.category;
    NEW.reward_refunded_amount := 0;
    NEW.reward_blocked := false;
    NEW.status := 'pending';
    NEW.payment_status := 'unpaid';
    NEW.token_amount := 0;
    NEW.token_paid_at := NULL;
    NEW.remaining_paid_at := NULL;
    NEW.pro_confirmed_payment := false;
    IF NEW.reward_option_id IS NOT NULL THEN
      c := public.loyalty_settings();
      IF NOT (c->>'enabled')::boolean THEN RAISE EXCEPTION 'Rewards are currently disabled'; END IF;
      SELECT value INTO opt FROM jsonb_array_elements(c->'options') WHERE value->>'id' = NEW.reward_option_id;
      IF opt IS NULL THEN RAISE EXCEPTION 'This reward is no longer available'; END IF;
      discount := (opt->>'discount')::numeric;
      IF discount > gross OR discount <= 0 THEN RAISE EXCEPTION 'Reward discount exceeds this booking value'; END IF;
    END IF;
    NEW.reward_discount := discount;
    NEW.price := gross - discount;
    NEW.remaining_amount := NEW.price;
  ELSE
    IF NEW.customer_id IS DISTINCT FROM OLD.customer_id
      OR NEW.professional_id IS DISTINCT FROM OLD.professional_id
      OR NEW.price IS DISTINCT FROM OLD.price
      OR NEW.platform_fee IS DISTINCT FROM OLD.platform_fee
      OR NEW.service_value IS DISTINCT FROM OLD.service_value
      OR NEW.reward_discount IS DISTINCT FROM OLD.reward_discount
      OR NEW.reward_option_id IS DISTINCT FROM OLD.reward_option_id
      OR NEW.reward_request_id IS DISTINCT FROM OLD.reward_request_id
      OR NEW.package_id IS DISTINCT FROM OLD.package_id
      OR NEW.duration_minutes IS DISTINCT FROM OLD.duration_minutes
    THEN
      RAISE EXCEPTION 'Booking price and reward details are immutable';
    END IF;
    IF actor IS NOT NULL AND NOT owner AND (
      NEW.reward_blocked IS DISTINCT FROM OLD.reward_blocked
      OR NEW.reward_refunded_amount IS DISTINCT FROM OLD.reward_refunded_amount
      OR (NEW.payment_status = 'refunded' AND OLD.payment_status <> 'refunded')
    ) THEN
      RAISE EXCEPTION 'Only the owner can review reward eligibility or refunds';
    END IF;
    IF NEW.reward_refunded_amount < 0 OR NEW.reward_refunded_amount > NEW.price THEN
      RAISE EXCEPTION 'Invalid refund amount';
    END IF;
    IF actor IS NOT NULL AND NOT owner AND NEW.status IS DISTINCT FROM OLD.status THEN
      IF actor = OLD.customer_id THEN
        IF NEW.status <> 'cancelled' OR OLD.status NOT IN ('pending', 'accepted', 'confirmed') THEN
          RAISE EXCEPTION 'Customers can only cancel an upcoming booking';
        END IF;
      ELSIF actor = p.user_id THEN
        IF NOT (
          (OLD.status = 'pending' AND NEW.status IN ('accepted', 'rejected'))
          OR (OLD.status IN ('accepted', 'confirmed') AND NEW.status = 'on_the_way')
          OR (OLD.status = 'on_the_way' AND NEW.status = 'arriving')
          OR (OLD.status = 'arriving' AND NEW.status = 'reached')
          OR (OLD.status = 'reached' AND NEW.status = 'started')
          OR (OLD.status IN ('started', 'in_progress') AND NEW.status = 'completed')
        ) THEN
          RAISE EXCEPTION 'Invalid booking status transition';
        END IF;
      ELSE
        RAISE EXCEPTION 'Unauthorized booking change';
      END IF;
    END IF;
    IF NEW.status IN ('started', 'in_progress', 'completed')
      AND NEW.status IS DISTINCT FROM OLD.status
      AND NOT EXISTS (
        SELECT 1 FROM public.booking_otps
        WHERE booking_id = NEW.id AND verified_at IS NOT NULL
      )
    THEN
      RAISE EXCEPTION 'Verify the customer service code before starting or completing';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;