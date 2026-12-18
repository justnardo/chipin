-- Safety layer: community reports and auto-pause, host ID verification and the
-- review agent's limits, the append-only safety log, and notifications.
--
-- Runs after flow_test.sql in the same database (it reuses the t.* helpers).

\set ON_ERROR_STOP 1
\set QUIET 1

create function t.as_device(p_ip text) returns void language sql as $$
	select set_config('request.jwt.claim.sub', '', false),
		set_config('request.jwt.claims', '', false),
		set_config('request.headers', json_build_object('x-forwarded-for', p_ip, 'user-agent', 'test')::text, false);
$$;
grant execute on function t.as_device(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- People and a live campaign
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
	('33333333-3333-3333-3333-333333333333', 'host3@example.test'),
	('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'agent@example.test');
insert into public.admins (user_id, role) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'agent');
insert into public.hosts (id, display_name) values ('33333333-3333-3333-3333-333333333333', 'St. Agnes Church');
insert into public.campaigns (slug, host_id, title, story, goal_cents, host_display_name)
values ('choir-trip', '33333333-3333-3333-3333-333333333333', 'Choir trip',
	'Help our youth choir travel to sing in Kingston this summer.', 100000, 'St. Agnes Church');
select t.put('c3', id::text) from public.campaigns where slug = 'choir-trip';
insert into public.receiving_accounts (campaign_id, bank_id, account_name, account_number)
values (t.get('c3')::uuid, 'bob', 'St Agnes', '1111 2222');
select private.set_campaign_status(t.get('c3')::uuid, 'active', 'admin', 'Approved for test');

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
set role anon;
select t.as_device('10.0.0.1');
select t.throws($$select public.report_campaign('choir-trip', 'nonsense')$$, 'bad_reason', 'unknown reasons are refused');
select t.throws($$select public.report_campaign('choir-trip', 'other', 'short')$$, 'details_required',
	'"something else" needs a description');
select t.ok((public.report_campaign('choir-trip', 'scam_or_fraud', 'Looks fake') ->> 'duplicate') = 'false',
	'anyone can report a campaign');
select t.ok((public.report_campaign('choir-trip', 'misleading') ->> 'duplicate') = 'true',
	'a second report from the same device counts once');
select t.throws($$select * from public.campaign_reports$$, 'permission denied', 'the public cannot read reports');
select t.as_device('10.0.0.2');
select public.report_campaign('choir-trip', 'impersonation');
reset role;
select t.ok((select status from public.campaigns where id = t.get('c3')::uuid) = 'active',
	'two reporters do not pause a campaign');

set role anon;
select t.as_device('10.0.0.3');
select public.report_campaign('choir-trip', 'not_a_real_need');
reset role;
select t.ok((select status from public.campaigns where id = t.get('c3')::uuid) = 'paused',
	'three different reporters in a week pause it');
select t.ok(exists (select 1 from public.admin_actions where action = 'auto_paused' and target_id = t.get('c3')::uuid),
	'the auto-pause is in the safety log');
select t.ok((select count(*) from private.email_outbox where kind = 'campaign_reported'
	and to_email = 'admin@example.test') = 3, 'the owner is emailed about every report');
select t.ok(not exists (select 1 from private.email_outbox where kind = 'campaign_reported'
	and to_email = 'agent@example.test'), 'the review agent is not emailed owner notices');
select t.ok((select count(*) from public.campaign_reports where reporter ~ '^a:[0-9a-f]{64}$') = 3
	and not exists (select 1 from public.campaign_reports where reporter like '%10.0.0%'),
	'reporters are stored as hashes, never raw IP addresses');

set role authenticated;
select t.login('33333333-3333-3333-3333-333333333333');
select t.throws($$select public.report_campaign('choir-trip', 'offensive')$$, 'cannot_report_own_campaign',
	'hosts cannot report their own campaign');
select t.throws($$select public.admin_resolve_campaign_reports(t.get('c3')::uuid, 'dismissed', 'fine')$$,
	'not_allowed', 'hosts cannot clear reports');
select t.login('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select t.throws($$select public.admin_resolve_campaign_reports(t.get('c3')::uuid, 'dismissed', 'fine')$$,
	'not_allowed', 'the review agent cannot clear reports');
select t.ok(not public.is_admin(), 'the review agent does not get owner powers');
select t.login('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select t.ok(public.admin_resolve_campaign_reports(t.get('c3')::uuid, 'dismissed', 'Checked with the church') = 3,
	'the owner can dismiss the open reports');
select public.admin_set_campaign_status(t.get('c3')::uuid, 'active', 'Reports reviewed');
reset role;
select t.ok((select count(*) from public.admin_actions where target_id = t.get('c3')::uuid
	and action in ('reports_dismissed', 'campaign_active')) = 2, 'the decision and reinstatement are logged');
select t.throws($$update public.admin_actions set reason = 'x'$$, 'append-only|not allowed|never',
	'the safety log cannot be edited');

-- ---------------------------------------------------------------------------
-- Host ID verification
-- ---------------------------------------------------------------------------
set role authenticated;
select t.login('33333333-3333-3333-3333-333333333333');
select t.throws($$select public.host_start_verification('library_card')$$, 'bad_id_type', 'only government IDs');
select t.put('slot', public.host_start_verification('passport')::text);
select t.put('v', (t.get('slot')::jsonb ->> 'verification_id'));
select t.ok(public.verification_slot_is_open(t.get('slot')::jsonb ->> 'id_upload_path'), 'the host can upload to their slot');
select t.throws($$select public.host_submit_verification(t.get('v')::uuid)$$, 'photos_missing', 'both photos are required');
reset role;
insert into storage.objects (bucket_id, name, owner) values
	('host-verifications', t.get('slot')::jsonb ->> 'id_upload_path', '33333333-3333-3333-3333-333333333333'),
	('host-verifications', t.get('slot')::jsonb ->> 'selfie_upload_path', '33333333-3333-3333-3333-333333333333');
set role authenticated;
select t.login('33333333-3333-3333-3333-333333333333');
select public.host_submit_verification(t.get('v')::uuid);
select t.ok(not public.can_view_verification(t.get('slot')::jsonb ->> 'id_upload_path'),
	'the host cannot read back their ID photo');
select t.throws($$select public.review_verification(t.get('v')::uuid, 'approve')$$, 'not_allowed',
	'hosts cannot approve themselves');
select t.login('22222222-2222-2222-2222-222222222222');
select t.ok(not public.verification_slot_is_open(t.get('slot')::jsonb ->> 'id_upload_path'),
	'another host cannot write into the slot');

select t.login('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select t.ok(public.can_view_verification(t.get('slot')::jsonb ->> 'selfie_upload_path'),
	'the review agent can see photos waiting for review');
select t.throws($$select public.review_verification(t.get('v')::uuid, 'reject', 'Blurry photo')$$,
	'agent_cannot_reject', 'the review agent can never decline');
select t.ok((public.review_verification(t.get('v')::uuid, 'flag', 'Name differs from the host') ->> 'status') = 'flagged',
	'the review agent can flag for the owner');
select t.throws($$select public.review_verification(t.get('v')::uuid, 'approve')$$, 'transition_not_allowed',
	'once flagged, only the owner decides');

select t.login('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select public.review_verification(t.get('v')::uuid, 'approve', 'Treasurer of the church');
reset role;
select t.ok((select verified_at is not null from public.hosts where id = '33333333-3333-3333-3333-333333333333'),
	'approval verifies the host');
select t.ok((select host_verified from public.campaigns where id = t.get('c3')::uuid), 'their campaigns carry the badge');
select t.ok(exists (select 1 from public.verification_files_due_for_purge(10) where id = t.get('v')::uuid),
	'ID photos are queued for deletion as soon as a decision is made');
set role authenticated;
select t.login('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select t.ok(not public.can_view_verification(t.get('slot')::jsonb ->> 'id_upload_path'),
	'nobody can open the photos after the decision');
reset role;
select t.ok(exists (select 1 from private.email_outbox where kind = 'verification_approved'
	and to_email = 'host3@example.test'), 'the host is emailed when verified');
set role anon;
select t.throws($$select * from public.verification_files_due_for_purge(10)$$, 'permission denied',
	'only the cleanup job can list photos to delete');
reset role;

-- ---------------------------------------------------------------------------
-- Notifications are private to their owner
-- ---------------------------------------------------------------------------
set role authenticated;
select t.login('33333333-3333-3333-3333-333333333333');
select t.ok((select count(*) from public.notifications) > 0 and
	(select bool_and(user_id = auth.uid()) from public.notifications), 'hosts see only their own notifications');
select t.ok(public.mark_notifications_read() > 0, 'hosts can mark their notifications read');
select t.ok(public.unread_notification_count() = 0, 'marking all read clears the count');
select t.throws($$select * from private.email_outbox$$, 'permission denied', 'nobody can read the email queue');
reset role;

select t.ok(true, 'ALL SAFETY TESTS PASSED');
