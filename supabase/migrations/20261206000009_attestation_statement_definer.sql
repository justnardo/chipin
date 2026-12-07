create or replace function public.attestation_statement()
returns jsonb language sql stable security definer set search_path = '' as $$
	select jsonb_build_object('version', 'v1', 'text', private.attestation_text('v1'));
$$;
grant execute on function public.attestation_statement() to anon, authenticated;
