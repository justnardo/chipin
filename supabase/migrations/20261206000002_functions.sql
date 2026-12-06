-- ChipIn commands and read models.
--
-- Clients never write reports, events, matches or proofs directly. Every change
-- goes through one of the functions below, which check who is asking, check the
-- transition is allowed (STATE-MACHINES.md), append an event, and only then touch
-- the projection. Errors are raised as `chipin:<code>` so the app can map them to
-- plain-language messages.

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------------

create function private.fail(p_code text, p_detail text default null) returns void
language plpgsql as $$
begin
	raise exception 'chipin:%', p_code using errcode = 'P0001', detail = coalesce(p_detail, '');
end;
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

create function public.is_campaign_host(p_campaign_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (
		select 1 from public.campaigns c
		where c.id = p_campaign_id and c.host_id = auth.uid()
	);
$$;

-- Statuses a member of the public may see a campaign page in.
create function public.campaign_is_public(p_status public.campaign_status) returns boolean
language sql immutable as $$
	select p_status in ('active', 'paused', 'goal_met', 'expired', 'closed');
$$;

-- Bahamas business days: skips Saturday, Sunday and public_holidays, counted on
-- the Nassau calendar and keeping the time of day.
create function public.add_business_days(p_from timestamptz, p_days integer)
returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
	local_ts timestamp := p_from at time zone 'America/Nassau';
	d date := local_ts::date;
	n integer := 0;
begin
	while n < p_days loop
		d := d + 1;
		if extract(isodow from d) < 6
			and not exists (select 1 from public.public_holidays h where h.day = d) then
			n := n + 1;
		end if;
	end loop;
	return (d + local_ts::time) at time zone 'America/Nassau';
end;
$$;

create function private.nassau_today() returns date
language sql stable as $$
	select (now() at time zone 'America/Nassau')::date;
$$;

-- A real calendar date from untrusted text, or null. The pattern alone lets
-- '2026-99-99' through, and casting that later raises, which would break the
-- host's whole report list for one bad submission.
create function private.safe_date(p_text text) returns date
language plpgsql immutable as $$
begin
	if p_text is null or p_text !~ '^\d{4}-\d{2}-\d{2}$' then
		return null;
	end if;
	return p_text::date;
exception when others then
	return null;
end;
$$;

create function private.hash_token(p_token text) returns bytea
language sql immutable set search_path = '' as $$
	select extensions.digest(p_token, 'sha256');
$$;

-- 24 random bytes, base64url: 32 characters, ~192 bits.
create function private.new_token() returns text
language sql volatile set search_path = '' as $$
	select translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
$$;

create function private.check_key(p_key text) returns void
language plpgsql as $$
begin
	if p_key is null or char_length(p_key) not between 8 and 70 then
		perform private.fail('bad_idempotency_key');
	end if;
end;
$$;

create function private.matched_cents(p_report_id uuid) returns bigint
language sql stable set search_path = '' as $$
	select coalesce(sum(m.amount_cents), 0)::bigint from public.transfer_matches m
	where m.report_id = p_report_id and m.status = 'active';
$$;

create function private.status_for_matched(p_matched bigint, p_reported bigint)
returns public.report_status
language sql immutable as $$
	select case when p_matched >= p_reported
		then 'marked_received'::public.report_status
		else 'partially_matched'::public.report_status end;
$$;

create function private.log_event(
	p_report_id uuid,
	p_actor public.actor_kind,
	p_actor_id uuid,
	p_type text,
	p_from public.report_status,
	p_to public.report_status,
	p_reason text,
	p_payload jsonb,
	p_key text
) returns bigint
language plpgsql set search_path = '' as $$
declare
	ev bigint;
begin
	insert into public.report_events
		(report_id, actor_kind, actor_id, event_type, from_status, to_status, reason, payload, idempotency_key)
	values
		(p_report_id, p_actor, p_actor_id, p_type, p_from, p_to, coalesce(p_reason, ''),
		 coalesce(p_payload, '{}'::jsonb), p_key)
	returning id into ev;
	return ev;
end;
$$;

create function private.event_exists(p_report_id uuid, p_key text) returns boolean
language sql stable set search_path = '' as $$
	select exists (
		select 1 from public.report_events e
		where e.report_id = p_report_id and e.idempotency_key = p_key
	);
$$;

-- Loads a report for a host command, locking it so two devices cannot race.
create function private.lock_report_for_host(p_report_id uuid)
returns public.transfer_reports
language plpgsql set search_path = '' as $$
declare
	r public.transfer_reports;
begin
	select t.* into r from public.transfer_reports t
	join public.campaigns c on c.id = t.campaign_id
	where t.id = p_report_id and (c.host_id = auth.uid() or public.is_admin())
	for update of t;
	if not found then
		perform private.fail('report_not_found');
	end if;
	return r;
end;
$$;

create function private.actor_for_report() returns public.actor_kind
language sql stable set search_path = '' as $$
	select case when public.is_admin() then 'admin'::public.actor_kind
		else 'host'::public.actor_kind end;
$$;

-- Report by donor status token; null when unknown, revoked or expired.
create function private.report_for_token(p_token text, p_lock boolean default false)
returns public.transfer_reports
language plpgsql set search_path = '' as $$
declare
	r public.transfer_reports;
begin
	if p_token is null or char_length(p_token) < 20 or char_length(p_token) > 64 then
		return null;
	end if;
	if p_lock then
		select * into r from public.transfer_reports t
		where t.status_token_hash = private.hash_token(p_token)
			and t.revoked_at is null and t.token_expires_at > now()
		for update;
	else
		select * into r from public.transfer_reports t
		where t.status_token_hash = private.hash_token(p_token)
			and t.revoked_at is null and t.token_expires_at > now();
	end if;
	if not found then
		return null;
	end if;
	return r;
end;
$$;

-- ---------------------------------------------------------------------------
-- Screenshot checks
-- ---------------------------------------------------------------------------
--
-- What the host sees beside each report. Every result is 'pass', 'warn' or
-- 'unknown'. There is deliberately no overall verdict and no 'verified': a clean
-- set of checks means the paperwork is consistent, not that money arrived. The
-- host confirms against their own bank before anything counts.
--
-- Known limit: `extracted` is produced by OCR in the donor's browser, so a
-- determined donor could send doctored extraction alongside a doctored image.
-- The host-side review screen re-reads the stored screenshot in the host's own
-- browser and compares; these checks are the server's half of that picture.

create function private.chk(p_key text, p_result text, p_label text, p_detail text)
returns jsonb
language sql immutable as $$
	select jsonb_build_object('key', p_key, 'result', p_result, 'label', p_label, 'detail', p_detail);
$$;

create function private.fmt_bsd(p_cents bigint) returns text
language sql immutable as $$
	select '$' || to_char(p_cents / 100.0, 'FM999,999,990.00');
$$;

create function private.report_checks(p_report_id uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
	r public.transfer_reports;
	c public.campaigns;
	x jsonb;
	checks jsonb := '[]'::jsonb;
	proof public.report_proofs;
	x_amount bigint;
	x_date date;
	x_tail text;
	chosen_tail text;
	other_tail boolean;
	dup_refs integer;
	dup_images integer;
	start_day date;
begin
	select * into r from public.transfer_reports where id = p_report_id;
	select * into c from public.campaigns where id = r.campaign_id;
	x := r.extracted;

	-- 1. Screenshot attached and processed
	select * into proof from public.report_proofs p
	where p.report_id = r.id and p.uploaded_at is not null
	order by p.uploaded_at desc limit 1;

	if proof.id is not null and proof.purged_at is not null then
		checks := checks || private.chk('screenshot', 'unknown', 'Payment screenshot',
			'Screenshot deleted on schedule after your decision.');
	elsif proof.id is not null and proof.sha256 is not null then
		checks := checks || private.chk('screenshot', 'pass', 'Payment screenshot',
			'Donor attached a screenshot from their banking app.');
	elsif proof.id is not null then
		checks := checks || private.chk('screenshot', 'warn', 'Payment screenshot',
			'Screenshot uploaded but not yet processed. Try again in a minute.');
	elsif r.source = 'screenshot' then
		checks := checks || private.chk('screenshot', 'warn', 'Payment screenshot',
			'Donor scanned a screenshot but it did not upload.');
	else
		checks := checks || private.chk('screenshot', 'unknown', 'Payment screenshot',
			'No screenshot. Donor typed the details in.');
	end if;

	-- 2. Amount on screenshot vs amount reported
	if jsonb_typeof(x -> 'amount_cents') = 'number' then
		x_amount := (x ->> 'amount_cents')::numeric::bigint;
		if x_amount = r.reported_cents then
			checks := checks || private.chk('amount', 'pass', 'Amount',
				'Screenshot shows ' || private.fmt_bsd(x_amount) || ', same as reported.');
		else
			checks := checks || private.chk('amount', 'warn', 'Amount',
				'Screenshot shows ' || private.fmt_bsd(x_amount) || ' but donor reported '
				|| private.fmt_bsd(r.reported_cents) || '.');
		end if;
	else
		checks := checks || private.chk('amount', 'unknown', 'Amount',
			'Could not read an amount from the screenshot.');
	end if;

	-- 3. Sent to one of the host's accounts
	select a.tail into chosen_tail from public.receiving_accounts a where a.id = r.recipient_account_id;
	if jsonb_typeof(x -> 'recipient_tail') = 'string' and char_length(x ->> 'recipient_tail') >= 3 then
		x_tail := right(x ->> 'recipient_tail', 4);
		select exists (
			select 1 from public.receiving_accounts a
			where a.campaign_id = r.campaign_id and a.tail = x_tail
				and a.id is distinct from r.recipient_account_id
		) into other_tail;
		if chosen_tail is not null and x_tail = chosen_tail then
			checks := checks || private.chk('recipient', 'pass', 'Sent to your account',
				'Screenshot shows an account ending ' || x_tail || ', which matches yours.');
		elsif other_tail then
			checks := checks || private.chk('recipient', 'warn', 'Sent to your account',
				'Screenshot shows your account ending ' || x_tail
				|| ', not the one the donor picked. Check both statements.');
		else
			checks := checks || private.chk('recipient', 'warn', 'Sent to your account',
				'Screenshot shows an account ending ' || x_tail
				|| ', which is not one of your accounts on this campaign.');
		end if;
	else
		checks := checks || private.chk('recipient', 'unknown', 'Sent to your account',
			'Could not read the receiving account from the screenshot.');
	end if;

	-- 4. Date makes sense
	start_day := coalesce(c.published_at, c.created_at) at time zone 'America/Nassau';
	if jsonb_typeof(x -> 'transfer_date') = 'string' then
		x_date := private.safe_date(x ->> 'transfer_date');
	end if;
	if r.transfer_date < start_day then
		checks := checks || private.chk('date', 'warn', 'Date',
			'Transfer date ' || to_char(r.transfer_date, 'DD Mon YYYY')
			|| ' is before this campaign went live.');
	elsif r.transfer_date > (r.created_at at time zone 'America/Nassau')::date then
		checks := checks || private.chk('date', 'warn', 'Date',
			'Transfer date is after the report was filed.');
	elsif x_date is not null and x_date <> r.transfer_date then
		checks := checks || private.chk('date', 'warn', 'Date',
			'Screenshot shows ' || to_char(x_date, 'DD Mon YYYY') || ' but donor reported '
			|| to_char(r.transfer_date, 'DD Mon YYYY') || '.');
	elsif x_date is not null then
		checks := checks || private.chk('date', 'pass', 'Date',
			'Screenshot date matches and falls within the campaign.');
	else
		checks := checks || private.chk('date', 'unknown', 'Date',
			'Reported date is plausible; none read from the screenshot.');
	end if;

	-- 5. Reference number not already used
	if r.bank_reference_norm = '' then
		checks := checks || private.chk('reference', 'unknown', 'Reference number',
			'No bank reference given.');
	else
		select count(*) into dup_refs from public.transfer_reports o
		where o.id <> r.id and o.bank_reference_norm = r.bank_reference_norm
			and o.sender_bank_id = r.sender_bank_id;
		if dup_refs > 0 then
			checks := checks || private.chk('reference', 'warn', 'Reference number',
				'The same reference appears on ' || dup_refs || ' other report(s). Possible duplicate.');
		else
			checks := checks || private.chk('reference', 'pass', 'Reference number',
				'Not used on any other report.');
		end if;
	end if;

	-- 6. Same image not submitted before
	if proof.sha256 is not null then
		select count(distinct p.report_id) into dup_images from public.report_proofs p
		where p.sha256 = proof.sha256 and p.report_id <> r.id;
		if dup_images > 0 then
			checks := checks || private.chk('image', 'warn', 'Screenshot reused',
				'This exact image was attached to ' || dup_images || ' other report(s).');
		else
			checks := checks || private.chk('image', 'pass', 'Screenshot reused',
				'Image has not been used on another report.');
		end if;
	end if;

	-- 7. Did the donor change what the screenshot said?
	if r.source = 'manual' then
		checks := checks || private.chk('edits', 'unknown', 'Donor edits',
			'Details were typed by the donor.');
	elsif cardinality(r.edited_fields) > 0 then
		checks := checks || private.chk('edits', 'warn', 'Donor edits',
			'Donor changed: ' || array_to_string(r.edited_fields, ', ') || '.');
	else
		checks := checks || private.chk('edits', 'pass', 'Donor edits',
			'Donor kept the details read from the screenshot.');
	end if;

	return checks;
end;
$$;

-- ---------------------------------------------------------------------------
-- Read models
-- ---------------------------------------------------------------------------

create function private.matches_json(p_report_id uuid, p_for_host boolean) returns jsonb
language sql stable set search_path = '' as $$
	select coalesce(jsonb_agg(jsonb_build_object(
			'id', m.id,
			'amount_cents', m.amount_cents,
			'status', m.status,
			'method', m.method,
			'note', case when p_for_host then m.note else '' end,
			'void_reason', m.void_reason,
			'correction_of', m.correction_of,
			'created_at', m.created_at,
			'voided_at', m.voided_at
		) order by m.created_at), '[]'::jsonb)
	from public.transfer_matches m where m.report_id = p_report_id;
$$;

create function private.host_report_json(p_report_id uuid) returns jsonb
language sql stable set search_path = '' as $$
	select jsonb_build_object(
		'id', r.id,
		'campaign_id', r.campaign_id,
		'status', r.status,
		'pledge_cents', r.pledge_cents,
		'reported_cents', r.reported_cents,
		'matched_cents', private.matched_cents(r.id),
		'transfer_date', r.transfer_date,
		'bank_reference', r.bank_reference,
		'note', r.note,
		'contact', r.contact,
		'donor_display_name', r.donor_display_name,
		'sender_bank_id', r.sender_bank_id,
		'recipient_account_id', r.recipient_account_id,
		'recipient_tail', r.recipient_tail,
		'source', r.source,
		'extracted', r.extracted,
		'edited_fields', to_jsonb(r.edited_fields),
		'clarification_question', r.clarification_question,
		'clarification_reply', r.clarification_reply,
		'not_found_reason', r.not_found_reason,
		'next_action_at', r.next_action_at,
		'decided_at', r.decided_at,
		'created_at', r.created_at,
		'checks', private.report_checks(r.id),
		'matches', private.matches_json(r.id, true),
		'proofs', coalesce((
			select jsonb_agg(jsonb_build_object(
				'id', p.id,
				'storage_path', p.storage_path,
				'uploaded_at', p.uploaded_at,
				'processed', p.sha256 is not null,
				'purge_after', p.purge_after,
				'purged_at', p.purged_at
			) order by p.created_at)
			from public.report_proofs p
			where p.report_id = r.id and p.uploaded_at is not null), '[]'::jsonb)
	)
	from public.transfer_reports r where r.id = p_report_id;
$$;

create function private.donor_report_json(p_report_id uuid) returns jsonb
language sql stable set search_path = '' as $$
	select jsonb_build_object(
		'id', r.id,
		'campaign', jsonb_build_object(
			'slug', c.slug, 'title', c.title, 'host_display_name', c.host_display_name),
		'status', r.status,
		'pledge_cents', r.pledge_cents,
		'reported_cents', r.reported_cents,
		'matched_cents', private.matched_cents(r.id),
		'transfer_date', r.transfer_date,
		'sender_bank_id', r.sender_bank_id,
		'recipient_tail', r.recipient_tail,
		'clarification_question', r.clarification_question,
		'clarification_reply', r.clarification_reply,
		'not_found_reason', r.not_found_reason,
		'moderation_eligible_at', r.moderation_eligible_at,
		'screenshot_attached', exists (
			select 1 from public.report_proofs p where p.report_id = r.id and p.uploaded_at is not null),
		'matches', private.matches_json(r.id, false),
		'token_expires_at', r.token_expires_at,
		'created_at', r.created_at
	)
	from public.transfer_reports r
	join public.campaigns c on c.id = r.campaign_id
	where r.id = p_report_id;
$$;

-- ---------------------------------------------------------------------------
-- Public: receiving details (threat-model Option B, gated reveal)
-- ---------------------------------------------------------------------------
--
-- Never part of the public campaign read. Called only from inside the contribute
-- flow, by a server route that sets Cache-Control: private, no-store and rate
-- limits per IP. The function cannot see IPs, so that limit lives at the edge.

create function public.reveal_receiving_accounts(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
	c public.campaigns;
begin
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

-- ---------------------------------------------------------------------------
-- Donor commands (no account; status token)
-- ---------------------------------------------------------------------------

create function public.submit_report(
	p_slug text,
	p_pledge_cents bigint,
	p_reported_cents bigint,
	p_transfer_date date,
	p_sender_bank_id text,
	p_recipient_account_id uuid,
	p_submit_key text,
	p_bank_reference text default '',
	p_note text default '',
	p_contact text default '',
	p_donor_display_name text default '',
	p_source public.report_source default 'manual',
	p_extracted jsonb default '{}'::jsonb,
	p_edited_fields text[] default '{}',
	p_with_screenshot boolean default false,
	-- Generated by the donor's browser before the first attempt, so a retry
	-- after a lost response gets the same report AND the same status link back.
	-- Only its hash is stored. Optional: without it the server makes one.
	p_status_token text default null
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	c public.campaigns;
	acct public.receiving_accounts;
	token text := coalesce(p_status_token, private.new_token());
	rid uuid := gen_random_uuid();
	prior public.transfer_reports;
	clean jsonb := '{}'::jsonb;
	path text;
	allowed_fields constant text[] := array['amount', 'transfer_date', 'reference', 'bank', 'recipient'];
begin
	perform private.check_key(p_submit_key);
	if p_status_token is not null
		and (char_length(p_status_token) not between 32 and 64 or p_status_token !~ '^[A-Za-z0-9_-]+$') then
		perform private.fail('bad_status_token');
	end if;

	-- A retry of a submission that already went through. With the same token it
	-- is the same donor's lost response: hand back the same report (and an open
	-- upload slot if one is still wanted). Anything else is a refusal.
	select * into prior from public.transfer_reports t where t.submit_key = p_submit_key;
	if found then
		if p_status_token is null or prior.status_token_hash <> private.hash_token(p_status_token) then
			perform private.fail('duplicate_submission');
		end if;
		if p_with_screenshot then
			select p.storage_path into path from public.report_proofs p
			where p.report_id = prior.id and p.uploaded_at is null
				and p.rejected_reason is null and p.slot_expires_at > now()
			order by p.created_at desc limit 1;
		end if;
		return jsonb_build_object(
			'report_id', prior.id,
			'status_token', p_status_token,
			'screenshot_upload_path', path
		);
	end if;

	select * into c from public.campaigns where slug = p_slug for share;
	if not found or c.status <> 'active' then
		perform private.fail('campaign_not_open');
	end if;

	select * into acct from public.receiving_accounts
	where id = p_recipient_account_id and campaign_id = c.id and retired_at is null;
	if not found then
		perform private.fail('account_not_on_campaign');
	end if;

	if not exists (select 1 from public.bank_channels b where b.id = p_sender_bank_id and b.active) then
		perform private.fail('unknown_bank');
	end if;

	if p_transfer_date is null
		or p_transfer_date > private.nassau_today()
		or p_transfer_date < private.nassau_today() - 60 then
		perform private.fail('bad_transfer_date');
	end if;

	if p_edited_fields is not null and not (p_edited_fields <@ allowed_fields) then
		perform private.fail('bad_edited_fields');
	end if;

	-- Keep only the keys the checks understand, with the types they expect.
	if p_source = 'screenshot' and jsonb_typeof(p_extracted) = 'object' then
		clean := jsonb_strip_nulls(jsonb_build_object(
			'amount_cents', case when jsonb_typeof(p_extracted -> 'amount_cents') = 'number'
				and (p_extracted ->> 'amount_cents')::numeric between 1 and 100000000
				then to_jsonb((p_extracted ->> 'amount_cents')::numeric::bigint) end,
			'transfer_date', case when jsonb_typeof(p_extracted -> 'transfer_date') = 'string'
				and private.safe_date(p_extracted ->> 'transfer_date') is not null
				then to_jsonb(private.safe_date(p_extracted ->> 'transfer_date')::text) end,
			'reference', case when jsonb_typeof(p_extracted -> 'reference') = 'string'
				then to_jsonb(left(p_extracted ->> 'reference', 80)) end,
			'bank_id', case when jsonb_typeof(p_extracted -> 'bank_id') = 'string'
				then to_jsonb(left(p_extracted ->> 'bank_id', 24)) end,
			'recipient_tail', case when (p_extracted ->> 'recipient_tail') ~ '^[A-Za-z0-9]{3,8}$'
				then p_extracted -> 'recipient_tail' end,
			'confidence', case when jsonb_typeof(p_extracted -> 'confidence') = 'number'
				then p_extracted -> 'confidence' end
		));
	end if;

	insert into public.transfer_reports (
		id, campaign_id, status_token_hash, token_expires_at, submit_key,
		pledge_cents, reported_cents, transfer_date, bank_reference, note, contact,
		donor_display_name, sender_bank_id, recipient_account_id, recipient_tail,
		accounts_version, source, extracted, edited_fields,
		next_action_at, moderation_eligible_at, close_after
	) values (
		rid, c.id, private.hash_token(token), now() + interval '180 days', p_submit_key,
		p_pledge_cents, p_reported_cents, p_transfer_date, coalesce(btrim(p_bank_reference), ''),
		coalesce(btrim(p_note), ''), coalesce(btrim(p_contact), ''),
		coalesce(btrim(p_donor_display_name), ''), p_sender_bank_id, acct.id, acct.tail,
		c.accounts_version, coalesce(p_source, 'manual'), clean, coalesce(p_edited_fields, '{}'),
		public.add_business_days(now(), 2),
		public.add_business_days(now(), 7),
		public.add_business_days(now(), 15)
	);

	perform private.log_event(rid, 'donor', null, 'report_submitted', null, 'submitted', '',
		jsonb_build_object('reported_cents', p_reported_cents, 'source', p_source), p_submit_key);

	if p_with_screenshot then
		path := c.id::text || '/' || rid::text || '/' || gen_random_uuid()::text;
		insert into public.report_proofs (report_id, storage_path, slot_expires_at)
		values (rid, path, now() + interval '30 minutes');
	end if;

	return jsonb_build_object(
		'report_id', rid,
		-- Shown once. Only its hash is stored, so it cannot be recovered later.
		'status_token', token,
		'screenshot_upload_path', path
	);
end;
$$;

-- Lets a donor add (or retry) a screenshot later from their status page.
create function public.donor_open_screenshot_slot(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	r public.transfer_reports;
	path text;
	open_slots integer;
begin
	r := private.report_for_token(p_token, true);
	if r.id is null then
		perform private.fail('status_link_invalid');
	end if;
	if r.decided_at is not null then
		perform private.fail('report_already_decided');
	end if;
	select count(*) into open_slots from public.report_proofs p where p.report_id = r.id;
	if open_slots >= 3 then
		perform private.fail('too_many_screenshots');
	end if;
	path := r.campaign_id::text || '/' || r.id::text || '/' || gen_random_uuid()::text;
	insert into public.report_proofs (report_id, storage_path, slot_expires_at)
	values (r.id, path, now() + interval '30 minutes');
	return jsonb_build_object('screenshot_upload_path', path);
end;
$$;

create function public.get_report_status(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
	r public.transfer_reports;
begin
	r := private.report_for_token(p_token);
	if r.id is null then
		return null;
	end if;
	return private.donor_report_json(r.id);
end;
$$;

create function public.donor_reply_clarification(p_token text, p_reply text, p_idempotency_key text)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	r public.transfer_reports;
	paused interval;
begin
	perform private.check_key(p_idempotency_key);
	r := private.report_for_token(p_token, true);
	if r.id is null then
		perform private.fail('status_link_invalid');
	end if;
	if private.event_exists(r.id, p_idempotency_key) then
		return private.donor_report_json(r.id);
	end if;
	if r.status <> 'clarification_requested' then
		perform private.fail('no_question_open');
	end if;
	if p_reply is null or char_length(btrim(p_reply)) not between 2 and 1000 then
		perform private.fail('bad_reply');
	end if;

	-- Timers pause while the host's question is open (STATE-MACHINES.md).
	select now() - max(e.created_at) into paused from public.report_events e
	where e.report_id = r.id and e.event_type = 'clarification_requested';

	perform private.log_event(r.id, 'donor', null, 'clarification_answered', r.status, 'submitted',
		'', jsonb_build_object('reply', btrim(p_reply)), p_idempotency_key);

	update public.transfer_reports set
		status = 'submitted',
		clarification_reply = btrim(p_reply),
		next_action_at = next_action_at + coalesce(paused, interval '0'),
		moderation_eligible_at = moderation_eligible_at + coalesce(paused, interval '0'),
		close_after = close_after + coalesce(paused, interval '0')
	where id = r.id;

	return private.donor_report_json(r.id);
end;
$$;

-- Kills the status link immediately. The report itself stays for the host.
create function public.donor_revoke_status_link(p_token text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
	r public.transfer_reports;
begin
	r := private.report_for_token(p_token, true);
	if r.id is null then
		return false;
	end if;
	perform private.log_event(r.id, 'donor', null, 'status_link_revoked', r.status, r.status, '',
		'{}'::jsonb, 'revoke:' || r.id::text);
	update public.transfer_reports set revoked_at = now() where id = r.id;
	return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Host commands
-- ---------------------------------------------------------------------------

create function public.host_list_reports(p_campaign_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
	if not (public.is_campaign_host(p_campaign_id) or public.is_admin()) then
		perform private.fail('campaign_not_found');
	end if;
	return coalesce((
		select jsonb_agg(private.host_report_json(r.id) order by r.created_at desc)
		from public.transfer_reports r where r.campaign_id = p_campaign_id), '[]'::jsonb);
end;
$$;

create function public.host_get_report(p_report_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
	if not exists (
		select 1 from public.transfer_reports r join public.campaigns c on c.id = r.campaign_id
		where r.id = p_report_id and (c.host_id = auth.uid() or public.is_admin())) then
		perform private.fail('report_not_found');
	end if;
	return private.host_report_json(p_report_id);
end;
$$;

create function public.host_request_clarification(
	p_report_id uuid, p_question text, p_idempotency_key text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	r public.transfer_reports;
begin
	perform private.check_key(p_idempotency_key);
	r := private.lock_report_for_host(p_report_id);
	if private.event_exists(r.id, p_idempotency_key) then
		return private.host_report_json(r.id);
	end if;
	if r.status not in ('submitted', 'clarification_requested') then
		perform private.fail('transition_not_allowed', r.status::text || ' -> clarification_requested');
	end if;
	if p_question is null or char_length(btrim(p_question)) not between 5 and 1000 then
		perform private.fail('bad_question');
	end if;
	perform private.log_event(r.id, private.actor_for_report(), auth.uid(), 'clarification_requested',
		r.status, 'clarification_requested', btrim(p_question), '{}'::jsonb, p_idempotency_key);
	update public.transfer_reports set
		status = 'clarification_requested',
		clarification_question = btrim(p_question),
		clarification_reply = ''
	where id = r.id;
	return private.host_report_json(r.id);
end;
$$;

-- "I found this money in my account." Can be called more than once on the same
-- report to record a later deposit; each call appends an allocation.
create function public.host_mark_received(
	p_report_id uuid,
	p_amount_cents bigint,
	p_method public.matching_method,
	p_idempotency_key text,
	p_note text default ''
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	r public.transfer_reports;
	ev bigint;
	v_to public.report_status;
begin
	perform private.check_key(p_idempotency_key);
	r := private.lock_report_for_host(p_report_id);
	if private.event_exists(r.id, p_idempotency_key) then
		return private.host_report_json(r.id);
	end if;
	if r.status not in ('submitted', 'clarification_requested', 'partially_matched', 'marked_received') then
		perform private.fail('transition_not_allowed', r.status::text || ' -> received');
	end if;
	if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > 100000000 then
		perform private.fail('bad_amount');
	end if;
	if p_method is null or p_method = 'chipin_code' then
		perform private.fail('bad_matching_method');
	end if;

	v_to := private.status_for_matched(private.matched_cents(r.id) + p_amount_cents, r.reported_cents);
	ev := private.log_event(r.id, private.actor_for_report(), auth.uid(), 'match_recorded', r.status, v_to,
		'', jsonb_build_object('amount_cents', p_amount_cents, 'method', p_method), p_idempotency_key);

	insert into public.transfer_matches
		(report_id, campaign_id, amount_cents, method, note, matcher_actor_kind, matcher_id, created_event_id)
	values
		(r.id, r.campaign_id, p_amount_cents, p_method, left(coalesce(btrim(p_note), ''), 500),
		 private.actor_for_report(), auth.uid(), ev);

	update public.transfer_reports set
		status = v_to,
		decided_at = coalesce(decided_at, now()),
		next_action_at = null
	where id = r.id;

	return private.host_report_json(r.id);
end;
$$;

create function public.host_mark_not_found(
	p_report_id uuid, p_reason text, p_idempotency_key text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	r public.transfer_reports;
begin
	perform private.check_key(p_idempotency_key);
	r := private.lock_report_for_host(p_report_id);
	if private.event_exists(r.id, p_idempotency_key) then
		return private.host_report_json(r.id);
	end if;
	if r.status not in ('submitted', 'clarification_requested') then
		perform private.fail('transition_not_allowed', r.status::text || ' -> marked_not_found');
	end if;
	if p_reason is null or char_length(btrim(p_reason)) not between 5 and 1000 then
		perform private.fail('reason_required');
	end if;
	perform private.log_event(r.id, private.actor_for_report(), auth.uid(), 'marked_not_found',
		r.status, 'marked_not_found', btrim(p_reason), '{}'::jsonb, p_idempotency_key);
	update public.transfer_reports set
		status = 'marked_not_found',
		not_found_reason = btrim(p_reason),
		decided_at = coalesce(decided_at, now()),
		next_action_at = null
	where id = r.id;
	return private.host_report_json(r.id);
end;
$$;

-- Withdraw an attested amount. The donor sees the reason. The external bank
-- transfer is untouched; only ChipIn's record changes.
create function public.host_void_match(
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
	-- TODO before pilot: require a fresh sign-in (step-up auth) for voids.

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

-- Fix an attested amount: void the old allocation and record the right one,
-- linked by correction_of. Two events, never an edit.
create function public.host_correct_match(
	p_match_id uuid, p_amount_cents bigint, p_reason text, p_idempotency_key text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	m public.transfer_matches;
	r public.transfer_reports;
	ev_void bigint;
	ev_new bigint;
	after_void bigint;
	v_mid public.report_status;
	v_to public.report_status;
begin
	perform private.check_key(p_idempotency_key);
	select * into m from public.transfer_matches where id = p_match_id;
	if not found then
		perform private.fail('match_not_found');
	end if;
	r := private.lock_report_for_host(m.report_id);
	if private.event_exists(r.id, p_idempotency_key || ':void') then
		return private.host_report_json(r.id);
	end if;
	select * into m from public.transfer_matches where id = p_match_id for update;
	if m.status <> 'active' then
		perform private.fail('match_already_voided');
	end if;
	if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > 100000000 then
		perform private.fail('bad_amount');
	end if;
	if p_amount_cents = m.amount_cents then
		perform private.fail('amount_unchanged');
	end if;
	if p_reason is null or char_length(btrim(p_reason)) not between 5 and 1000 then
		perform private.fail('reason_required');
	end if;

	after_void := private.matched_cents(r.id) - m.amount_cents;
	v_mid := case when after_void > 0 then private.status_for_matched(after_void, r.reported_cents)
		else 'confirmation_voided'::public.report_status end;
	v_to := private.status_for_matched(after_void + p_amount_cents, r.reported_cents);

	ev_void := private.log_event(r.id, private.actor_for_report(), auth.uid(), 'match_voided',
		r.status, v_mid, btrim(p_reason),
		jsonb_build_object('match_id', m.id, 'amount_cents', m.amount_cents, 'correction', true),
		p_idempotency_key || ':void');
	update public.transfer_matches set
		status = 'voided', voided_at = now(), voided_event_id = ev_void, void_reason = btrim(p_reason)
	where id = m.id;

	ev_new := private.log_event(r.id, private.actor_for_report(), auth.uid(), 'match_recorded',
		v_mid, v_to, btrim(p_reason),
		jsonb_build_object('amount_cents', p_amount_cents, 'method', m.method, 'correction_of', m.id),
		p_idempotency_key || ':record');
	insert into public.transfer_matches
		(report_id, campaign_id, amount_cents, method, note, correction_of,
		 matcher_actor_kind, matcher_id, created_event_id)
	values
		(r.id, r.campaign_id, p_amount_cents, m.method, m.note, m.id,
		 private.actor_for_report(), auth.uid(), ev_new);

	update public.transfer_reports set status = v_to where id = r.id;
	return private.host_report_json(r.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin (pilot reviewer / moderator) commands
-- ---------------------------------------------------------------------------

-- Reopen a not-found, unresolved or voided report so it can be re-attested.
-- Previously voided allocations stay voided; a new receipt is a new allocation.
create function public.admin_reopen_report(p_report_id uuid, p_reason text, p_idempotency_key text)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	r public.transfer_reports;
begin
	if not public.is_admin() then
		perform private.fail('not_allowed');
	end if;
	perform private.check_key(p_idempotency_key);
	r := private.lock_report_for_host(p_report_id);
	if private.event_exists(r.id, p_idempotency_key) then
		return private.host_report_json(r.id);
	end if;
	if r.status not in ('marked_not_found', 'closed_unresolved', 'confirmation_voided') then
		perform private.fail('transition_not_allowed', r.status::text || ' -> submitted');
	end if;
	if p_reason is null or char_length(btrim(p_reason)) not between 5 and 1000 then
		perform private.fail('reason_required');
	end if;
	perform private.log_event(r.id, 'admin', auth.uid(), 'report_reopened', r.status, 'submitted',
		btrim(p_reason), '{}'::jsonb, p_idempotency_key);
	update public.transfer_reports set status = 'submitted', not_found_reason = '' where id = r.id;
	return private.host_report_json(r.id);
end;
$$;

create function public.admin_close_unresolved(p_report_id uuid, p_reason text, p_idempotency_key text)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	r public.transfer_reports;
begin
	if not public.is_admin() then
		perform private.fail('not_allowed');
	end if;
	perform private.check_key(p_idempotency_key);
	r := private.lock_report_for_host(p_report_id);
	if private.event_exists(r.id, p_idempotency_key) then
		return private.host_report_json(r.id);
	end if;
	if r.status not in ('submitted', 'clarification_requested', 'partially_matched') then
		perform private.fail('transition_not_allowed', r.status::text || ' -> closed_unresolved');
	end if;
	if p_reason is null or char_length(btrim(p_reason)) not between 5 and 1000 then
		perform private.fail('reason_required');
	end if;
	-- Previously attested amounts are NOT removed by closing.
	perform private.log_event(r.id, 'admin', auth.uid(), 'closed_unresolved', r.status,
		'closed_unresolved', btrim(p_reason), '{}'::jsonb, p_idempotency_key);
	update public.transfer_reports set
		status = 'closed_unresolved', decided_at = coalesce(decided_at, now()), next_action_at = null
	where id = r.id;
	return private.host_report_json(r.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Campaign lifecycle
-- ---------------------------------------------------------------------------

create function private.log_campaign_event(
	p_campaign_id uuid, p_actor public.actor_kind, p_from public.campaign_status,
	p_to public.campaign_status, p_reason text
) returns void
language sql set search_path = '' as $$
	insert into public.campaign_events (campaign_id, actor_kind, actor_id, from_status, to_status, reason)
	values (p_campaign_id, p_actor, auth.uid(), p_from, p_to, coalesce(p_reason, ''));
$$;

create function private.set_campaign_status(
	p_campaign_id uuid, p_to public.campaign_status, p_actor public.actor_kind, p_reason text
) returns void
language plpgsql set search_path = '' as $$
declare
	c public.campaigns;
begin
	select * into c from public.campaigns where id = p_campaign_id for update;
	perform private.log_campaign_event(c.id, p_actor, c.status, p_to, p_reason);
	update public.campaigns set
		status = p_to,
		published_at = case when p_to = 'active' and published_at is null then now() else published_at end
	where id = c.id;
end;
$$;

create function public.host_submit_campaign(p_campaign_id uuid) returns public.campaign_status
language plpgsql volatile security definer set search_path = '' as $$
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
	perform private.set_campaign_status(c.id, 'submitted', 'host', 'Submitted for review');
	return 'submitted';
end;
$$;

-- What a host may do to their own campaign: pause it, withdraw it, or close it
-- once it has finished. Going live again always goes back through review.
create function public.host_set_campaign_status(
	p_campaign_id uuid, p_to public.campaign_status, p_reason text
) returns public.campaign_status
language plpgsql volatile security definer set search_path = '' as $$
declare
	c public.campaigns;
begin
	select * into c from public.campaigns where id = p_campaign_id and host_id = auth.uid() for update;
	if not found then
		perform private.fail('campaign_not_found');
	end if;
	if not (
		(c.status = 'active' and p_to = 'paused')
		or (c.status in ('draft', 'submitted', 'under_review', 'active', 'paused') and p_to = 'withdrawn')
		or (c.status in ('goal_met', 'expired', 'withdrawn') and p_to = 'closed')
	) then
		perform private.fail('transition_not_allowed', c.status::text || ' -> ' || p_to::text);
	end if;
	if p_reason is null or char_length(btrim(p_reason)) not between 3 and 2000 then
		perform private.fail('reason_required');
	end if;
	perform private.set_campaign_status(c.id, p_to, 'host', btrim(p_reason));
	return p_to;
end;
$$;

create function public.admin_set_campaign_status(
	p_campaign_id uuid, p_to public.campaign_status, p_reason text
) returns public.campaign_status
language plpgsql volatile security definer set search_path = '' as $$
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
	return p_to;
end;
$$;

-- Any change to where money goes bumps the version, and pauses a live campaign
-- for re-review: a swapped account number is the classic takeover fraud.
create function private.on_receiving_accounts_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
	c public.campaigns;
begin
	select * into c from public.campaigns where id = new.campaign_id for update;
	update public.campaigns set accounts_version = accounts_version + 1 where id = c.id;
	if c.status = 'active' then
		insert into public.campaign_events (campaign_id, actor_kind, actor_id, from_status, to_status, reason)
		values (c.id, 'system', auth.uid(), 'active', 'paused',
			'Receiving accounts changed; paused until reviewed again.');
		update public.campaigns set status = 'paused' where id = c.id;
	end if;
	return null;
end;
$$;

create trigger receiving_accounts_changed
	after insert or update of retired_at on public.receiving_accounts
	for each row execute function private.on_receiving_accounts_change();

-- New campaigns always start as drafts owned by the caller, whatever the client sent.
create function private.on_campaign_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
	if auth.uid() is not null and not public.is_admin() then
		new.host_id := auth.uid();
	end if;
	new.status := 'draft';
	new.attested_cents := 0;
	new.accounts_version := 1;
	new.published_at := null;
	return new;
end;
$$;

create trigger campaigns_insert_defaults
	before insert on public.campaigns
	for each row execute function private.on_campaign_insert();

-- ---------------------------------------------------------------------------
-- Screenshot storage lifecycle (called by Edge Functions with the service role)
-- ---------------------------------------------------------------------------

-- Used by the storage insert policy: may an upload land at this path right now?
create function public.proof_slot_is_open(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (
		select 1 from public.report_proofs p
		where p.storage_path = p_path
			and p.uploaded_at is null
			and p.rejected_reason is null
			and p.slot_expires_at > now()
	);
$$;

-- Used by the storage select policy: may the caller view this screenshot?
-- Only once finalize-proof has checked the bytes and stripped location/device
-- metadata. Before that the stored object is the donor's original file.
create function public.can_view_proof(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (
		select 1 from public.report_proofs p
		join public.transfer_reports r on r.id = p.report_id
		join public.campaigns c on c.id = r.campaign_id
		where p.storage_path = p_path
			and p.uploaded_at is not null
			and p.sha256 is not null
			and p.rejected_reason is null
			and p.purged_at is null
			and (c.host_id = auth.uid() or public.is_admin())
	);
$$;

-- finalize-proof calls this after checking the file type, size and stripping
-- metadata. Sets the purge clock if the host has already decided.
create function public.finalize_proof(
	p_storage_path text, p_mime_type text, p_size_bytes integer, p_sha256 text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
	p public.report_proofs;
	r public.transfer_reports;
begin
	select * into p from public.report_proofs where storage_path = p_storage_path for update;
	if not found then
		perform private.fail('proof_not_found');
	end if;
	if p.uploaded_at is not null then
		return jsonb_build_object('id', p.id, 'already_finalized', true);
	end if;
	select * into r from public.transfer_reports where id = p.report_id;
	update public.report_proofs set
		uploaded_at = now(),
		mime_type = p_mime_type,
		size_bytes = p_size_bytes,
		sha256 = lower(p_sha256),
		purge_after = case when r.decided_at is not null then r.decided_at + interval '30 days' end
	where id = p.id;
	update public.transfer_reports set source = 'screenshot'
	where id = r.id and source = 'manual';
	return jsonb_build_object('id', p.id, 'already_finalized', false);
end;
$$;

create function public.reject_proof(p_storage_path text, p_reason text) returns void
language sql volatile security definer set search_path = '' as $$
	update public.report_proofs set rejected_reason = left(p_reason, 200), purge_after = now()
	where storage_path = p_storage_path and uploaded_at is null;
$$;

-- When the host first decides, start every screenshot's 30-day clock.
create function private.on_report_decided() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
	update public.report_proofs set purge_after = new.decided_at + interval '30 days'
	where report_id = new.id and purge_after is null and purged_at is null;
	return null;
end;
$$;

create trigger transfer_reports_decided
	after update of decided_at on public.transfer_reports
	for each row when (old.decided_at is null and new.decided_at is not null)
	execute function private.on_report_decided();

-- Files the purge-proofs function should delete: past their 30 days, rejected,
-- or upload slots that were never used.
create function public.proofs_due_for_purge(p_limit integer default 200)
returns table (id uuid, storage_path text)
language sql stable security definer set search_path = '' as $$
	select p.id, p.storage_path from public.report_proofs p
	where p.purged_at is null
		and (
			p.purge_after <= now()
			or (p.uploaded_at is null and p.slot_expires_at < now() - interval '1 day')
		)
	order by p.purge_after nulls first
	limit greatest(1, least(p_limit, 1000));
$$;

create function public.mark_proof_purged(p_id uuid) returns void
language sql volatile security definer set search_path = '' as $$
	update public.report_proofs set purged_at = now() where id = p_id and purged_at is null;
$$;
