-- Single account: a customer may also be a professional, but cannot transact with themselves.
-- Existing role, ownership, verification and payment rules remain unchanged.
ALTER TABLE public.missions
  ADD CONSTRAINT missions_distinct_parties CHECK (
    (skipper_id IS NULL OR client_id <> skipper_id)
    AND (provider_id IS NULL OR client_id <> provider_id)
  );
ALTER TABLE public.provider_requests
  ADD CONSTRAINT provider_requests_distinct_parties CHECK (
    provider_id IS NULL OR client_id <> provider_id
  );
CREATE POLICY provider_quotes_no_self_quote ON public.provider_quotes
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.provider_requests r
      WHERE r.id = provider_quotes.request_id
        AND r.client_id <> provider_quotes.provider_id
    )
  );
