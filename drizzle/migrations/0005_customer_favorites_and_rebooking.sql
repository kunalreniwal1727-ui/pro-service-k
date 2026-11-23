CREATE TABLE public.favorites (
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES public.professionals(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, professional_id)
);
GRANT SELECT, INSERT, DELETE ON public.favorites TO authenticated;
GRANT ALL ON public.favorites TO service_role;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customers read their own favorites" ON public.favorites FOR SELECT TO authenticated USING (customer_id = auth.uid());
CREATE POLICY "Customers add their own favorites" ON public.favorites FOR INSERT TO authenticated WITH CHECK (customer_id = auth.uid());
CREATE POLICY "Customers remove their own favorites" ON public.favorites FOR DELETE TO authenticated USING (customer_id = auth.uid());
CREATE INDEX favorites_professional_id_idx ON public.favorites (professional_id);

CREATE OR REPLACE FUNCTION public.get_my_favorite_professionals()
RETURNS TABLE (
  professional_id uuid,
  name text,
  category text,
  city text,
  experience integer,
  rate numeric,
  bio text,
  skills text[],
  rating numeric,
  reviews_count integer,
  available boolean,
  photo_url text,
  verification_status text,
  account_suspended boolean,
  favorited_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.id, p.name, p.category, p.city, p.experience, p.rate, p.bio, p.skills,
         p.rating, p.reviews_count, p.available, p.photo_url,
         p.verification_status::text, COALESCE(pr.suspended, false), f.created_at
  FROM public.favorites AS f
  JOIN public.professionals AS p ON p.id = f.professional_id
  LEFT JOIN public.profiles AS pr ON pr.id = p.user_id
  WHERE f.customer_id = auth.uid()
  ORDER BY f.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.get_my_favorite_professionals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_favorite_professionals() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_repeat_professionals()
RETURNS TABLE (
  last_booking_id uuid,
  professional_id uuid,
  name text,
  category text,
  city text,
  experience integer,
  rate numeric,
  bio text,
  skills text[],
  rating numeric,
  reviews_count integer,
  available boolean,
  photo_url text,
  verification_status text,
  account_suspended boolean,
  last_booking_date date,
  last_booking_time text,
  last_booking_address text,
  last_booking_notes text,
  last_package_id uuid,
  last_duration_minutes integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT latest.id, latest.professional_id, latest.name, latest.category, latest.city,
         latest.experience, latest.rate, latest.bio, latest.skills, latest.rating,
         latest.reviews_count, latest.available, latest.photo_url,
         latest.verification_status, latest.account_suspended, latest.date,
         latest.time, latest.address, latest.notes, latest.package_id, latest.duration_minutes
  FROM (
    SELECT DISTINCT ON (b.professional_id)
           b.id, b.professional_id, p.name, p.category, p.city, p.experience, p.rate,
           p.bio, p.skills, p.rating, p.reviews_count, p.available, p.photo_url,
           p.verification_status::text AS verification_status,
           COALESCE(pr.suspended, false) AS account_suspended,
           b.date, b.time, b.address, b.notes, b.package_id, b.duration_minutes, b.created_at
    FROM public.bookings AS b
    JOIN public.professionals AS p ON p.id = b.professional_id
    LEFT JOIN public.profiles AS pr ON pr.id = p.user_id
    WHERE b.customer_id = auth.uid() AND b.status = 'completed'
    ORDER BY b.professional_id, b.date DESC, b.time DESC, b.created_at DESC
  ) AS latest
  ORDER BY latest.date DESC, latest.time DESC, latest.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.get_my_repeat_professionals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_repeat_professionals() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_professional_retention_stats(_professional_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_favorites bigint;
  v_repeat_customers bigint;
  v_repeat_bookings bigint;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.professionals
    WHERE id = _professional_id AND user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not authorized to view professional retention statistics' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_favorites
  FROM public.favorites WHERE professional_id = _professional_id;

  SELECT count(*) INTO v_repeat_customers
  FROM (
    SELECT customer_id FROM public.bookings
    WHERE professional_id = _professional_id AND status = 'completed'
    GROUP BY customer_id HAVING count(*) > 1
  ) AS repeat_customers;

  SELECT count(*) INTO v_repeat_bookings
  FROM (
    SELECT row_number() OVER (PARTITION BY customer_id ORDER BY date, time, created_at) AS visit_number
    FROM public.bookings
    WHERE professional_id = _professional_id AND status = 'completed'
  ) AS completed_visits
  WHERE visit_number > 1;

  RETURN jsonb_build_object(
    'favorite_count', v_favorites,
    'repeat_customer_count', v_repeat_customers,
    'completed_repeat_bookings', v_repeat_bookings
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_professional_retention_stats(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_professional_retention_stats(uuid) TO authenticated;