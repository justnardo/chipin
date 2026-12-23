-- Super Admin trends: daily activity for the admin dashboard charts.
--
-- 1. Privacy-safe daily view/share counters. Same rule as campaign_insights:
--    counts only, no visitor identifiers, IP addresses or cookies. Nobody reads
--    this table directly; only admin_platform_trends() does.
-- 2. record_campaign_signal also bumps the day's counter.
-- 3. admin_platform_trends(days): daily series, the previous period's totals for
--    "vs last period" deltas, an engagement funnel and campaign status counts.
--    Gated by public.is_admin(), which needs the owner role and an
--    authenticator-confirmed (aal2) session.

create table if not exists public.campaign_insights_daily (
	campaign_id uuid not null references public.campaigns (id) on delete cascade,
	day date not null,
	view_count integer not null default 0 check (view_count >= 0),
	share_count integer not null default 0 check (share_count >= 0),
	primary key (campaign_id, day)
);

create index if not exists campaign_insights_daily_day_idx on public.campaign_insights_daily (day);

alter table public.campaign_insights_daily enable row level security;
revoke all on table public.campaign_insights_daily from public, anon, authenticated;

create or replace function public.record_campaign_signal(
	p_slug text,
	p_kind text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_campaign_id uuid;
	v_day date := (now() at time zone 'America/Nassau')::date;
begin
	if p_slug is null or length(trim(p_slug)) = 0 then
		return;
	end if;

	if p_kind not in ('view', 'share') then
		return;
	end if;

	select id into v_campaign_id
	from public.campaigns
	where slug = trim(p_slug)
	  and status in ('active', 'paused', 'goal_met', 'expired', 'closed')
	limit 1;

	if v_campaign_id is null then
		return;
	end if;

	if p_kind = 'view' then
		insert into public.campaign_insights (campaign_id, view_count, share_count)
		values (v_campaign_id, 1, 0)
		on conflict (campaign_id)
		do update set view_count = public.campaign_insights.view_count + 1;

		insert into public.campaign_insights_daily (campaign_id, day, view_count, share_count)
		values (v_campaign_id, v_day, 1, 0)
		on conflict (campaign_id, day)
		do update set view_count = public.campaign_insights_daily.view_count + 1;
	elsif p_kind = 'share' then
		insert into public.campaign_insights (campaign_id, view_count, share_count)
		values (v_campaign_id, 0, 1)
		on conflict (campaign_id)
		do update set share_count = public.campaign_insights.share_count + 1;

		insert into public.campaign_insights_daily (campaign_id, day, view_count, share_count)
		values (v_campaign_id, v_day, 0, 1)
		on conflict (campaign_id, day)
		do update set share_count = public.campaign_insights_daily.share_count + 1;
	end if;
end;
$$;

revoke all on function public.record_campaign_signal(text, text) from public;
grant execute on function public.record_campaign_signal(text, text) to anon, authenticated;

create or replace function public.admin_platform_trends(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	v_days integer := least(greatest(coalesce(p_days, 30), 7), 90);
	v_today date := (now() at time zone 'America/Nassau')::date;
	v_from date;
	v_prev_from date;
	v_series jsonb;
	v_prev jsonb;
	v_funnel jsonb;
	v_status jsonb;
	v_people jsonb;
begin
	if not public.is_admin() then
		raise exception 'Admin access required.' using errcode = '42501';
	end if;

	v_from := v_today - (v_days - 1);
	v_prev_from := v_from - v_days;

	with d as (
		select generate_series(v_from, v_today, interval '1 day')::date as day
	),
	signups as (
		select (created_at at time zone 'America/Nassau')::date as day, count(*)::int as n
		from auth.users
		where created_at >= (v_from::timestamp at time zone 'America/Nassau')
		group by 1
	),
	created as (
		select (created_at at time zone 'America/Nassau')::date as day, count(*)::int as n
		from public.campaigns
		where created_at >= (v_from::timestamp at time zone 'America/Nassau')
		group by 1
	),
	published as (
		select (created_at at time zone 'America/Nassau')::date as day,
			count(distinct campaign_id)::int as n
		from public.campaign_events
		where to_status = 'active'
		  and (from_status is distinct from 'paused')
		  and created_at >= (v_from::timestamp at time zone 'America/Nassau')
		group by 1
	),
	reports as (
		select (created_at at time zone 'America/Nassau')::date as day,
			count(*)::int as n,
			coalesce(sum(reported_cents), 0)::bigint as cents
		from public.transfer_reports
		where created_at >= (v_from::timestamp at time zone 'America/Nassau')
		group by 1
	),
	signals as (
		select day, sum(view_count)::int as views, sum(share_count)::int as shares
		from public.campaign_insights_daily
		where day >= v_from
		group by 1
	),
	follows as (
		select (confirmed_at at time zone 'America/Nassau')::date as day, count(*)::int as n
		from public.host_follows
		where confirmed_at >= (v_from::timestamp at time zone 'America/Nassau')
		group by 1
	)
	select coalesce(jsonb_agg(jsonb_build_object(
		'day', d.day,
		'signups', coalesce(s.n, 0),
		'campaigns', coalesce(c.n, 0),
		'published', coalesce(p.n, 0),
		'reports', coalesce(r.n, 0),
		'reportedCents', coalesce(r.cents, 0),
		'views', coalesce(g.views, 0),
		'shares', coalesce(g.shares, 0),
		'follows', coalesce(f.n, 0)
	) order by d.day), '[]'::jsonb)
	into v_series
	from d
	left join signups s on s.day = d.day
	left join created c on c.day = d.day
	left join published p on p.day = d.day
	left join reports r on r.day = d.day
	left join signals g on g.day = d.day
	left join follows f on f.day = d.day;

	select jsonb_build_object(
		'signups', (select count(*) from auth.users
			where created_at >= (v_prev_from::timestamp at time zone 'America/Nassau')
			  and created_at < (v_from::timestamp at time zone 'America/Nassau')),
		'campaigns', (select count(*) from public.campaigns
			where created_at >= (v_prev_from::timestamp at time zone 'America/Nassau')
			  and created_at < (v_from::timestamp at time zone 'America/Nassau')),
		'reports', (select count(*) from public.transfer_reports
			where created_at >= (v_prev_from::timestamp at time zone 'America/Nassau')
			  and created_at < (v_from::timestamp at time zone 'America/Nassau')),
		'reportedCents', coalesce((select sum(reported_cents) from public.transfer_reports
			where created_at >= (v_prev_from::timestamp at time zone 'America/Nassau')
			  and created_at < (v_from::timestamp at time zone 'America/Nassau')), 0),
		'views', coalesce((select sum(view_count) from public.campaign_insights_daily
			where day >= v_prev_from and day < v_from), 0),
		'shares', coalesce((select sum(share_count) from public.campaign_insights_daily
			where day >= v_prev_from and day < v_from), 0)
	) into v_prev;

	select jsonb_build_object(
		'views', coalesce((select sum(view_count) from public.campaign_insights_daily where day >= v_from), 0),
		'shares', coalesce((select sum(share_count) from public.campaign_insights_daily where day >= v_from), 0),
		'reports', (select count(*) from public.transfer_reports
			where created_at >= (v_from::timestamp at time zone 'America/Nassau')),
		'confirmed', (select count(*) from public.transfer_reports
			where created_at >= (v_from::timestamp at time zone 'America/Nassau')
			  and status in ('marked_received', 'partially_matched'))
	) into v_funnel;

	select coalesce(jsonb_agg(jsonb_build_object('status', status, 'count', n) order by n desc), '[]'::jsonb)
	into v_status
	from (
		select status::text as status, count(*)::int as n
		from public.campaigns
		group by status
	) t;

	select jsonb_build_object(
		'activeAccounts7d', (select count(*) from auth.users where last_sign_in_at >= now() - interval '7 days'),
		'hosts', (select count(*) from public.hosts),
		'hostsWithCampaign', (select count(distinct host_id) from public.campaigns),
		'confirmedFollowers', (select count(*) from public.host_follows where confirmed_at is not null)
	) into v_people;

	return jsonb_build_object(
		'days', v_days,
		'from', v_from,
		'to', v_today,
		'series', v_series,
		'previous', v_prev,
		'funnel', v_funnel,
		'statusBreakdown', v_status,
		'people', v_people
	);
end;
$$;

revoke all on function public.admin_platform_trends(integer) from public;
grant execute on function public.admin_platform_trends(integer) to authenticated;
