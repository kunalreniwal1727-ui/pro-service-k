ALTER TABLE public.reward_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.reward_config FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.reward_config TO authenticated;
GRANT ALL ON TABLE public.reward_config TO service_role;
DROP POLICY IF EXISTS reward_config_read ON public.reward_config;
CREATE POLICY reward_config_owner_read ON public.reward_config
FOR SELECT TO authenticated USING (public.is_platform_owner(auth.uid()));

CREATE OR REPLACE FUNCTION public.loyalty_settings() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $function$
 SELECT COALESCE((SELECT jsonb_build_object(
   'enabled', c.enabled,
   'points_per_unit', c.points_per_unit,
   'unit_value', c.unit_value,
   'restore_on_cancel', c.restore_on_cancel,
   'expiry_days', c.expiry_days,
   'options', c.options
 ) FROM public.reward_config c WHERE c.id = true),
 '{"enabled":true,"points_per_unit":10,"unit_value":100,"restore_on_cancel":true,"expiry_days":0,"options":[{"id":"reward100","points":100,"discount":10},{"id":"reward250","points":250,"discount":30},{"id":"reward500","points":500,"discount":60}]}'::jsonb)
$function$;
REVOKE ALL ON FUNCTION public.loyalty_settings() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.loyalty_settings() TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.loyalty_settings() IS 'Public allowlist of customer-facing reward rules only; never return administrative metadata or full reward_config rows.';
COMMENT ON TABLE public.reward_config IS 'Full rows are owner-readable only. Writes use the role-checked, validated and audited admin_rewards function; customers read allowlisted loyalty_settings.';