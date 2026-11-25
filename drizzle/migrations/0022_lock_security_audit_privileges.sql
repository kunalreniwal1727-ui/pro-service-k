REVOKE ALL ON public.admin_security_audit FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.admin_security_audit TO authenticated;
GRANT SELECT, INSERT ON public.admin_security_audit TO service_role;
CREATE OR REPLACE FUNCTION public.audit_admin_record_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE actor uuid:=auth.uid(); target uuid; row_data jsonb; BEGIN
 IF actor IS NULL OR (public.has_role(actor,'admin') IS NOT TRUE AND public.is_platform_owner(actor) IS NOT TRUE) THEN
  IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
 END IF;
 IF TG_OP='DELETE' THEN row_data:=to_jsonb(OLD); ELSE
  IF TG_OP='UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
  row_data:=to_jsonb(NEW);
 END IF;
 IF (row_data->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN target:=(row_data->>'id')::uuid; END IF;
 INSERT INTO public.admin_security_audit(actor_id,action,target_table,target_id,details)
 VALUES(actor,lower(TG_OP),TG_TABLE_NAME,target,jsonb_build_object('operation',TG_OP));
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.audit_admin_record_change() FROM PUBLIC,anon,authenticated;