-- ChipIn safety layer:
--   1. Host attestation before a campaign can be submitted
--   2. Community reports with automatic pause
--   3. Host ID + selfie verification, reviewed by the owner (or an agent that
--      can approve or flag, never reject), with images deleted after decision
--   4. An append-only log of every admin and system safety action

-- 0. Roles and shared helpers ------------------------------------------------
alter table public.admins add column role text not null default 'owner'
	check (role in ('owner', 'agent'));

-- Full admin powers are owner-only; the review agent gets reviewer powers only.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
	select exists (select 1 from public.admins a where a.user_id = auth.uid() and a.role = 'owner');
$$;

create function public.is_reviewer()
returns boolean language sql stable security definer set search_path = '' as $$
	select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;
revoke all on function public.is_reviewer() from public, anon;
grant execute on function public.is_reviewer() to authenticated;

create table private.app_secrets (
	name text primary key,
	value text not null
);
alter table private.app_secrets enable row level security;
revoke all on private.app_secrets from public, anon, authenticated;
insert into private.app_secrets values ('report_salt', encode(extensions.gen_random_bytes(32), 'hex'));

-- Who is asking, without storing raw IP addresses.
create function private.requester_fingerprint()
returns text language plpgsql stable security definer set search_path = '' as $$
declare
	h json;
	ip text;
	salt text;
begin
	if auth.uid() is not null then
		return 'u:' || auth.uid()::text;
	end if;
	begin
		h := current_setting('request.headers', true)::json;
	exception when others then
		h := null;
	end;
	ip := btrim(split_part(coalesce(h ->> 'x-forwarded-for', h ->> 'cf-connecting-ip', ''), ',', 1));
	select value into salt from private.app_secrets where name = 'report_salt';
	return 'a:' || encode(extensions.digest(salt || '|' || ip || '|' || coalesce(h ->> 'user-agent', ''), 'sha256'), 'hex');
end;
$$;

-- Append-only safety log.
create table public.admin_actions (
	id bigint generated always as identity primary key,
	actor_kind public.actor_kind not null,
	actor_id uuid,
	action text not null check (action ~ '^[a-z_]{3,48}$'),
	target_type text not null check (target_type in ('campaign', 'host', 'verification', 'campaign_report')),
	target_id uuid not null,
	reason text not null default '' check (char_length(reason) <= 2000),
	details jsonb not null default '{}'::jsonb,
	created_at timestamptz not null default now()
);
create index admin_actions_target_idx on public.admin_actions (target_type, target_id, created_at desc);
alter table public.admin_actions enable row level security;
create policy admin_actions_owner_read on public.admin_actions for select to authenticated using (public.is_admin());
revoke all on public.admin_actions from anon, authenticated;
grant select on public.admin_actions to authenticated;
create trigger admin_actions_append_only before update or delete on public.admin_actions
	for each row execute function public.forbid_mutation();

