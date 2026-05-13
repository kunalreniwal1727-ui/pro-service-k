DROP FUNCTION IF EXISTS public.mark_token_paid(uuid, text, text);

CREATE OR REPLACE FUNCTION public.notify_booking_payment_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  pro_user uuid;
  pro_name text;
BEGIN
  IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    SELECT p.user_id, p.name INTO pro_user, pro_name
      FROM public.professionals p WHERE p.id = NEW.professional_id;

    IF NEW.payment_status = 'fully_paid' THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (
        NEW.customer_id, 'system',
        'Payment complete',
        'Final payment of ₹' || NEW.remaining_amount::text || ' received. Thank you!',
        '/dashboard'
      );
      IF pro_user IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, type, title, body, link)
        VALUES (
          pro_user, 'system',
          'Payment settled',
          'Customer has cleared the final payment for the booking.',
          '/dashboard'
        );
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;