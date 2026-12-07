-- Lets purge-proofs check its caller against a secret kept in Supabase Vault,
-- instead of an Edge Function environment variable someone has to type in.
-- The scheduled job reads the same vault secret when it calls the function,
-- so the value never leaves the database. Service role only.
--
-- The vault secret itself is environment-specific and is created per project
-- (docs/BACKEND.md, "Daily screenshot cleanup"), not by this migration.

create function public.cron_secret_ok(p_given text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
	expected text;
begin
	select s.decrypted_secret into expected
	from vault.decrypted_secrets s
	where s.name = 'chipin_cron_secret';
	return expected is not null
		and char_length(expected) >= 32
		and p_given is not null
		and p_given = expected;
end;
$$;

revoke execute on function public.cron_secret_ok(text) from public, anon, authenticated;
grant execute on function public.cron_secret_ok(text) to service_role;
