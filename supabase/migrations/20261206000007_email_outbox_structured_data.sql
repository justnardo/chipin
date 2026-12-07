-- Give each queued email structured details (amounts, progress, quotes) so the
-- send-emails function can render branded layouts, not just paragraphs.

alter table private.email_outbox
	add column data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object');

drop function private.notify_user(uuid, text, text, text, text, uuid, uuid, boolean, text);
drop function private.queue_email(text, text, text, text, text, text, text);

create function private.queue_email(p_to text, p_kind text, p_subject text, p_body text,
	p_cta_label text, p_cta_path text, p_dedupe text, p_data jsonb default '{}'::jsonb)
returns void language plpgsql set search_path = '' as $$
begin
	if p_to is null or btrim(p_to) !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
		return;
	end if;
	insert into private.email_outbox (to_email, kind, subject, text_body, cta_label, cta_url, dedupe_key, data)
	values (lower(btrim(p_to)), p_kind, left(p_subject, 200), left(coalesce(p_body, ''), 5000),
		coalesce(p_cta_label, ''),
		case when coalesce(p_cta_path, '') = '' then '' else private.site_url() || p_cta_path end,
		p_dedupe, jsonb_strip_nulls(coalesce(p_data, '{}'::jsonb)))
	on conflict (dedupe_key) do nothing;
end;
$$;

create function private.notify_user(p_user uuid, p_kind text, p_title text, p_body text,
	p_link text, p_campaign uuid, p_report uuid, p_email boolean, p_dedupe text,
	p_cta_label text default 'Open ChipIn', p_data jsonb default '{}'::jsonb)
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
		perform private.queue_email(v_email, p_kind, p_title, p_body, p_cta_label, p_link, p_dedupe, p_data);
	end if;
end;
$$;

create function private.campaign_email_data(c public.campaigns)
returns jsonb language sql stable set search_path = '' as $$
	select jsonb_build_object(
		'campaign_title', c.title,
		'host_name', c.host_display_name,
		'raised_cents', c.attested_cents,
		'goal_cents', c.goal_cents,
		'campaign_url', private.site_url() || '/c/' || c.slug
	);
$$;

create or replace function private.on_report_event_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
	r public.transfer_reports;
	c public.campaigns;
	who text;
	amt bigint;
	donor_email text;
	d jsonb;
begin
	select * into r from public.transfer_reports where id = new.report_id;
	if not found then
		return null;
	end if;
	select * into c from public.campaigns where id = r.campaign_id;
	who := coalesce(nullif(btrim(r.donor_display_name), ''), 'A donor');
	donor_email := case when btrim(r.contact) ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then btrim(r.contact) end;
	d := private.campaign_email_data(c) || jsonb_build_object(
		'donor_name', who, 'amount_cents', r.reported_cents);

	if new.event_type = 'report_submitted' then
		perform private.notify_user(c.host_id, 'report_submitted',
			'New gift reported: ' || private.fmt_bsd(r.reported_cents),
			who || ' says they sent ' || private.fmt_bsd(r.reported_cents) || ' to "' || c.title
				|| '". Check your account, then confirm it in ChipIn.',
			'/host/reports/' || r.id, c.id, r.id, true, 'evt:' || new.id || ':host',
			'Review this gift', d || jsonb_build_object(
				'quote', nullif(btrim(r.note), ''), 'quote_by', who,
				'transfer_date', to_char(r.transfer_date, 'FMMonth FMDD, YYYY')));

	elsif new.event_type = 'clarification_answered' then
		perform private.notify_user(c.host_id, 'clarification_answered',
			who || ' answered your question',
			'Their reply on the ' || private.fmt_bsd(r.reported_cents) || ' gift to "' || c.title
				|| '" is ready for you to review.',
			'/host/reports/' || r.id, c.id, r.id, true, 'evt:' || new.id || ':host',
			'See their reply', d || jsonb_build_object('quote', new.payload ->> 'reply', 'quote_by', who));

	elsif new.event_type = 'match_recorded' and donor_email is not null then
		amt := coalesce((new.payload ->> 'amount_cents')::bigint, r.reported_cents);
		perform private.queue_email(donor_email, 'gift_confirmed',
			'Thank you! Your gift to "' || c.title || '" was confirmed',
			'Hi ' || coalesce(nullif(btrim(r.donor_display_name), ''), 'there') || ',' || chr(10) || chr(10)
				|| c.host_display_name || ' confirmed they received your ' || private.fmt_bsd(amt)
				|| ' gift for "' || c.title || '".' || chr(10) || chr(10)
				|| 'Every share helps it reach its goal.',
			'Share the campaign', '/c/' || c.slug, 'evt:' || new.id || ':donor',
			d || jsonb_build_object('amount_cents', amt, 'headline', 'Thank you for chipping in',
				-- the attested total updates after this event, so include this gift
				'raised_cents', c.attested_cents + amt));

	elsif new.event_type = 'clarification_requested' and donor_email is not null then
		perform private.queue_email(donor_email, 'clarification_requested',
			'A quick question about your gift to "' || c.title || '"',
			c.host_display_name || ' has a question about your ' || private.fmt_bsd(r.reported_cents)
				|| ' transfer.' || chr(10) || chr(10)
				|| 'Open the private status link you saved when you reported your gift to answer.',
			'', '', 'evt:' || new.id || ':donor',
			d || jsonb_build_object('quote', new.reason, 'quote_by', c.host_display_name,
				'headline', 'A quick question about your gift'));

	elsif new.event_type = 'marked_not_found' and donor_email is not null then
		perform private.queue_email(donor_email, 'marked_not_found',
			'Update on your gift to "' || c.title || '"',
			c.host_display_name || ' could not find your ' || private.fmt_bsd(r.reported_cents)
				|| ' transfer yet.' || chr(10) || chr(10)
				|| 'Please check your bank and your private status link. If the money did leave your account, reply there with the details.',
			'', '', 'evt:' || new.id || ':donor',
			d || jsonb_build_object('quote', new.reason, 'quote_by', c.host_display_name,
				'headline', 'An update on your gift'));
	end if;
	return null;
