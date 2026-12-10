-- Verified Organisation tier + receiving bank-account name match check.
--
-- Extends host verification so Bahamian churches, registered NPOs, schools,
-- and community organisations can earn the "Verified organisation" badge with
-- supporting organisation proof alongside an authorised officer's ID + selfie,
-- and lets reviewers record whether the verified legal/organisation name matches
-- the host's active receiving bank account names.
--
-- Security invariants:
-- 1. Badge tier comes from reviewer-controlled `hosts.verified_kind` /
--    `campaigns.host_verified_kind`, NEVER from user-editable `hosts.kind`.
-- 2. Authorised review agents (`public.is_reviewer()`) as well as owners can
--    write verification results via `review_verification()`, while direct host
--    updates to `verified_kind` or `bank_name_matched` are rejected.
-- 3. New campaigns start with `host_bank_matched = false` until their receiving
--    accounts are reviewed, and any receiving-account change invalidates
--    `campaigns.host_bank_matched` and `hosts.bank_name_matched`.

alter table public.hosts
	add column if not exists verified_kind text
		check (verified_kind in ('person', 'organisation')),
	add column if not exists bank_name_matched boolean not null default false;

alter table public.campaigns
	add column if not exists host_verified_kind text
		check (host_verified_kind in ('person', 'organisation')),
	add column if not exists host_bank_matched boolean not null default false;

-- Backfill any hosts/campaigns already verified prior to this migration.
update public.hosts
set verified_kind = 'person'
where verified_at is not null and verified_kind is null;

update public.campaigns
set host_verified_kind = 'person'
where host_verified = true and host_verified_kind is null;

alter table public.host_verifications
	add column if not exists verification_kind text not null default 'person'
		check (verification_kind in ('person', 'organisation')),
	add column if not exists org_name text not null default ''
		check (char_length(org_name) <= 140),
	add column if not exists org_doc_path text unique,
	add column if not exists bank_name_matched boolean not null default false;

-- Restrict authenticated INSERT on public.hosts to editable profile columns so
-- newly registered hosts cannot supply verified_at, verified_kind, or
-- bank_name_matched, and enforce the same invariant in a BEFORE INSERT OR UPDATE
-- trigger while permitting authorised reviewers and internal verification writes.
revoke insert on public.hosts from authenticated;
grant insert (id, display_name, phone, avatar_path, bio, kind) on public.hosts to authenticated;

create or replace function private.protect_host_verification_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
	if auth.uid() is not null
		and not public.is_reviewer()
		and coalesce(current_setting('chipin.verification_write', true), '') <> 'on' then
		if tg_op = 'INSERT' then
			if new.verified_at is not null
				or new.verified_kind is not null
				or new.bank_name_matched is distinct from false then
				perform private.fail('not_allowed');
			end if;
		elsif new.verified_at is distinct from old.verified_at
			or new.verified_kind is distinct from old.verified_kind
			or new.bank_name_matched is distinct from old.bank_name_matched then
			perform private.fail('not_allowed');
		end if;
	end if;
	return new;
end;
$$;

drop trigger if exists hosts_protect_bank_match on public.hosts;
create trigger hosts_protect_bank_match
	before insert or update on public.hosts
	for each row execute function private.protect_host_verification_columns();

-- Mirror host_verified and host_verified_kind onto newly inserted campaigns,
-- but always start host_bank_matched as false until the campaign's accounts
-- are actually reviewed.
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
	select
		coalesce(h.verified_at is not null, false),
		case when h.verified_at is not null then coalesce(h.verified_kind, 'person') else null end,
		h.avatar_path,
		coalesce(h.kind, 'person')
	into new.host_verified, new.host_verified_kind, new.host_avatar_path, new.host_kind
	from public.hosts h where h.id = new.host_id;
	new.host_verified := coalesce(new.host_verified, false);
	new.host_bank_matched := false;
	new.host_kind := coalesce(new.host_kind, 'person');
	return new;
end;
$$;

-- Invalidate bank-name matches whenever a campaign's receiving accounts change.
create or replace function private.on_receiving_accounts_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
	c public.campaigns;
