-- End-to-end test of the ChipIn backend: campaign review, gated bank details,
-- donor report with screenshot, host checks and decisions, ledger guarantees,
-- RLS isolation between hosts, and the screenshot purge clock.
--
-- Run with supabase/tests/run.sh (plain Postgres + _supabase_stub.sql).

\set ON_ERROR_STOP 1
\set QUIET 1

create schema t;
grant usage on schema t to anon, authenticated, service_role;
create table t.state (k text primary key, v text);
grant all on t.state to anon, authenticated, service_role;

create function t.put(p_k text, p_v text) returns void language sql as $$
	insert into t.state values (p_k, p_v) on conflict (k) do update set v = excluded.v;
$$;
create function t.get(p_k text) returns text language sql stable as $$
	select v from t.state where k = p_k;
$$;
create function t.login(p_uid uuid) returns void language sql as $$
	select set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), false),
		set_config(
			'request.jwt.claims',
			case when p_uid is null then ''
			else json_build_object(
				'sub', p_uid,
				'aal', 'aal2',
				'amr', json_build_array(json_build_object(
					'method', 'otp',
					'timestamp', extract(epoch from now())::bigint
				))
			)::text
			end,
			false
		);
$$;
create function t.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
	if p_cond is not true then
		raise exception 'FAIL: %', p_msg;
	end if;
	raise notice 'ok - %', p_msg;
end;
$$;
create function t.throws(p_sql text, p_pattern text, p_msg text) returns void language plpgsql as $$
begin
	begin
		execute p_sql;
	exception when others then
		if sqlerrm ~* p_pattern then
			raise notice 'ok - % (refused: %)', p_msg, sqlerrm;
			return;
		end if;
		raise exception 'FAIL: % — wrong error: %', p_msg, sqlerrm;
	end;
	raise exception 'FAIL: % — expected an error matching "%"', p_msg, p_pattern;
end;
$$;
create function t.check_result(p_report jsonb, p_key text) returns text language sql immutable as $$
	select c ->> 'result' from jsonb_array_elements(p_report -> 'checks') c where c ->> 'key' = p_key;
$$;
grant execute on all functions in schema t to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
	('11111111-1111-1111-1111-111111111111', 'host1@example.test'),
	('22222222-2222-2222-2222-222222222222', 'host2@example.test'),
	('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin@example.test');
