-- Row-level security, grants and screenshot storage.
--
-- Default posture: nothing. Supabase grants every role everything on new public
-- tables and functions; this migration revokes that and grants back only what
-- each role needs. Reports, events, matches and proofs have NO direct table access
-- for any client role: the only way in is the functions in the previous migration.

-- ---------------------------------------------------------------------------
-- Start from zero
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

alter table public.hosts enable row level security;
alter table public.admins enable row level security;
alter table public.bank_channels enable row level security;
alter table public.public_holidays enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_events enable row level security;
alter table public.receiving_accounts enable row level security;
alter table public.transfer_reports enable row level security;
alter table public.report_events enable row level security;
alter table public.transfer_matches enable row level security;
alter table public.report_proofs enable row level security;
alter table public.campaign_updates enable row level security;
alter table public.support_messages enable row level security;

-- ---------------------------------------------------------------------------
-- Functions each role may call
-- ---------------------------------------------------------------------------

-- Used inside RLS policies, so every client role needs them.
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_campaign_host(uuid) to anon, authenticated;
grant execute on function public.campaign_is_public(public.campaign_status) to anon, authenticated;
grant execute on function public.proof_slot_is_open(text) to anon, authenticated;
grant execute on function public.can_view_proof(text) to authenticated;

-- Donors (signed in or not).
grant execute on function public.reveal_receiving_accounts(text) to anon, authenticated;
grant execute on function public.submit_report(
	text, bigint, bigint, date, text, uuid, text, text, text, text, text,
	public.report_source, jsonb, text[], boolean, text) to anon, authenticated;
grant execute on function public.donor_open_screenshot_slot(text) to anon, authenticated;
grant execute on function public.get_report_status(text) to anon, authenticated;
grant execute on function public.donor_reply_clarification(text, text, text) to anon, authenticated;
grant execute on function public.donor_revoke_status_link(text) to anon, authenticated;

-- Hosts and admins. Each checks the caller itself.
grant execute on function public.host_list_reports(uuid) to authenticated;
grant execute on function public.host_get_report(uuid) to authenticated;
grant execute on function public.host_request_clarification(uuid, text, text) to authenticated;
grant execute on function public.host_mark_received(uuid, bigint, public.matching_method, text, text) to authenticated;
grant execute on function public.host_mark_not_found(uuid, text, text) to authenticated;
grant execute on function public.host_void_match(uuid, text, text) to authenticated;
grant execute on function public.host_correct_match(uuid, bigint, text, text) to authenticated;
grant execute on function public.host_submit_campaign(uuid) to authenticated;
grant execute on function public.host_set_campaign_status(uuid, public.campaign_status, text) to authenticated;
grant execute on function public.admin_set_campaign_status(uuid, public.campaign_status, text) to authenticated;
grant execute on function public.admin_reopen_report(uuid, text, text) to authenticated;
grant execute on function public.admin_close_unresolved(uuid, text, text) to authenticated;