begin
	select * into c from public.campaigns where id = new.campaign_id for update;
	update public.campaigns
	set accounts_version = accounts_version + 1,
		host_bank_matched = false
	where id = c.id;
	perform set_config('chipin.verification_write', 'on', true);
	update public.hosts set bank_name_matched = false where id = c.host_id and bank_name_matched = true;
	if c.status = 'active' then
		insert into public.campaign_events (campaign_id, actor_kind, actor_id, from_status, to_status, reason)
		values (c.id, 'system', auth.uid(), 'active', 'paused',
			'Receiving accounts changed; paused until reviewed again.');
		update public.campaigns set status = 'paused' where id = c.id;
	end if;
	return null;
end;
$$;

-- Include org_doc_path in storage slot + reviewer read guards.
create or replace function public.verification_slot_is_open(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
	select exists (
		select 1 from public.host_verifications v
		where v.host_id = auth.uid() and v.status = 'collecting' and v.slot_expires_at > now()
			and (v.id_path = p_path or v.selfie_path = p_path or v.org_doc_path = p_path)
	);
$$;

create or replace function public.can_view_verification(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
	select public.is_reviewer() and exists (
		select 1 from public.host_verifications v
		where v.status in ('pending', 'flagged') and v.purged_at is null
			and (v.id_path = p_path or v.selfie_path = p_path or v.org_doc_path = p_path)
	);
$$;

-- Start verification: supports individual ('person') and organisation ('organisation').
drop function if exists public.host_start_verification(text);
create function public.host_start_verification(
	p_id_type text,
	p_kind text default 'person',
	p_org_name text default ''
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
	vid uuid := gen_random_uuid();
	base text;
	clean_kind text := coalesce(nullif(btrim(p_kind), ''), 'person');
	clean_org text := left(btrim(coalesce(p_org_name, '')), 140);
	org_path text := null;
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
	if clean_kind not in ('person', 'organisation') then
		perform private.fail('bad_verification_kind');
	end if;
	if clean_kind = 'organisation' and char_length(clean_org) < 2 then
		perform private.fail('org_name_required');
	end if;

	update public.host_verifications set status = 'abandoned', purge_after = now()
	where host_id = auth.uid() and status = 'collecting';

	base := auth.uid()::text || '/' || vid::text || '/';
	if clean_kind = 'organisation' then
		org_path := base || 'org-' || gen_random_uuid();
	end if;

	insert into public.host_verifications (
		id, host_id, id_type, verification_kind, org_name, id_path, selfie_path, org_doc_path, slot_expires_at
	)
	values (
		vid, auth.uid(), p_id_type, clean_kind,
		case when clean_kind = 'organisation' then clean_org else '' end,
		base || 'id-' || gen_random_uuid(),
		base || 'selfie-' || gen_random_uuid(),
		org_path,
		now() + interval '30 minutes'
	);

	return jsonb_build_object(
		'verification_id', vid,
		'verification_kind', clean_kind,
		'id_upload_path', (select id_path from public.host_verifications where id = vid),
		'selfie_upload_path', (select selfie_path from public.host_verifications where id = vid),
		'org_doc_upload_path', org_path,
		'upload_before', now() + interval '30 minutes'
	);
end;
$$;
revoke all on function public.host_start_verification(text, text, text) from public, anon;
grant execute on function public.host_start_verification(text, text, text) to authenticated;

-- Submit verification: also requires org_doc_path when verification_kind = 'organisation'.
create or replace function public.host_submit_verification(p_verification_id uuid)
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
		or not exists (select 1 from storage.objects o where o.bucket_id = 'host-verifications' and o.name = v.selfie_path)
		or (v.org_doc_path is not null and not exists (
			select 1 from storage.objects o where o.bucket_id = 'host-verifications' and o.name = v.org_doc_path
		)) then
		perform private.fail('photos_missing');
	end if;
	update public.host_verifications set status = 'pending', submitted_at = now() where id = v.id;
	select * into h from public.hosts where id = v.host_id;
	perform private.log_admin_action('host', 'verification_submitted', 'verification', v.id, '',
		jsonb_build_object('id_type', v.id_type, 'verification_kind', v.verification_kind));
	perform private.notify_owners('verification_submitted',
		case when v.verification_kind = 'organisation'
			then 'Organisation verification waiting for review'
			else 'Host verification waiting for review' end,
		h.display_name || case when v.verification_kind = 'organisation'
			then ' uploaded organisation proof, ID, and selfie for the Verified organisation badge.'
			else ' uploaded their ID and selfie for the Verified host badge.' end,
		'/admin/verifications/' || v.id, null, true, 'ver:' || v.id, 'Review verification',
		jsonb_build_object('host_name', h.display_name, 'headline', 'New verification to review'));
	return jsonb_build_object('verification_id', v.id, 'status', 'pending');
end;
$$;

-- Host verification status: exposes reviewer-controlled verified_kind and bank_name_matched.
create or replace function public.host_verification_status()
returns jsonb language sql stable security definer set search_path = '' as $$
	select jsonb_build_object(
		'verified', h.verified_at is not null,
		'verified_at', h.verified_at,
		'verified_kind', case when h.verified_at is not null then coalesce(h.verified_kind, 'person') else null end,
		'bank_name_matched', coalesce(h.bank_name_matched, false),
		'latest', (select jsonb_build_object(
				'id', v.id,
				'status', case when v.status = 'flagged' then 'pending' else v.status end,
				'id_type', v.id_type,
				'verification_kind', v.verification_kind,
				'org_name', v.org_name,
				'bank_name_matched', v.bank_name_matched,
				'submitted_at', v.submitted_at,
				'decided_at', v.decided_at,
				'note', case when v.status = 'rejected' then v.decision_note else '' end)
			from public.host_verifications v where v.host_id = h.id
			order by v.created_at desc limit 1))
	from public.hosts h where h.id = auth.uid();
$$;

-- Reviewer queue: exposes organisation details + host active receiving account names and IDs.
drop function if exists public.admin_list_verifications(text);
create function public.admin_list_verifications(p_status text default 'pending')
returns table(
	id uuid, host_id uuid, host_name text, host_email text, host_phone text, id_type text,
	verification_kind text, org_name text, org_doc_path text,
	receiving_account_names text[], receiving_account_ids uuid[],
	status text, id_path text, selfie_path text, submitted_at timestamptz, agent_grade jsonb,
	decision_note text, live_campaigns bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
	if not public.is_reviewer() then
		perform private.fail('not_allowed');
	end if;
	return query
	select
		v.id, h.id, h.display_name, u.email::text, h.phone, v.id_type,
		v.verification_kind, v.org_name, v.org_doc_path,
		coalesce((
			select array_agg(distinct a.account_name order by a.account_name)
			from public.receiving_accounts a
			join public.campaigns c on c.id = a.campaign_id
			where c.host_id = h.id and a.retired_at is null
		), array[]::text[]),
		coalesce((
			select array_agg(a.id order by a.id)
			from public.receiving_accounts a
			join public.campaigns c on c.id = a.campaign_id
			where c.host_id = h.id and a.retired_at is null
		), array[]::uuid[]),
		v.status, v.id_path, v.selfie_path,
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
revoke all on function public.admin_list_verifications(text) from public, anon;
grant execute on function public.admin_list_verifications(text) to authenticated;

-- Review verification: records reviewer-controlled verified_kind and bank_name_matched,
-- verifying that the reviewed receiving account IDs still match the host's active accounts.
drop function if exists public.review_verification(uuid, text, text, jsonb);
drop function if exists public.review_verification(uuid, text, text, jsonb, boolean);
create function public.review_verification(
	p_verification_id uuid,
	p_decision text,
	p_note text default '',
	p_grade jsonb default null,
	p_bank_name_matched boolean default false,
	p_reviewed_account_ids uuid[] default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
	v public.host_verifications;
	h public.hosts;
	my_role text;
	actor public.actor_kind;
	matched boolean := coalesce(p_bank_name_matched, false);
	current_account_ids uuid[] := array[]::uuid[];
	expected_account_ids uuid[] := array[]::uuid[];
	badge_name text;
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

	-- Lock campaigns before hosts to match private.on_receiving_accounts_change().
	perform 1 from public.campaigns where host_id = v.host_id order by id for update;
	select * into h from public.hosts where id = v.host_id for update;

	if p_decision = 'flag' then
		update public.host_verifications set status = 'flagged',
			agent_grade = coalesce(p_grade, '{}'::jsonb) || jsonb_build_object('flag_note', btrim(p_note), 'flagged_at', now())
		where id = v.id;
		perform private.log_admin_action(actor, 'verification_flagged', 'verification', v.id, btrim(p_note),
			jsonb_build_object('by_role', my_role, 'grade', p_grade));
		perform private.notify_owners('verification_flagged', 'Verification flagged for you',
			'Your review agent flagged ' || h.display_name || '''s verification for a closer look.',
			'/admin/verifications/' || v.id, null, true, 'verflag:' || v.id, 'Review verification',
			jsonb_build_object('quote', btrim(p_note), 'quote_by', 'Review agent', 'host_name', h.display_name));
		return jsonb_build_object('status', 'flagged');
	end if;

	if p_decision = 'approve' and matched then
		select coalesce(array_agg(a.id order by a.id), array[]::uuid[])
		into current_account_ids
		from public.receiving_accounts a
		join public.campaigns c on c.id = a.campaign_id
		where c.host_id = h.id and a.retired_at is null;

		select coalesce(array_agg(distinct x order by x), array[]::uuid[])
		into expected_account_ids
		from unnest(coalesce(p_reviewed_account_ids, array[]::uuid[])) as x
		where x is not null;

		if coalesce(array_length(current_account_ids, 1), 0) = 0
			or current_account_ids is distinct from expected_account_ids then
			perform private.fail('accounts_changed_since_review');
		end if;
	end if;

	update public.host_verifications set
		status = case p_decision when 'approve' then 'approved' else 'rejected' end,
		bank_name_matched = case p_decision when 'approve' then matched else false end,
		agent_grade = case when p_grade is null then agent_grade else agent_grade || p_grade end,
		decided_at = now(), decided_by = auth.uid(), decision_note = left(btrim(coalesce(p_note, '')), 1000),
		purge_after = now()
	where id = v.id;
	perform private.log_admin_action(actor, 'verification_' || p_decision || 'd', 'verification', v.id,
		btrim(coalesce(p_note, '')),
		jsonb_build_object(
			'by_role', my_role,
			'host_id', h.id,
			'verification_kind', v.verification_kind,
			'bank_name_matched', matched,
			'account_ids', current_account_ids,
			'grade', p_grade
		));

	badge_name := case when v.verification_kind = 'organisation'
		then 'Verified organisation' else 'Verified host' end;

	if p_decision = 'approve' then
		perform set_config('chipin.verification_write', 'on', true);
		update public.hosts set
			verified_at = now(),
			verified_kind = v.verification_kind,
			bank_name_matched = matched
		where id = h.id;
		update public.campaigns c set
			host_verified = true,
			host_verified_kind = v.verification_kind,
			host_bank_matched = case
				when matched and exists (
					select 1 from public.receiving_accounts a
					where a.campaign_id = c.id
						and a.retired_at is null
						and a.id = any(expected_account_ids)
				) then true
				else false
			end
		where c.host_id = h.id;
		perform private.notify_user(h.id, 'verification_approved', 'You now have the ' || badge_name || ' badge',
			'Your check is complete and the ' || badge_name || ' badge now shows on your campaigns. '
				|| 'Your verification documents have been scheduled for immediate deletion.',
			'/host', null, null, true, 'verok:' || v.id, 'Go to your dashboard',
			jsonb_build_object('host_name', h.display_name));
	else
		perform private.notify_user(h.id, 'verification_rejected', 'We could not verify your details yet',
			'Your campaigns stay open, but the ' || badge_name || ' badge needs another try. '
				|| 'Your uploaded documents have been scheduled for deletion.',
			'/host/verify', null, null, true, 'verno:' || v.id, 'Try again',
			jsonb_build_object('quote', btrim(p_note), 'quote_by', 'ChipIn review team', 'host_name', h.display_name));
	end if;
	return jsonb_build_object('status', case p_decision when 'approve' then 'approved' else 'rejected' end);
end;
$$;
revoke all on function public.review_verification(uuid, text, text, jsonb, boolean, uuid[]) from public, anon;
grant execute on function public.review_verification(uuid, text, text, jsonb, boolean, uuid[]) to authenticated;

-- Re-confirm or clear receiving bank-account name match for a campaign whose
-- host is already verified (e.g. after receiving accounts change or when a
-- verified host launches a new campaign).
create or replace function public.admin_set_campaign_bank_match(
	p_campaign_id uuid,
	p_matched boolean,
	p_reviewed_account_ids uuid[] default null
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
	c public.campaigns;
	h public.hosts;
	matched boolean := coalesce(p_matched, false);
	current_account_ids uuid[] := array[]::uuid[];
	expected_account_ids uuid[] := array[]::uuid[];
begin
	if not public.is_reviewer() then
		perform private.fail('not_allowed');
	end if;
	select * into c from public.campaigns where id = p_campaign_id for update;
	if not found then
		perform private.fail('campaign_not_found');
	end if;
	select * into h from public.hosts where id = c.host_id for update;
	if matched and h.verified_at is null then
		perform private.fail('not_verified');
	end if;

	if matched then
		select coalesce(array_agg(a.id order by a.id), array[]::uuid[])
		into current_account_ids
		from public.receiving_accounts a
		where a.campaign_id = c.id and a.retired_at is null;

		select coalesce(array_agg(distinct x order by x), array[]::uuid[])
		into expected_account_ids
		from unnest(coalesce(p_reviewed_account_ids, array[]::uuid[])) as x
		where x is not null;

		if coalesce(array_length(current_account_ids, 1), 0) = 0
			or current_account_ids is distinct from expected_account_ids then
			perform private.fail('accounts_changed_since_review');
		end if;
	end if;

	update public.campaigns set host_bank_matched = matched where id = c.id;

	perform set_config('chipin.verification_write', 'on', true);
	update public.hosts set bank_name_matched = coalesce((
		select bool_and(c2.host_bank_matched)
		from public.campaigns c2
		where c2.host_id = c.host_id
			and (c2.status in ('active', 'paused', 'submitted', 'under_review') or c2.id = c.id)
			and exists (
				select 1 from public.receiving_accounts a
				where a.campaign_id = c2.id and a.retired_at is null
			)
	), false)
	where id = c.host_id;

	perform private.log_admin_action('admin', 'campaign_bank_match', 'campaign', c.id, '',
		jsonb_build_object(
			'host_id', c.host_id,
			'bank_name_matched', matched,
			'account_ids', current_account_ids
		));
	return matched;
end;
$$;
revoke all on function public.admin_set_campaign_bank_match(uuid, boolean, uuid[]) from public, anon;
grant execute on function public.admin_set_campaign_bank_match(uuid, boolean, uuid[]) to authenticated;

-- Revocation clears verified_at, verified_kind, and bank_name_matched.
create or replace function public.admin_revoke_verification(p_host_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
	if not public.is_admin() then
		perform private.fail('not_allowed');
	end if;
	if p_reason is null or char_length(btrim(p_reason)) < 5 then
		perform private.fail('reason_required');
	end if;
	perform set_config('chipin.verification_write', 'on', true);
	update public.hosts set verified_at = null, verified_kind = null, bank_name_matched = false
	where id = p_host_id and verified_at is not null;
	if not found then
		perform private.fail('not_verified');
	end if;
	update public.campaigns
	set host_verified = false, host_verified_kind = null, host_bank_matched = false
	where host_id = p_host_id;
	perform private.log_admin_action('admin', 'verification_revoked', 'host', p_host_id, btrim(p_reason));
end;
$$;

-- Expose reviewer-controlled host_verified_kind & host_bank_matched on team pages.
create or replace function public.team_page(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
	select private.team_page_json(t) || jsonb_build_object(
		'campaign', jsonb_build_object(
			'slug', c.slug, 'title', c.title, 'status', c.status,
			'cover_image', c.cover_image, 'cover_alt', c.cover_alt,
			'host_display_name', c.host_display_name,
			'host_verified', c.host_verified,
			'host_verified_kind', c.host_verified_kind,
			'host_bank_matched', c.host_bank_matched,
			'host_avatar_path', c.host_avatar_path,
			'host_kind', c.host_kind,
			'goal_cents', c.goal_cents, 'attested_cents', c.attested_cents),
		'is_mine', t.owner_id = auth.uid())
	from public.team_pages t
	join public.campaigns c on c.id = t.campaign_id
	where t.slug = p_slug and public.campaign_is_public(c.status)
		and (t.hidden_at is null or t.owner_id = auth.uid() or public.is_campaign_team(c.id));
$$;

-- Purge all uploaded verification files including optional org_doc_path.
create or replace function public.verification_files_due_for_purge(p_limit integer default 200)
returns table(id uuid, paths text[])
language sql stable security definer set search_path = '' as $$
	select v.id, array_remove(array[v.id_path, v.selfie_path, v.org_doc_path], null)
	from public.host_verifications v
	where v.purged_at is null and (
		v.purge_after <= now()
		or (v.status = 'collecting' and v.slot_expires_at < now() - interval '1 hour')
	)
	order by v.purge_after nulls first
	limit greatest(1, least(p_limit, 1000));
$$;