insert into public.admins (user_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

-- ---------------------------------------------------------------------------
-- Host 1 creates a campaign
-- ---------------------------------------------------------------------------
set role authenticated;
select t.login('11111111-1111-1111-1111-111111111111');

insert into public.hosts (id, display_name) values (auth.uid(), 'Rainbow Centre');

select t.throws($$insert into public.campaigns (slug, host_id, title, story, goal_cents, host_display_name, status)
	values ('sneaky', auth.uid(), 'Sneaky live campaign', 'Trying to skip review entirely here.', 100000, 'X', 'active')$$,
	'permission denied', 'host cannot insert a campaign straight into active');

insert into public.campaigns (slug, host_id, title, story, goal_cents, category, island, host_display_name)
values ('rainbow-centre', auth.uid(), 'Reopen the Rainbow Community Centre',
	'Heavy rain damaged tables, storage and electrical equipment at the centre.', 800000,
	'Community', 'np', 'Rainbow Community Centre');

select t.put('campaign', id::text) from public.campaigns where slug = 'rainbow-centre';
select t.ok((select status from public.campaigns where slug = 'rainbow-centre') = 'draft', 'new campaign starts as draft');

select t.throws($$select public.host_submit_campaign(t.get('campaign')::uuid)$$,
	'needs_receiving_account', 'cannot submit without a receiving account');

insert into public.receiving_accounts (campaign_id, bank_id, account_name, account_number, branch)
values (t.get('campaign')::uuid, 'bob', 'Rainbow Community Centre', '0000 1234 5678', 'Nassau');
select t.put('account', id::text) from public.receiving_accounts where campaign_id = t.get('campaign')::uuid;
select t.ok((select tail from public.receiving_accounts where id = t.get('account')::uuid) = '5678',
	'account tail derived from the number');

select t.throws($$update public.receiving_accounts set account_number = '9999 9999 9999' where id = t.get('account')::uuid$$,
	'permission denied', 'host cannot rewrite an account number in place');

select t.throws($$update public.campaigns set attested_cents = 99999999 where id = t.get('campaign')::uuid$$,
	'permission denied', 'host cannot write the attested total');

select t.throws($$select public.host_submit_campaign(t.get('campaign')::uuid)$$,
	'attestation_required', 'cannot submit before confirming the cause is real');
select t.throws($$select public.host_attest_campaign(t.get('campaign')::uuid, 'v0')$$,
	'unknown_statement_version', 'only a known confirmation wording is accepted');
select public.host_attest_campaign(t.get('campaign')::uuid, 'v1');
select t.ok((select statement_version = 'v1' and statement like 'I confirm this campaign is for a real cause%'
	from public.campaign_attestations where campaign_id = t.get('campaign')::uuid),
	'the exact wording the host ticked is kept');
select t.throws($$update public.campaign_attestations set statement = 'edited' where campaign_id = t.get('campaign')::uuid$$,
	'permission denied|append-only|not allowed', 'a confirmation cannot be edited');

select public.host_submit_campaign(t.get('campaign')::uuid);

-- ---------------------------------------------------------------------------
-- Isolation: host 2 and the public see nothing they should not
-- ---------------------------------------------------------------------------
select t.login('22222222-2222-2222-2222-222222222222');
insert into public.hosts (id, display_name) values (auth.uid(), 'Other Host');
select t.ok((select count(*) from public.campaigns) = 0, 'host 2 cannot see host 1''s unpublished campaign');
select t.ok((select count(*) from public.receiving_accounts) = 0, 'host 2 cannot read host 1''s accounts');
select t.throws($$insert into public.receiving_accounts (campaign_id, bank_id, account_name, account_number)
	values (t.get('campaign')::uuid, 'rbc', 'Hijacker', '1111 2222 3333')$$,
	'row-level security', 'host 2 cannot add an account to host 1''s campaign');
select t.throws($$select public.admin_set_campaign_status(t.get('campaign')::uuid, 'active', 'self-approve')$$,
	'not_allowed', 'a host cannot approve campaigns');

reset role;
set role anon;
select t.login(null);
select t.ok((select count(*) from public.campaigns) = 0, 'public cannot see a campaign under review');
select t.throws($$select public.reveal_receiving_accounts('rainbow-centre')$$, 'permission denied',
	'the public cannot call the reveal function directly');
reset role;
set role service_role;
select t.throws($$select public.reveal_receiving_accounts('rainbow-centre')$$, 'campaign_not_open',
	'bank details are not revealed before approval');

-- ---------------------------------------------------------------------------
-- Admin approves
-- ---------------------------------------------------------------------------
reset role;
set role authenticated;
select t.login('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select public.admin_set_campaign_status(t.get('campaign')::uuid, 'active', 'Pilot review passed');
reset role;
-- Backdate publication so a transfer from a few days ago falls inside the campaign.
update public.campaigns set published_at = now() - interval '10 days' where slug = 'rainbow-centre';

-- ---------------------------------------------------------------------------
-- Donor (anonymous) reports a transfer with a screenshot
-- ---------------------------------------------------------------------------
set role anon;
select t.login(null);
select t.ok((select status from public.campaigns where slug = 'rainbow-centre') = 'active', 'public sees the live campaign');
select t.ok((select attested_cents from public.campaigns where slug = 'rainbow-centre') = 0, 'total starts at zero');
select t.throws($$select * from public.receiving_accounts$$, 'permission denied',
	'public cannot read the accounts table directly');
select t.throws($$select public.reveal_receiving_accounts('rainbow-centre')$$, 'permission denied',
	'contribute flow must go through the reveal route, not the public RPC');
reset role;
set role service_role;
select t.ok(jsonb_array_length(public.reveal_receiving_accounts('rainbow-centre') -> 'accounts') = 1,
	'contribute flow reveals the one active account');
reset role;
set role anon;

select t.put('submission', public.submit_report(
	p_slug => 'rainbow-centre',
	p_pledge_cents => 10000,
	p_reported_cents => 10000,
	p_transfer_date => (now() at time zone 'America/Nassau')::date - 1,
	p_sender_bank_id => 'rbc',
	p_recipient_account_id => t.get('account')::uuid,
	p_submit_key => 'submit-key-0001',
	p_bank_reference => 'TRX-88231',
	p_donor_display_name => 'Kendra',
	p_source => 'screenshot',
	p_extracted => jsonb_build_object(
		'amount_cents', 9500,
		'transfer_date', to_char((now() at time zone 'America/Nassau')::date - 1, 'YYYY-MM-DD'),
		'recipient_tail', '5678',
		'reference', 'TRX-88231',
		'injected', 'ignored'),
	p_edited_fields => array['amount'],
	p_with_screenshot => true
)::text);

select t.put('token', t.get('submission')::jsonb ->> 'status_token');
select t.put('report', t.get('submission')::jsonb ->> 'report_id');
select t.put('path', t.get('submission')::jsonb ->> 'screenshot_upload_path');
select t.ok(char_length(t.get('token')) = 32, 'donor receives a 32-character status token');
select t.ok(t.get('path') like t.get('campaign') || '/' || t.get('report') || '/%', 'upload path is scoped to the report');

select t.throws($$select public.submit_report('rainbow-centre', 10000, 10000, current_date, 'rbc',
	t.get('account')::uuid, 'submit-key-0001')$$, 'duplicate_submission', 'double-tap does not file a second report');
-- Retry after a lost response: same key + same browser-made token -> same report.
select t.put('retry1', public.submit_report('rainbow-centre', 300, 300,
	(now() at time zone 'America/Nassau')::date, 'rbc', t.get('account')::uuid, 'submit-key-retry',
	p_status_token => 'retry-token-retry-token-retry-token-01')::text);
select t.put('retry2', public.submit_report('rainbow-centre', 300, 300,
	(now() at time zone 'America/Nassau')::date, 'rbc', t.get('account')::uuid, 'submit-key-retry',
	p_status_token => 'retry-token-retry-token-retry-token-01')::text);
select t.ok((t.get('retry1')::jsonb ->> 'report_id') = (t.get('retry2')::jsonb ->> 'report_id'),
	'retrying a lost submission returns the same report, not a second one');
select t.ok(public.get_report_status('retry-token-retry-token-retry-token-01') is not null,
	'the browser-made status link works');
select t.throws($$select public.submit_report('rainbow-centre', 300, 300, current_date, 'rbc',
	t.get('account')::uuid, 'submit-key-retry', p_status_token => 'someone-else-token-someone-else-token')$$,
	'duplicate_submission', 'reusing a submit key with a different token is refused');
select t.throws($$select public.submit_report('rainbow-centre', 10000, 10000, current_date + 3, 'rbc',
	t.get('account')::uuid, 'submit-key-0002')$$, 'bad_transfer_date', 'future transfer dates are refused');
select t.throws($$select * from public.transfer_reports$$, 'permission denied', 'public cannot read reports');
select t.ok(public.get_report_status('wrong-token-wrong-token-wrong-token') is null, 'a wrong token reveals nothing');
select t.ok((public.get_report_status(t.get('token')) ->> 'status') = 'submitted', 'donor can see their own report');

-- Screenshot upload: only into the slot that was handed out.
insert into storage.objects (bucket_id, name) values ('transfer-proofs', t.get('path'));
select t.throws($$insert into storage.objects (bucket_id, name) values ('transfer-proofs', t.get('campaign') || '/anything/evil.png')$$,
	'row-level security', 'cannot upload to a path that was not handed out');
select t.throws($$insert into storage.objects (bucket_id, name) values ('transfer-proofs', t.get('path'))$$,
	'duplicate key|row-level security', 'cannot overwrite an uploaded screenshot');
select t.ok((select count(*) from storage.objects) = 0, 'public cannot list uploaded screenshots');

reset role;
set role authenticated;
select t.login('11111111-1111-1111-1111-111111111111');
select t.ok((select count(*) from storage.objects where name = t.get('path')) = 0,
	'host cannot read the original file before metadata is stripped');
reset role;
set role service_role;
select public.finalize_proof(t.get('path'), 'image/png', 182000, repeat('ab', 32));
reset role;

-- ---------------------------------------------------------------------------
-- Host reviews with checks
-- ---------------------------------------------------------------------------
set role authenticated;
select t.login('22222222-2222-2222-2222-222222222222');
select t.throws($$select public.host_list_reports(t.get('campaign')::uuid)$$, 'campaign_not_found',
	'host 2 cannot list host 1''s reports');
select t.throws($$select public.host_mark_received(t.get('report')::uuid, 10000, 'amount_date', 'idem-host2-0001')$$,
	'report_not_found', 'host 2 cannot attest host 1''s report');
select t.ok((select count(*) from storage.objects) = 0, 'host 2 cannot see host 1''s screenshots');

select t.login('11111111-1111-1111-1111-111111111111');
select t.ok(jsonb_array_length(public.host_list_reports(t.get('campaign')::uuid)) >= 1, 'host 1 can list their reports');
select t.put('view', public.host_get_report(t.get('report')::uuid)::text);
select t.ok(t.check_result(t.get('view')::jsonb, 'screenshot') = 'pass', 'check: screenshot attached and processed');
select t.ok(t.check_result(t.get('view')::jsonb, 'amount') = 'warn', 'check: screenshot amount differs from reported -> warn');
select t.ok(t.check_result(t.get('view')::jsonb, 'recipient') = 'pass', 'check: sent to the host''s account ending 5678');
select t.ok(t.check_result(t.get('view')::jsonb, 'date') = 'pass', 'check: date matches and is inside the campaign');
select t.ok(t.check_result(t.get('view')::jsonb, 'reference') = 'pass', 'check: reference not seen before');
select t.ok(t.check_result(t.get('view')::jsonb, 'edits') = 'warn', 'check: donor edited the amount -> warn');
select t.ok(not (t.get('view')::jsonb ->> 'extracted') like '%injected%', 'unknown extraction keys are dropped');
select t.ok(not (t.get('view')::text ~* 'verified'), 'nothing in the host view says verified');
select t.ok((select count(*) from storage.objects where name = t.get('path')) = 1, 'host 1 can read their donor''s screenshot');

select public.host_request_clarification(t.get('report')::uuid,
	'Screenshot shows $95 but you reported $100. Which is right?', 'idem-clarify-0001');

reset role;
set role anon;
select t.login(null);
select t.ok((public.get_report_status(t.get('token')) ->> 'clarification_question') like 'Screenshot shows%',
	'donor sees the host''s question');
select public.donor_reply_clarification(t.get('token'), 'Sent $95 then $5 separately.', 'idem-reply-0001');
select t.ok((public.get_report_status(t.get('token')) ->> 'status') = 'submitted', 'reply returns the report to submitted');

reset role;
set role authenticated;
select t.login('11111111-1111-1111-1111-111111111111');
select public.host_mark_received(t.get('report')::uuid, 9500, 'amount_date', 'idem-receive-0001', 'First deposit');
select public.host_mark_received(t.get('report')::uuid, 9500, 'amount_date', 'idem-receive-0001', 'First deposit');
select t.ok((select attested_cents from public.campaigns where id = t.get('campaign')::uuid) = 9500,
	'retrying the same command does not double-count');
select t.ok((public.host_get_report(t.get('report')::uuid) ->> 'status') = 'partially_matched', '$95 of $100 -> partially matched');

select public.host_mark_received(t.get('report')::uuid, 500, 'amount_date', 'idem-receive-0002', 'Second deposit');
select t.ok((public.host_get_report(t.get('report')::uuid) ->> 'status') = 'marked_received', 'later $5 deposit -> received');
select t.ok((select attested_cents from public.campaigns where id = t.get('campaign')::uuid) = 10000, 'public total is $100');

select t.put('match2', (select m ->> 'id' from jsonb_array_elements(public.host_get_report(t.get('report')::uuid) -> 'matches') m
	where (m ->> 'amount_cents')::int = 500));
select t.throws($$select public.host_void_match(t.get('match2')::uuid, '', 'idem-void-0001')$$, 'reason_required',
	'voiding needs a reason');
select set_config('request.jwt.claims', json_build_object(
	'sub', '11111111-1111-1111-1111-111111111111', 'aal', 'aal2',
	'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', 1))
)::text, false);
select t.throws($$select public.host_void_match(t.get('match2')::uuid, 'That $5 was a different donor.', 'idem-void-stale')$$,
	'reauth_required', 'voiding needs a fresh email code');
