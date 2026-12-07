create or replace function private.on_campaign_event_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
	c public.campaigns;
	d jsonb;
begin
	select * into c from public.campaigns where id = new.campaign_id;
	if not found then
		return null;
	end if;
	d := private.campaign_email_data(c);

	if new.to_status = 'submitted' then
		perform private.notify_owners('campaign_submitted', 'Campaign waiting for review',
			'"' || c.title || '" by ' || c.host_display_name || ' was submitted for review.'
				|| case when c.host_verified then ' The host is verified.' else '' end,
			'/admin/campaigns/' || c.id, c.id, true, 'cevt:' || new.id, 'Review campaign', d);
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