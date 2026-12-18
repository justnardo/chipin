-- Pilot-readiness controls:
--   gated reveal only via the service role, with hashed-IP rate limits
--   reviewer MFA (AAL2) on admin and reviewer checks
--   fresh email OTP before a host voids an attested amount
--   host reminder emails at next_action_at
--   Bahamas public holidays for 2026 remaining days and 2027

-- 1. JWT helpers -------------------------------------------------------------
-- Hosted Supabase already provides auth.jwt(). The local stub does not, so
-- create it only when missing.
do $$
begin
	if not exists (
		select 1 from pg_proc p
		join pg_namespace n on n.oid = p.pronamespace
		where n.nspname = 'auth' and p.proname = 'jwt'
	) then
		create function auth.jwt() returns jsonb
		language sql stable as $f$
			select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
		$f$;
	end if;
end;
$$;

create function private.jwt_aal() returns text
language sql stable set search_path = '' as $$
	select coalesce(auth.jwt() ->> 'aal', 'aal1');
$$;

create function private.require_reviewer_mfa() returns void
language plpgsql stable set search_path = '' as $$
begin
	if private.jwt_aal() <> 'aal2' then
		perform private.fail('mfa_required');
	end if;
end;
$$;

create function private.require_fresh_otp() returns void
language plpgsql stable set search_path = '' as $$
declare
	entry jsonb;
	latest bigint := 0;
	ts bigint;
begin
	for entry in select * from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb))
	loop
		if entry ->> 'method' in ('otp', 'totp', 'mfa/totp') then
			ts := coalesce((entry ->> 'timestamp')::bigint, 0);
			if ts > latest then latest := ts; end if;
		end if;
	end loop;
	if latest < extract(epoch from now() - interval '10 minutes')::bigint then
		perform private.fail('reauth_required');
	end if;
end;
$$;

-- Staff role without MFA, so the review page can tell a host from a reviewer
-- before the authenticator step.
create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;
revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
	select private.jwt_aal() = 'aal2'
		and exists (select 1 from public.admins a where a.user_id = auth.uid() and a.role = 'owner');
$$;

create or replace function public.is_reviewer()
returns boolean language sql stable security definer set search_path = '' as $$
	select private.jwt_aal() = 'aal2'
		and exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

-- 2. Gated reveal ------------------------------------------------------------
create table private.reveal_attempts (
	id bigint generated always as identity primary key,
	ip_hash text not null,
	slug text not null,
	created_at timestamptz not null default now()
);
create index reveal_attempts_recent_idx on private.reveal_attempts (ip_hash, slug, created_at desc);
alter table private.reveal_attempts enable row level security;
revoke all on private.reveal_attempts from public, anon, authenticated;

drop function if exists public.reveal_receiving_accounts(text);