create function private.log_admin_action(p_actor public.actor_kind, p_action text, p_target_type text,
	p_target uuid, p_reason text, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
	insert into public.admin_actions (actor_kind, actor_id, action, target_type, target_id, reason, details)
	values (p_actor, auth.uid(), p_action, p_target_type, p_target, left(coalesce(p_reason, ''), 2000),
		coalesce(p_details, '{}'::jsonb));
$$;

create function private.notify_owners(p_kind text, p_title text, p_body text, p_link text,
	p_campaign uuid, p_email boolean, p_dedupe text, p_cta_label text, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
	a record;
begin
	for a in select ad.user_id from public.admins ad where ad.role = 'owner' loop
		perform private.notify_user(a.user_id, p_kind, p_title, p_body, p_link, p_campaign, null,
			p_email, p_dedupe || ':' || a.user_id, p_cta_label, p_data);
	end loop;
end;
$$;

-- 1. Host attestation --------------------------------------------------------
create function private.attestation_text(p_version text)
returns text language sql immutable set search_path = '' as $$
	select case p_version
		when 'v1' then 'I confirm this campaign is for a real cause, everything I have shared is true, '
			|| 'and the money raised will be used as I have described. I understand that ChipIn never holds '
			|| 'or moves donations, does not check how funds are spent, and may pause or remove a campaign '
			|| 'and keep a record of it if it is reported or found to be false.'
	end;
$$;

create function public.attestation_statement()
returns jsonb language sql stable set search_path = '' as $$
	select jsonb_build_object('version', 'v1', 'text', private.attestation_text('v1'));
$$;
grant execute on function public.attestation_statement() to anon, authenticated;

create table public.campaign_attestations (
	id bigint generated always as identity primary key,
	campaign_id uuid not null references public.campaigns(id),
	host_id uuid not null references auth.users(id),
	statement_version text not null,
	statement text not null,
	requester text not null,
	created_at timestamptz not null default now()
);
create index campaign_attestations_campaign_idx on public.campaign_attestations (campaign_id, created_at desc);
alter table public.campaign_attestations enable row level security;
create policy campaign_attestations_read on public.campaign_attestations for select to authenticated
	using (host_id = (select auth.uid()) or public.is_admin());
revoke all on public.campaign_attestations from anon, authenticated;
grant select on public.campaign_attestations to authenticated;
create trigger campaign_attestations_append_only before update or delete on public.campaign_attestations
	for each row execute function public.forbid_mutation();

create function public.host_attest_campaign(p_campaign_id uuid, p_version text default 'v1')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
	c public.campaigns;
	t text := private.attestation_text(p_version);
begin
	if t is null then
		perform private.fail('unknown_statement_version');
	end if;
	select * into c from public.campaigns where id = p_campaign_id and host_id = auth.uid();
	if not found then
		perform private.fail('campaign_not_found');
	end if;
	if c.status not in ('draft', 'rejected') then
		perform private.fail('transition_not_allowed', c.status::text || ' -> attest');
	end if;
	insert into public.campaign_attestations (campaign_id, host_id, statement_version, statement, requester)
	values (c.id, auth.uid(), p_version, t, private.requester_fingerprint());
	return jsonb_build_object('campaign_id', c.id, 'version', p_version, 'attested_at', now());
end;
$$;
revoke all on function public.host_attest_campaign(uuid, text) from public, anon;
grant execute on function public.host_attest_campaign(uuid, text) to authenticated;

-- Submitting now requires a fresh attestation (made after the last edit).
create or replace function public.host_submit_campaign(p_campaign_id uuid)
returns campaign_status language plpgsql security definer set search_path = '' as $$
declare
	c public.campaigns;
begin
	select * into c from public.campaigns where id = p_campaign_id and host_id = auth.uid() for update;
	if not found then
		perform private.fail('campaign_not_found');
	end if;
	if c.status not in ('draft', 'rejected') then
		perform private.fail('transition_not_allowed', c.status::text || ' -> submitted');
	end if;
	if not exists (select 1 from public.receiving_accounts a
		where a.campaign_id = c.id and a.retired_at is null) then
		perform private.fail('needs_receiving_account');
	end if;
	if not exists (select 1 from public.campaign_attestations t
		where t.campaign_id = c.id and t.host_id = auth.uid() and t.created_at >= c.updated_at) then
		perform private.fail('attestation_required');
	end if;
	perform private.set_campaign_status(c.id, 'submitted', 'host', 'Submitted for review');
	return 'submitted';
end;
$$;

-- 2. Community reports -------------------------------------------------------
create table public.campaign_reports (
	id uuid primary key default gen_random_uuid(),
	campaign_id uuid not null references public.campaigns(id),
	reason text not null check (reason in ('scam_or_fraud', 'impersonation', 'misleading',
		'not_a_real_need', 'prohibited_purpose', 'offensive', 'other')),
	details text not null default '' check (char_length(details) <= 1000),
	contact text not null default '' check (char_length(contact) <= 120),
	reporter text not null,
	status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
	resolution_note text not null default '' check (char_length(resolution_note) <= 1000),
	resolved_by uuid references auth.users(id),
	resolved_at timestamptz,
	created_at timestamptz not null default now()
);
create index campaign_reports_campaign_idx on public.campaign_reports (campaign_id, status, created_at desc);
create index campaign_reports_reporter_idx on public.campaign_reports (reporter, created_at desc);
alter table public.campaign_reports enable row level security;
create policy campaign_reports_owner_read on public.campaign_reports for select to authenticated using (public.is_admin());
revoke all on public.campaign_reports from anon, authenticated;
grant select on public.campaign_reports to authenticated;

create function private.report_reason_label(p_reason text)
returns text language sql immutable set search_path = '' as $$
	select case p_reason
		when 'scam_or_fraud' then 'Scam or fraud'
		when 'impersonation' then 'Pretending to be someone else'
		when 'misleading' then 'Misleading or false information'
		when 'not_a_real_need' then 'Not a real need'
		when 'prohibited_purpose' then 'Not allowed on ChipIn (for example a party)'
		when 'offensive' then 'Offensive content'
		else 'Other' end;
$$;

create function public.report_campaign(p_slug text, p_reason text, p_details text default '',
	p_contact text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
	c public.campaigns;
	who text := private.requester_fingerprint();
	rid uuid;
	reporters integer;
	auto_paused boolean := false;
begin
	select * into c from public.campaigns where slug = p_slug for update;
	if not found or c.status not in ('active', 'paused', 'goal_met') then
		perform private.fail('campaign_not_found');
	end if;
	if p_reason is null or p_reason not in ('scam_or_fraud', 'impersonation', 'misleading',
		'not_a_real_need', 'prohibited_purpose', 'offensive', 'other') then
		perform private.fail('bad_reason');
	end if;
	if p_reason = 'other' and char_length(btrim(coalesce(p_details, ''))) < 10 then
		perform private.fail('details_required');
	end if;
	if c.host_id = auth.uid() then
		perform private.fail('cannot_report_own_campaign');
	end if;
	-- One open report per person per campaign; at most 5 reports a day per person.
	if exists (select 1 from public.campaign_reports r
		where r.campaign_id = c.id and r.reporter = who and r.status = 'open') then
		return jsonb_build_object('received', true, 'duplicate', true);
	end if;
	if (select count(*) from public.campaign_reports r
		where r.reporter = who and r.created_at > now() - interval '1 day') >= 5 then
		perform private.fail('rate_limited');
	end if;

	insert into public.campaign_reports (campaign_id, reason, details, contact, reporter)
	values (c.id, p_reason, left(btrim(coalesce(p_details, '')), 1000),
		left(btrim(coalesce(p_contact, '')), 120), who)
	returning id into rid;

	-- Three different people reporting within a week pauses the campaign until reviewed.
	select count(distinct r.reporter) into reporters from public.campaign_reports r
	where r.campaign_id = c.id and r.status = 'open' and r.created_at > now() - interval '7 days';
	if reporters >= 3 and c.status = 'active' then
		perform private.set_campaign_status(c.id, 'paused', 'system',
			'Paused automatically after several community reports while ChipIn reviews it.');
		perform private.log_admin_action('system', 'auto_paused', 'campaign', c.id,
			'Reached ' || reporters || ' community reports in 7 days', jsonb_build_object('reports', reporters));
		auto_paused := true;
	end if;

	perform private.notify_owners('campaign_reported',
		case when auto_paused then 'Campaign auto-paused after reports' else 'A campaign was reported' end,
		'"' || c.title || '" by ' || c.host_display_name || ' was reported: '
			|| private.report_reason_label(p_reason) || '. ' || reporters || ' open report(s) this week.',
		'/admin/reports?campaign=' || c.id, c.id, true, 'crep:' || rid, 'Review reports',
		private.campaign_email_data(c) || jsonb_build_object(
			'quote', nullif(btrim(coalesce(p_details, '')), ''),
			'quote_by', private.report_reason_label(p_reason),
			'headline', case when auto_paused then 'Campaign auto-paused' else 'A campaign was reported' end));

	return jsonb_build_object('received', true, 'duplicate', false);
end;
$$;
revoke all on function public.report_campaign(text, text, text, text) from public;
grant execute on function public.report_campaign(text, text, text, text) to anon, authenticated;

create function public.admin_list_campaign_reports(p_status text default 'open')
returns table(id uuid, campaign_id uuid, campaign_title text, campaign_slug text, campaign_status campaign_status,
	host_display_name text, reason text, reason_label text, details text, contact text,
	status text, resolution_note text, created_at timestamptz, open_reports_for_campaign bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
	if not public.is_admin() then
		perform private.fail('not_allowed');
	end if;
	return query
	select r.id, c.id, c.title, c.slug, c.status, c.host_display_name, r.reason,
		private.report_reason_label(r.reason), r.details, r.contact, r.status, r.resolution_note, r.created_at,
		(select count(*) from public.campaign_reports r2 where r2.campaign_id = c.id and r2.status = 'open')
	from public.campaign_reports r join public.campaigns c on c.id = r.campaign_id
	where p_status is null or r.status = p_status
	order by r.created_at desc
	limit 500;
end;
$$;

create function public.admin_resolve_campaign_reports(p_campaign_id uuid, p_outcome text, p_note text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
	n integer;
begin
	if not public.is_admin() then
		perform private.fail('not_allowed');
	end if;
	if p_outcome not in ('dismissed', 'actioned') then
		perform private.fail('bad_outcome');
	end if;
	if p_note is null or char_length(btrim(p_note)) not between 3 and 1000 then
		perform private.fail('reason_required');
	end if;
	update public.campaign_reports set status = p_outcome, resolution_note = btrim(p_note),
		resolved_by = auth.uid(), resolved_at = now()
	where campaign_id = p_campaign_id and status = 'open';
	get diagnostics n = row_count;
	perform private.log_admin_action('admin', 'reports_' || p_outcome, 'campaign', p_campaign_id,
		btrim(p_note), jsonb_build_object('reports', n));
	return n;
end;
$$;

-- Admin status changes (takedowns, reinstatements) also land in the safety log.
create or replace function public.admin_set_campaign_status(p_campaign_id uuid, p_to campaign_status, p_reason text)
returns campaign_status language plpgsql security definer set search_path = '' as $$
declare
	c public.campaigns;
begin
	if not public.is_admin() then
		perform private.fail('not_allowed');
	end if;
	select * into c from public.campaigns where id = p_campaign_id for update;
	if not found then
		perform private.fail('campaign_not_found');
	end if;
	if not (
		(c.status = 'submitted' and p_to in ('under_review', 'active', 'rejected'))
		or (c.status = 'under_review' and p_to in ('active', 'rejected'))
		or (c.status = 'active' and p_to in ('paused', 'goal_met', 'expired'))
		or (c.status = 'paused' and p_to in ('active', 'expired', 'withdrawn'))
		or (c.status in ('goal_met', 'expired', 'withdrawn') and p_to = 'closed')
	) then
		perform private.fail('transition_not_allowed', c.status::text || ' -> ' || p_to::text);
	end if;
	if p_to = 'active' and not exists (select 1 from public.receiving_accounts a
		where a.campaign_id = c.id and a.retired_at is null) then
		perform private.fail('needs_receiving_account');
	end if;
	if p_reason is null or char_length(btrim(p_reason)) not between 3 and 2000 then
		perform private.fail('reason_required');
	end if;
	perform private.set_campaign_status(c.id, p_to, 'admin', btrim(p_reason));
	perform private.log_admin_action('admin', 'campaign_' || p_to::text, 'campaign', c.id, btrim(p_reason),
		jsonb_build_object('from', c.status, 'to', p_to));
	return p_to;
end;
$$;

-- 3. Host verification -------------------------------------------------------
alter table public.hosts add column verified_at timestamptz;
alter table public.campaigns add column host_verified boolean not null default false;

-- New campaigns inherit the host's badge.
create or replace function private.on_campaign_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
	if auth.uid() is not null and not public.is_admin() then
		new.host_id := auth.uid();
	end if;
	new.status := 'draft';
	new.attested_cents := 0;
	new.accounts_version := 1;
	new.published_at := null;
	new.host_verified := coalesce((select h.verified_at is not null from public.hosts h where h.id = new.host_id), false);
	return new;
end;
$$;

create table public.host_verifications (
	id uuid primary key default gen_random_uuid(),
	host_id uuid not null references public.hosts(id),
	id_type text not null check (id_type in ('passport', 'drivers_licence', 'voter_card', 'other_government_id')),
	status text not null default 'collecting'
		check (status in ('collecting', 'pending', 'flagged', 'approved', 'rejected', 'abandoned')),
	id_path text not null unique,
	selfie_path text not null unique,
	slot_expires_at timestamptz not null,
	submitted_at timestamptz,
	agent_grade jsonb not null default '{}'::jsonb check (jsonb_typeof(agent_grade) = 'object'),
	decided_at timestamptz,
	decided_by uuid references auth.users(id),
	decision_note text not null default '' check (char_length(decision_note) <= 1000),
	purge_after timestamptz,
	purged_at timestamptz,
	created_at timestamptz not null default now()
);
create index host_verifications_host_idx on public.host_verifications (host_id, created_at desc);
create index host_verifications_queue_idx on public.host_verifications (status, submitted_at);
alter table public.host_verifications enable row level security;
revoke all on public.host_verifications from anon, authenticated;
-- No table policies: hosts and reviewers read through the functions below.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('host-verifications', 'host-verifications', false, 8388608, array['image/jpeg', 'image/png', 'image/webp']);

create function public.verification_slot_is_open(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
	select exists (
		select 1 from public.host_verifications v
		where v.host_id = auth.uid() and v.status = 'collecting' and v.slot_expires_at > now()
			and (v.id_path = p_path or v.selfie_path = p_path)
	);
$$;

create function public.can_view_verification(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
	select public.is_reviewer() and exists (
		select 1 from public.host_verifications v
		where v.status in ('pending', 'flagged') and v.purged_at is null
			and (v.id_path = p_path or v.selfie_path = p_path)
	);
$$;
revoke all on function public.verification_slot_is_open(text) from public, anon;
revoke all on function public.can_view_verification(text) from public, anon;
grant execute on function public.verification_slot_is_open(text) to authenticated;
grant execute on function public.can_view_verification(text) to authenticated;

create policy host_verifications_upload on storage.objects for insert to authenticated
	with check (bucket_id = 'host-verifications' and public.verification_slot_is_open(name));
create policy host_verifications_reviewer_read on storage.objects for select to authenticated
	using (bucket_id = 'host-verifications' and public.can_view_verification(name));

create function public.host_start_verification(p_id_type text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
	vid uuid := gen_random_uuid();
	base text;
begin
	if not exists (select 1 from public.hosts h where h.id = auth.uid()) then
		perform private.fail('not_a_host');
	end if;
	if exists (select 1 from public.hosts h where h.id = auth.uid() and h.verified_at is not null) then
		perform private.fail('already_verified');
	end if;
	if exists (select 1 from public.host_verifications v
		where v.host_id = auth.uid() and v.status in ('pending', 'flagged')) then
		perform private.fail('verification_in_review');
	end if;
	if (select count(*) from public.host_verifications v
		where v.host_id = auth.uid() and v.created_at > now() - interval '1 day') >= 5 then
		perform private.fail('rate_limited');
	end if;
	if p_id_type is null or p_id_type not in ('passport', 'drivers_licence', 'voter_card', 'other_government_id') then
		perform private.fail('bad_id_type');
	end if;
	update public.host_verifications set status = 'abandoned', purge_after = now()
	where host_id = auth.uid() and status = 'collecting';
	base := auth.uid()::text || '/' || vid::text || '/';
	insert into public.host_verifications (id, host_id, id_type, id_path, selfie_path, slot_expires_at)
	values (vid, auth.uid(), p_id_type, base || 'id-' || gen_random_uuid(), base || 'selfie-' || gen_random_uuid(),
		now() + interval '30 minutes');
	return jsonb_build_object('verification_id', vid,
		'id_upload_path', (select id_path from public.host_verifications where id = vid),
		'selfie_upload_path', (select selfie_path from public.host_verifications where id = vid),
		'upload_before', now() + interval '30 minutes');
end;
$$;

create function public.host_submit_verification(p_verification_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
	v public.host_verifications;
	h public.hosts;
begin
	select * into v from public.host_verifications where id = p_verification_id and host_id = auth.uid() for update;
	if not found then
		perform private.fail('verification_not_found');
	end if;
	if v.status <> 'collecting' then
		perform private.fail('transition_not_allowed', v.status || ' -> pending');
	end if;
	if v.slot_expires_at < now() then
		perform private.fail('upload_window_closed');
	end if;
	if not exists (select 1 from storage.objects o where o.bucket_id = 'host-verifications' and o.name = v.id_path)
		or not exists (select 1 from storage.objects o where o.bucket_id = 'host-verifications' and o.name = v.selfie_path) then
		perform private.fail('photos_missing');
	end if;
	update public.host_verifications set status = 'pending', submitted_at = now() where id = v.id;
	select * into h from public.hosts where id = v.host_id;
	perform private.log_admin_action('host', 'verification_submitted', 'verification', v.id, '',
		jsonb_build_object('id_type', v.id_type));
	perform private.notify_owners('verification_submitted', 'Host verification waiting for review',
		h.display_name || ' uploaded their ID and selfie for the Verified host badge.',
		'/admin/verifications/' || v.id, null, true, 'ver:' || v.id, 'Review verification',
		jsonb_build_object('host_name', h.display_name, 'headline', 'New verification to review'));
	return jsonb_build_object('verification_id', v.id, 'status', 'pending');
end;
$$;

create function public.host_verification_status()
returns jsonb language sql stable security definer set search_path = '' as $$
	select jsonb_build_object(
		'verified', h.verified_at is not null,
		'verified_at', h.verified_at,
		'latest', (select jsonb_build_object('id', v.id, 'status',
				case when v.status = 'flagged' then 'pending' else v.status end,
				'id_type', v.id_type, 'submitted_at', v.submitted_at, 'decided_at', v.decided_at,
				'note', case when v.status = 'rejected' then v.decision_note else '' end)
			from public.host_verifications v where v.host_id = h.id
			order by v.created_at desc limit 1))
	from public.hosts h where h.id = auth.uid();
$$;

create function public.admin_list_verifications(p_status text default 'pending')
returns table(id uuid, host_id uuid, host_name text, host_email text, host_phone text, id_type text,
	status text, id_path text, selfie_path text, submitted_at timestamptz, agent_grade jsonb,
	decision_note text, live_campaigns bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
	if not public.is_reviewer() then
		perform private.fail('not_allowed');
	end if;
	return query
	select v.id, h.id, h.display_name, u.email::text, h.phone, v.id_type, v.status, v.id_path, v.selfie_path,
		v.submitted_at, v.agent_grade, v.decision_note,
		(select count(*) from public.campaigns c where c.host_id = h.id and c.status in ('active', 'paused'))
	from public.host_verifications v
	join public.hosts h on h.id = v.host_id
	join auth.users u on u.id = h.id
	where (p_status is null and v.status in ('pending', 'flagged')) or v.status = p_status
	order by v.submitted_at nulls last
	limit 200;
end;
$$;

-- Owner: approve or reject. Agent: approve (clear-cut) or flag for the owner. Never reject.
create function public.review_verification(p_verification_id uuid, p_decision text, p_note text default '',
	p_grade jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
	v public.host_verifications;
	h public.hosts;
	my_role text;
	actor public.actor_kind;
begin
	select a.role into my_role from public.admins a where a.user_id = auth.uid();
	if my_role is null then
		perform private.fail('not_allowed');
	end if;
	actor := 'admin';
	if p_decision not in ('approve', 'reject', 'flag') then
		perform private.fail('bad_decision');
	end if;
	if my_role = 'agent' and p_decision = 'reject' then
		perform private.fail('agent_cannot_reject');
	end if;
	if my_role = 'owner' and p_decision = 'flag' then
		perform private.fail('owner_decides');
	end if;
	if p_grade is not null and jsonb_typeof(p_grade) <> 'object' then
		perform private.fail('bad_grade');
	end if;
	select * into v from public.host_verifications where id = p_verification_id for update;
	if not found then
		perform private.fail('verification_not_found');
	end if;
	if not (v.status = 'pending' or (v.status = 'flagged' and my_role = 'owner')) then
		perform private.fail('transition_not_allowed', v.status || ' -> ' || p_decision);
	end if;
	if p_decision in ('reject', 'flag') and char_length(btrim(coalesce(p_note, ''))) < 5 then
		perform private.fail('reason_required');
	end if;
	select * into h from public.hosts where id = v.host_id;

	if p_decision = 'flag' then
		update public.host_verifications set status = 'flagged',
			agent_grade = coalesce(p_grade, '{}'::jsonb) || jsonb_build_object('flag_note', btrim(p_note), 'flagged_at', now())
		where id = v.id;
		perform private.log_admin_action(actor, 'verification_flagged', 'verification', v.id, btrim(p_note),
			jsonb_build_object('by_role', my_role, 'grade', p_grade));
		perform private.notify_owners('verification_flagged', 'Verification flagged for you',
			'Your review agent flagged ' || h.display_name || '''s ID check for a closer look.',
			'/admin/verifications/' || v.id, null, true, 'verflag:' || v.id, 'Review verification',
			jsonb_build_object('quote', btrim(p_note), 'quote_by', 'Review agent', 'host_name', h.display_name));
		return jsonb_build_object('status', 'flagged');
	end if;

	update public.host_verifications set
		status = case p_decision when 'approve' then 'approved' else 'rejected' end,
		agent_grade = case when p_grade is null then agent_grade else agent_grade || p_grade end,
		decided_at = now(), decided_by = auth.uid(), decision_note = left(btrim(coalesce(p_note, '')), 1000),
		purge_after = now()
	where id = v.id;
	perform private.log_admin_action(actor, 'verification_' || p_decision || 'd', 'verification', v.id,
		btrim(coalesce(p_note, '')), jsonb_build_object('by_role', my_role, 'host_id', h.id, 'grade', p_grade));

	if p_decision = 'approve' then
		update public.hosts set verified_at = now() where id = h.id;
		update public.campaigns set host_verified = true where host_id = h.id;
		perform private.notify_user(h.id, 'verification_approved', 'You are now a Verified host',
			'Your ID check is complete and the Verified host badge now shows on your campaigns. '
				|| 'Your ID photos have been deleted.',
			'/host', null, null, true, 'verok:' || v.id, 'Go to your dashboard',
			jsonb_build_object('host_name', h.display_name));
	else
		perform private.notify_user(h.id, 'verification_rejected', 'We could not verify your ID yet',
			'Your campaigns stay open, but the Verified host badge needs another try. '
				|| 'Your ID photos have been deleted.',
			'/host/verify', null, null, true, 'verno:' || v.id, 'Try again',
			jsonb_build_object('quote', btrim(p_note), 'quote_by', 'ChipIn review team', 'host_name', h.display_name));
	end if;
	return jsonb_build_object('status', case p_decision when 'approve' then 'approved' else 'rejected' end);
end;
$$;

create function public.admin_revoke_verification(p_host_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
	if not public.is_admin() then
		perform private.fail('not_allowed');
	end if;
	if p_reason is null or char_length(btrim(p_reason)) < 5 then
		perform private.fail('reason_required');
	end if;
	update public.hosts set verified_at = null where id = p_host_id and verified_at is not null;
	if not found then
		perform private.fail('not_verified');
	end if;
	update public.campaigns set host_verified = false where host_id = p_host_id;
	perform private.log_admin_action('admin', 'verification_revoked', 'host', p_host_id, btrim(p_reason));
end;
$$;

-- Purge support for the purge-verifications edge function (service role only).
create function public.verification_files_due_for_purge(p_limit integer default 200)
returns table(id uuid, paths text[])
language sql stable security definer set search_path = '' as $$
	select v.id, array[v.id_path, v.selfie_path] from public.host_verifications v
	where v.purged_at is null and (
		v.purge_after <= now()
		or (v.status = 'collecting' and v.slot_expires_at < now() - interval '1 hour')
	)
	order by v.purge_after nulls first
	limit greatest(1, least(p_limit, 1000));
$$;

create function public.mark_verification_purged(p_id uuid)
returns void language sql security definer set search_path = '' as $$
	update public.host_verifications set purged_at = now(),
		status = case when status = 'collecting' then 'abandoned' else status end
	where id = p_id and purged_at is null;
$$;

-- Grants ---------------------------------------------------------------------
revoke all on function public.report_campaign(text, text, text, text) from public;
grant execute on function public.report_campaign(text, text, text, text) to anon, authenticated;

do $$
declare f text;
begin
	foreach f in array array[
		'public.admin_list_campaign_reports(text)',
		'public.admin_resolve_campaign_reports(uuid, text, text)',
		'public.host_start_verification(text)',
		'public.host_submit_verification(uuid)',
		'public.host_verification_status()',
		'public.admin_list_verifications(text)',
		'public.review_verification(uuid, text, text, jsonb)',
		'public.admin_revoke_verification(uuid, text)'
	] loop
		execute format('revoke all on function %s from public, anon', f);
		execute format('grant execute on function %s to authenticated', f);
	end loop;
	foreach f in array array[
		'public.verification_files_due_for_purge(integer)',
		'public.mark_verification_purged(uuid)'
	] loop
		execute format('revoke all on function %s from public, anon, authenticated', f);
		execute format('grant execute on function %s to service_role', f);
	end loop;
	foreach f in array array[
		'private.requester_fingerprint()',
		'private.log_admin_action(public.actor_kind, text, text, uuid, text, jsonb)',
		'private.notify_owners(text, text, text, text, uuid, boolean, text, text, jsonb)',
		'private.attestation_text(text)',
		'private.report_reason_label(text)'
	] loop
		execute format('revoke all on function %s from public', f);
	end loop;
end $$;
