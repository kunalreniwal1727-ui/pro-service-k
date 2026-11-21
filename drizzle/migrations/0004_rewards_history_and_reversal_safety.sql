CREATE OR REPLACE FUNCTION public.loyalty_consume(_user uuid,_points integer,_booking uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t record; need integer:=_points; take integer;
BEGIN
 PERFORM public.loyalty_expire(_user);
 IF _points<=0 OR NOT EXISTS(SELECT 1 FROM reward_accounts WHERE user_id=_user AND balance>=_points AND NOT suspended AND debt_points=0) THEN RAISE EXCEPTION 'Insufficient points or rewards account unavailable'; END IF;
 FOR t IN SELECT * FROM reward_transactions WHERE user_id=_user AND remaining_points>0 ORDER BY expires_at ASC NULLS LAST,created_at,id FOR UPDATE LOOP
  take:=LEAST(need,t.remaining_points);
  UPDATE reward_transactions SET remaining_points=remaining_points-take WHERE id=t.id;
  INSERT INTO reward_allocations(booking_id,transaction_id,points) VALUES(_booking,t.id,take);
  need:=need-take; EXIT WHEN need=0;
 END LOOP;
 IF need<>0 THEN RAISE EXCEPTION 'Reward ledger balance mismatch'; END IF;
 UPDATE reward_accounts SET balance=balance-_points,updated_at=now() WHERE user_id=_user;
END $$;
CREATE OR REPLACE FUNCTION public.loyalty_booking_events() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c jsonb; opt jsonb; pts integer; count_done integer; campaign record; uses integer; t record; r record; restored integer:=0; removed integer:=0; spent integer:=0; eligible numeric; total integer:=0;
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
     IF (t.expires_at IS NULL OR t.expires_at>now()) AND NOT EXISTS(SELECT 1 FROM reward_audit WHERE action='reverse_award' AND details->>'transaction_id'=t.id::text) THEN
      UPDATE reward_transactions SET remaining_points=remaining_points+t.points WHERE id=t.id;
      restored:=restored+t.points;
     END IF;
    END LOOP;
    UPDATE reward_accounts SET balance=balance+restored,redeemed=redeemed-r.points,updated_at=now() WHERE user_id=NEW.customer_id;
    INSERT INTO reward_transactions(user_id,booking_id,kind,points,reason) VALUES(NEW.customer_id,NEW.id,'restore',restored,'Cancelled booking: unexpired points restored');
    UPDATE reward_redemptions SET status='restored' WHERE booking_id=NEW.id;
   ELSE UPDATE reward_redemptions SET status='forfeited' WHERE booking_id=NEW.id;
   END IF;
   INSERT INTO notifications(user_id,type,title,body,link) VALUES(NEW.customer_id,'system','Booking reward updated',restored||' points returned. Expired or reversed points are not restored.','/dashboard');
  END IF;
 END IF;
 IF (NEW.reward_blocked AND NOT OLD.reward_blocked) OR NEW.reward_refunded_amount>OLD.reward_refunded_amount OR (NEW.payment_status='refunded' AND OLD.payment_status<>'refunded') THEN
  PERFORM public.loyalty_expire(NEW.customer_id);
  FOR t IN SELECT * FROM reward_transactions WHERE booking_id=NEW.id AND kind IN ('earn','campaign') FOR UPDATE LOOP
   IF NOT EXISTS(SELECT 1 FROM reward_audit WHERE action='reverse_award' AND details->>'transaction_id'=t.id::text) THEN
    removed:=removed+t.remaining_points;
    spent:=spent+COALESCE((SELECT sum(a.points) FROM reward_allocations a LEFT JOIN reward_redemptions rr ON rr.booking_id=a.booking_id WHERE a.transaction_id=t.id AND (a.booking_id IS NULL OR rr.status IN ('applied','forfeited'))),0)::integer;
    UPDATE reward_transactions SET remaining_points=0 WHERE id=t.id;
    INSERT INTO reward_audit(actor_id,action,user_id,reason,details) VALUES(COALESCE(auth.uid(),NEW.customer_id),'reverse_award',NEW.customer_id,'Refund or eligibility review',jsonb_build_object('transaction_id',t.id));
   END IF;
  END LOOP;
  IF removed+spent>0 THEN
   UPDATE reward_accounts SET balance=balance-removed,debt_points=debt_points+spent WHERE user_id=NEW.customer_id;
   INSERT INTO reward_transactions(user_id,booking_id,kind,points,reason) VALUES(NEW.customer_id,NEW.id,'reverse',-(removed+spent),'Rewards reversed after refund or eligibility review');
  END IF;
 END IF;
 IF NEW.status='completed' AND OLD.status<>'completed' AND (c->>'enabled')::boolean AND NOT NEW.reward_blocked AND NEW.payment_status<>'refunded' AND NEW.reward_refunded_amount<NEW.price AND NOT EXISTS(SELECT 1 FROM reward_transactions WHERE booking_id=NEW.id AND kind='earn') THEN
  IF NOT EXISTS(SELECT 1 FROM professionals WHERE id=NEW.professional_id AND user_id<>NEW.customer_id AND verification_status='approved') OR EXISTS(SELECT 1 FROM profiles WHERE id=NEW.customer_id AND suspended) OR EXISTS(SELECT 1 FROM disputes WHERE booking_id=NEW.id AND status IN ('open','under_review')) THEN RETURN NEW; END IF;
  PERFORM public.loyalty_expire(NEW.customer_id);
  IF EXISTS(SELECT 1 FROM reward_accounts WHERE user_id=NEW.customer_id AND suspended) THEN RETURN NEW; END IF;
  eligible:=GREATEST(0,NEW.price-NEW.platform_fee-NEW.reward_refunded_amount);
  pts:=floor(eligible/(c->>'unit_value')::numeric)*(c->>'points_per_unit')::integer;
  IF pts>0 THEN PERFORM public.loyalty_credit(NEW.customer_id,pts,'earn',NEW.id,NULL,'Completed service'); ELSE INSERT INTO reward_transactions(user_id,booking_id,kind,points,reason) VALUES(NEW.customer_id,NEW.id,'earn',0,'Completed service below earning threshold'); END IF;
  total:=pts;
  SELECT count(*) INTO count_done FROM bookings b JOIN professionals p ON p.id=b.professional_id WHERE b.customer_id=NEW.customer_id AND b.status='completed' AND NOT b.reward_blocked AND b.payment_status<>'refunded' AND b.reward_refunded_amount<b.price AND p.user_id<>b.customer_id;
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
CREATE FUNCTION public.get_reward_history(_user_id uuid DEFAULT NULL,_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u uuid:=auth.uid(); target uuid:=COALESCE(_user_id,auth.uid());
BEGIN
 IF u IS NULL OR (target<>u AND NOT public.is_platform_owner(u)) THEN RAISE EXCEPTION 'Not authorized to view this points history'; END IF;
 IF _offset<0 THEN RAISE EXCEPTION 'Invalid history offset'; END IF;
 RETURN jsonb_build_object('transactions',COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM (SELECT * FROM reward_transactions WHERE user_id=target ORDER BY created_at DESC,id DESC OFFSET _offset LIMIT 25) t),'[]'::jsonb),'total',(SELECT count(*) FROM reward_transactions WHERE user_id=target));
END $$;
REVOKE ALL ON FUNCTION public.get_reward_history(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_reward_history(uuid,integer) TO authenticated;
