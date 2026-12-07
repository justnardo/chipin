-- ChipIn notification layer: in-app "what you missed" feed, email outbox,
-- and triggers that turn report/campaign events and goal milestones into
-- notifications. Emails are sent by the send-emails edge function.

-- 1. In-app notifications -------------------------------------------------
create table public.notifications (
	id bigint generated always as identity primary key,
	user_id uuid not null references auth.users(id) on delete cascade,
	kind text not null check (kind ~ '^[a-z_]{3,40}$'),
	title text not null check (char_length(title) between 1 and 160),
	body text not null default '' check (char_length(body) <= 600),
	link text not null default '' check (char_length(link) <= 300),
	campaign_id uuid references public.campaigns(id),
	report_id uuid references public.transfer_reports(id),
	read_at timestamptz,
	created_at timestamptz not null default now()
);
create index notifications_user_recent_idx on public.notifications (user_id, created_at desc);
create index notifications_user_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_campaign_idx on public.notifications (campaign_id);
create index notifications_report_idx on public.notifications (report_id);

alter table public.notifications enable row level security;
create policy notifications_select_own on public.notifications
	for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;

create function public.mark_notifications_read(p_ids bigint[] default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
	n integer;
begin
	if auth.uid() is null then
		perform private.fail('not_signed_in');
	end if;
	update public.notifications set read_at = now()
	where user_id = auth.uid() and read_at is null
		and (p_ids is null or id = any(p_ids));
	get diagnostics n = row_count;
	return n;
end;
$$;

create function public.unread_notification_count()
returns integer language sql stable security definer set search_path = '' as $$
	select count(*)::integer from public.notifications
	where user_id = auth.uid() and read_at is null;
$$;

revoke all on function public.mark_notifications_read(bigint[]) from public, anon;
revoke all on function public.unread_notification_count() from public, anon;
grant execute on function public.mark_notifications_read(bigint[]) to authenticated;
grant execute on function public.unread_notification_count() to authenticated;

-- 2. Email outbox (private, never exposed to the app) -----------------------
create table private.email_outbox (
	id bigint generated always as identity primary key,
	to_email text not null check (char_length(to_email) <= 254 and to_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
	kind text not null,
	subject text not null check (char_length(subject) between 1 and 200),
	text_body text not null check (char_length(text_body) <= 5000),
	cta_label text not null default '',
	cta_url text not null default '',
	dedupe_key text not null unique,
	status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed')),
	attempts smallint not null default 0,
	send_after timestamptz not null default now(),
	locked_until timestamptz,
	sent_at timestamptz,
	last_error text not null default '',
	created_at timestamptz not null default now()
);
create index email_outbox_due_idx on private.email_outbox (send_after) where status in ('queued', 'sending');
alter table private.email_outbox enable row level security;
revoke all on private.email_outbox from public, anon, authenticated;

-- One place to change the site address and app routes.
create function private.site_url() returns text
language sql immutable set search_path = '' as $$ select 'https://chipin242.com' $$;

create function private.queue_email(p_to text, p_kind text, p_subject text, p_body text,
	p_cta_label text, p_cta_path text, p_dedupe text)
returns void language plpgsql set search_path = '' as $$
begin
	if p_to is null or btrim(p_to) !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
		return;
	end if;
	insert into private.email_outbox (to_email, kind, subject, text_body, cta_label, cta_url, dedupe_key)
	values (lower(btrim(p_to)), p_kind, left(p_subject, 200), left(coalesce(p_body, ''), 5000),
		coalesce(p_cta_label, ''),
		case when coalesce(p_cta_path, '') = '' then '' else private.site_url() || p_cta_path end,
		p_dedupe)
	on conflict (dedupe_key) do nothing;
end;
$$;

create function private.notify_user(p_user uuid, p_kind text, p_title text, p_body text,
	p_link text, p_campaign uuid, p_report uuid, p_email boolean, p_dedupe text)
returns void language plpgsql security definer set search_path = '' as $$
declare
	v_email text;
begin
	if p_user is null then
		return;
	end if;
	insert into public.notifications (user_id, kind, title, body, link, campaign_id, report_id)
	values (p_user, p_kind, left(p_title, 160), left(coalesce(p_body, ''), 600),
		left(coalesce(p_link, ''), 300), p_campaign, p_report);
	if p_email then
		select u.email into v_email from auth.users u where u.id = p_user;
		perform private.queue_email(v_email, p_kind, p_title, p_body, 'Open ChipIn', p_link, p_dedupe);
	end if;
end;
$$;

-- 3. Transfer report events -> host and donor ------------------------------
create function private.on_report_event_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
	r public.transfer_reports;
	c public.campaigns;
	who text;
	amt bigint;
	donor_email text;
begin
	select * into r from public.transfer_reports where id = new.report_id;
	if not found then
		return null;
	end if;
	select * into c from public.campaigns where id = r.campaign_id;
	who := coalesce(nullif(btrim(r.donor_display_name), ''), 'A donor');
	donor_email := case when btrim(r.contact) ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then btrim(r.contact) end;

	if new.event_type = 'report_submitted' then
		perform private.notify_user(c.host_id, 'report_submitted',
			'New gift reported: ' || private.fmt_bsd(r.reported_cents),
			who || ' says they sent ' || private.fmt_bsd(r.reported_cents) || ' to "' || c.title
				|| '". Check your account, then confirm it in ChipIn.',
			'/host/reports/' || r.id, c.id, r.id, true, 'evt:' || new.id || ':host');

	elsif new.event_type = 'clarification_answered' then
		perform private.notify_user(c.host_id, 'clarification_answered',
			who || ' answered your question',
			'Their reply on the ' || private.fmt_bsd(r.reported_cents) || ' gift to "' || c.title
				|| '" is ready for you to review.',
			'/host/reports/' || r.id, c.id, r.id, true, 'evt:' || new.id || ':host');

	elsif new.event_type = 'match_recorded' and donor_email is not null then
		amt := coalesce((new.payload ->> 'amount_cents')::bigint, r.reported_cents);
		perform private.queue_email(donor_email, 'gift_confirmed',
			'Thank you! Your gift to "' || c.title || '" was confirmed',
			'Hi ' || coalesce(nullif(btrim(r.donor_display_name), ''), 'there') || ',' || chr(10) || chr(10)
				|| c.host_display_name || ' confirmed they received ' || private.fmt_bsd(amt)
				|| ' for "' || c.title || '". Thank you for chipping in.' || chr(10) || chr(10)
				|| 'Share the campaign to help it reach its goal.',
			'See the campaign', '/c/' || c.slug, 'evt:' || new.id || ':donor');

	elsif new.event_type = 'clarification_requested' and donor_email is not null then
		perform private.queue_email(donor_email, 'clarification_requested',
			'A quick question about your gift to "' || c.title || '"',
			c.host_display_name || ' has a question about your ' || private.fmt_bsd(r.reported_cents)
				|| ' transfer:' || chr(10) || chr(10) || '"' || new.reason || '"' || chr(10) || chr(10)
				|| 'Open the private status link you saved when you reported your gift to answer.',
			'', '', 'evt:' || new.id || ':donor');

	elsif new.event_type = 'marked_not_found' and donor_email is not null then
		perform private.queue_email(donor_email, 'marked_not_found',
			'Update on your gift to "' || c.title || '"',
			c.host_display_name || ' could not find your ' || private.fmt_bsd(r.reported_cents)
				|| ' transfer yet. Their note: "' || new.reason || '"' || chr(10) || chr(10)
				|| 'Please check your bank and your private status link. If the money did leave your account, reply there with the details.',
			'', '', 'evt:' || new.id || ':donor');
	end if;
	return null;
end;
$$;

create trigger report_events_notify after insert on public.report_events
	for each row execute function private.on_report_event_notify();

-- 4. Campaign status events -> admins and host ------------------------------
create function private.on_campaign_event_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
	c public.campaigns;
	a record;
begin
	select * into c from public.campaigns where id = new.campaign_id;
	if not found then
		return null;
	end if;

	if new.to_status = 'submitted' then
		for a in select ad.user_id from public.admins ad loop
			perform private.notify_user(a.user_id, 'campaign_submitted', 'Campaign waiting for review',
				'"' || c.title || '" by ' || c.host_display_name || ' was submitted for review.',
				'/admin/campaigns/' || c.id, c.id, null, true, 'cevt:' || new.id || ':' || a.user_id);
		end loop;
	elsif new.actor_kind in ('admin', 'system') then
		if new.to_status = 'active' then
			perform private.notify_user(c.host_id, 'campaign_live', 'Your campaign is live',
				'"' || c.title || '" is now public. Share it on WhatsApp and Facebook to get your first gifts.',
				'/c/' || c.slug, c.id, null, true, 'cevt:' || new.id);
		elsif new.to_status = 'rejected' then
			perform private.notify_user(c.host_id, 'campaign_rejected', 'Your campaign needs changes',
				'"' || c.title || '" was not approved yet. Reason: ' || new.reason,
				'/host/campaigns/' || c.id, c.id, null, true, 'cevt:' || new.id);
		elsif new.to_status = 'paused' then
			perform private.notify_user(c.host_id, 'campaign_paused', 'Your campaign has been paused',
				'"' || c.title || '" is paused while we take a look. Reason: ' || new.reason,
				'/host/campaigns/' || c.id, c.id, null, true, 'cevt:' || new.id);
		elsif new.to_status in ('goal_met', 'expired', 'closed') then
			perform private.notify_user(c.host_id, 'campaign_' || new.to_status::text,
				'Campaign update: ' || replace(new.to_status::text, '_', ' '),
				'"' || c.title || '" is now ' || replace(new.to_status::text, '_', ' ') || '.',
				'/host/campaigns/' || c.id, c.id, null, new.to_status = 'goal_met', 'cevt:' || new.id);
		end if;
	end if;
	return null;
end;
$$;

create trigger campaign_events_notify after insert on public.campaign_events
	for each row execute function private.on_campaign_event_notify();

-- 5. Goal milestones (25 / 50 / 75 / 100%) -> host --------------------------
create function private.on_campaign_progress_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
	m integer;
begin
	if new.attested_cents <= old.attested_cents or new.goal_cents <= 0 then
		return null;
	end if;
	foreach m in array array[25, 50, 75, 100] loop
		if old.attested_cents * 100 < new.goal_cents * m and new.attested_cents * 100 >= new.goal_cents * m then
			perform private.notify_user(new.host_id, 'milestone',
				case when m = 100 then 'You reached your goal!' else m || '% of your goal reached' end,
				'"' || new.title || '" has ' || private.fmt_bsd(new.attested_cents) || ' confirmed of '
					|| private.fmt_bsd(new.goal_cents) || '. Share an update to keep it moving.',
				'/c/' || new.slug, new.id, null, m >= 50, 'ms:' || new.id || ':' || m);
		end if;
	end loop;
	return null;
end;
$$;

create trigger campaigns_progress_notify after update of attested_cents on public.campaigns
	for each row execute function private.on_campaign_progress_notify();

revoke all on function private.site_url() from public;
revoke all on function private.queue_email(text, text, text, text, text, text, text) from public;
revoke all on function private.notify_user(uuid, text, text, text, text, uuid, uuid, boolean, text) from public;
revoke all on function private.on_report_event_notify() from public;
revoke all on function private.on_campaign_event_notify() from public;
revoke all on function private.on_campaign_progress_notify() from public;

-- 6. Outbox access for the send-emails edge function (service role only) ----
create function public.email_outbox_claim(p_limit integer default 20)
returns table(id bigint, to_email text, kind text, subject text, text_body text, cta_label text, cta_url text)
language sql volatile security definer set search_path = '' as $$
	update private.email_outbox o set
		status = 'sending',
		attempts = o.attempts + 1,
		locked_until = now() + interval '5 minutes'
	where o.id in (
		select o2.id from private.email_outbox o2
		where (o2.status = 'queued' and o2.send_after <= now())
			or (o2.status = 'sending' and o2.locked_until < now())
		order by o2.id
		limit greatest(1, least(p_limit, 100))
		for update skip locked
	)
	returning o.id, o.to_email, o.kind, o.subject, o.text_body, o.cta_label, o.cta_url;
$$;

create function public.email_outbox_mark(p_id bigint, p_ok boolean, p_error text default '')
returns void language sql volatile security definer set search_path = '' as $$
	update private.email_outbox set
		status = case when p_ok then 'sent' when attempts >= 5 then 'failed' else 'queued' end,
		sent_at = case when p_ok then now() else sent_at end,
		send_after = case when p_ok then send_after
			else now() + interval '2 minutes' * power(2, least(attempts, 6)) end,
		locked_until = null,
		last_error = case when p_ok then '' else left(coalesce(p_error, ''), 500) end
	where id = p_id and status = 'sending';
$$;

revoke all on function public.email_outbox_claim(integer) from public, anon, authenticated;
revoke all on function public.email_outbox_mark(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.email_outbox_claim(integer) to service_role;
grant execute on function public.email_outbox_mark(bigint, boolean, text) to service_role;
