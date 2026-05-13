-- Add address and bio fields to profiles for customer profile editing
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS bio text;

-- Ensure trigger exists to notify admins when a professional profile is (re)submitted for verification
DROP TRIGGER IF EXISTS trg_notify_admins_on_pro_change ON public.professionals;
CREATE TRIGGER trg_notify_admins_on_pro_change
AFTER INSERT OR UPDATE OF verification_status ON public.professionals
FOR EACH ROW
WHEN (NEW.verification_status = 'pending')
EXECUTE FUNCTION public.notify_admins_new_pro();

-- Admin "clean platform data" function. Wipes user-generated content but
-- preserves super_admin accounts, their profile/wallet/role rows, and platform settings.
CREATE OR REPLACE FUNCTION public.admin_clean_platform_data(
  _delete_users boolean DEFAULT true,
  _delete_professionals boolean DEFAULT true,
  _delete_bookings boolean DEFAULT true,
  _delete_reviews boolean DEFAULT true,
  _delete_disputes boolean DEFAULT true,
  _delete_messages boolean DEFAULT true
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  protected_users uuid[];
  result jsonb := '{}'::jsonb;
BEGIN
  IF NOT public.is_platform_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Only platform owners can clean platform data';
  END IF;

  SELECT array_agg(user_id) INTO protected_users
  FROM public.user_roles WHERE role = 'super_admin';
  IF protected_users IS NULL THEN protected_users := ARRAY[]::uuid[]; END IF;

  IF _delete_messages THEN
    DELETE FROM public.messages;
    result := result || jsonb_build_object('messages', 'cleared');
  END IF;
  IF _delete_disputes THEN
    DELETE FROM public.dispute_timeline;
    DELETE FROM public.disputes;
    result := result || jsonb_build_object('disputes', 'cleared');
  END IF;
  IF _delete_reviews THEN
    DELETE FROM public.reviews;
    result := result || jsonb_build_object('reviews', 'cleared');
  END IF;
  IF _delete_bookings THEN
    DELETE FROM public.booking_otps;
    DELETE FROM public.bookings;
    result := result || jsonb_build_object('bookings', 'cleared');
  END IF;
  IF _delete_professionals THEN
    DELETE FROM public.service_packages;
    DELETE FROM public.professionals WHERE user_id <> ALL(protected_users);
    result := result || jsonb_build_object('professionals', 'cleared');
  END IF;
  IF _delete_users THEN
    DELETE FROM public.transactions WHERE user_id <> ALL(protected_users);
    DELETE FROM public.notifications WHERE user_id <> ALL(protected_users);
    -- Delete from auth.users which cascades to profiles/wallets via on-delete-cascade where set,
    -- but we explicitly avoid touching protected admins.
    DELETE FROM auth.users WHERE id <> ALL(protected_users);
    DELETE FROM public.profiles WHERE id <> ALL(protected_users);
    DELETE FROM public.wallets WHERE user_id <> ALL(protected_users);
    result := result || jsonb_build_object('users', 'cleared');
  END IF;

  RETURN result || jsonb_build_object('ok', true, 'protected_admins', array_length(protected_users, 1));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_clean_platform_data(boolean, boolean, boolean, boolean, boolean, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_clean_platform_data(boolean, boolean, boolean, boolean, boolean, boolean) TO authenticated;