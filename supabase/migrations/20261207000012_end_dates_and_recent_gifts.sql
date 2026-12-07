-- Campaign end dates, and the public "recent gifts" list.
--
-- End dates: a host may give a campaign an end date (optional). Once it
-- passes, a job moves the campaign to 'expired', which stops new chip-ins and
-- emails the host that it has ended (that email already exists).
--
-- Recent gifts: the campaign page shows the latest gifts the host CONFIRMED,
-- never unconfirmed reports, so the list can't run ahead of the total. A
-- donor's name appears only if they ticked "show my name"; otherwise the gift
-- shows as "A neighbour". The amount and when it was confirmed are public,
-- because the total they add up to is already public.

-- 1. End dates ---------------------------------------------------------------
grant insert (expires_at), update (expires_at) on public.campaigns to authenticated;

-- Security definer only so it may call private.fail; it reads nothing but the row.
create function private.guard_campaign_end() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
	if new.expires_at is not null
		and (tg_op = 'INSERT' or new.expires_at is distinct from old.expires_at)
		and (new.expires_at < now() + interval '1 hour' or new.expires_at > now() + interval '400 days')
	then
		perform private.fail('bad_end_date');
	end if;
	return new;
end;
$$;

create trigger campaigns_guard_end
	before insert or update of expires_at on public.campaigns
	for each row execute function private.guard_campaign_end();

-- Moves live or paused campaigns past their end date to 'expired'.
create function private.expire_campaigns() returns integer
language plpgsql security definer set search_path = '' as $$
declare
	c record;
	n integer := 0;
begin
	for c in
		select id from public.campaigns
		where status in ('active', 'paused') and expires_at is not null and expires_at <= now()
		for update skip locked
	loop
		perform private.set_campaign_status(c.id, 'expired', 'system', 'The campaign reached its end date.');
		n := n + 1;
	end loop;
	return n;
end;
$$;

revoke all on function private.expire_campaigns() from public;

-- Every 15 minutes, where pg_cron is installed (the hosted project; not the
-- local test database).
do $$
begin
	if exists (select 1 from pg_extension where extname = 'pg_cron') then
		perform cron.schedule('chipin-expire-campaigns', '*/15 * * * *',
			'select private.expire_campaigns()');
	end if;
end;
$$;

-- 2. Donors choose whether their name is public ------------------------------
alter table public.transfer_reports add column show_name boolean not null default false;

-- Called by the donor's own browser right after reporting, with their private
-- status token. Returns false for an unknown or revoked token.
create function public.donor_show_name(p_token text, p_show boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
	r public.transfer_reports;
begin
	r := private.report_for_token(p_token, true);
	if r.id is null then
		return false;
	end if;
	update public.transfer_reports set show_name = coalesce(p_show, false) where id = r.id;
	return true;
end;
$$;

revoke all on function public.donor_show_name(text, boolean) from public;
grant execute on function public.donor_show_name(text, boolean) to anon, authenticated;

-- 3. The public list ---------------------------------------------------------
-- Newest confirmed gifts on a public campaign. "name" is '' unless the donor
-- chose to show it. Never includes contact details, banks or references.
create function public.campaign_recent_gifts(p_slug text, p_limit integer default 6)
returns jsonb language sql stable security definer set search_path = '' as $$
	select coalesce(jsonb_agg(g order by g.at desc), '[]'::jsonb)
	from (
		select
			case when r.show_name then btrim(r.donor_display_name) else '' end as name,
			m.amount_cents,
			m.created_at as at
		from public.campaigns c
		join public.transfer_matches m on m.campaign_id = c.id and m.status = 'active'
		join public.transfer_reports r on r.id = m.report_id
		where c.slug = p_slug and public.campaign_is_public(c.status)
		order by m.created_at desc
		limit least(greatest(coalesce(p_limit, 6), 1), 10)
	) g;
$$;

revoke all on function public.campaign_recent_gifts(text, integer) from public;
grant execute on function public.campaign_recent_gifts(text, integer) to anon, authenticated;
