-- Super Admin trends: daily series, counters, and who may read them.
-- Runs after flow_test.sql, which leaves the owner admin aaaaaaaa-… and live campaigns.
begin;

-- A view and a share land in today's daily counter as well as the running total.
select t.ok(exists (select 1 from public.campaigns where status = 'active'), 'an active campaign exists');
select t.put('slug', (select slug from public.campaigns where status = 'active' order by created_at limit 1));
select t.put('views_before', coalesce((
	select view_count from public.campaign_insights_daily d
	join public.campaigns c on c.id = d.campaign_id
	where c.slug = t.get('slug') and d.day = (now() at time zone 'America/Nassau')::date), 0)::text);
select public.record_campaign_signal(t.get('slug'), 'view');
select public.record_campaign_signal(t.get('slug'), 'view');
select public.record_campaign_signal(t.get('slug'), 'share');
select t.ok((
	select d.view_count from public.campaign_insights_daily d
	join public.campaigns c on c.id = d.campaign_id
	where c.slug = t.get('slug') and d.day = (now() at time zone 'America/Nassau')::date
) = t.get('views_before')::int + 2, 'views are counted per day');

-- Nobody reads the daily table directly.
set local role anon;
select t.throws('select count(*) from public.campaign_insights_daily', 'permission denied',
	'visitors cannot read daily counters');
reset role;
set local role authenticated;
select t.login('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select t.throws('select count(*) from public.campaign_insights_daily', 'permission denied',
	'even signed-in admins read counters only through the RPC');

-- The owner with an authenticator-confirmed session gets the series.
select t.put('trends', public.admin_platform_trends(14)::text);
select t.ok(jsonb_array_length(t.get('trends')::jsonb -> 'series') = 14, 'series has one row per day');
select t.ok((t.get('trends')::jsonb -> 'series' -> 13 ->> 'views')::int >= 2, 'today shows the new views');
select t.ok((t.get('trends')::jsonb -> 'funnel' ->> 'shares')::int >= 1, 'the funnel counts shares');
select t.ok(jsonb_array_length(t.get('trends')::jsonb -> 'statusBreakdown') >= 1, 'status counts are present');
select t.ok((t.get('trends')::jsonb ->> 'days')::int = 14, 'the range is echoed back');
select t.ok((public.admin_platform_trends(500) ->> 'days')::int = 90, 'the range is capped at 90 days');

-- An email code alone (aal1) is refused.
select set_config('request.jwt.claims',
	json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal', 'aal1')::text, true);
select t.throws('select public.admin_platform_trends(30)', 'admin access required',
	'an email-only session cannot open trends');

-- A host who is not an admin is refused even with aal2.
select t.login((select host_id from public.campaigns where slug = t.get('slug')));
select t.throws('select public.admin_platform_trends(30)', 'admin access required',
	'a host cannot open trends');
reset role;
select t.login(null);
rollback;
