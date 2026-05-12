CREATE OR REPLACE FUNCTION public.is_platform_owner(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = _user_id
      AND lower(p.email) = lower('Kunal17@gmail.com')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_platform_owner(uuid) TO authenticated;