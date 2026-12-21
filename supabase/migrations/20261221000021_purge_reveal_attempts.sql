-- Keep the Privacy Policy's promise: the scrambled internet-address codes used
-- to rate-limit bank-detail reveals are deleted within a day.
--
-- Until now they were only cleared as a side effect of the next reveal, so on a
-- quiet site an old code could sit around indefinitely. This adds a purge that
-- runs every hour, independent of traffic.

create function private.purge_reveal_attempts() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
	removed integer;
begin
	delete from private.reveal_attempts where created_at < now() - interval '1 day';
	get diagnostics removed = row_count;
	return removed;
end;
$$;

revoke all on function private.purge_reveal_attempts() from public;

-- Hourly, where pg_cron is installed (the hosted project; not the local test database).
do $$
begin
	if exists (select 1 from pg_extension where extname = 'pg_cron') then
		perform cron.schedule('chipin-purge-reveal-attempts', '41 * * * *',
			'select private.purge_reveal_attempts()');
	end if;
end;
$$;