create function public.reveal_receiving_accounts(p_slug text, p_ip_hash text default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	c public.campaigns;
	hits integer;
begin
	if p_ip_hash is not null and char_length(p_ip_hash) between 32 and 128 then
		insert into private.reveal_attempts (ip_hash, slug) values (p_ip_hash, p_slug);
		select count(*) into hits
		from private.reveal_attempts
		where ip_hash = p_ip_hash and slug = p_slug and created_at > now() - interval '10 minutes';
		if hits > 20 then
			perform private.fail('rate_limited');
		end if;
		delete from private.reveal_attempts where created_at < now() - interval '1 day';
	end if;

	select * into c from public.campaigns where slug = p_slug;
	if not found or c.status <> 'active' then
		perform private.fail('campaign_not_open');
	end if;
	return jsonb_build_object(
		'accounts_version', c.accounts_version,
		'accounts', coalesce((
			select jsonb_agg(jsonb_build_object(
				'id', a.id,
				'bank_id', a.bank_id,
				'account_name', a.account_name,
				'account_number', a.account_number,
				'branch', a.branch,
				'handle', a.handle,
				'tail', a.tail
			) order by a.position, a.created_at)
			from public.receiving_accounts a
			where a.campaign_id = c.id and a.retired_at is null), '[]'::jsonb)
	);
end;
$$;

revoke all on function public.reveal_receiving_accounts(text, text) from public, anon, authenticated;
grant execute on function public.reveal_receiving_accounts(text, text) to service_role;

-- 3. Step-up on void ---------------------------------------------------------
create or replace function public.host_void_match(
	p_match_id uuid, p_reason text, p_idempotency_key text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	m public.transfer_matches;
	r public.transfer_reports;
	ev bigint;
	remaining bigint;
	v_to public.report_status;
begin
	perform private.check_key(p_idempotency_key);
	select * into m from public.transfer_matches where id = p_match_id;
	if not found then
		perform private.fail('match_not_found');
	end if;
	r := private.lock_report_for_host(m.report_id);
	if private.event_exists(r.id, p_idempotency_key) then
		return private.host_report_json(r.id);
	end if;
	select * into m from public.transfer_matches where id = p_match_id for update;
	if m.status <> 'active' then
		perform private.fail('match_already_voided');
	end if;
	if p_reason is null or char_length(btrim(p_reason)) not between 5 and 1000 then
		perform private.fail('reason_required');
	end if;
	perform private.require_fresh_otp();

	remaining := private.matched_cents(r.id) - m.amount_cents;
	v_to := case when remaining > 0 then private.status_for_matched(remaining, r.reported_cents)
		else 'confirmation_voided'::public.report_status end;

	ev := private.log_event(r.id, private.actor_for_report(), auth.uid(), 'match_voided', r.status, v_to,
		btrim(p_reason), jsonb_build_object('match_id', m.id, 'amount_cents', m.amount_cents),
		p_idempotency_key);

	update public.transfer_matches set
		status = 'voided', voided_at = now(), voided_event_id = ev, void_reason = btrim(p_reason)
	where id = m.id;

	update public.transfer_reports set status = v_to where id = r.id;
	return private.host_report_json(r.id);
end;
$$;

-- 4. Reminders ---------------------------------------------------------------
alter table public.transfer_reports
	add column if not exists reminder_count smallint not null default 0;

create function private.send_due_reminders() returns integer
language plpgsql security definer set search_path = '' as $$
declare
	r record;
	n integer := 0;
begin
	for r in
		select tr.id, tr.campaign_id, tr.reported_cents, tr.reminder_count, c.host_id, c.title, c.slug
		from public.transfer_reports tr
		join public.campaigns c on c.id = tr.campaign_id
		where tr.status = 'submitted'
			and tr.next_action_at is not null
			and tr.next_action_at <= now()
			and tr.reminder_count < 2
			and c.status = 'active'
	loop
		perform private.notify_user(
			r.host_id,
			'report_reminder',
			'Gift still waiting: ' || private.fmt_bsd(r.reported_cents),
			'A reported gift to "' || r.title || '" is still waiting for you to check your account.',
			'/c/' || r.slug || '/host',
			r.campaign_id,
			r.id,
			true,
			'remind:' || r.id || ':' || (r.reminder_count + 1)
		);
		update public.transfer_reports set
			reminder_count = reminder_count + 1,
			next_action_at = case
				when reminder_count = 0 then public.add_business_days(now(), 3)
				else null
			end
		where id = r.id;
		n := n + 1;
	end loop;
	return n;
end;
$$;
revoke all on function private.send_due_reminders() from public;

do $$
begin
	if exists (select 1 from pg_extension where extname = 'pg_cron') then
		perform cron.schedule('chipin-send-reminders', '12 * * * *',
			'select private.send_due_reminders()');
	end if;
end;
$$;

-- 5. Holidays ----------------------------------------------------------------
-- Dates from the Cabinet Office listings as published for 2026 and 2027,
-- including observed Mondays when the holiday falls on a weekend.
insert into public.public_holidays (day, name) values
	('2026-01-01', 'New Year''s Day'),
	('2026-01-12', 'Majority Rule Day observed'),
	('2026-04-03', 'Good Friday'),
	('2026-04-06', 'Easter Monday'),
	('2026-05-25', 'Whit Monday'),
	('2026-06-05', 'Randol Fawkes Labour Day'),
	('2026-07-10', 'Independence Day'),
	('2026-08-03', 'Emancipation Day'),
	('2026-10-12', 'National Heroes Day'),
	('2026-12-25', 'Christmas Day'),
	('2026-12-28', 'Boxing Day observed'),
	('2027-01-01', 'New Year''s Day'),
	('2027-01-11', 'Majority Rule Day observed'),
	('2027-03-26', 'Good Friday'),
	('2027-03-29', 'Easter Monday'),
	('2027-05-17', 'Whit Monday'),
	('2027-06-04', 'Randol Fawkes Labour Day'),
	('2027-07-12', 'Independence Day observed'),
	('2027-08-02', 'Emancipation Day'),
	('2027-10-11', 'National Heroes Day'),
	('2027-12-27', 'Christmas Day observed')
on conflict (day) do nothing;