select t.login('11111111-1111-1111-1111-111111111111');
select public.host_void_match(t.get('match2')::uuid, 'That $5 was a different donor.', 'idem-void-0001');
select t.ok((select attested_cents from public.campaigns where id = t.get('campaign')::uuid) = 9500, 'void subtracts from the public total');
select t.ok((public.host_get_report(t.get('report')::uuid) ->> 'status') = 'partially_matched', 'void returns report to partial');

select t.put('match1', (select m ->> 'id' from jsonb_array_elements(public.host_get_report(t.get('report')::uuid) -> 'matches') m
	where m ->> 'status' = 'active'));
select public.host_correct_match(t.get('match1')::uuid, 10000, 'Statement shows the full $100 in one deposit.', 'idem-correct-0001');
select t.ok((select attested_cents from public.campaigns where id = t.get('campaign')::uuid) = 10000, 'correction lands at $100');
select t.ok(jsonb_array_length(public.host_get_report(t.get('report')::uuid) -> 'matches') = 3,
	'ledger keeps every row: 2 voided + 1 active correction');

select t.throws($$select * from public.transfer_matches$$, 'permission denied', 'hosts cannot touch the ledger table directly');

reset role;
set role anon;
select t.ok((select count(*) from jsonb_array_elements(public.get_report_status(t.get('token')) -> 'matches') m
	where m ->> 'void_reason' = 'That $5 was a different donor.') = 1, 'donor sees why an amount was withdrawn');
