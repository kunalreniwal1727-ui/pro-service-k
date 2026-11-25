CREATE TABLE public.admin_action_limits (
 actor_id uuid NOT NULL,
 action text NOT NULL,
 window_start timestamptz NOT NULL,
 attempts integer NOT NULL DEFAULT 1,
 PRIMARY KEY(actor_id,action,window_start)
);
REVOKE ALL ON public.admin_action_limits FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.admin_action_limits TO service_role;
ALTER TABLE public.admin_action_limits ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.enforce_admin_action_limit(_action text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE actor uuid:=auth.uid(); attempt_count integer; BEGIN
 IF actor IS NULL OR (public.has_role(actor,'admin') IS NOT TRUE AND public.is_platform_owner(actor) IS NOT TRUE) THEN RAISE EXCEPTION 'Admin authorization required' USING ERRCODE='42501'; END IF;
 INSERT INTO public.admin_action_limits(actor_id,action,window_start) VALUES(actor,_action,date_trunc('minute',now()))
 ON CONFLICT(actor_id,action,window_start) DO UPDATE SET attempts=admin_action_limits.attempts+1 RETURNING attempts INTO attempt_count;
 IF attempt_count>30 THEN RAISE EXCEPTION 'Too many Admin requests. Try again in one minute.' USING ERRCODE='P0001'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.enforce_admin_action_limit(text) FROM PUBLIC,anon,authenticated;
DO $$ DECLARE f record; definition text; BEGIN
 FOR f IN SELECT p.oid,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('admin_clean_platform_data','admin_delete_demo_account','admin_set_demo_account','approve_verification_request','reject_verification_request','admin_manage_chat_report','admin_manage_support_case','admin_rewards','manage_business_growth','manage_quick_service_settings','save_booking_protection_settings') LOOP
  definition:=pg_get_functiondef(f.oid);
  IF f.proname='admin_rewards' THEN
   definition:=regexp_replace(definition,'\mBEGIN\M', E'BEGIN\n IF _action <> ''overview'' THEN PERFORM public.enforce_admin_action_limit(''admin_rewards''); END IF;', 'i');
  ELSE
   definition:=regexp_replace(definition,'\mBEGIN\M',format(E'BEGIN\n PERFORM public.enforce_admin_action_limit(%L);',f.proname),'i');
  END IF;
  EXECUTE definition;
 END LOOP;
END $$;