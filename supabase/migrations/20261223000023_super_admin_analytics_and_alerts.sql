-- Super Admin platform analytics RPC + real-time email alerts for new user
-- signups and published campaigns (including nardog03@hotmail.com).

-- 1. Ensure super admin email is in public.admins if the account already exists.
insert into public.admins (user_id)
select id
from auth.users
where lower(email) = 'nardog03@hotmail.com'
on conflict (user_id) do nothing;

-- 2. Distinct recipient list for super-admin alerts (all admins + nardog03@hotmail.com).
create or replace function private.super_admin_emails()
returns table (email text)
language sql
stable
security definer
set search_path = ''
as $$
	select distinct lower(btrim(e.email)) as email
	from (
		select u.email
		from public.admins a
		join auth.users u on u.id = a.user_id
		where u.email is not null
		union all
		select 'nardog03@hotmail.com'::text
	) e
	where e.email is not null and btrim(e.email) <> '';
$$;

revoke all on function private.super_admin_emails() from public;

-- 3. Email super admins whenever a new user signs up.
create or replace function private.on_auth_user_signup_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	r record;
	v_who text;
begin
	v_who := coalesce(nullif(btrim(new.email), ''), 'New user');
	for r in select email from private.super_admin_emails() loop
		perform private.queue_email(
			r.email,
			'admin_new_signup',
			'New ChipIn signup: ' || v_who,
			v_who || ' just created a ChipIn account on '
				|| to_char(coalesce(new.created_at, now()) at time zone 'America/Nassau', 'FMMonth FMDD, YYYY "at" FMHH12:MI AM')
				|| ' (Nassau time).',
			'Open Admin Overview',
			'/admin',
			'signup:' || new.id || ':' || r.email,
			jsonb_build_object(
				'headline', 'New signup on ChipIn',
				'donor_name', v_who
			)
		);
	end loop;
	return null;
end;
$$;

revoke all on function private.on_auth_user_signup_notify() from public;

drop trigger if exists auth_users_admin_signup_notify on auth.users;
create trigger auth_users_admin_signup_notify
	after insert on auth.users
	for each row
	execute function private.on_auth_user_signup_notify();

-- 4. Email super admins when a campaign is published (goes active), and ensure
--    nardog03@hotmail.com also receives submitted alerts if not yet in public.admins.
create or replace function private.on_campaign_event_super_admin_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	c public.campaigns;
	r record;
	d jsonb;
begin
	if new.to_status not in ('active', 'submitted') then
		return null;
	end if;

	select * into c from public.campaigns where id = new.campaign_id;
	if not found then
		return null;
	end if;

	d := private.campaign_email_data(c);

	if new.to_status = 'active' then
		for r in select email from private.super_admin_emails() loop
			perform private.queue_email(
				r.email,
				'admin_campaign_published',
				'Campaign published: "' || c.title || '"',
				'"' || c.title || '" by ' || c.host_display_name || ' (' || c.location
					|| ') is now live on ChipIn with a goal of ' || private.fmt_bsd(c.goal_cents) || '.',
				'View live campaign',
				'/c/' || c.slug,
				'pub:' || new.id || ':' || r.email,
				d || jsonb_build_object('headline', 'Campaign is now live')
			);
		end loop;
	elsif new.to_status = 'submitted' then
		-- Existing on_campaign_event_notify emails public.admins; add nardog03@hotmail.com
		-- only if they are not already in public.admins to prevent duplicate emails.
		if not exists (
			select 1
			from public.admins a
			join auth.users u on u.id = a.user_id
			where lower(u.email) = 'nardog03@hotmail.com'
		) then
			perform private.queue_email(
				'nardog03@hotmail.com',
				'campaign_submitted',
				'Campaign waiting for review: "' || c.title || '"',
				'"' || c.title || '" by ' || c.host_display_name || ' was submitted for review.',
				'Review in Admin',
				'/admin',
				'cevt:' || new.id || ':superadmin',
				d
			);
		end if;
	end if;

	return null;
end;
$$;

revoke all on function private.on_campaign_event_super_admin_notify() from public;

