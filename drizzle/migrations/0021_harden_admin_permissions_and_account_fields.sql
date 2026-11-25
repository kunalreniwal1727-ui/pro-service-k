CREATE OR REPLACE FUNCTION public.is_platform_owner(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$ SELECT COALESCE(_user_id IS NOT NULL AND auth.uid() IS NOT NULL AND _user_id = auth.uid() AND public.has_role(_user_id, 'super_admin'::public.app_role), false); $$;

DO $$ DECLARE f record; definition text; BEGIN
 FOR f IN SELECT p.oid, p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('approve_verification_request','reject_verification_request') LOOP
  definition := replace(pg_get_functiondef(f.oid), 'IF NOT public.is_platform_owner(auth.uid()) THEN', 'IF public.is_platform_owner(auth.uid()) IS NOT TRUE THEN');
  EXECUTE definition;
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f.signature);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.signature);
 END LOOP;
END $$;

DO $$ DECLARE t record; f record; BEGIN
 FOR t IN SELECT c.oid::regclass AS name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' LOOP
  EXECUTE format('REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE %s FROM anon, authenticated', t.name);
  EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON TABLE %s FROM anon', t.name);
 END LOOP;
 FOR f IN SELECT p.oid::regprocedure AS name FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prorettype='trigger'::regtype LOOP
  EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.name);
 END LOOP;
END $$;
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM authenticated;
REVOKE ALL ON public.owner_setup_state FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.booking_events, public.booking_protection_audit, public.business_growth_audit, public.chat_report_audit, public.quick_service_audit, public.reward_audit, public.dispute_timeline FROM authenticated;

CREATE TABLE public.admin_security_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id uuid,
 action text NOT NULL,
 target_table text NOT NULL,
 target_id uuid,
 outcome text NOT NULL DEFAULT 'success',
 details jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT admin_security_audit_outcome CHECK (outcome IN ('success','denied','failure'))
);
GRANT SELECT ON public.admin_security_audit TO authenticated;
GRANT SELECT, INSERT ON public.admin_security_audit TO service_role;
ALTER TABLE public.admin_security_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY owner_reads_security_audit ON public.admin_security_audit FOR SELECT TO authenticated USING (public.is_platform_owner(auth.uid()));
CREATE INDEX admin_security_audit_actor_time ON public.admin_security_audit(actor_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.guard_account_admin_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
 IF current_user NOT IN ('anon','authenticated') OR public.is_platform_owner(auth.uid()) THEN RETURN NEW; END IF;
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME='profiles' THEN
  IF TG_OP='INSERT' THEN
   IF NEW.id <> auth.uid() OR NEW.suspended OR NEW.is_demo THEN RAISE EXCEPTION 'Protected account fields' USING ERRCODE='42501'; END IF;
  ELSIF NEW.id IS DISTINCT FROM OLD.id OR NEW.suspended IS DISTINCT FROM OLD.suspended OR NEW.is_demo IS DISTINCT FROM OLD.is_demo THEN
   RAISE EXCEPTION 'Protected account fields' USING ERRCODE='42501';
  END IF;
 ELSIF TG_TABLE_NAME='professionals' THEN
  IF TG_OP='INSERT' THEN
   IF NEW.user_id <> auth.uid() OR NEW.verification_status <> 'pending' OR NEW.rating <> 0 OR NEW.reviews_count <> 0 OR NEW.verified_at IS NOT NULL OR NEW.admin_notes IS NOT NULL OR NEW.rejected_reason IS NOT NULL THEN RAISE EXCEPTION 'Protected professional fields' USING ERRCODE='42501'; END IF;
  ELSE
   IF NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.rating IS DISTINCT FROM OLD.rating OR NEW.reviews_count IS DISTINCT FROM OLD.reviews_count OR NEW.verified_at IS DISTINCT FROM OLD.verified_at OR NEW.admin_notes IS DISTINCT FROM OLD.admin_notes THEN RAISE EXCEPTION 'Protected professional fields' USING ERRCODE='42501'; END IF;
   IF NEW.verification_status IS DISTINCT FROM OLD.verification_status AND NOT (OLD.verification_status IN ('rejected','resubmit') AND NEW.verification_status='pending') THEN RAISE EXCEPTION 'Only owner can decide verification' USING ERRCODE='42501'; END IF;
   IF NEW.rejected_reason IS DISTINCT FROM OLD.rejected_reason AND NOT (OLD.verification_status IN ('rejected','resubmit') AND NEW.verification_status='pending' AND NEW.rejected_reason IS NULL) THEN RAISE EXCEPTION 'Protected rejection reason' USING ERRCODE='42501'; END IF;
   IF (NEW.id_document_url IS DISTINCT FROM OLD.id_document_url OR NEW.id_document_type IS DISTINCT FROM OLD.id_document_type) AND OLD.verification_status='approved' THEN RAISE EXCEPTION 'Submit a verification update for an approved identity' USING ERRCODE='42501'; END IF;
  END IF;
 ELSIF TG_TABLE_NAME='verification_requests' THEN
  IF TG_OP='INSERT' AND (NEW.user_id <> auth.uid() OR NEW.status <> 'pending' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR NEW.admin_notes IS NOT NULL OR NEW.rejected_reason IS NOT NULL) THEN RAISE EXCEPTION 'Protected verification decision' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_account_admin_fields() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER account_admin_fields_guard BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_account_admin_fields();
CREATE TRIGGER professional_admin_fields_guard BEFORE INSERT OR UPDATE ON public.professionals FOR EACH ROW EXECUTE FUNCTION public.guard_account_admin_fields();
CREATE TRIGGER verification_admin_fields_guard BEFORE INSERT OR UPDATE ON public.verification_requests FOR EACH ROW EXECUTE FUNCTION public.guard_account_admin_fields();

CREATE OR REPLACE FUNCTION public.audit_admin_record_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE actor uuid:=auth.uid(); target uuid; BEGIN
 IF actor IS NULL OR (public.has_role(actor,'admin') IS NOT TRUE AND public.is_platform_owner(actor) IS NOT TRUE) THEN
  IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text, 731));
 IF (SELECT count(*) FROM public.admin_security_audit WHERE actor_id=actor AND created_at>now()-interval '1 minute') >= 60 THEN RAISE EXCEPTION 'Too many administrative changes; wait one minute' USING ERRCODE='P0001'; END IF;
 IF TG_OP='DELETE' THEN target:=NULLIF(to_jsonb(OLD)->>'id','')::uuid; ELSE
  IF TG_OP='UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
  IF jsonb_typeof(to_jsonb(NEW)->'id')='string' THEN target:=NULLIF(to_jsonb(NEW)->>'id','')::uuid; END IF;
 END IF;
 INSERT INTO public.admin_security_audit(actor_id,action,target_table,target_id,details)
 VALUES(actor,lower(TG_OP),TG_TABLE_NAME,target,jsonb_build_object('operation',TG_OP));
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.audit_admin_record_change() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['profiles','professionals','verification_requests','bookings','reward_config','reward_accounts','reward_campaigns','professional_growth_settings','professional_growth_campaigns','booking_protection_settings','quick_service_settings','chat_reports','disputes','user_roles'] LOOP
  EXECUTE format('CREATE TRIGGER security_audit_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.audit_admin_record_change()',t);
 END LOOP;
END $$;