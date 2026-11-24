-- 1) Signed-in users must be able to run the role check the Admin portal uses.
--    Without this, the owner's "Clean Platform Data" action failed with
--    "Forbidden: only the platform owner can clean data" (403 permission denied for has_role).
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

-- 2) The platform-data cleaner is destructive: only the trusted server (service_role) may call it.
--    It was callable by anon, and its owner check was skipped for session-less calls.
REVOKE EXECUTE ON FUNCTION public.admin_clean_platform_data(boolean, boolean, boolean, boolean, boolean, boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_clean_platform_data(boolean, boolean, boolean, boolean, boolean, boolean) TO service_role;

-- 3) Verification decisions must never be callable anonymously (same session-less bypass).
REVOKE EXECUTE ON FUNCTION public.approve_verification_request(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.reject_verification_request(uuid, text) FROM anon;