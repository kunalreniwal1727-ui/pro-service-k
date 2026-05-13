-- Notify customer + pro when token is paid and when fully paid
CREATE OR REPLACE FUNCTION public.notify_booking_payment_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  pro_user uuid;
  pro_name text;
BEGIN
  IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    SELECT p.user_id, p.name INTO pro_user, pro_name
      FROM public.professionals p WHERE p.id = NEW.professional_id;

    IF NEW.payment_status = 'token_paid' THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (
        NEW.customer_id, 'system',
        'Token payment received',
        'Your booking is confirmed. Token of ₹' || NEW.token_amount::text || ' paid successfully.',
        '/dashboard'
      );
      IF pro_user IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, type, title, body, link)
        VALUES (
          pro_user, 'system',
          'New paid booking',
          'A customer paid the token for a booking. Please accept and proceed.',
          '/dashboard'
        );
      END IF;
    ELSIF NEW.payment_status = 'fully_paid' THEN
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
          'Customer has cleared the remaining payment for the booking.',
          '/dashboard'
        );
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_booking_payment_change ON public.bookings;
CREATE TRIGGER trg_notify_booking_payment_change
AFTER UPDATE OF payment_status ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.notify_booking_payment_change();