
-- Verification status enum
CREATE TYPE public.verification_status AS ENUM ('pending', 'approved', 'rejected', 'resubmit');
CREATE TYPE public.id_doc_type AS ENUM ('aadhaar', 'voter');

-- Extend professionals
ALTER TABLE public.professionals
  ADD COLUMN verification_status public.verification_status NOT NULL DEFAULT 'pending',
  ADD COLUMN id_document_url text,
  ADD COLUMN id_document_type public.id_doc_type,
  ADD COLUMN address text,
  ADD COLUMN working_radius_km integer NOT NULL DEFAULT 10,
  ADD COLUMN admin_notes text,
  ADD COLUMN verified_at timestamptz,
  ADD COLUMN rejected_reason text;

-- Tighten public SELECT: only approved pros are public
DROP POLICY IF EXISTS "Professionals viewable by everyone" ON public.professionals;
CREATE POLICY "Approved pros viewable by everyone"
  ON public.professionals FOR SELECT
  USING (verification_status = 'approved' OR auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- Admin policies
CREATE POLICY "Admins update any professional"
  ON public.professionals FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins view all profiles"
  ON public.profiles FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins view all bookings"
  ON public.bookings FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins view all user_roles"
  ON public.user_roles FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

-- Add suspended flag on profiles
ALTER TABLE public.profiles
  ADD COLUMN suspended boolean NOT NULL DEFAULT false;

CREATE POLICY "Admins update any profile"
  ON public.profiles FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));

-- Private documents bucket
INSERT INTO storage.buckets (id, name, public)
  VALUES ('documents', 'documents', false)
  ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Owner uploads own document"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'documents' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Owner reads own document"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'documents' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Owner updates own document"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'documents' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Admins read all documents"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'documents' AND public.has_role(auth.uid(), 'admin'));

-- Notify admins on new pending verification
CREATE OR REPLACE FUNCTION public.notify_admins_new_pro()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admin_id uuid;
BEGIN
  IF NEW.verification_status = 'pending' THEN
    FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role = 'admin' LOOP
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (admin_id, 'system', 'New professional verification', NEW.name || ' submitted a verification request', '/admin/verifications');
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_admins_new_pro
  AFTER INSERT ON public.professionals
  FOR EACH ROW EXECUTE FUNCTION public.notify_admins_new_pro();

-- Allow admins to insert notifications for any user (for approve/reject notifs)
CREATE POLICY "Admins insert any notification"
  ON public.notifications FOR INSERT
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
