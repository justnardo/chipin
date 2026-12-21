-- Richer host profiles: a track record people can trust.
--
-- Borrowed from GoFundMe's public profiles, adapted to ChipIn:
--   * "What they care about": a one-line mission and up to three cause tags.
--   * Social links, so donors can check the host is who they say they are.
--   * Earned badges. Computed from what the host has actually done, never set
--     by hand and never bought.
--   * A public activity timeline built only from things that are already public:
--     campaigns going live, milestones, updates, verification, co-hosting.
--     Donor gifts are never part of it.
--   * Following a host by email, with double opt-in and a one-click unfollow.
--     Followers hear when that host starts a new campaign, nothing else.
--
-- Privacy rules carried over from 11_host_profiles_and_avatars: nothing here is
-- visible until the host has at least one public campaign, and follower emails
-- are never readable by anyone, the host included.

-- 1. Profile fields -----------------------------------------------------------
alter table public.hosts
	add column tagline text not null default '' check (char_length(tagline) <= 120),
	add column cause_tags public.campaign_category[] not null default '{}'
		check (cardinality(cause_tags) <= 3),
	-- Handles, not URLs, so a link can only ever point at the network it claims.
	add column social_instagram text not null default ''
		check (social_instagram = '' or social_instagram ~ '^[A-Za-z0-9._]{1,30}$'),
	add column social_facebook text not null default ''
		check (social_facebook = '' or social_facebook ~ '^[A-Za-z0-9.\-]{1,80}$'),
	add column social_tiktok text not null default ''
		check (social_tiktok = '' or social_tiktok ~ '^[A-Za-z0-9._]{1,30}$'),
	-- A full https address for the host's own website.
	add column social_website text not null default ''
		check (social_website = '' or (char_length(social_website) <= 200
			and social_website ~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[^\s<>"]*)?$'));

grant update (tagline, cause_tags, social_instagram, social_facebook, social_tiktok, social_website)
	on public.hosts to authenticated;

-- Tidy what hosts type: trim, drop a leading @ from handles, no duplicate tags.
create function private.tidy_host_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
	new.tagline := btrim(new.tagline);
	new.social_instagram := ltrim(btrim(new.social_instagram), '@');
	new.social_tiktok := ltrim(btrim(new.social_tiktok), '@');
	new.social_facebook := btrim(new.social_facebook);
	new.social_website := btrim(new.social_website);
	new.cause_tags := coalesce(
		(select array_agg(distinct t) from unnest(new.cause_tags) t), '{}');
	return new;
end;
$$;

create trigger hosts_tidy_profile
	before insert or update of tagline, cause_tags, social_instagram, social_facebook,
		social_tiktok, social_website on public.hosts
	for each row execute function private.tidy_host_profile();

-- 2. Earned badges ------------------------------------------------------------
-- Each badge carries the date it was earned. Only public campaigns count.
create function private.host_badges(p_host uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
	with pub as (
		select c.* from public.campaigns c
		where c.host_id = p_host and public.campaign_is_public(c.status)
	),
	badges as (
		select 'verified' as id, h.verified_at as earned_at
		from public.hosts h where h.id = p_host and h.verified_at is not null
		union all
		select 'first_campaign', min(published_at) from pub having count(*) > 0
		union all
		-- The goal milestone notification is the moment the confirmed total
		-- crossed the goal; a campaign marked goal_met counts as well.
		select 'goal_reached', min(coalesce(
			(select min(n.created_at) from public.notifications n
				where n.campaign_id = pub.id and n.kind = 'milestone' and n.title like 'You reached%'),
			pub.updated_at))
		from pub where pub.status = 'goal_met' or (pub.goal_cents > 0 and pub.attested_cents >= pub.goal_cents)
		having count(*) > 0
		union all
		-- Three or more updates across their campaigns: they keep donors posted.
		select 'keeps_updated', max(u.created_at)
		from (select u.created_at from public.campaign_updates u join pub on pub.id = u.campaign_id
			order by u.created_at limit 3) u
		having count(*) >= 3
		union all
		-- Brought other people in: a co-host or a supporter's team page.
		select 'community_builder', min(t.at) from (
			select ch.created_at as at from public.campaign_hosts ch join pub on pub.id = ch.campaign_id
			union all
			select tp.created_at from public.team_pages tp join pub on pub.id = tp.campaign_id
				where tp.hidden_at is null
		) t having count(*) > 0
	)
	select coalesce(jsonb_agg(jsonb_build_object('id', id, 'earned_at', earned_at)
		order by earned_at), '[]'::jsonb)
	from badges where earned_at is not null;
$$;

revoke all on function private.host_badges(uuid) from public;

-- 3. Following a host -------------------------------------------------------
-- No account needed, so the email address is the follower. Confirm tokens are
-- stored hashed; the unfollow token is kept as-is because every new-campaign
-- email has to carry it, and all it can do is stop those emails.
create table public.host_follows (
	id uuid primary key default gen_random_uuid(),
	host_id uuid not null references public.hosts (id) on delete cascade,
	email text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
	confirm_hash bytea,
	unsub_token text not null unique,
	confirmed_at timestamptz,
	created_at timestamptz not null default now(),
	unique (host_id, email)
);

create index host_follows_host_idx on public.host_follows (host_id) where confirmed_at is not null;
create index host_follows_email_idx on public.host_follows (email, created_at desc);

-- No policies: only the functions below read or write it.
alter table public.host_follows enable row level security;
revoke all on public.host_follows from public, anon, authenticated;

-- 'check_email' when a confirmation went out (or would have: we never reveal
-- whether an address already follows), 'too_many' when the address has asked
-- too often today. Raises host_not_found for a host with no public profile.
create function public.follow_host(p_host uuid, p_email text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
	v_email text := lower(btrim(coalesce(p_email, '')));
	v_name text;
	v_token text;
	v_row public.host_follows;
begin
	if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
		perform private.fail('bad_email');
	end if;
	select h.display_name into v_name from public.hosts h
	where h.id = p_host and exists (select 1 from public.campaigns c
		where c.host_id = h.id and public.campaign_is_public(c.status));
	if v_name is null then
		perform private.fail('host_not_found');
	end if;

	-- One address can only trigger a handful of confirmation emails a day, so
	-- nobody can use this to flood someone else's inbox.
	if (select count(*) from public.host_follows f
		where f.email = v_email and f.created_at > now() - interval '1 day') >= 5 then
		return 'too_many';
	end if;

	select * into v_row from public.host_follows f where f.host_id = p_host and f.email = v_email;
	if found and v_row.confirmed_at is not null then
		return 'check_email';
	end if;

	v_token := private.new_token();
	if found then
		-- Asked again before confirming: a fresh link, at most once a day.
		if v_row.created_at > now() - interval '1 day' then
			return 'check_email';
		end if;
		update public.host_follows set confirm_hash = private.hash_token(v_token), created_at = now()
		where id = v_row.id;
	else
		insert into public.host_follows (host_id, email, confirm_hash, unsub_token)
		values (p_host, v_email, private.hash_token(v_token), private.new_token());
	end if;

	perform private.queue_email(v_email, 'follow_confirm',
		'Confirm you want updates from ' || v_name,
		'Someone (hopefully you) asked to hear from ChipIn when ' || v_name
			|| ' starts a new campaign. Tap the button to confirm. If this was not you, ignore this email and nothing will happen.',
		'Yes, follow ' || left(v_name, 40), '/follow/confirm?t=' || v_token,
		'follow:' || p_host || ':' || v_email || ':' || to_char(now(), 'YYYY-MM-DD'),
		jsonb_build_object('host_name', v_name, 'headline', 'Follow ' || v_name || '?'));
	return 'check_email';
end;
$$;

-- Returns the host's id and name once confirmed, or null for a bad or old link.
create function public.confirm_follow(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	v_row public.host_follows;
begin
	if p_token is null or char_length(p_token) not between 20 and 64 then
		return null;
	end if;
	update public.host_follows set confirmed_at = coalesce(confirmed_at, now()), confirm_hash = null
	where confirm_hash = private.hash_token(p_token) and created_at > now() - interval '7 days'
	returning * into v_row;
	if not found then
		return null;
	end if;
	return (select jsonb_build_object('host_id', h.id, 'host_name', h.display_name)
		from public.hosts h where h.id = v_row.host_id);
end;
$$;

create function public.unfollow_host(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	v_host uuid;
begin
	if p_token is null or char_length(p_token) not between 20 and 64 then
		return null;
	end if;
	delete from public.host_follows where unsub_token = p_token returning host_id into v_host;
	if v_host is null then
		return null;
	end if;
	return (select jsonb_build_object('host_id', h.id, 'host_name', h.display_name)
		from public.hosts h where h.id = v_host);
end;
$$;

revoke all on function public.follow_host(uuid, text) from public;
revoke all on function public.confirm_follow(text) from public;
revoke all on function public.unfollow_host(text) from public;
grant execute on function public.follow_host(uuid, text) to anon, authenticated;
grant execute on function public.confirm_follow(text) to anon, authenticated;
grant execute on function public.unfollow_host(text) to anon, authenticated;

-- Tell confirmed followers the first time one of the host's campaigns goes live.
create function private.on_campaign_published_notify_followers() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
	f record;
begin
	if old.published_at is not null or new.published_at is null then
		return null;
	end if;
	for f in select hf.email, hf.unsub_token, hf.id from public.host_follows hf
		where hf.host_id = new.host_id and hf.confirmed_at is not null
		order by hf.confirmed_at limit 5000
	loop
		perform private.queue_email(f.email, 'host_new_campaign',
			new.host_display_name || ' started a new campaign',
			'You follow ' || new.host_display_name || ' on ChipIn. They just launched "' || new.title
				|| '". Gifts go straight from your bank to theirs, and ChipIn never holds the money.',
			'See the campaign', '/c/' || new.slug,
			'nc:' || new.id || ':' || f.id,
			private.campaign_email_data(new) || jsonb_build_object(
				'headline', new.title,
				'unsubscribe_url', private.site_url() || '/follow/stop?t=' || f.unsub_token));
	end loop;
	return null;
end;
$$;

create trigger campaigns_notify_followers
	after update of published_at on public.campaigns
	for each row execute function private.on_campaign_published_notify_followers();

-- 4. Public activity --------------------------------------------------------
-- Newest first, at most 40 entries, only from public campaigns.
create function public.host_activity(p_host uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
	with pub as (
		select c.id, c.slug, c.title, c.published_at from public.campaigns c
		where c.host_id = p_host and public.campaign_is_public(c.status)
	),
	events as (
		select 'started' as kind, pub.published_at as at, pub.slug, pub.title, null::int as pct,
			null::text as detail
		from pub where pub.published_at is not null
		union all
		select 'milestone', min(n.created_at), pub.slug, pub.title,
			case when n.title like 'You reached%' then 100
				else nullif(substring(n.title from '^(\d+)%'), '')::int end, null
		from public.notifications n join pub on pub.id = n.campaign_id
		where n.kind = 'milestone' and n.user_id = p_host
		group by pub.slug, pub.title, 5
		union all
		select 'update', u.created_at, pub.slug, pub.title, null, u.title
		from public.campaign_updates u join pub on pub.id = u.campaign_id
		union all
		select 'verified', h.verified_at, null, null, null, null
		from public.hosts h where h.id = p_host and h.verified_at is not null
		union all
		select 'cohost', ch.created_at, c.slug, c.title, null, null
		from public.campaign_hosts ch join public.campaigns c on c.id = ch.campaign_id
		where ch.user_id = p_host and public.campaign_is_public(c.status)
	)
	select case when exists (select 1 from pub) then coalesce((
		select jsonb_agg(jsonb_build_object('kind', kind, 'at', at, 'slug', slug, 'title', title,
			'pct', pct, 'detail', detail) order by at desc)
		from (select * from events where at is not null and (kind <> 'milestone' or pct is not null)
			order by at desc limit 40) e), '[]'::jsonb)
	else null end;
$$;

revoke all on function public.host_activity(uuid) from public;
grant execute on function public.host_activity(uuid) to anon, authenticated;

-- 5. The public profile, with the new pieces -------------------------------
create or replace function public.host_public_profile(p_host uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
	select jsonb_build_object(
		'id', h.id,
		'display_name', h.display_name,
		'bio', h.bio,
		'kind', h.kind,
		'avatar_path', h.avatar_path,
		'verified', h.verified_at is not null,
		'member_since', h.created_at,
		'raised_cents', coalesce(sum(c.attested_cents), 0),
		'campaign_count', count(c.id),
		'goals_reached', count(c.id) filter (where c.status = 'goal_met'
			or (c.goal_cents > 0 and c.attested_cents >= c.goal_cents)),
		'tagline', h.tagline,
		'cause_tags', to_jsonb(h.cause_tags),
		'socials', jsonb_build_object('instagram', h.social_instagram, 'facebook', h.social_facebook,
			'tiktok', h.social_tiktok, 'website', h.social_website),
		'badges', private.host_badges(h.id),
		'follower_count', (select count(*) from public.host_follows f
			where f.host_id = h.id and f.confirmed_at is not null)
	)
	from public.hosts h
	join public.campaigns c on c.host_id = h.id and public.campaign_is_public(c.status)
	where h.id = p_host
	group by h.id;
$$;

-- The host's own view gets the editable fields too.
create or replace function public.my_host_profile()
returns jsonb language sql stable security definer set search_path = '' as $$
	select jsonb_build_object(
		'id', h.id,
		'display_name', h.display_name,
		'bio', h.bio,
		'kind', h.kind,
		'avatar_path', h.avatar_path,
		'verified', h.verified_at is not null,
		'live_campaigns', (select count(*) from public.campaigns c
			where c.host_id = h.id and c.status in ('active', 'goal_met')),
		'unread', (select count(*) from public.notifications n
			where n.user_id = h.id and n.read_at is null),
		-- Gifts donors reported that the host has not yet confirmed or queried.
		'waiting', (select count(*) from public.transfer_reports r
			join public.campaigns c on c.id = r.campaign_id
			where c.host_id = h.id and r.status = 'submitted'),
		'tagline', h.tagline,
		'cause_tags', to_jsonb(h.cause_tags),
		'socials', jsonb_build_object('instagram', h.social_instagram, 'facebook', h.social_facebook,
			'tiktok', h.social_tiktok, 'website', h.social_website),
		'follower_count', (select count(*) from public.host_follows f
			where f.host_id = h.id and f.confirmed_at is not null)
	)
	from public.hosts h
	where h.id = auth.uid();
$$;