-- Edge Functions only.
grant execute on function public.finalize_proof(text, text, integer, text) to service_role;
grant execute on function public.reject_proof(text, text) to service_role;
grant execute on function public.proofs_due_for_purge(integer) to service_role;
grant execute on function public.mark_proof_purged(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Reference data: readable by everyone
-- ---------------------------------------------------------------------------

grant select on public.bank_channels to anon, authenticated;
create policy bank_channels_read on public.bank_channels for select using (true);

grant select on public.public_holidays to anon, authenticated;
create policy holidays_read on public.public_holidays for select using (true);

-- ---------------------------------------------------------------------------
-- Hosts
-- ---------------------------------------------------------------------------

grant select, insert on public.hosts to authenticated;
grant update (display_name, phone) on public.hosts to authenticated;

create policy hosts_self_read on public.hosts for select to authenticated
	using (id = auth.uid() or public.is_admin());
create policy hosts_self_insert on public.hosts for insert to authenticated
	with check (id = auth.uid());
create policy hosts_self_update on public.hosts for update to authenticated
	using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- Campaigns
-- ---------------------------------------------------------------------------

grant select on public.campaigns to anon, authenticated;
grant insert (slug, host_id, title, story, goal_cents, category, island, location,
	host_display_name, cover_image, cover_image_wide, cover_alt)
	on public.campaigns to authenticated;
grant update (slug, title, story, goal_cents, category, island, location,
	host_display_name, cover_image, cover_image_wide, cover_alt)
	on public.campaigns to authenticated;

create policy campaigns_public_read on public.campaigns for select
	using (public.campaign_is_public(status) or host_id = auth.uid() or public.is_admin());
create policy campaigns_host_insert on public.campaigns for insert to authenticated
	with check (host_id = auth.uid()
		and exists (select 1 from public.hosts h where h.id = auth.uid()));
create policy campaigns_host_update on public.campaigns for update to authenticated
	using (host_id = auth.uid() and status not in ('withdrawn', 'closed'))
	with check (host_id = auth.uid());

-- Once a campaign has been reviewed, its address and goal are fixed: changing the
-- goal of a live fundraiser, or the link people have shared, needs a new review.
create function private.guard_campaign_update() returns trigger
language plpgsql set search_path = '' as $$
begin
	if old.status not in ('draft', 'rejected')
		and (new.slug <> old.slug or new.goal_cents <> old.goal_cents) then
		raise exception 'chipin:locked_after_review' using errcode = 'P0001';
	end if;
	return new;
end;
$$;

create trigger campaigns_guard_update
	before update of slug, goal_cents on public.campaigns
	for each row execute function private.guard_campaign_update();

grant select on public.campaign_events to authenticated;
create policy campaign_events_host_read on public.campaign_events for select to authenticated
	using (public.is_campaign_host(campaign_id) or public.is_admin());

-- ---------------------------------------------------------------------------
-- Receiving accounts: host and admin only. Donors get them through
-- reveal_receiving_accounts(), never through a table read.
-- ---------------------------------------------------------------------------

grant select on public.receiving_accounts to authenticated;
grant insert (campaign_id, position, bank_id, account_name, account_number, branch, handle)
	on public.receiving_accounts to authenticated;
grant update (retired_at, position) on public.receiving_accounts to authenticated;

create policy receiving_accounts_host_read on public.receiving_accounts for select to authenticated
	using (public.is_campaign_host(campaign_id) or public.is_admin());
create policy receiving_accounts_host_insert on public.receiving_accounts for insert to authenticated
	with check (public.is_campaign_host(campaign_id)
		and exists (select 1 from public.campaigns c
			where c.id = campaign_id and c.status not in ('withdrawn', 'closed')));
create policy receiving_accounts_host_retire on public.receiving_accounts for update to authenticated
	using (public.is_campaign_host(campaign_id) and retired_at is null)
	with check (public.is_campaign_host(campaign_id));

-- ---------------------------------------------------------------------------
-- Reports, events, matches, proofs: function access only.
-- RLS is on with no policies, so even a mistaken grant reads nothing.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Campaign updates
-- ---------------------------------------------------------------------------

grant select on public.campaign_updates to anon, authenticated;
grant insert (campaign_id, title, body), delete on public.campaign_updates to authenticated;

create policy campaign_updates_read on public.campaign_updates for select
	using (exists (select 1 from public.campaigns c where c.id = campaign_id
		and (public.campaign_is_public(c.status) or c.host_id = auth.uid() or public.is_admin())));
create policy campaign_updates_host_insert on public.campaign_updates for insert to authenticated
	with check (public.is_campaign_host(campaign_id));
create policy campaign_updates_host_delete on public.campaign_updates for delete to authenticated
	using (public.is_campaign_host(campaign_id));

-- ---------------------------------------------------------------------------
-- Words of support
-- ---------------------------------------------------------------------------

grant select on public.support_messages to anon, authenticated;
grant insert (campaign_id, name, message) on public.support_messages to anon, authenticated;
grant update (host_reply, host_replied_at, hidden_at) on public.support_messages to authenticated;

create policy support_read on public.support_messages for select
	using (
		(hidden_at is null and exists (select 1 from public.campaigns c
			where c.id = campaign_id and public.campaign_is_public(c.status)))
		or public.is_campaign_host(campaign_id) or public.is_admin()
	);
create policy support_insert on public.support_messages for insert
	with check (exists (select 1 from public.campaigns c
		where c.id = campaign_id and c.status = 'active'));
create policy support_host_moderate on public.support_messages for update to authenticated
	using (public.is_campaign_host(campaign_id) or public.is_admin())
	with check (public.is_campaign_host(campaign_id) or public.is_admin());

-- ---------------------------------------------------------------------------
-- Screenshot storage
-- ---------------------------------------------------------------------------
--
-- Private bucket. A donor can write exactly one file, into the path that
-- submit_report / donor_open_screenshot_slot handed them, within 30 minutes. No
-- one can overwrite or delete through the API. Only the campaign's host (or an
-- admin) can read, and the app hands them short-lived signed URLs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('transfer-proofs', 'transfer-proofs', false, 8388608,
	array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
	public = false,
	file_size_limit = excluded.file_size_limit,
	allowed_mime_types = excluded.allowed_mime_types;

create policy transfer_proofs_upload on storage.objects for insert to anon, authenticated
	with check (bucket_id = 'transfer-proofs' and public.proof_slot_is_open(name));

create policy transfer_proofs_host_read on storage.objects for select to authenticated
	using (bucket_id = 'transfer-proofs' and public.can_view_proof(name));
