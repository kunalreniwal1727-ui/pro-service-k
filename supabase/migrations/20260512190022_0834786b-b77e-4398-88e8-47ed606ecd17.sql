
-- Extend booking_status enum
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'accepted';
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'rejected';
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'on_the_way';
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'arriving';
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'reached';
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'started';
