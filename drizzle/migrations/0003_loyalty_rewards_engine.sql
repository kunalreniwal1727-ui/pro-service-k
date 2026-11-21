CREATE TABLE public.reward_config (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 enabled boolean NOT NULL DEFAULT true,
 points_per_unit integer NOT NULL DEFAULT 10 CHECK(points_per_unit BETWEEN 1 AND 10000),
 unit_value numeric NOT NULL DEFAULT 100 CHECK(unit_value > 0),
 restore_on_cancel boolean NOT NULL DEFAULT true,
 expiry_days integer NOT NULL DEFAULT 0 CHECK(expiry_days BETWEEN 0 AND 3650),
 options jsonb NOT NULL DEFAULT '[{"id":"reward100","points":100,"discount":10},{"id":"reward250","points":250,"discount":30},{"id":"reward500","points":500,"discount":60}]',
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reward_config TO authenticated;
GRANT ALL ON public.reward_config TO service_role;
ALTER TABLE public.reward_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY reward_config_read ON public.reward_config FOR SELECT TO authenticated USING(true);
CREATE TABLE public.reward_accounts (
 user_id uuid PRIMARY KEY,
 balance integer NOT NULL DEFAULT 0 CHECK(balance >= 0),
 lifetime_earned integer NOT NULL DEFAULT 0 CHECK(lifetime_earned >= 0),
 redeemed integer NOT NULL DEFAULT 0 CHECK(redeemed >= 0),
 debt_points integer NOT NULL DEFAULT 0 CHECK(debt_points >= 0),
 suspended boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reward_accounts TO authenticated;
GRANT ALL ON public.reward_accounts TO service_role;
ALTER TABLE public.reward_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY reward_accounts_read ON public.reward_accounts FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.is_platform_owner(auth.uid()));
CREATE TABLE public.reward_campaigns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('first','repeat','milestone','bonus')),
 points integer NOT NULL CHECK(points BETWEEN 1 AND 100000),
 every_n integer NOT NULL DEFAULT 1 CHECK(every_n BETWEEN 1 AND 1000),
 max_per_customer integer NOT NULL DEFAULT 1 CHECK(max_per_customer BETWEEN 1 AND 100),
 starts_at timestamptz NOT NULL DEFAULT now(),
 ends_at timestamptz NOT NULL,
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reward_campaigns TO authenticated;
GRANT ALL ON public.reward_campaigns TO service_role;
ALTER TABLE public.reward_campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY reward_campaigns_read ON public.reward_campaigns FOR SELECT TO authenticated USING(public.is_platform_owner(auth.uid()) OR (active AND starts_at<=now() AND ends_at>now()));
CREATE TABLE public.reward_transactions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
 campaign_id uuid REFERENCES public.reward_campaigns(id),
 kind text NOT NULL CHECK(kind IN ('earn','campaign','redeem','restore','expire','adjust','reverse')),
 points integer NOT NULL,
 remaining_points integer NOT NULL DEFAULT 0 CHECK(remaining_points>=0),
 expires_at timestamptz,
 reason text NOT NULL,
 actor_id uuid,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reward_transactions TO authenticated;