reset role;

-- ---------------------------------------------------------------------------
-- Ledger is append-only even for the database owner
-- ---------------------------------------------------------------------------
select t.throws($$update public.report_events set reason = 'rewritten'$$, 'append-only', 'events cannot be edited');
select t.throws($$delete from public.report_events$$, 'append-only', 'events cannot be deleted');
select t.throws($$update public.transfer_matches set amount_cents = 1$$, 'only be voided', 'matches cannot be edited');
select t.throws($$delete from public.transfer_matches$$, 'never deleted', 'matches cannot be deleted');

-- ---------------------------------------------------------------------------
-- Duplicate reference from a second report
-- ---------------------------------------------------------------------------
set role anon;
select t.put('submission2', public.submit_report('rainbow-centre', 5000, 5000,
	(now() at time zone 'America/Nassau')::date, 'rbc', t.get('account')::uuid, 'submit-key-0003',
	'trx 88231')::text);
reset role;
set role authenticated;
select t.login('11111111-1111-1111-1111-111111111111');
select t.ok(t.check_result(public.host_get_report((t.get('submission2')::jsonb ->> 'report_id')::uuid), 'reference') = 'warn',
	'same bank reference on a second report -> warn');
select t.ok(t.check_result(public.host_get_report((t.get('submission2')::jsonb ->> 'report_id')::uuid), 'screenshot') = 'unknown',
	'typed-in report shows no screenshot');

