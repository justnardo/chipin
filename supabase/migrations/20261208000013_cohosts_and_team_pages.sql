-- Co-hosts, and team fundraising pages.
--
-- CO-HOSTS. The campaign's owner can invite up to five people to help run it,
-- by sharing a one-time invite link (WhatsApp-friendly; no email needed).
-- Co-hosts share the day-to-day work:
--   * see and confirm gifts (and ask donors questions)
--   * post updates
--   * reply to and hide notes on the wall
--   * hide team pages
-- They can NOT change where money goes (receiving accounts), close, withdraw or
-- resubmit the campaign, or invite and remove other co-hosts. Those stay with
-- the owner, so "who gets the money" is never in more than one person's hands.
--
-- TEAM PAGES. When the owner turns it on, a supporter can start their own page
-- for the campaign ("I'm walking Bay Street for the choir trip"): their own
-- title, story and goal. Gifts made through it still go to the campaign's own
-- reviewed bank accounts; the page just counts the confirmed gifts that came
-- through it. Team pages carry no bank details of their own, which is what
-- makes them safe to open without a review.

-- ---------------------------------------------------------------------------
-- 1. Co-hosts
-- ---------------------------------------------------------------------------

create table public.campaign_hosts (
	campaign_id uuid not null references public.campaigns (id) on delete cascade,
	user_id uuid not null references auth.users (id) on delete cascade,
	added_by uuid references auth.users (id) on delete set null,
	created_at timestamptz not null default now(),
	primary key (campaign_id, user_id)
);

create index campaign_hosts_user_idx on public.campaign_hosts (user_id);

alter table public.campaign_hosts enable row level security;

create table public.cohost_invites (
	id uuid primary key default gen_random_uuid(),
	campaign_id uuid not null references public.campaigns (id) on delete cascade,
	token_hash bytea not null unique,
	created_by uuid not null references auth.users (id) on delete cascade,
	created_at timestamptz not null default now(),
	expires_at timestamptz not null default now() + interval '7 days',
	used_by uuid references auth.users (id) on delete set null,
	used_at timestamptz,
	revoked_at timestamptz
);

create index cohost_invites_campaign_idx on public.cohost_invites (campaign_id);

alter table public.cohost_invites enable row level security;

