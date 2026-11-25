ALTER TABLE public.profiles
  ADD COLUMN is_demo boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.guard_demo_account_flag()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_demo IS DISTINCT FROM OLD.is_demo THEN
    IF auth.uid() IS NULL
      OR (public.has_role(auth.uid(), 'admin'::public.app_role) IS NOT TRUE
          AND public.has_role(auth.uid(), 'super_admin'::public.app_role) IS NOT TRUE) THEN
      RAISE EXCEPTION 'Only Admins can mark demo accounts';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.user_roles
      WHERE user_id = NEW.id
        AND role IN ('admin'::public.app_role, 'super_admin'::public.app_role)
    ) THEN
      RAISE EXCEPTION 'Admin accounts cannot be marked as demo';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_demo_account_flag() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guard_demo_account_flag() TO authenticated, service_role;

DROP TRIGGER IF EXISTS profiles_guard_demo_account_flag ON public.profiles;
CREATE TRIGGER profiles_guard_demo_account_flag
BEFORE UPDATE OF is_demo ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.guard_demo_account_flag();

CREATE OR REPLACE FUNCTION public.admin_set_demo_account(_user_id uuid, _is_demo boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL
    OR (public.has_role(auth.uid(), 'admin'::public.app_role) IS NOT TRUE
        AND public.has_role(auth.uid(), 'super_admin'::public.app_role) IS NOT TRUE) THEN
    RAISE EXCEPTION 'Only Admins can manage demo accounts';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin'::public.app_role, 'super_admin'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'Admin accounts cannot be marked as demo';
  END IF;

  UPDATE public.profiles
  SET is_demo = _is_demo
  WHERE id = _user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account not found';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_demo_account(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_demo_account(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_demo_account(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL
    OR (public.has_role(auth.uid(), 'admin'::public.app_role) IS NOT TRUE
        AND public.has_role(auth.uid(), 'super_admin'::public.app_role) IS NOT TRUE) THEN
    RAISE EXCEPTION 'Only Admins can remove demo accounts';
  END IF;

  IF _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot remove your own account';
  END IF;

  PERFORM 1
  FROM public.profiles
  WHERE id = _user_id AND is_demo IS TRUE
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only accounts marked as demo can be removed';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin'::public.app_role, 'super_admin'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'Admin accounts cannot be removed';
  END IF;

  DELETE FROM auth.users WHERE id = _user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account could not be removed';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_demo_account(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_demo_account(uuid) TO authenticated;