-- ---------------------------------------------------------------------------
-- A malformed date from the screenshot reader cannot break the host's list
-- ---------------------------------------------------------------------------
reset role;
set role anon;
select t.put('submission3', public.submit_report('rainbow-centre', 700, 700,
	(now() at time zone 'America/Nassau')::date, 'rbc', t.get('account')::uuid, 'submit-key-0005',
	p_source => 'screenshot', p_extracted => '{"transfer_date": "2026-99-99", "amount_cents": 700}')::text);
reset role;
set role authenticated;
select t.login('11111111-1111-1111-1111-111111111111');
select t.ok(jsonb_array_length(public.host_list_reports(t.get('campaign')::uuid)) = 4,
	'host list still loads after a report with an impossible screenshot date');
select t.ok(not (public.host_get_report((t.get('submission3')::jsonb ->> 'report_id')::uuid) -> 'extracted') ? 'transfer_date',
	'impossible screenshot date is dropped at submission');

-- ---------------------------------------------------------------------------
-- Changing where money goes pauses the campaign
-- ---------------------------------------------------------------------------
select t.put('version_before', accounts_version::text) from public.campaigns where id = t.get('campaign')::uuid;
update public.receiving_accounts set retired_at = now() where id = t.get('account')::uuid;
select t.ok((select status from public.campaigns where id = t.get('campaign')::uuid) = 'paused',
	'retiring an account pauses the live campaign');
