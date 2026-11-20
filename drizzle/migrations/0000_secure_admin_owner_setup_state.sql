CREATE TABLE public.owner_setup_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  owner_user_id uuid NOT NULL,
  completed_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT ALL ON public.owner_setup_state TO service_role;

ALTER TABLE public.owner_setup_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role manages Admin owner setup state"
ON public.owner_setup_state
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);