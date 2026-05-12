DROP POLICY IF EXISTS "Approved pros viewable by everyone" ON public.professionals;
DROP POLICY IF EXISTS "Admins read all documents" ON storage.objects;

CREATE POLICY "Approved pros viewable by everyone"
  ON public.professionals FOR SELECT
  USING (
    verification_status = 'approved'::public.verification_status
    OR auth.uid() = user_id
    OR public.is_platform_owner(auth.uid())
  );

CREATE POLICY "Platform owners read all documents"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'documents' AND public.is_platform_owner(auth.uid()));

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_booking_pro(uuid, uuid) FROM public, anon, authenticated;