select t.ok((select accounts_version from public.campaigns where id = t.get('campaign')::uuid) = t.get('version_before')::int + 1,
	'accounts version bumped');
reset role;
set role anon;
select t.throws($$select public.reveal_receiving_accounts('rainbow-centre')$$, 'permission denied',
	'paused campaign still hides the public reveal RPC');
reset role;
set role service_role;
select t.throws($$select public.reveal_receiving_accounts('rainbow-centre')$$, 'campaign_not_open',
	'paused campaign does not reveal bank details');
select t.throws($$select public.submit_report('rainbow-centre', 100, 100, current_date, 'rbc', t.get('account')::uuid, 'submit-key-0004')$$,
	'campaign_not_open', 'paused campaign takes no new reports');
reset role;

-- ---------------------------------------------------------------------------
-- Screenshot purge clock: 30 days after the host's first decision
-- ---------------------------------------------------------------------------
select t.ok((select purge_after::date - (select decided_at::date from public.transfer_reports where id = t.get('report')::uuid)
	from public.report_proofs where storage_path = t.get('path')) = 30, 'screenshot purge set 30 days after decision');
set role service_role;
select t.ok((select count(*) from public.proofs_due_for_purge() where storage_path = t.get('path')) = 0,
	'not due for purge yet');
reset role;
update public.report_proofs set purge_after = now() - interval '1 minute' where storage_path = t.get('path');
set role service_role;
select t.ok((select count(*) from public.proofs_due_for_purge() where storage_path = t.get('path')) = 1,
	'due for purge once 30 days pass');
select public.mark_proof_purged(id) from public.proofs_due_for_purge() where storage_path = t.get('path');
reset role;
set role authenticated;
select t.login('11111111-1111-1111-1111-111111111111');
select t.ok(t.check_result(public.host_get_report(t.get('report')::uuid), 'screenshot') = 'unknown',
	'after purge the host sees it was deleted on schedule');
select t.ok((select count(*) from storage.objects where name = t.get('path')) = 0, 'purged screenshot no longer readable');
reset role;

set role anon;
select t.throws($$select public.host_mark_received(t.get('report')::uuid, 1, 'amount_date', 'idem-anon-0001')$$,
	'permission denied', 'anonymous callers cannot run host commands');
select t.throws($$select public.finalize_proof('x', 'image/png', 1, repeat('ab', 32))$$,
	'permission denied', 'only Edge Functions can finalize screenshots');
reset role;

-- ---------------------------------------------------------------------------
-- Cleanup job secret lives in the vault; only the service role can check it
-- ---------------------------------------------------------------------------
insert into vault.decrypted_secrets values ('chipin_cron_secret', repeat('s3cr3t', 8));
set role service_role;
select t.ok(public.cron_secret_ok(repeat('s3cr3t', 8)), 'cleanup job accepts the vault secret');
select t.ok(not public.cron_secret_ok('wrong-secret-wrong-secret-wrong-secret'), 'cleanup job rejects anything else');
reset role;
set role anon;
select t.throws($$select public.cron_secret_ok('x')$$, 'permission denied', 'the public cannot probe the cleanup secret');
reset role;

select t.ok(true, 'ALL TESTS PASSED');