drop trigger if exists campaign_events_super_admin_notify on public.campaign_events;
create trigger campaign_events_super_admin_notify
	after insert on public.campaign_events
	for each row
	execute function private.on_campaign_event_super_admin_notify();

-- 5. Super Admin Platform Analytics RPC (strictly gated by public.is_admin()).
create or replace function public.admin_platform_overview()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_totals jsonb;
	v_by_island jsonb;
	v_by_category jsonb;
	v_recent_signups jsonb;
	v_recent_campaigns jsonb;
	v_recent_reports jsonb;
begin
	if not public.is_admin() then
		raise exception 'Admin access required.' using errcode = '42501';
	end if;

	select jsonb_build_object(
		'totalUsers', (select count(*) from auth.users),
		'newUsers7d', (select count(*) from auth.users where created_at >= now() - interval '7 days'),
		'totalCampaigns', (select count(*) from public.campaigns),
		'activeCampaigns', (select count(*) from public.campaigns where status = 'active'),
		'pendingReviewCampaigns', (select count(*) from public.campaigns where status in ('submitted', 'under_review')),
		'completedCampaigns', (select count(*) from public.campaigns where status in ('goal_met', 'closed', 'expired')),
		'totalConfirmedCents', coalesce((select sum(attested_cents) from public.campaigns), 0),
		'totalReportedCents', coalesce((
			select sum(reported_cents)
			from public.transfer_reports
			where status not in ('marked_not_found', 'confirmation_voided')
		), 0),
		'totalReports', (select count(*) from public.transfer_reports),
		'pendingReports', (select count(*) from public.transfer_reports where status in ('submitted', 'clarification_requested')),
		'confirmedReports', (select count(*) from public.transfer_reports where status in ('marked_received', 'partially_matched')),
		'totalViews', coalesce((select sum(view_count) from public.campaign_insights), 0),
		'totalShares', coalesce((select sum(share_count) from public.campaign_insights), 0)
	) into v_totals;

	select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
	into v_by_island
	from (
		select
			coalesce(island, 'other') as island,
			count(*)::int as campaigns,
			coalesce(sum(attested_cents), 0)::bigint as "confirmedCents"
		from public.campaigns
		group by coalesce(island, 'other')
		order by count(*) desc, coalesce(sum(attested_cents), 0) desc
	) t;

	select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
	into v_by_category
	from (
		select
			category,
			count(*)::int as campaigns,
			coalesce(sum(attested_cents), 0)::bigint as "confirmedCents"
		from public.campaigns
		group by category
		order by count(*) desc, coalesce(sum(attested_cents), 0) desc
	) t;

	select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
	into v_recent_signups
	from (
		select
			u.id,
			coalesce(u.email, '') as email,
			coalesce(h.display_name, '') as "displayName",
			u.created_at as "createdAt"
		from auth.users u
		left join public.hosts h on h.id = u.id
		order by u.created_at desc
		limit 10
	) t;

	select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
	into v_recent_campaigns
	from (
		select
			id,
			slug,
			title,
			host_display_name as "hostName",
			status,
			goal_cents as "goalCents",
			attested_cents as "attestedCents",
			island,
			created_at as "createdAt"
		from public.campaigns
		order by created_at desc
		limit 10
	) t;

	select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
	into v_recent_reports
	from (
		select
			r.id,
			c.slug as "campaignSlug",
			c.title as "campaignTitle",
			coalesce(nullif(btrim(r.donor_display_name), ''), 'Supporter') as "donorName",
			r.reported_cents as "reportedCents",
			r.status,
			r.created_at as "createdAt"
		from public.transfer_reports r
		join public.campaigns c on c.id = r.campaign_id
		order by r.created_at desc
		limit 10
	) t;

	return jsonb_build_object(
		'totals', v_totals,
		'byIsland', v_by_island,
		'byCategory', v_by_category,
		'recentSignups', v_recent_signups,
		'recentCampaigns', v_recent_campaigns,
		'recentReports', v_recent_reports
	);
end;
$$;

revoke all on function public.admin_platform_overview() from public;
grant execute on function public.admin_platform_overview() to authenticated;
