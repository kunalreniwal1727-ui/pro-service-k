
-- Rejection reason for declined bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS rejection_reason text;

-- Trigger: notify customer when booking status changes
CREATE OR REPLACE FUNCTION public.notify_booking_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  pro_name text;
  msg_title text;
  msg_body text;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    SELECT name INTO pro_name FROM public.professionals WHERE id = NEW.professional_id;
    pro_name := COALESCE(pro_name, 'Your professional');

    msg_title := CASE NEW.status
      WHEN 'accepted'    THEN 'Booking accepted'
      WHEN 'rejected'    THEN 'Booking declined'
      WHEN 'confirmed'   THEN 'Booking confirmed'
      WHEN 'on_the_way'  THEN 'Professional is on the way'
      WHEN 'arriving'    THEN 'Professional arriving soon'
      WHEN 'reached'     THEN 'Professional has arrived'
      WHEN 'started'     THEN 'Service started'
      WHEN 'in_progress' THEN 'Service in progress'
      WHEN 'completed'   THEN 'Service completed'
      WHEN 'cancelled'   THEN 'Booking cancelled'
      ELSE 'Booking update'
    END;

    msg_body := CASE NEW.status
      WHEN 'accepted'    THEN pro_name || ' accepted your booking.'
      WHEN 'rejected'    THEN pro_name || ' declined your booking' || COALESCE(' (' || NEW.rejection_reason || ')', '') || '. Please choose another professional.'
      WHEN 'on_the_way'  THEN pro_name || ' is on the way to your location.'
      WHEN 'arriving'    THEN pro_name || ' will be arriving in a few minutes.'
      WHEN 'reached'     THEN pro_name || ' has reached your location.'
      WHEN 'started'     THEN pro_name || ' has started the service.'
      WHEN 'completed'   THEN pro_name || ' has completed the service. Please leave a review!'
      WHEN 'cancelled'   THEN 'Your booking has been cancelled.'
      ELSE pro_name || ' updated your booking status to ' || NEW.status::text || '.'
    END;

    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (
      NEW.customer_id,
      CASE
        WHEN NEW.status IN ('accepted','confirmed') THEN 'booking_confirmed'::notification_type
        WHEN NEW.status = 'cancelled' THEN 'booking_cancelled'::notification_type
        WHEN NEW.status = 'completed' THEN 'booking_completed'::notification_type
        ELSE 'system'::notification_type
      END,
      msg_title, msg_body, '/dashboard'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS booking_status_change_notify ON public.bookings;
CREATE TRIGGER booking_status_change_notify
AFTER UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.notify_booking_status_change();

-- Enable realtime
ALTER TABLE public.bookings REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;
