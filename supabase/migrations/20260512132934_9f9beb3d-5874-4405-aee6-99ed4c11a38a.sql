CREATE OR REPLACE FUNCTION public.is_platform_owner(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT _user_id = auth.uid()
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = lower('Kunal17@gmail.com');
$$;

GRANT EXECUTE ON FUNCTION public.is_platform_owner(uuid) TO authenticated;