end;
$$;

create or replace function private.on_campaign_event_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
	c public.campaigns;
	a record;
	d jsonb;
begin
	select * into c from public.campaigns where id = new.campaign_id;
	if not found then
		return null;
	end if;
	d := private.campaign_email_data(c);

	if new.to_status = 'submitted' then
		for a in select ad.user_id from public.admins ad loop
			perform private.notify_user(a.user_id, 'campaign_submitted', 'Campaign waiting for review',
				'"' || c.title || '" by ' || c.host_display_name || ' was submitted for review.',
				'/admin/campaigns/' || c.id, c.id, null, true, 'cevt:' || new.id || ':' || a.user_id,
				'Review campaign', d);
		end loop;
	elsif new.actor_kind in ('admin', 'system') then
		if new.to_status = 'active' then
			perform private.notify_user(c.host_id, 'campaign_live', 'Your campaign is live',
				'"' || c.title || '" is now public. Share it on WhatsApp and Facebook to get your first gifts.',
				'/c/' || c.slug, c.id, null, true, 'cevt:' || new.id, 'See your campaign', d);
		elsif new.to_status = 'rejected' then
			perform private.notify_user(c.host_id, 'campaign_rejected', 'Your campaign needs a few changes',
				'"' || c.title || '" was not approved yet. Make the changes below and submit it again.',
				'/host/campaigns/' || c.id, c.id, null, true, 'cevt:' || new.id, 'Edit campaign',
				d || jsonb_build_object('quote', new.reason, 'quote_by', 'ChipIn review team'));
		elsif new.to_status = 'paused' then
			perform private.notify_user(c.host_id, 'campaign_paused', 'Your campaign has been paused',
				'"' || c.title || '" is paused while we take a look. We will be in touch soon.',
				'/host/campaigns/' || c.id, c.id, null, true, 'cevt:' || new.id, 'View campaign',
				d || jsonb_build_object('quote', new.reason, 'quote_by', 'ChipIn review team'));
		elsif new.to_status in ('goal_met', 'expired', 'closed') then
			perform private.notify_user(c.host_id, 'campaign_' || new.to_status::text,
				case new.to_status when 'goal_met' then 'You did it. Goal reached!'
					when 'expired' then 'Your campaign has ended'
					else 'Your campaign is closed' end,
				'"' || c.title || '" is now ' || replace(new.to_status::text, '_', ' ') || '.',
				'/host/campaigns/' || c.id, c.id, null, new.to_status = 'goal_met', 'cevt:' || new.id,
				'View campaign', d);
		end if;
	end if;
	return null;
end;
$$;

create or replace function private.on_campaign_progress_notify()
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
					|| private.fmt_bsd(new.goal_cents) || '. Post an update and share it again to keep the momentum going.',
				'/c/' || new.slug, new.id, null, m >= 50, 'ms:' || new.id || ':' || m,
				'Share an update', private.campaign_email_data(new) || jsonb_build_object('milestone', m));
		end if;
	end loop;
	return null;
end;
$$;

drop function public.email_outbox_claim(integer);
create function public.email_outbox_claim(p_limit integer default 20)
returns table(id bigint, to_email text, kind text, subject text, text_body text,
	cta_label text, cta_url text, data jsonb)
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
	returning o.id, o.to_email, o.kind, o.subject, o.text_body, o.cta_label, o.cta_url, o.data;
$$;

revoke all on function private.queue_email(text, text, text, text, text, text, text, jsonb) from public;
revoke all on function private.notify_user(uuid, text, text, text, text, uuid, uuid, boolean, text, text, jsonb) from public;
revoke all on function private.campaign_email_data(public.campaigns) from public;
revoke all on function public.email_outbox_claim(integer) from public, anon, authenticated;
grant execute on function public.email_outbox_claim(integer) to service_role;
