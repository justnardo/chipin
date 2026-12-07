-- End dates and the public recent-gifts list. Runs after flow_test.sql, which
-- leaves 'rainbow-centre' public with confirmed gifts from "Kendra".

\set ON_ERROR_STOP 1
\set QUIET 1

-- Recent gifts --------------------------------------------------------------
set role anon;
select t.ok(jsonb_array_length(public.campaign_recent_gifts('rainbow-centre')) >= 1,
	'anyone can see the latest confirmed gifts');
select t.ok(not exists (select 1 from jsonb_array_elements(public.campaign_recent_gifts('rainbow-centre')) g
	where g ->> 'name' <> ''), 'names stay hidden unless the donor chose to show them');
select t.ok(not exists (select 1 from jsonb_array_elements(public.campaign_recent_gifts('rainbow-centre')) g
	where g ? 'contact' or g ? 'bank_reference' or g ? 'sender_bank_id'),
	'the list carries no contact or bank details');
select t.ok(public.donor_show_name('not-a-real-token', true) = false, 'an unknown token changes nothing');
select t.ok(public.donor_show_name(t.get('token'), true), 'a donor can choose to show their name');
select t.ok(exists (select 1 from jsonb_array_elements(public.campaign_recent_gifts('rainbow-centre')) g
	where g ->> 'name' = 'Kendra'), 'then their name appears');
select t.ok(jsonb_array_length(public.campaign_recent_gifts('no-such-campaign')) = 0,
	'an unknown campaign has no gifts');
select t.ok(jsonb_array_length(public.campaign_recent_gifts('rainbow-centre', 500)) <= 10,
	'the list is capped at ten');
select public.donor_show_name(t.get('token'), false);
reset role;

-- End dates -----------------------------------------------------------------
set role authenticated;
select t.login('11111111-1111-1111-1111-111111111111');
insert into public.campaigns (slug, host_id, title, story, goal_cents, host_display_name, expires_at)
values ('ends-soon', auth.uid(), 'Ends soon', 'A short campaign with a clear end date for testing.', 50000,
	'Rainbow Centre', now() + interval '3 days');
select t.throws($$update public.campaigns set expires_at = now() + interval '5 minutes' where slug = 'ends-soon'$$,
	'bad_end_date', 'an end date has to be at least an hour away');
select t.throws($$update public.campaigns set expires_at = now() + interval '2 years' where slug = 'ends-soon'$$,
	'bad_end_date', 'an end date cannot be years away');
update public.campaigns set expires_at = now() + interval '10 days' where slug = 'ends-soon';
select t.ok((select expires_at > now() + interval '9 days' from public.campaigns where slug = 'ends-soon'),
	'a host can move their end date');
reset role;

insert into public.receiving_accounts (campaign_id, bank_id, account_name, account_number)
select id, 'rbc', 'Rainbow', '1234 5678' from public.campaigns where slug = 'ends-soon';
select private.set_campaign_status(id, 'active', 'admin', 'Approved for test') from public.campaigns where slug = 'ends-soon';
-- Backdate past the guard, as if the date had simply arrived.
set session_replication_role = replica;
update public.campaigns set expires_at = now() - interval '1 minute' where slug = 'ends-soon';
set session_replication_role = origin;

select t.ok(private.expire_campaigns() >= 1, 'the job ends campaigns past their date');
select t.ok((select status from public.campaigns where slug = 'ends-soon') = 'expired',
	'a campaign past its end date is expired');
select t.ok(exists (select 1 from public.campaign_events e join public.campaigns c on c.id = e.campaign_id
	where c.slug = 'ends-soon' and e.to_status = 'expired' and e.actor_kind = 'system'),
	'the ending is in the campaign history');
select t.ok(private.expire_campaigns() = 0, 'running the job again changes nothing');

set role anon;
select t.throws($$select private.expire_campaigns()$$, 'permission denied', 'the public cannot run the job');
reset role;

select t.ok(true, 'ALL GIFTS AND END DATE TESTS PASSED');
