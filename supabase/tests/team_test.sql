-- Co-hosts and team pages. Runs last; makes its own campaign.

\set ON_ERROR_STOP 1
\set QUIET 1

insert into auth.users (id, email) values
	('66666666-6666-6666-6666-666666666666', 'cohost@example.test'),
	('77777777-7777-7777-7777-777777777777', 'walker@example.test'),
	('88888888-8888-8888-8888-888888888888', 'stranger@example.test');
insert into public.hosts (id, display_name) values ('88888888-8888-8888-8888-888888888888', 'Stranger');

-- A live campaign owned by host 1111.
insert into public.campaigns (slug, host_id, title, story, goal_cents, host_display_name)
values ('choir-kingston', '11111111-1111-1111-1111-111111111111', 'Send the choir to Kingston',
	'Our youth choir was invited to sing in Kingston and needs help with flights.', 800000, 'St Agnes Choir');
select t.put('choir', id::text) from public.campaigns where slug = 'choir-kingston';
insert into public.receiving_accounts (campaign_id, bank_id, account_name, account_number)
values (t.get('choir')::uuid, 'rbc', 'St Agnes Choir', '0101 2020 3030');
select t.put('choir_acct', id::text) from public.receiving_accounts where campaign_id = t.get('choir')::uuid;
select private.set_campaign_status(t.get('choir')::uuid, 'active', 'admin', 'Approved for test');

-- Co-host invites ----------------------------------------------------------
set role authenticated;
select t.login('88888888-8888-8888-8888-888888888888');
select t.throws($$select public.host_create_cohost_invite(t.get('choir')::uuid)$$, 'campaign_not_found',
	'only the owner can invite co-hosts');
select t.login('11111111-1111-1111-1111-111111111111');
select t.put('invite', public.host_create_cohost_invite(t.get('choir')::uuid));
select t.ok(char_length(t.get('invite')) = 32, 'the owner gets a one-time invite link');
reset role;

set role anon;
select t.login(null);
select t.ok((public.cohost_invite_preview(t.get('invite')) ->> 'campaign_slug') = 'choir-kingston',
	'the invite page can show which campaign it is for');
select t.ok(public.cohost_invite_preview('nope-nope-nope-nope-nope-nope') is null, 'a bad link shows nothing');
select t.throws($$select public.accept_cohost_invite(t.get('invite'))$$, 'permission denied',
	'you must be signed in to accept');
reset role;

set role authenticated;
select t.login('66666666-6666-6666-6666-666666666666');
select t.ok(not public.is_campaign_team(t.get('choir')::uuid), 'before accepting, not on the team');
select t.ok(public.accept_cohost_invite(t.get('invite'), 'Deacon Rolle') = 'choir-kingston', 'accepting joins the team');
select t.ok(public.is_campaign_team(t.get('choir')::uuid), 'now on the team');
select t.ok((select display_name from public.hosts where id = auth.uid()) = 'Deacon Rolle',
	'a new co-host gets a profile with the name they gave');
select t.ok(public.accept_cohost_invite(t.get('invite')) = 'choir-kingston', 'opening the link again is harmless');
reset role;

set role authenticated;
select t.login('88888888-8888-8888-8888-888888888888');
select t.throws($$select public.accept_cohost_invite(t.get('invite'))$$, 'invite_not_found',
	'a used link cannot add anyone else');
select t.ok(public.campaign_team(t.get('choir')::uuid) is null, 'outsiders cannot list the team');
reset role;

set role anon;
select t.login(null);
select t.ok(jsonb_array_length(public.campaign_cohosts_public('choir-kingston')) = 1,
	'the public sees the co-host on the campaign page');
select t.ok(not (public.campaign_cohosts_public('choir-kingston') -> 0 ? 'email'),
	'without their email');
reset role;

-- What a co-host can and cannot do ----------------------------------------
set role authenticated;
select t.login('66666666-6666-6666-6666-666666666666');
select t.ok(jsonb_array_length(public.campaign_team(t.get('choir')::uuid)) = 2, 'the team sees owner and co-host');
insert into public.campaign_updates (campaign_id, title, body)
values (t.get('choir')::uuid, 'Flights booked', 'We booked the first ten seats today.');
select t.ok((select count(*) from public.campaign_updates where campaign_id = t.get('choir')::uuid) = 1,
	'a co-host can post an update');
select t.throws($$insert into public.receiving_accounts (campaign_id, bank_id, account_name, account_number)
	values (t.get('choir')::uuid, 'rbc', 'Someone Else', '9999 8888 7777')$$, 'row-level security',
	'a co-host cannot add a bank account');
select t.throws($$select public.host_set_campaign_status(t.get('choir')::uuid, 'closed', 'Done')$$,
	'campaign_not_found|not_allowed', 'a co-host cannot close the campaign');
select t.throws($$select public.host_create_cohost_invite(t.get('choir')::uuid)$$, 'campaign_not_found',
	'a co-host cannot invite more co-hosts');
update public.campaigns set title = 'Hijacked' where id = t.get('choir')::uuid;
select t.ok((select title from public.campaigns where id = t.get('choir')::uuid) = 'Send the choir to Kingston',
	'a co-host cannot edit the campaign itself');
reset role;

