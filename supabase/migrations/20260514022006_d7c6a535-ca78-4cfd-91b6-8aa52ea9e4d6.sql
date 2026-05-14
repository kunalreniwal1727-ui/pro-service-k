
-- Verification update requests for professional ID documents
CREATE TABLE public.verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.professionals(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  id_document_type public.id_doc_type NOT NULL,
  id_document_url text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_notes text,
  rejected_reason text,
  reviewed_at timestamptz,
  reviewed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_vr_pro ON public.verification_requests(professional_id);
CREATE INDEX idx_vr_status ON public.verification_requests(status);

ALTER TABLE public.verification_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Pro inserts own verification request"
  ON public.verification_requests FOR INSERT
  WITH CHECK (auth.uid() = user_id AND EXISTS (
    SELECT 1 FROM public.professionals p
    WHERE p.id = professional_id AND p.user_id = auth.uid()
  ));

CREATE POLICY "Pro views own verification requests"
  ON public.verification_requests FOR SELECT
  USING (auth.uid() = user_id OR public.is_platform_owner(auth.uid()));

CREATE POLICY "Platform owners update verification requests"
  ON public.verification_requests FOR UPDATE
  USING (public.is_platform_owner(auth.uid()))
  WITH CHECK (public.is_platform_owner(auth.uid()));

CREATE TRIGGER trg_vr_updated_at
  BEFORE UPDATE ON public.verification_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Notify super admins on new request
CREATE OR REPLACE FUNCTION public.notify_admins_verification_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE owner_id uuid; pro_name text;
BEGIN
  SELECT name INTO pro_name FROM public.professionals WHERE id = NEW.professional_id;
  FOR owner_id IN SELECT user_id FROM public.user_roles WHERE role = 'super_admin' LOOP
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (owner_id, 'system', 'Verification update requested',
            COALESCE(pro_name,'A professional') || ' submitted a new ID document for review',
            '/admin/verifications');
  END LOOP;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_admin_vr
  AFTER INSERT ON public.verification_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_admins_verification_request();

-- Approve: replace active document and mark approved
CREATE OR REPLACE FUNCTION public.approve_verification_request(_id uuid, _notes text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.verification_requests%ROWTYPE;
BEGIN
  IF NOT public.is_platform_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  SELECT * INTO r FROM public.verification_requests WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'Request already %', r.status; END IF;

  UPDATE public.professionals
    SET id_document_type = r.id_document_type,
        id_document_url = r.id_document_url,
        verification_status = 'approved',
        verified_at = now(),
        rejected_reason = NULL,
        admin_notes = COALESCE(_notes, admin_notes)
    WHERE id = r.professional_id;

  UPDATE public.verification_requests
    SET status = 'approved', admin_notes = _notes,
        reviewed_at = now(), reviewed_by = auth.uid()
    WHERE id = _id;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (r.user_id, 'system', 'Verification update approved',
          'Your new identity document has been approved and is now active.',
          '/dashboard');

  RETURN jsonb_build_object('ok', true);
END; $$;

-- Reject
CREATE OR REPLACE FUNCTION public.reject_verification_request(_id uuid, _reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.verification_requests%ROWTYPE;
BEGIN
  IF NOT public.is_platform_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  SELECT * INTO r FROM public.verification_requests WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'Request already %', r.status; END IF;

  UPDATE public.verification_requests
    SET status = 'rejected', rejected_reason = _reason,
        reviewed_at = now(), reviewed_by = auth.uid()
    WHERE id = _id;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (r.user_id, 'system', 'Verification update rejected',
          COALESCE(_reason, 'Your verification update request was rejected.'),
          '/dashboard');

  RETURN jsonb_build_object('ok', true);
END; $$;
