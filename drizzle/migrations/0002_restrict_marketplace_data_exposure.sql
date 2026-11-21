CREATE OR REPLACE FUNCTION public.is_platform_owner(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user_id = auth.uid() AND public.has_role(_user_id, 'super_admin'::public.app_role);
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)), NEW.email)
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email,
    name = COALESCE(NULLIF(public.profiles.name, ''), EXCLUDED.name), updated_at = now();
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'customer'::public.app_role) ON CONFLICT DO NOTHING;
  INSERT INTO public.wallets (user_id, balance) VALUES (NEW.id, 0) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

DROP POLICY IF EXISTS "Profiles viewable by everyone" ON public.profiles;
CREATE POLICY "Account holders read own profile" ON public.profiles FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));
REVOKE SELECT ON public.profiles FROM anon;
GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

DROP POLICY IF EXISTS "Reviews viewable by everyone" ON public.reviews;
CREATE POLICY "Visible professional reviews" ON public.reviews FOR SELECT TO anon, authenticated
USING (EXISTS (SELECT 1 FROM public.professionals p WHERE p.id = professional_id AND p.verification_status = 'approved')
  OR customer_id = (SELECT auth.uid())
  OR EXISTS (SELECT 1 FROM public.professionals p WHERE p.id = professional_id AND p.user_id = (SELECT auth.uid()))
  OR public.is_platform_owner((SELECT auth.uid())));
GRANT SELECT ON public.reviews TO anon, authenticated;
GRANT ALL ON public.reviews TO service_role;

DROP POLICY IF EXISTS "Packages viewable by everyone" ON public.service_packages;
CREATE POLICY "Active approved professional packages" ON public.service_packages FOR SELECT TO anon, authenticated
USING ((is_active AND EXISTS (SELECT 1 FROM public.professionals p WHERE p.id = professional_id AND p.verification_status = 'approved'))
  OR public.is_platform_owner((SELECT auth.uid())));
GRANT SELECT ON public.service_packages TO anon, authenticated;
GRANT ALL ON public.service_packages TO service_role;

CREATE FUNCTION public.get_review_authors(_professional_id uuid)
RETURNS TABLE (id uuid, name text, avatar_url text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT pr.id, pr.name, pr.avatar_url FROM public.profiles pr
  JOIN public.reviews r ON r.customer_id = pr.id
  JOIN public.professionals p ON p.id = r.professional_id
  WHERE p.id = _professional_id AND (p.verification_status = 'approved' OR p.user_id = auth.uid()
    OR r.customer_id = auth.uid() OR public.is_platform_owner(auth.uid()));
$$;
REVOKE ALL ON FUNCTION public.get_review_authors(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_review_authors(uuid) TO anon, authenticated, service_role;

CREATE FUNCTION public.get_booking_customer_contacts(_professional_id uuid)
RETURNS TABLE (id uuid, name text, avatar_url text, phone text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT pr.id, pr.name, pr.avatar_url, pr.phone FROM public.profiles pr
  JOIN public.bookings b ON b.customer_id = pr.id
  JOIN public.professionals p ON p.id = b.professional_id
  WHERE p.id = _professional_id AND auth.uid() IS NOT NULL
    AND (p.user_id = auth.uid() OR public.is_platform_owner(auth.uid()));
$$;
REVOKE ALL ON FUNCTION public.get_booking_customer_contacts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_booking_customer_contacts(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Review photos public read" ON storage.objects;
DROP POLICY IF EXISTS "Pros readable by anyone via URL" ON storage.objects;
DROP POLICY IF EXISTS "Avatars readable by anyone via URL" ON storage.objects;
CREATE POLICY "Photo owners and platform owner list files" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id IN ('avatars', 'pros', 'review-photos') AND
  ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR public.is_platform_owner((SELECT auth.uid()))));