-- Team pages ---------------------------------------------------------------
set role authenticated;
select t.login('77777777-7777-7777-7777-777777777777');
select t.throws($$select public.create_team_page('choir-kingston', 'Ava', 'Ava walks for the choir', '', 50000)$$,
	'team_pages_closed', 'no team pages until the owner turns them on');
select t.login('66666666-6666-6666-6666-666666666666');
update public.campaigns set allow_team_pages = true where id = t.get('choir')::uuid;
reset role;
select t.ok(not (select allow_team_pages from public.campaigns where id = t.get('choir')::uuid),
	'a co-host cannot turn team pages on');
set role authenticated;
select t.login('11111111-1111-1111-1111-111111111111');
update public.campaigns set allow_team_pages = true where id = t.get('choir')::uuid;
select t.login('77777777-7777-7777-7777-777777777777');
select t.put('page', public.create_team_page('choir-kingston', 'Ava Smith', 'Ava walks Bay Street for the choir',
	'Every mile is a dollar for flights.', 50000));
select t.ok(t.get('page') like 'ava-walks-bay-street-for-the-choir-%', 'a supporter starts a team page');
select t.throws($$select public.create_team_page('choir-kingston', 'Ava', 'x', '', 50000)$$, 'bad_title',
	'a team page needs a real title');
reset role;

set role anon;
select t.login(null);
select t.ok((public.team_page(t.get('page')) ->> 'display_name') = 'Ava Smith', 'anyone can open the team page');
select t.ok((public.team_page(t.get('page')) -> 'campaign' ->> 'slug') = 'choir-kingston', 'it names its campaign');
select t.ok(not (public.team_page(t.get('page')) -> 'campaign' ? 'receiving_accounts'),
	'a team page carries no bank details of its own');
select t.ok(jsonb_array_length(public.campaign_team_pages('choir-kingston')) = 1, 'the campaign lists its team pages');

-- A gift through the team page.
select t.as_device('10.7.7.7');
select t.put('gift', public.submit_report(
	p_slug => 'choir-kingston', p_pledge_cents => 4000, p_reported_cents => 4000,
	p_transfer_date => (now() at time zone 'America/Nassau')::date,
	p_sender_bank_id => 'rbc', p_recipient_account_id => t.get('choir_acct')::uuid,
	p_submit_key => 'team-gift-0001', p_donor_display_name => 'Grandma Smith')::text);
select t.put('gift_token', t.get('gift')::jsonb ->> 'status_token');
select t.put('gift_report', t.get('gift')::jsonb ->> 'report_id');
select t.ok(not public.donor_attribute_team_page(t.get('gift_token'), 'no-such-page'), 'an unknown page is ignored');
select t.ok(public.donor_attribute_team_page(t.get('gift_token'), t.get('page')), 'the gift is tagged with the page');
select t.ok(not public.donor_attribute_team_page(t.get('gift_token'), t.get('page')), 'only once');
select t.ok((public.team_page(t.get('page')) ->> 'raised_cents')::bigint = 0,
	'an unconfirmed gift does not count yet');
reset role;

-- The co-host confirms it.
set role authenticated;
select t.login('66666666-6666-6666-6666-666666666666');
select t.ok(jsonb_array_length(public.host_list_reports(t.get('choir')::uuid)) = 1, 'a co-host sees the reported gift');
select public.host_mark_received(t.get('gift_report')::uuid, 4000, 'amount_date', 'idem-cohost-0001');
select t.ok(exists (select 1 from public.notifications n where n.user_id = auth.uid() and n.kind = 'report_submitted'),
	'the co-host was told about the gift');
select t.login('88888888-8888-8888-8888-888888888888');
select t.throws($$select public.host_list_reports(t.get('choir')::uuid)$$, 'campaign_not_found',
	'an outsider cannot see gifts');
reset role;

set role anon;
select t.login(null);
select t.ok((public.team_page(t.get('page')) ->> 'raised_cents')::bigint = 4000,
	'once confirmed, the gift counts on the team page');
select t.ok((select attested_cents from public.campaigns where slug = 'choir-kingston') = 4000,
	'and on the campaign total');
reset role;

-- Moderation.
set role authenticated;
select t.login('88888888-8888-8888-8888-888888888888');
select t.throws($$select public.host_set_team_page_hidden((public.team_page(t.get('page')) ->> 'id')::uuid, true)$$,
	'team_page_not_found', 'an outsider cannot hide a team page');
select t.login('66666666-6666-6666-6666-666666666666');
select public.host_set_team_page_hidden((public.team_page(t.get('page')) ->> 'id')::uuid, true);
reset role;
set role anon;
select t.login(null);
select t.ok(public.team_page(t.get('page')) is null, 'a hidden team page cannot be opened');
select t.ok(jsonb_array_length(public.campaign_team_pages('choir-kingston')) = 0, 'or listed');
reset role;

-- Leaving.
set role authenticated;
select t.login('66666666-6666-6666-6666-666666666666');
select t.ok(public.remove_cohost(t.get('choir')::uuid, auth.uid()), 'a co-host can leave');
select t.ok(not public.is_campaign_team(t.get('choir')::uuid), 'and is off the team');
reset role;

select t.ok(true, 'ALL CO-HOST AND TEAM PAGE TESTS PASSED');