-- The owner or an active co-host. is_campaign_host() keeps meaning "owner".
create function public.is_campaign_team(p_campaign_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (
		select 1 from public.campaigns c
		where c.id = p_campaign_id and c.host_id = auth.uid()
	) or exists (
		select 1 from public.campaign_hosts h
		where h.campaign_id = p_campaign_id and h.user_id = auth.uid()
	);
$$;

revoke all on function public.is_campaign_team(uuid) from public;
grant execute on function public.is_campaign_team(uuid) to anon, authenticated;

-- Members of the team can see who else is on it.
create policy campaign_hosts_team_read on public.campaign_hosts for select to authenticated
	using (public.is_campaign_team(campaign_id) or public.is_admin());
grant select on public.campaign_hosts to authenticated;

-- 1a. Widen the gift, update and notes permissions from owner to team ----------

create or replace function private.lock_report_for_host(p_report_id uuid)
returns public.transfer_reports
language plpgsql set search_path = '' as $$
declare
	r public.transfer_reports;
begin
	select t.* into r from public.transfer_reports t
	where t.id = p_report_id and (public.is_campaign_team(t.campaign_id) or public.is_admin())
	for update of t;
	if not found then
		perform private.fail('report_not_found');
	end if;
	return r;
end;
$$;

create or replace function public.host_list_reports(p_campaign_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
	if not (public.is_campaign_team(p_campaign_id) or public.is_admin()) then
		perform private.fail('campaign_not_found');
	end if;
	return coalesce((
		select jsonb_agg(private.host_report_json(r.id) order by r.created_at desc)
		from public.transfer_reports r where r.campaign_id = p_campaign_id), '[]'::jsonb);
end;
$$;

create or replace function public.host_get_report(p_report_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
	if not exists (
		select 1 from public.transfer_reports r
		where r.id = p_report_id and (public.is_campaign_team(r.campaign_id) or public.is_admin())) then
		perform private.fail('report_not_found');
	end if;
	return private.host_report_json(p_report_id);
end;
$$;

create or replace function public.can_view_proof(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (
		select 1 from public.report_proofs p
		join public.transfer_reports r on r.id = p.report_id
		where p.storage_path = p_path
			and p.uploaded_at is not null
			and p.sha256 is not null
			and p.rejected_reason is null
			and p.purged_at is null
			and (public.is_campaign_team(r.campaign_id) or public.is_admin())
	);
$$;

-- Co-hosts can read a campaign they help run even while it is not public
-- (paused for review, for example), like the owner can.
drop policy campaigns_public_read on public.campaigns;
create policy campaigns_public_read on public.campaigns for select
	using (public.campaign_is_public(status) or host_id = auth.uid()
		or public.is_campaign_team(id) or public.is_admin());

-- Co-hosts read (never write) the receiving accounts, so they can match a
-- donor's screenshot to the right account when confirming.
drop policy receiving_accounts_host_read on public.receiving_accounts;
create policy receiving_accounts_host_read on public.receiving_accounts for select to authenticated
	using (public.is_campaign_team(campaign_id) or public.is_admin());

drop policy campaign_events_host_read on public.campaign_events;
create policy campaign_events_host_read on public.campaign_events for select to authenticated
	using (public.is_campaign_team(campaign_id) or public.is_admin());

drop policy campaign_updates_read on public.campaign_updates;
create policy campaign_updates_read on public.campaign_updates for select
	using (exists (select 1 from public.campaigns c where c.id = campaign_id
		and (public.campaign_is_public(c.status) or public.is_campaign_team(c.id) or public.is_admin())));
drop policy campaign_updates_host_insert on public.campaign_updates;
create policy campaign_updates_host_insert on public.campaign_updates for insert to authenticated
	with check (public.is_campaign_team(campaign_id));
drop policy campaign_updates_host_delete on public.campaign_updates;
create policy campaign_updates_host_delete on public.campaign_updates for delete to authenticated
	using (public.is_campaign_team(campaign_id));

drop policy support_read on public.support_messages;
create policy support_read on public.support_messages for select
	using (
		(hidden_at is null and exists (select 1 from public.campaigns c
			where c.id = campaign_id and public.campaign_is_public(c.status)))
		or public.is_campaign_team(campaign_id) or public.is_admin()
	);
drop policy support_host_moderate on public.support_messages;
create policy support_host_moderate on public.support_messages for update to authenticated
	using (public.is_campaign_team(campaign_id) or public.is_admin())
	with check (public.is_campaign_team(campaign_id) or public.is_admin());

-- 1b. Invites ----------------------------------------------------------------

-- Owner only. Returns the one-time token for the link /join/<token>.
create function public.host_create_cohost_invite(p_campaign_id uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
	v_token text;
begin
	if not exists (select 1 from public.campaigns c
		where c.id = p_campaign_id and c.host_id = auth.uid()
			and c.status not in ('withdrawn', 'closed')) then
		perform private.fail('campaign_not_found');
	end if;
	if (select count(*) from public.campaign_hosts h where h.campaign_id = p_campaign_id) >= 5 then
		perform private.fail('too_many_cohosts');
	end if;
	if (select count(*) from public.cohost_invites i
		where i.campaign_id = p_campaign_id and i.used_at is null and i.revoked_at is null
			and i.expires_at > now()) >= 5 then
		perform private.fail('too_many_invites');
	end if;
	v_token := private.new_token();
	insert into public.cohost_invites (campaign_id, token_hash, created_by)
	values (p_campaign_id, private.hash_token(v_token), auth.uid());
	return v_token;
end;
$$;

-- What the invite page shows before someone accepts. Null for a bad, used,
-- revoked or expired link.
create function public.cohost_invite_preview(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
	select jsonb_build_object(
		'campaign_title', c.title,
		'campaign_slug', c.slug,
		'host_name', c.host_display_name,
		'cover_image', c.cover_image
	)
	from public.cohost_invites i
	join public.campaigns c on c.id = i.campaign_id
	where p_token is not null and char_length(p_token) between 20 and 64
		and i.token_hash = private.hash_token(p_token)
		and i.used_at is null and i.revoked_at is null and i.expires_at > now()
		and c.status not in ('withdrawn', 'closed');
$$;

-- Co-hosts and team-page owners need a hosts row for their name and face.
-- Creates one from the name they gave (or their email's first part) if missing.
create function private.ensure_host_row(p_display_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
	v_name text;
begin
	select left(coalesce(nullif(btrim(p_display_name), ''), split_part(u.email, '@', 1)), 80)
	into v_name from auth.users u where u.id = auth.uid();
	if v_name is null or char_length(v_name) < 2 then
		v_name := 'ChipIn host';
	end if;
	insert into public.hosts (id, display_name) values (auth.uid(), v_name)
	on conflict (id) do nothing;
end;
$$;

revoke all on function private.ensure_host_row(text) from public;

-- Signed in: accept. Returns the campaign slug.
create function public.accept_cohost_invite(p_token text, p_display_name text default null) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
	i public.cohost_invites;
	c public.campaigns;
begin
	if auth.uid() is null then
		perform private.fail('sign_in_first');
	end if;
	if p_token is null or char_length(p_token) not between 20 and 64 then
		perform private.fail('invite_not_found');
	end if;
	select * into i from public.cohost_invites
	where token_hash = private.hash_token(p_token)
	for update;
	if not found or i.revoked_at is not null or i.expires_at <= now() then
		perform private.fail('invite_not_found');
	end if;
	select * into c from public.campaigns where id = i.campaign_id;
	if c.status in ('withdrawn', 'closed') then
		perform private.fail('invite_not_found');
	end if;
	if c.host_id = auth.uid() or exists (select 1 from public.campaign_hosts h
		where h.campaign_id = c.id and h.user_id = auth.uid()) then
		return c.slug; -- already on the team; the link stays usable for its intended person
	end if;
	if i.used_at is not null then
		perform private.fail('invite_not_found');
	end if;
	if (select count(*) from public.campaign_hosts h where h.campaign_id = c.id) >= 5 then
		perform private.fail('too_many_cohosts');
	end if;
	perform private.ensure_host_row(p_display_name);
	insert into public.campaign_hosts (campaign_id, user_id, added_by)
	values (c.id, auth.uid(), i.created_by);
	update public.cohost_invites set used_by = auth.uid(), used_at = now() where id = i.id;
	perform private.notify_user(c.host_id, 'cohost_joined', 'A co-host joined "' || c.title || '"',
		'Someone accepted your invite and can now confirm gifts, post updates and reply to notes.',
		'/c/' || c.slug || '/host', c.id, null, false, 'cohost:' || c.id || ':' || auth.uid());
	return c.slug;
end;
$$;

-- The owner removes a co-host, or a co-host leaves (p_user = themselves).
create function public.remove_cohost(p_campaign_id uuid, p_user uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
	if not (p_user = auth.uid() or exists (select 1 from public.campaigns c
		where c.id = p_campaign_id and c.host_id = auth.uid())) then
		perform private.fail('campaign_not_found');
	end if;
	delete from public.campaign_hosts where campaign_id = p_campaign_id and user_id = p_user;
	return found;
end;
$$;

-- Owner: cancel unused links.
create function public.host_revoke_cohost_invites(p_campaign_id uuid) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
	n integer;
begin
	if not exists (select 1 from public.campaigns c
		where c.id = p_campaign_id and c.host_id = auth.uid()) then
		perform private.fail('campaign_not_found');
	end if;
	update public.cohost_invites set revoked_at = now()
	where campaign_id = p_campaign_id and used_at is null and revoked_at is null;
	get diagnostics n = row_count;
	return n;
end;
$$;

-- The team, for the host tools page (team members only) ...
create function public.campaign_team(p_campaign_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
	select case when public.is_campaign_team(p_campaign_id) or public.is_admin() then (
		select coalesce(jsonb_agg(t order by t.is_owner desc, t.added_at), '[]'::jsonb)
		from (
			select h.id as user_id, h.display_name, h.avatar_path, h.kind,
				h.verified_at is not null as verified, true as is_owner, c.created_at as added_at
			from public.campaigns c join public.hosts h on h.id = c.host_id
			where c.id = p_campaign_id
			union all
			select h.id, h.display_name, h.avatar_path, h.kind,
				h.verified_at is not null, false, ch.created_at
			from public.campaign_hosts ch join public.hosts h on h.id = ch.user_id
			where ch.campaign_id = p_campaign_id
		) t)
	else null end;
$$;

-- ... and the co-hosts' public faces, for "Hosted by X with Y and Z".
create function public.campaign_cohosts_public(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
	select coalesce(jsonb_agg(jsonb_build_object(
		'display_name', h.display_name, 'avatar_path', h.avatar_path, 'kind', h.kind,
		'verified', h.verified_at is not null) order by ch.created_at), '[]'::jsonb)
	from public.campaigns c
	join public.campaign_hosts ch on ch.campaign_id = c.id
	join public.hosts h on h.id = ch.user_id
	where c.slug = p_slug and public.campaign_is_public(c.status);
$$;

-- Campaigns the signed-in user helps run (not owns), for their dashboard.
create function public.my_cohosted_campaign_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
	select campaign_id from public.campaign_hosts where user_id = auth.uid();
$$;

-- Co-hosts hear about new gifts too (in the app; the owner also gets email).
create function private.on_report_event_notify_cohosts() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
	r public.transfer_reports;
	c public.campaigns;
	ch record;
begin
	if new.event_type not in ('report_submitted', 'clarification_answered') then
		return null;
	end if;
	select * into r from public.transfer_reports where id = new.report_id;
	select * into c from public.campaigns where id = r.campaign_id;
	for ch in select user_id from public.campaign_hosts where campaign_id = c.id loop
		perform private.notify_user(ch.user_id, new.event_type,
			case when new.event_type = 'report_submitted'
				then 'New gift reported: ' || private.fmt_bsd(r.reported_cents)
				else 'A donor answered a question' end,
			'On "' || c.title || '". Check the account, then confirm it in ChipIn.',
			'/c/' || c.slug || '/host', c.id, r.id, false,
			'evt:' || new.id || ':cohost:' || ch.user_id);
	end loop;
	return null;
end;
$$;

create trigger report_events_notify_cohosts
	after insert on public.report_events
	for each row execute function private.on_report_event_notify_cohosts();

revoke all on function public.host_create_cohost_invite(uuid) from public;
revoke all on function public.cohost_invite_preview(text) from public;
revoke all on function public.accept_cohost_invite(text, text) from public;
revoke all on function public.remove_cohost(uuid, uuid) from public;
revoke all on function public.host_revoke_cohost_invites(uuid) from public;
revoke all on function public.campaign_team(uuid) from public;
revoke all on function public.campaign_cohosts_public(text) from public;
revoke all on function public.my_cohosted_campaign_ids() from public;
grant execute on function public.host_create_cohost_invite(uuid) to authenticated;
grant execute on function public.cohost_invite_preview(text) to anon, authenticated;
grant execute on function public.accept_cohost_invite(text, text) to authenticated;
grant execute on function public.remove_cohost(uuid, uuid) to authenticated;
grant execute on function public.host_revoke_cohost_invites(uuid) to authenticated;
grant execute on function public.campaign_team(uuid) to authenticated;
grant execute on function public.campaign_cohosts_public(text) to anon, authenticated;
grant execute on function public.my_cohosted_campaign_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Team pages
-- ---------------------------------------------------------------------------

alter table public.campaigns add column allow_team_pages boolean not null default false;
grant update (allow_team_pages) on public.campaigns to authenticated;

create table public.team_pages (
	id uuid primary key default gen_random_uuid(),
	campaign_id uuid not null references public.campaigns (id) on delete cascade,
	slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$'),
	owner_id uuid not null references auth.users (id) on delete cascade,
	display_name text not null check (char_length(btrim(display_name)) between 2 and 80),
	title text not null check (char_length(btrim(title)) between 5 and 100),
	story text not null default '' check (char_length(story) <= 1500),
	goal_cents bigint not null check (goal_cents between 2500 and 100000000),
	hidden_at timestamptz,
	hidden_by uuid references auth.users (id) on delete set null,
	created_at timestamptz not null default now()
);

create index team_pages_campaign_idx on public.team_pages (campaign_id);
create index team_pages_owner_idx on public.team_pages (owner_id);

alter table public.team_pages enable row level security;
-- No direct table access: everything goes through the functions below.

alter table public.transfer_reports
	add column team_page_id uuid references public.team_pages (id) on delete set null;
create index transfer_reports_team_idx on public.transfer_reports (team_page_id)
	where team_page_id is not null;

-- Confirmed gifts through a page: the same rule as the campaign total.
create function private.team_page_raised(p_page uuid) returns bigint
language sql stable set search_path = '' as $$
	select coalesce(sum(m.amount_cents), 0)::bigint
	from public.transfer_matches m
	join public.transfer_reports r on r.id = m.report_id
	where r.team_page_id = p_page and m.status = 'active';
$$;

create function private.team_page_json(p public.team_pages) returns jsonb
language sql stable set search_path = '' as $$
	select jsonb_build_object(
		'id', p.id,
		'slug', p.slug,
		'title', p.title,
		'story', p.story,
		'goal_cents', p.goal_cents,
		'display_name', p.display_name,
		'avatar_path', (select h.avatar_path from public.hosts h where h.id = p.owner_id),
		'raised_cents', private.team_page_raised(p.id),
		'gift_count', (select count(distinct m.report_id) from public.transfer_matches m
			join public.transfer_reports r on r.id = m.report_id
			where r.team_page_id = p.id and m.status = 'active'),
		'hidden', p.hidden_at is not null,
		'created_at', p.created_at
	);
$$;

-- Signed in: start a page for a campaign that allows them. Returns the slug.
create function public.create_team_page(p_campaign_slug text, p_display_name text,
	p_title text, p_story text, p_goal_cents bigint) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
	c public.campaigns;
	v_base text;
	v_slug text;
begin
	if auth.uid() is null then
		perform private.fail('sign_in_first');
	end if;
	select * into c from public.campaigns where slug = p_campaign_slug;
	if not found or c.status <> 'active' or not c.allow_team_pages then
		perform private.fail('team_pages_closed');
	end if;
	if (select count(*) from public.team_pages t
		where t.owner_id = auth.uid() and t.campaign_id = c.id) >= 3 then
		perform private.fail('too_many_team_pages');
	end if;
	if (select count(*) from public.team_pages t
		where t.owner_id = auth.uid() and t.created_at > now() - interval '1 day') >= 5 then
		perform private.fail('rate_limited');
	end if;
	if p_title is null or char_length(btrim(p_title)) not between 5 and 100 then
		perform private.fail('bad_title');
	end if;
	v_base := left(trim(both '-' from regexp_replace(lower(btrim(p_title)), '[^a-z0-9]+', '-', 'g')), 48);
	if char_length(v_base) < 3 then
		v_base := 'team';
	end if;
	v_slug := v_base || '-' || substr(md5(gen_random_uuid()::text), 1, 5);
	perform private.ensure_host_row(p_display_name);
	insert into public.team_pages (campaign_id, slug, owner_id, display_name, title, story, goal_cents)
	values (c.id, v_slug, auth.uid(), btrim(p_display_name), btrim(p_title),
		btrim(coalesce(p_story, '')), p_goal_cents);
	return v_slug;
end;
$$;

-- The page's owner edits their words and goal.
create function public.update_team_page(p_slug text, p_title text, p_story text, p_goal_cents bigint)
returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
	update public.team_pages set
		title = btrim(p_title), story = btrim(coalesce(p_story, '')), goal_cents = p_goal_cents
	where slug = p_slug and owner_id = auth.uid();
	if not found then
		perform private.fail('team_page_not_found');
	end if;
	return true;
end;
$$;

-- The campaign's team (or an admin) hides or restores a page. A hidden page
-- can't be opened or given through; gifts already made through it still count.
create function public.host_set_team_page_hidden(p_page_id uuid, p_hidden boolean) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
	t public.team_pages;
begin
	select * into t from public.team_pages where id = p_page_id;
	if not found or not (public.is_campaign_team(t.campaign_id) or public.is_admin()) then
		perform private.fail('team_page_not_found');
	end if;
	update public.team_pages set
		hidden_at = case when p_hidden then coalesce(hidden_at, now()) end,
		hidden_by = case when p_hidden then auth.uid() end
	where id = p_page_id;
	return true;
end;
$$;

-- One team page, with its campaign. Null when hidden or the campaign is not public.
create function public.team_page(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
	select private.team_page_json(t) || jsonb_build_object(
		'campaign', jsonb_build_object(
			'slug', c.slug, 'title', c.title, 'status', c.status,
			'cover_image', c.cover_image, 'cover_alt', c.cover_alt,
			'host_display_name', c.host_display_name, 'host_verified', c.host_verified,
			'host_avatar_path', c.host_avatar_path, 'host_kind', c.host_kind,
			'goal_cents', c.goal_cents, 'attested_cents', c.attested_cents),
		'is_mine', t.owner_id = auth.uid())
	from public.team_pages t
	join public.campaigns c on c.id = t.campaign_id
	where t.slug = p_slug and public.campaign_is_public(c.status)
		and (t.hidden_at is null or t.owner_id = auth.uid() or public.is_campaign_team(c.id));
$$;

-- All visible pages for a campaign, most raised first. The campaign's team
-- also sees hidden ones, so they can restore them.
create function public.campaign_team_pages(p_campaign_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
	select coalesce(jsonb_agg(j order by (j ->> 'raised_cents')::bigint desc, j ->> 'created_at'),
		'[]'::jsonb)
	from (
		select private.team_page_json(t) as j
		from public.team_pages t
		join public.campaigns c on c.id = t.campaign_id
		where c.slug = p_campaign_slug and public.campaign_is_public(c.status)
			and (t.hidden_at is null or public.is_campaign_team(c.id) or public.is_admin())
		limit 50
	) s;
$$;

-- Right after reporting a gift through a team page, the donor's browser tags
-- the report with that page, using its private status token. Only once, only
-- within two hours, and only for a page of the same campaign.
create function public.donor_attribute_team_page(p_token text, p_team_slug text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
	r public.transfer_reports;
	t public.team_pages;
begin
	r := private.report_for_token(p_token, true);
	if r.id is null or r.team_page_id is not null or r.created_at < now() - interval '2 hours' then
		return false;
	end if;
	select * into t from public.team_pages
	where slug = p_team_slug and campaign_id = r.campaign_id and hidden_at is null;
	if not found then
		return false;
	end if;
	update public.transfer_reports set team_page_id = t.id where id = r.id;
	return true;
end;
$$;

-- The signed-in user's own pages, for their dashboard.
create function public.my_team_pages() returns jsonb
language sql stable security definer set search_path = '' as $$
	select coalesce(jsonb_agg(private.team_page_json(t) || jsonb_build_object(
		'campaign_slug', c.slug, 'campaign_title', c.title) order by t.created_at desc), '[]'::jsonb)
	from public.team_pages t join public.campaigns c on c.id = t.campaign_id
	where t.owner_id = auth.uid();
$$;

revoke all on function private.team_page_raised(uuid) from public;
revoke all on function private.team_page_json(public.team_pages) from public;
revoke all on function public.create_team_page(text, text, text, text, bigint) from public;
revoke all on function public.update_team_page(text, text, text, bigint) from public;
revoke all on function public.host_set_team_page_hidden(uuid, boolean) from public;
revoke all on function public.team_page(text) from public;
revoke all on function public.campaign_team_pages(text) from public;
revoke all on function public.donor_attribute_team_page(text, text) from public;
revoke all on function public.my_team_pages() from public;
grant execute on function public.create_team_page(text, text, text, text, bigint) to authenticated;
grant execute on function public.update_team_page(text, text, text, bigint) to authenticated;
grant execute on function public.host_set_team_page_hidden(uuid, boolean) to authenticated;
grant execute on function public.team_page(text) to anon, authenticated;
grant execute on function public.campaign_team_pages(text) to anon, authenticated;
grant execute on function public.donor_attribute_team_page(text, text) to anon, authenticated;
grant execute on function public.my_team_pages() to authenticated;
