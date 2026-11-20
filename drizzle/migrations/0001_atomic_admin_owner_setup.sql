CREATE OR REPLACE FUNCTION public.complete_admin_owner_setup(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing_owner_count integer;
  existing_owner_user_id uuid;
BEGIN
  LOCK TABLE public.owner_setup_state IN EXCLUSIVE MODE;

  IF EXISTS (SELECT 1 FROM public.owner_setup_state WHERE id = true) THEN
    RAISE EXCEPTION 'Admin owner setup is already complete';
  END IF;

  SELECT count(*)
  INTO existing_owner_count
  FROM public.user_roles
  WHERE role = 'super_admin';

  IF existing_owner_count > 1 THEN
    RAISE EXCEPTION 'Multiple super-admin roles require manual review';
  ELSIF existing_owner_count = 1 THEN
    SELECT user_id
    INTO existing_owner_user_id
    FROM public.user_roles
    WHERE role = 'super_admin'
    LIMIT 1;

    IF existing_owner_user_id <> _user_id THEN
      UPDATE public.user_roles
      SET user_id = _user_id
      WHERE user_id = existing_owner_user_id
        AND role = 'super_admin';
    END IF;
  ELSE
    INSERT INTO public.user_roles (user_id, role)
    VALUES (_user_id, 'super_admin');
  END IF;

  INSERT INTO public.owner_setup_state (id, owner_user_id)
  VALUES (true, _user_id);
END;
$$;

REVOKE ALL ON FUNCTION public.complete_admin_owner_setup(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_admin_owner_setup(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_admin_owner_setup(uuid) TO service_role;