GRANT ALL ON public.reward_transactions TO service_role;
ALTER TABLE public.reward_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY reward_transactions_read ON public.reward_transactions FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.is_platform_owner(auth.uid()));
CREATE UNIQUE INDEX reward_earn_once ON public.reward_transactions(booking_id) WHERE kind='earn' AND booking_id IS NOT NULL;
CREATE UNIQUE INDEX reward_campaign_once ON public.reward_transactions(booking_id,campaign_id) WHERE kind='campaign';
CREATE UNIQUE INDEX reward_restore_once ON public.reward_transactions(booking_id) WHERE kind='restore';
CREATE INDEX reward_transactions_customer ON public.reward_transactions(user_id,created_at DESC);
CREATE TABLE public.reward_redemptions (
 booking_id uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 option_id text NOT NULL,
 points integer NOT NULL CHECK(points>0),
 discount numeric NOT NULL CHECK(discount>0),
 restore_on_cancel boolean NOT NULL,
 status text NOT NULL DEFAULT 'applied' CHECK(status IN ('applied','restored','forfeited')),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reward_redemptions TO authenticated;
GRANT ALL ON public.reward_redemptions TO service_role;
ALTER TABLE public.reward_redemptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY reward_redemptions_read ON public.reward_redemptions FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.is_platform_owner(auth.uid()));
CREATE TABLE public.reward_allocations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
 transaction_id uuid NOT NULL REFERENCES public.reward_transactions(id),
 points integer NOT NULL CHECK(points>0)
);
GRANT SELECT ON public.reward_allocations TO authenticated;
GRANT ALL ON public.reward_allocations TO service_role;
ALTER TABLE public.reward_allocations ENABLE ROW LEVEL SECURITY;
CREATE POLICY reward_allocations_read ON public.reward_allocations FOR SELECT TO authenticated USING(public.is_platform_owner(auth.uid()) OR EXISTS(SELECT 1 FROM public.reward_transactions t WHERE t.id=transaction_id AND t.user_id=auth.uid()));
CREATE TABLE public.reward_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid NOT NULL, action text NOT NULL, user_id uuid, reason text NOT NULL, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reward_audit TO authenticated;
GRANT ALL ON public.reward_audit TO service_role;
ALTER TABLE public.reward_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY reward_audit_read ON public.reward_audit FOR SELECT TO authenticated USING(public.is_platform_owner(auth.uid()));
ALTER TABLE public.bookings ADD COLUMN reward_option_id text, ADD COLUMN reward_discount numeric NOT NULL DEFAULT 0, ADD COLUMN service_value numeric NOT NULL DEFAULT 0, ADD COLUMN reward_blocked boolean NOT NULL DEFAULT false, ADD COLUMN reward_refunded_amount numeric NOT NULL DEFAULT 0, ADD COLUMN reward_request_id uuid;
CREATE UNIQUE INDEX reward_booking_request ON public.bookings(customer_id,reward_request_id) WHERE reward_request_id IS NOT NULL;
CREATE FUNCTION public.loyalty_settings() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT COALESCE((SELECT to_jsonb(c) FROM public.reward_config c WHERE id=true), '{"enabled":true,"points_per_unit":10,"unit_value":100,"restore_on_cancel":true,"expiry_days":0,"options":[{"id":"reward100","points":100,"discount":10},{"id":"reward250","points":250,"discount":30},{"id":"reward500","points":500,"discount":60}]}'::jsonb)
$$;
REVOKE ALL ON FUNCTION public.loyalty_settings() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.loyalty_settings() TO authenticated,service_role;
CREATE FUNCTION public.loyalty_expire(_user uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t record; total integer:=0;
BEGIN
 INSERT INTO reward_accounts(user_id) VALUES(_user) ON CONFLICT DO NOTHING;
 PERFORM 1 FROM reward_accounts WHERE user_id=_user FOR UPDATE;
 FOR t IN SELECT * FROM reward_transactions WHERE user_id=_user AND remaining_points>0 AND expires_at<=now() FOR UPDATE LOOP
  total:=total+t.remaining_points;
  UPDATE reward_transactions SET remaining_points=0 WHERE id=t.id;
 END LOOP;
 IF total>0 THEN
  UPDATE reward_accounts SET balance=balance-total,updated_at=now() WHERE user_id=_user;
  INSERT INTO reward_transactions(user_id,kind,points,reason) VALUES(_user,'expire',-total,'Reward points expired');
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.loyalty_expire(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.loyalty_expire(uuid) TO service_role;
CREATE FUNCTION public.loyalty_credit(_user uuid,_points integer,_kind text,_booking uuid,_campaign uuid,_reason text,_actor uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c jsonb; debt integer; credit integer; expiry timestamptz; oldbalance integer; opt jsonb;
BEGIN
 IF _points<=0 THEN RETURN; END IF;
 PERFORM public.loyalty_expire(_user);
 c:=public.loyalty_settings();
 SELECT LEAST(debt_points,_points),balance INTO debt,oldbalance FROM reward_accounts WHERE user_id=_user FOR UPDATE;
 credit:=_points-debt;
 IF (c->>'expiry_days')::integer>0 THEN expiry:=now()+make_interval(days=>(c->>'expiry_days')::integer); END IF;
 INSERT INTO reward_transactions(user_id,booking_id,campaign_id,kind,points,remaining_points,expires_at,reason,actor_id) VALUES(_user,_booking,_campaign,_kind,_points,credit,expiry,_reason,_actor);
 UPDATE reward_accounts SET balance=balance+credit,debt_points=debt_points-debt,lifetime_earned=lifetime_earned+CASE WHEN _kind IN ('earn','campaign') THEN _points ELSE 0 END,updated_at=now() WHERE user_id=_user;
 FOR opt IN SELECT value FROM jsonb_array_elements(c->'options') LOOP
  IF oldbalance<(opt->>'points')::integer AND oldbalance+credit>=(opt->>'points')::integer THEN
   INSERT INTO notifications(user_id,type,title,body,link) VALUES(_user,'system','A new reward is available',(opt->>'points')||' points can now save you ₹'||(opt->>'discount')||' on your next booking.','/dashboard');
  END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.loyalty_credit(uuid,integer,text,uuid,uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.loyalty_credit(uuid,integer,text,uuid,uuid,text,uuid) TO service_role;
CREATE FUNCTION public.loyalty_consume(_user uuid,_points integer,_booking uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t record; need integer:=_points; take integer;
BEGIN
 PERFORM public.loyalty_expire(_user);
 IF _points<=0 OR NOT EXISTS(SELECT 1 FROM reward_accounts WHERE user_id=_user AND balance>=_points AND NOT suspended AND debt_points=0) THEN RAISE EXCEPTION 'Insufficient points or rewards account unavailable'; END IF;
 FOR t IN SELECT * FROM reward_transactions WHERE user_id=_user AND remaining_points>0 ORDER BY expires_at ASC NULLS LAST,created_at,id FOR UPDATE LOOP
  take:=LEAST(need,t.remaining_points);
  UPDATE reward_transactions SET remaining_points=remaining_points-take WHERE id=t.id;
  IF _booking IS NOT NULL THEN INSERT INTO reward_allocations(booking_id,transaction_id,points) VALUES(_booking,t.id,take); END IF;
  need:=need-take; EXIT WHEN need=0;
 END LOOP;
 IF need<>0 THEN RAISE EXCEPTION 'Reward ledger balance mismatch'; END IF;
 UPDATE reward_accounts SET balance=balance-_points,updated_at=now() WHERE user_id=_user;
END $$;
REVOKE ALL ON FUNCTION public.loyalty_consume(uuid,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.loyalty_consume(uuid,integer,uuid) TO service_role;
CREATE FUNCTION public.loyalty_booking_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p record; pack record; c jsonb; opt jsonb; actor uuid:=auth.uid(); owner boolean:=COALESCE(public.is_platform_owner(auth.uid()),false); gross numeric; discount numeric:=0;
BEGIN
 SELECT * INTO p FROM professionals WHERE id=NEW.professional_id;
 IF TG_OP='INSERT' THEN
  IF actor IS NOT NULL AND NEW.customer_id<>actor AND NOT owner THEN RAISE EXCEPTION 'Booking customer mismatch'; END IF;
  IF p.id IS NULL OR p.user_id=NEW.customer_id OR p.verification_status<>'approved' OR NOT p.available THEN RAISE EXCEPTION 'Choose an available verified professional other than yourself'; END IF;
  IF NEW.date<current_date OR length(btrim(NEW.address))=0 OR NEW.duration_minutes IS NULL OR NEW.duration_minutes<=0 THEN RAISE EXCEPTION 'Invalid booking details'; END IF;
  IF NEW.package_id IS NOT NULL THEN
   SELECT * INTO pack FROM service_packages WHERE id=NEW.package_id AND professional_id=NEW.professional_id AND is_active;
   IF pack.id IS NULL THEN RAISE EXCEPTION 'Package is unavailable'; END IF;
   gross:=round(pack.price); NEW.duration_minutes:=pack.duration_minutes;
  ELSE
   IF NEW.duration_minutes NOT BETWEEN 60 AND 480 OR NEW.duration_minutes%60<>0 THEN RAISE EXCEPTION 'Select between 1 and 8 whole hours'; END IF;
   gross:=round(p.rate*NEW.duration_minutes/60.0);
  END IF;
  IF gross<=0 THEN RAISE EXCEPTION 'Invalid service value'; END IF;
  NEW.platform_fee:=round(gross*0.05); NEW.service_value:=gross; NEW.category:=p.category;
  NEW.reward_refunded_amount:=0; NEW.reward_blocked:=false;
  NEW.status:='pending'; NEW.payment_status:='unpaid'; NEW.token_amount:=0; NEW.token_paid_at:=NULL; NEW.remaining_paid_at:=NULL; NEW.pro_confirmed_payment:=false;
  IF NEW.reward_option_id IS NOT NULL THEN
   c:=public.loyalty_settings();
   IF NOT (c->>'enabled')::boolean THEN RAISE EXCEPTION 'Rewards are currently disabled'; END IF;
   SELECT value INTO opt FROM jsonb_array_elements(c->'options') WHERE value->>'id'=NEW.reward_option_id;
   IF opt IS NULL THEN RAISE EXCEPTION 'This reward is no longer available'; END IF;
   discount:=(opt->>'discount')::numeric;
   IF discount>gross OR discount<=0 THEN RAISE EXCEPTION 'Reward discount exceeds this booking value'; END IF;
  END IF;
  NEW.reward_discount:=discount; NEW.price:=gross-discount; NEW.remaining_amount:=NEW.price;
 ELSE
  IF NEW.customer_id IS DISTINCT FROM OLD.customer_id OR NEW.professional_id IS DISTINCT FROM OLD.professional_id OR NEW.price IS DISTINCT FROM OLD.price OR NEW.platform_fee IS DISTINCT FROM OLD.platform_fee OR NEW.service_value IS DISTINCT FROM OLD.service_value OR NEW.reward_discount IS DISTINCT FROM OLD.reward_discount OR NEW.reward_option_id IS DISTINCT FROM OLD.reward_option_id OR NEW.reward_request_id IS DISTINCT FROM OLD.reward_request_id OR NEW.package_id IS DISTINCT FROM OLD.package_id OR NEW.duration_minutes IS DISTINCT FROM OLD.duration_minutes THEN RAISE EXCEPTION 'Booking price and reward details are immutable'; END IF;
  IF actor IS NOT NULL AND NOT owner AND (NEW.reward_blocked IS DISTINCT FROM OLD.reward_blocked OR NEW.reward_refunded_amount IS DISTINCT FROM OLD.reward_refunded_amount OR (NEW.payment_status='refunded' AND OLD.payment_status<>'refunded')) THEN RAISE EXCEPTION 'Only the owner can review reward eligibility or refunds'; END IF;
  IF NEW.reward_refunded_amount<0 OR NEW.reward_refunded_amount>NEW.price THEN RAISE EXCEPTION 'Invalid refund amount'; END IF;
  IF actor IS NOT NULL AND NOT owner AND NEW.status IS DISTINCT FROM OLD.status THEN
   IF actor=OLD.customer_id THEN
    IF NEW.status<>'cancelled' OR OLD.status NOT IN ('pending','accepted','confirmed') THEN RAISE EXCEPTION 'Customers can only cancel an upcoming booking'; END IF;
   ELSIF actor=p.user_id THEN
    IF NOT ((OLD.status='pending' AND NEW.status IN ('accepted','rejected')) OR (OLD.status IN ('accepted','confirmed') AND NEW.status='on_the_way') OR (OLD.status='on_the_way' AND NEW.status='arriving') OR (OLD.status='arriving' AND NEW.status='reached') OR (OLD.status='reached' AND NEW.status='started') OR (OLD.status IN ('started','in_progress') AND NEW.status='completed')) THEN RAISE EXCEPTION 'Invalid booking status transition'; END IF;
   ELSE RAISE EXCEPTION 'Unauthorized booking change'; END IF;
  END IF;
  IF NEW.status IN ('started','in_progress','completed') AND NEW.status IS DISTINCT FROM OLD.status AND NOT EXISTS(SELECT 1 FROM booking_otps WHERE booking_id=NEW.id AND verified_at IS NOT NULL) THEN RAISE EXCEPTION 'Verify the customer service code before starting or completing'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.loyalty_booking_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER loyalty_booking_validation BEFORE INSERT OR UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.loyalty_booking_guard();
CREATE FUNCTION public.loyalty_booking_events() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c jsonb; opt jsonb; pts integer; count_done integer; campaign record; uses integer; t record; r record; restored integer:=0; removed integer:=0; spent integer:=0; eligible numeric; total integer:=0; expiry timestamptz;
BEGIN
 c:=public.loyalty_settings();
 IF TG_OP='INSERT' THEN
  IF NEW.reward_option_id IS NOT NULL THEN
   SELECT value INTO opt FROM jsonb_array_elements(c->'options') WHERE value->>'id'=NEW.reward_option_id;
   pts:=(opt->>'points')::integer;
   PERFORM public.loyalty_consume(NEW.customer_id,pts,NEW.id);
   INSERT INTO reward_redemptions(booking_id,user_id,option_id,points,discount,restore_on_cancel) VALUES(NEW.id,NEW.customer_id,NEW.reward_option_id,pts,NEW.reward_discount,(c->>'restore_on_cancel')::boolean);
   UPDATE reward_accounts SET redeemed=redeemed+pts WHERE user_id=NEW.customer_id;
   INSERT INTO reward_transactions(user_id,booking_id,kind,points,reason) VALUES(NEW.customer_id,NEW.id,'redeem',-pts,'Booking discount of ₹'||NEW.reward_discount);
   INSERT INTO notifications(user_id,type,title,body,link) VALUES(NEW.customer_id,'system','Reward applied successfully','You saved ₹'||NEW.reward_discount||' on this booking.','/dashboard');
  END IF;
  RETURN NEW;
 END IF;
 IF NEW.status IN ('cancelled','rejected') AND NEW.status IS DISTINCT FROM OLD.status THEN
  SELECT * INTO r FROM reward_redemptions WHERE booking_id=NEW.id AND status='applied' FOR UPDATE;
  IF r.booking_id IS NOT NULL THEN
   PERFORM public.loyalty_expire(NEW.customer_id);
   IF r.restore_on_cancel THEN
    FOR t IN SELECT a.points,rt.id,rt.expires_at FROM reward_allocations a JOIN reward_transactions rt ON rt.id=a.transaction_id WHERE a.booking_id=NEW.id LOOP
     IF t.expires_at IS NULL OR t.expires_at>now() THEN
      UPDATE reward_transactions SET remaining_points=remaining_points+t.points WHERE id=t.id;
      restored:=restored+t.points;
     END IF;
    END LOOP;
    UPDATE reward_accounts SET balance=balance+restored,redeemed=redeemed-r.points,updated_at=now() WHERE user_id=NEW.customer_id;
    INSERT INTO reward_transactions(user_id,booking_id,kind,points,reason) VALUES(NEW.customer_id,NEW.id,'restore',restored,'Cancelled booking: unexpired points restored');
    UPDATE reward_redemptions SET status='restored' WHERE booking_id=NEW.id;
   ELSE UPDATE reward_redemptions SET status='forfeited' WHERE booking_id=NEW.id;
   END IF;
   INSERT INTO notifications(user_id,type,title,body,link) VALUES(NEW.customer_id,'system','Booking reward updated',restored||' points returned. Expired points are not restored.','/dashboard');
  END IF;
 END IF;
 IF (NEW.reward_blocked AND NOT OLD.reward_blocked) OR NEW.reward_refunded_amount>OLD.reward_refunded_amount OR (NEW.payment_status='refunded' AND OLD.payment_status<>'refunded') THEN
  PERFORM public.loyalty_expire(NEW.customer_id);
  FOR t IN SELECT * FROM reward_transactions WHERE booking_id=NEW.id AND kind IN ('earn','campaign') FOR UPDATE LOOP
   IF NOT EXISTS(SELECT 1 FROM reward_audit WHERE action='reverse_award' AND details->>'transaction_id'=t.id::text) THEN
    removed:=removed+t.remaining_points;
    spent:=spent+GREATEST(0,t.points-t.remaining_points-COALESCE((SELECT sum(a.points) FROM reward_allocations a JOIN reward_redemptions rr ON rr.booking_id=a.booking_id WHERE a.transaction_id=t.id AND rr.status='restored'),0)::integer);
    UPDATE reward_transactions SET remaining_points=0 WHERE id=t.id;
    INSERT INTO reward_audit(actor_id,action,user_id,reason,details) VALUES(COALESCE(auth.uid(),NEW.customer_id),'reverse_award',NEW.customer_id,'Refund or eligibility review',jsonb_build_object('transaction_id',t.id));
   END IF;
  END LOOP;
  IF removed+spent>0 THEN
   UPDATE reward_accounts SET balance=balance-removed,debt_points=debt_points+spent WHERE user_id=NEW.customer_id;
   INSERT INTO reward_transactions(user_id,booking_id,kind,points,reason) VALUES(NEW.customer_id,NEW.id,'reverse',-(removed+spent),'Rewards reversed after refund or eligibility review');
  END IF;
 END IF;
 IF NEW.status='completed' AND OLD.status<>'completed' AND (c->>'enabled')::boolean AND NOT NEW.reward_blocked AND NEW.payment_status<>'refunded' AND NEW.reward_refunded_amount=0 AND NOT EXISTS(SELECT 1 FROM reward_transactions WHERE booking_id=NEW.id AND kind='earn') THEN
  IF NOT EXISTS(SELECT 1 FROM professionals WHERE id=NEW.professional_id AND user_id<>NEW.customer_id AND verification_status='approved') OR EXISTS(SELECT 1 FROM profiles WHERE id=NEW.customer_id AND suspended) OR EXISTS(SELECT 1 FROM disputes WHERE booking_id=NEW.id AND status IN ('open','under_review')) THEN RETURN NEW; END IF;
  PERFORM public.loyalty_expire(NEW.customer_id);
  IF EXISTS(SELECT 1 FROM reward_accounts WHERE user_id=NEW.customer_id AND suspended) THEN RETURN NEW; END IF;
  eligible:=GREATEST(0,NEW.price-NEW.platform_fee-NEW.reward_refunded_amount);
  pts:=floor(eligible/(c->>'unit_value')::numeric)*(c->>'points_per_unit')::integer;
  IF pts>0 THEN PERFORM public.loyalty_credit(NEW.customer_id,pts,'earn',NEW.id,NULL,'Completed service'); ELSE INSERT INTO reward_transactions(user_id,booking_id,kind,points,reason) VALUES(NEW.customer_id,NEW.id,'earn',0,'Completed service below earning threshold'); END IF;
  total:=pts;
  SELECT count(*) INTO count_done FROM bookings b JOIN professionals p ON p.id=b.professional_id WHERE b.customer_id=NEW.customer_id AND b.status='completed' AND NOT b.reward_blocked AND b.payment_status<>'refunded' AND b.reward_refunded_amount=0 AND p.user_id<>b.customer_id;
  FOR campaign IN SELECT * FROM reward_campaigns WHERE active AND starts_at<=now() AND ends_at>now() LOOP
   SELECT count(*) INTO uses FROM reward_transactions WHERE user_id=NEW.customer_id AND campaign_id=campaign.id AND kind='campaign';
   IF uses<campaign.max_per_customer AND ((campaign.kind='first' AND count_done=1) OR (campaign.kind='repeat' AND count_done>1) OR (campaign.kind='milestone' AND count_done%campaign.every_n=0) OR campaign.kind='bonus') THEN
    PERFORM public.loyalty_credit(NEW.customer_id,campaign.points,'campaign',NEW.id,campaign.id,campaign.name);
    total:=total+campaign.points;
   ELSIF campaign.kind='milestone' AND uses<campaign.max_per_customer AND (count_done+1)%campaign.every_n=0 THEN
    INSERT INTO notifications(user_id,type,title,body,link) VALUES(NEW.customer_id,'system','One booking from your next milestone',campaign.name||': complete one more service to earn '||campaign.points||' bonus points.','/dashboard');
   END IF;
  END LOOP;
  INSERT INTO notifications(user_id,type,title,body,link) VALUES(NEW.customer_id,'system','Service completed! You earned '||total||' reward points.','Your rewards are ready in Your Rewards.','/dashboard');
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.loyalty_booking_events() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER loyalty_booking_rewards AFTER INSERT OR UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.loyalty_booking_events();
CREATE FUNCTION public.create_reward_booking(_input jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u uuid:=auth.uid(); b uuid; request_id uuid:=(_input->>'request_id')::uuid;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Sign in to book'; END IF;
 IF request_id IS NULL THEN RAISE EXCEPTION 'Booking request ID required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(u::text||request_id::text,0));
 SELECT id INTO b FROM bookings WHERE customer_id=u AND reward_request_id=request_id;
 IF b IS NOT NULL THEN RETURN (SELECT jsonb_build_object('id',id,'discount',reward_discount,'price',price) FROM bookings WHERE id=b); END IF;
 INSERT INTO bookings(customer_id,professional_id,category,date,time,address,notes,price,remaining_amount,platform_fee,duration_minutes,package_id,reward_option_id,reward_request_id)
 VALUES(u,(_input->>'professional_id')::uuid,'',(_input->>'date')::date,_input->>'time',left(_input->>'address',300),left(_input->>'notes',500),0,0,0,(_input->>'duration_minutes')::integer,NULLIF(_input->>'package_id','')::uuid,NULLIF(_input->>'option_id',''),request_id) RETURNING id INTO b;
 INSERT INTO notifications(user_id,type,title,body,link) VALUES(u,'booking_created','Booking requested','Your professional will confirm shortly.','/dashboard');
 RETURN (SELECT jsonb_build_object('id',id,'discount',reward_discount,'price',price) FROM bookings WHERE id=b);
END $$;
REVOKE ALL ON FUNCTION public.create_reward_booking(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_reward_booking(jsonb) TO authenticated;
CREATE FUNCTION public.get_my_rewards() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u uuid:=auth.uid(); c jsonb; a jsonb; pending integer;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Sign in to view rewards'; END IF;
 PERFORM public.loyalty_expire(u); c:=public.loyalty_settings();
 SELECT to_jsonb(r) INTO a FROM reward_accounts r WHERE user_id=u;
 SELECT COALESCE(sum(floor(GREATEST(0,price-platform_fee)/(c->>'unit_value')::numeric)*(c->>'points_per_unit')::integer),0)::integer INTO pending FROM bookings WHERE customer_id=u AND status IN ('pending','accepted','confirmed','on_the_way','arriving','reached','started','in_progress') AND NOT reward_blocked;
 RETURN jsonb_build_object('account',a,'config',c,'pending_points',CASE WHEN (c->>'enabled')::boolean THEN pending ELSE 0 END,'transactions',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY created_at DESC) FROM (SELECT * FROM reward_transactions WHERE user_id=u ORDER BY created_at DESC LIMIT 100) t),'[]'::jsonb),'campaigns',COALESCE((SELECT jsonb_agg(to_jsonb(rc)) FROM reward_campaigns rc WHERE active AND starts_at<=now() AND ends_at>now()),'[]'::jsonb),'next_expiry',(SELECT min(expires_at) FROM reward_transactions WHERE user_id=u AND remaining_points>0));
END $$;
REVOKE ALL ON FUNCTION public.get_my_rewards() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_rewards() TO authenticated;
CREATE FUNCTION public.admin_rewards(_action text,_input jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u uuid:=auth.uid(); target uuid; pts integer; reason text; opt jsonb; config jsonb; cid uuid; expired integer; rr record;
BEGIN
 IF u IS NULL OR NOT public.is_platform_owner(u) THEN RAISE EXCEPTION 'Only the platform owner can manage rewards'; END IF;
 reason:=btrim(COALESCE(_input->>'reason',''));
 IF _action<>'overview' AND length(reason)<3 THEN RAISE EXCEPTION 'A reason is required for every Admin change'; END IF;
 IF _action='config' THEN
  config:=_input->'config';
  IF jsonb_typeof(config->'options')<>'array' OR jsonb_array_length(config->'options') NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Configure 1 to 20 rewards'; END IF;
  FOR opt IN SELECT value FROM jsonb_array_elements(config->'options') LOOP
   IF length(opt->>'id') NOT BETWEEN 1 AND 60 OR (opt->>'points')::integer NOT BETWEEN 1 AND 1000000 OR (opt->>'discount')::numeric NOT BETWEEN 0.01 AND 100000 THEN RAISE EXCEPTION 'Invalid reward option'; END IF;
  END LOOP;
  IF (SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(config->'options'))<>jsonb_array_length(config->'options') THEN RAISE EXCEPTION 'Reward IDs must be unique'; END IF;
  INSERT INTO reward_config(id,enabled,points_per_unit,unit_value,restore_on_cancel,expiry_days,options) VALUES(true,(config->>'enabled')::boolean,(config->>'points_per_unit')::integer,(config->>'unit_value')::numeric,(config->>'restore_on_cancel')::boolean,(config->>'expiry_days')::integer,config->'options') ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled,points_per_unit=excluded.points_per_unit,unit_value=excluded.unit_value,restore_on_cancel=excluded.restore_on_cancel,expiry_days=excluded.expiry_days,options=excluded.options,updated_at=now();
 ELSIF _action='campaign' THEN
  cid:=NULLIF(_input->>'id','')::uuid;
  IF cid IS NOT NULL AND EXISTS(SELECT 1 FROM reward_transactions WHERE campaign_id=cid) AND ((_input->>'kind')<>(SELECT kind FROM reward_campaigns WHERE id=cid) OR (_input->>'max_per_customer')::integer>(SELECT max_per_customer FROM reward_campaigns WHERE id=cid)) THEN RAISE EXCEPTION 'Used campaign eligibility and caps cannot be widened; create a new bounded campaign'; END IF;
  IF length(btrim(_input->>'name')) NOT BETWEEN 1 AND 100 OR (_input->>'ends_at')::timestamptz<=(_input->>'starts_at')::timestamptz THEN RAISE EXCEPTION 'Campaign name and date range required'; END IF;
  INSERT INTO reward_campaigns(id,name,kind,points,every_n,max_per_customer,starts_at,ends_at,active) VALUES(COALESCE(cid,gen_random_uuid()),btrim(_input->>'name'),_input->>'kind',(_input->>'points')::integer,(_input->>'every_n')::integer,(_input->>'max_per_customer')::integer,(_input->>'starts_at')::timestamptz,(_input->>'ends_at')::timestamptz,(_input->>'active')::boolean) ON CONFLICT(id) DO UPDATE SET name=excluded.name,kind=excluded.kind,points=excluded.points,every_n=excluded.every_n,max_per_customer=excluded.max_per_customer,starts_at=excluded.starts_at,ends_at=excluded.ends_at,active=excluded.active;
  IF cid IS NULL AND (_input->>'active')::boolean THEN
   INSERT INTO notifications(user_id,type,title,body,link) SELECT user_id,'system','Reward campaign announced',(_input->>'name')||' — eligible completed bookings can earn '||(_input->>'points')||' bonus points during the campaign dates.','/dashboard' FROM reward_accounts WHERE NOT suspended;
  END IF;
 ELSIF _action IN ('adjust','suspend') THEN
  target:=(_input->>'user_id')::uuid;
  IF NOT EXISTS(SELECT 1 FROM profiles WHERE id=target) THEN RAISE EXCEPTION 'Customer not found'; END IF;
  PERFORM public.loyalty_expire(target);
  IF _action='suspend' THEN UPDATE reward_accounts SET suspended=(_input->>'suspended')::boolean WHERE user_id=target;
  ELSE
   pts:=(_input->>'points')::integer;
   IF pts=0 OR abs(pts)>1000000 THEN RAISE EXCEPTION 'Choose an adjustment from -1000000 to 1000000, excluding zero'; END IF;
   IF pts>0 THEN PERFORM public.loyalty_credit(target,pts,'adjust',NULL,NULL,reason,u);
   ELSE
    PERFORM public.loyalty_consume(target,-pts,NULL);
    INSERT INTO reward_transactions(user_id,kind,points,reason,actor_id) VALUES(target,'adjust',pts,reason,u);
   END IF;
  END IF;
 ELSIF _action='eligibility' THEN
  UPDATE bookings SET reward_blocked=(_input->>'blocked')::boolean,reward_refunded_amount=COALESCE((_input->>'refunded_amount')::numeric,0) WHERE id=(_input->>'booking_id')::uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
 ELSIF _action<>'overview' THEN RAISE EXCEPTION 'Unknown rewards action'; END IF;
 IF _action<>'overview' THEN INSERT INTO reward_audit(actor_id,action,user_id,reason,details) VALUES(u,_action,target,reason,_input); END IF;
 RETURN jsonb_build_object('config',public.loyalty_settings(),'accounts',COALESCE((SELECT jsonb_agg(to_jsonb(a)||jsonb_build_object('name',p.name)) FROM reward_accounts a LEFT JOIN profiles p ON p.id=a.user_id),'[]'::jsonb),'transactions',COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM (SELECT * FROM reward_transactions ORDER BY created_at DESC LIMIT 200) t),'[]'::jsonb),'campaigns',COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM reward_campaigns c),'[]'::jsonb),'audit',COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM (SELECT * FROM reward_audit ORDER BY created_at DESC LIMIT 100) t),'[]'::jsonb),'total_issued',COALESCE((SELECT sum(points) FROM reward_transactions WHERE kind IN ('earn','campaign')),0),'total_redeemed',COALESCE((SELECT sum(points) FROM reward_redemptions WHERE status IN ('applied','forfeited')),0));
END $$;
REVOKE ALL ON FUNCTION public.admin_rewards(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_rewards(text,jsonb) TO authenticated;
