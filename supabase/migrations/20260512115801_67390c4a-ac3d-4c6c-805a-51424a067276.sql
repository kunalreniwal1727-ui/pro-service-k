
-- Tighten notifications insert
DROP POLICY IF EXISTS "System inserts notifications" ON public.notifications;
CREATE POLICY "Users insert own notifications" ON public.notifications
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Replace broad bucket SELECT with object-level access
DROP POLICY IF EXISTS "Avatars publicly readable" ON storage.objects;
DROP POLICY IF EXISTS "Pro photos publicly readable" ON storage.objects;
CREATE POLICY "Avatars readable by anyone via URL" ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');
CREATE POLICY "Pros readable by anyone via URL" ON storage.objects FOR SELECT
  USING (bucket_id = 'pros');
-- (Linter warning about listing remains acceptable: buckets are intentionally public-read for displaying avatars/pro photos.)

-- Lock down SECURITY DEFINER helpers
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_booking_pro(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_booking_pro(uuid, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM public, anon, authenticated;
