-- Extend reviews
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS photos text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';

-- One review per booking
DO $$ BEGIN
  ALTER TABLE public.reviews ADD CONSTRAINT reviews_booking_unique UNIQUE (booking_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Validation: only completed bookings, reviewer must be customer
CREATE OR REPLACE FUNCTION public.validate_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b_status booking_status;
  b_customer uuid;
  b_pro uuid;
BEGIN
  SELECT status, customer_id, professional_id INTO b_status, b_customer, b_pro
  FROM public.bookings WHERE id = NEW.booking_id;

  IF b_customer IS NULL THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;
  IF b_customer <> NEW.customer_id THEN
    RAISE EXCEPTION 'You can only review your own bookings';
  END IF;
  IF b_pro <> NEW.professional_id THEN
    RAISE EXCEPTION 'Professional mismatch';
  END IF;
  IF b_status <> 'completed' THEN
    RAISE EXCEPTION 'You can only review completed services';
  END IF;
  IF NEW.rating < 1 OR NEW.rating > 5 THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_review_trigger ON public.reviews;
CREATE TRIGGER validate_review_trigger
  BEFORE INSERT ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.validate_review();

-- Recompute aggregates
CREATE OR REPLACE FUNCTION public.recompute_pro_rating()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  pid uuid := COALESCE(NEW.professional_id, OLD.professional_id);
BEGIN
  UPDATE public.professionals p
    SET rating = COALESCE((SELECT round(avg(rating)::numeric, 2) FROM public.reviews WHERE professional_id = pid), 0),
        reviews_count = (SELECT count(*) FROM public.reviews WHERE professional_id = pid)
    WHERE p.id = pid;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS recompute_pro_rating_trigger ON public.reviews;
CREATE TRIGGER recompute_pro_rating_trigger
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.recompute_pro_rating();

-- Storage bucket for review photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('review-photos', 'review-photos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Review photos public read" ON storage.objects;
CREATE POLICY "Review photos public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'review-photos');

DROP POLICY IF EXISTS "Customers upload own review photos" ON storage.objects;
CREATE POLICY "Customers upload own review photos" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'review-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Customers delete own review photos" ON storage.objects;
CREATE POLICY "Customers delete own review photos" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'review-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- ============= PHASE 2: Service Packages =============

CREATE TABLE IF NOT EXISTS public.service_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.professionals(id) ON DELETE CASCADE,
  tier text NOT NULL CHECK (tier IN ('basic','standard','premium')),
  name text NOT NULL,
  price numeric NOT NULL CHECK (price >= 0),
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
  description text DEFAULT '',
  includes text[] NOT NULL DEFAULT '{}',
  addons text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (professional_id, tier)
);

ALTER TABLE public.service_packages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Packages viewable by everyone" ON public.service_packages
  FOR SELECT USING (true);

CREATE POLICY "Pros manage own packages" ON public.service_packages
  FOR ALL USING (EXISTS (SELECT 1 FROM public.professionals p WHERE p.id = professional_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.professionals p WHERE p.id = professional_id AND p.user_id = auth.uid()));

CREATE TRIGGER service_packages_updated_at
  BEFORE UPDATE ON public.service_packages
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS package_id uuid REFERENCES public.service_packages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS duration_minutes integer;

-- ============= PHASE 3: Disputes =============

DO $$ BEGIN
  CREATE TYPE public.dispute_status AS ENUM ('open','under_review','resolved','rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.dispute_category AS ENUM ('no_show','poor_quality','fake_behavior','wrong_pricing','abuse','payment_issue','spam_fraud','other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.dispute_priority AS ENUM ('low','medium','high','urgent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  reporter_id uuid NOT NULL,
  reported_user_id uuid,
  category public.dispute_category NOT NULL,
  description text NOT NULL,
  evidence_urls text[] NOT NULL DEFAULT '{}',
  status public.dispute_status NOT NULL DEFAULT 'open',
  priority public.dispute_priority NOT NULL DEFAULT 'medium',
  admin_notes text,
  resolution text,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Reporter views own disputes" ON public.disputes
  FOR SELECT USING (auth.uid() = reporter_id OR auth.uid() = reported_user_id OR public.is_platform_owner(auth.uid()));

CREATE POLICY "Users create disputes" ON public.disputes
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);

CREATE POLICY "Platform owner updates disputes" ON public.disputes
  FOR UPDATE USING (public.is_platform_owner(auth.uid()))
  WITH CHECK (public.is_platform_owner(auth.uid()));

CREATE TRIGGER disputes_updated_at
  BEFORE UPDATE ON public.disputes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.dispute_timeline (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id uuid NOT NULL REFERENCES public.disputes(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL,
  action text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.dispute_timeline ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Timeline viewable by dispute parties" ON public.dispute_timeline
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM public.disputes d
    WHERE d.id = dispute_id
      AND (d.reporter_id = auth.uid() OR d.reported_user_id = auth.uid() OR public.is_platform_owner(auth.uid()))
  ));

CREATE POLICY "Timeline insert by parties" ON public.dispute_timeline
  FOR INSERT WITH CHECK (
    actor_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.disputes d
      WHERE d.id = dispute_id
        AND (d.reporter_id = auth.uid() OR d.reported_user_id = auth.uid() OR public.is_platform_owner(auth.uid()))
    )
  );

-- Storage bucket for dispute evidence (private)
INSERT INTO storage.buckets (id, name, public)
VALUES ('dispute-evidence', 'dispute-evidence', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Owner reads own evidence" ON storage.objects;
CREATE POLICY "Owner reads own evidence" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'dispute-evidence'
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_platform_owner(auth.uid()))
  );

DROP POLICY IF EXISTS "Owner uploads evidence" ON storage.objects;
CREATE POLICY "Owner uploads evidence" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'dispute-evidence'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
