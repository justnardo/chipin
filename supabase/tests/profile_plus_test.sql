-- Richer profiles: mission, causes, socials, badges, activity, following.
-- Runs after team_test.sql. Reuses Keisha (4444) and her live 'reading-circle'
-- campaign from profile_test.sql, and Never Launched (5555).

\set ON_ERROR_STOP 1
\set QUIET 1

-- Editing the new fields.
set role authenticated;
select t.login('44444444-4444-4444-4444-444444444444');
update public.hosts set tagline = '  Books for every child in Bain Town.  ',
	cause_tags = '{Education,Community,Education}',
	social_instagram = '@bainreads', social_website = 'https://bainreads.org/about'
	where id = auth.uid();
select t.ok((select tagline = 'Books for every child in Bain Town.' from public.hosts where id = auth.uid()),
	'the tagline is trimmed');
select t.ok((select social_instagram = 'bainreads' from public.hosts where id = auth.uid()),
	'a leading @ is dropped from handles');
select t.ok((select cardinality(cause_tags) = 2 from public.hosts where id = auth.uid()),
	'duplicate cause tags collapse');
select t.throws($$update public.hosts set cause_tags = '{Medical,Community,Education,Funeral}' where id = auth.uid()$$,
	'check constraint', 'at most three cause tags');
select t.throws($$update public.hosts set social_website = 'javascript:alert(1)' where id = auth.uid()$$,
	'check constraint', 'a website must be an https address');
select t.throws($$update public.hosts set social_instagram = 'bad handle/../x' where id = auth.uid()$$,
	'check constraint', 'a handle cannot carry a path');
select t.ok((public.my_host_profile() ->> 'tagline') = 'Books for every child in Bain Town.',
	'my profile returns the tagline for editing');
reset role;

-- The public profile.
set role anon;
select t.login(null);
select t.ok((public.host_public_profile('44444444-4444-4444-4444-444444444444') -> 'socials' ->> 'instagram') = 'bainreads',
	'socials are public');
select t.ok(jsonb_array_length(public.host_public_profile('44444444-4444-4444-4444-444444444444') -> 'cause_tags') = 2,
	'cause tags are public');
select t.ok(exists (select 1 from jsonb_array_elements(
		public.host_public_profile('44444444-4444-4444-4444-444444444444') -> 'badges') b
		where b ->> 'id' = 'first_campaign'),
	'a host with a live campaign has the first-campaign badge');
select t.ok(not exists (select 1 from jsonb_array_elements(
		public.host_public_profile('44444444-4444-4444-4444-444444444444') -> 'badges') b
		where b ->> 'id' = 'keeps_updated'),
	'no updates yet, so no keeps-updated badge');
select t.ok(public.host_activity('55555555-5555-5555-5555-555555555555') is null,
	'a host with nothing public has no activity');
select t.ok(exists (select 1 from jsonb_array_elements(public.host_activity('44444444-4444-4444-4444-444444444444')) e
		where e ->> 'kind' = 'started' and e ->> 'slug' = 'reading-circle'),
	'going live shows in the activity');
reset role;

-- Updates earn the badge and show in activity.
insert into public.campaign_updates (campaign_id, title, body)
select id, 'Shelves are up', 'Thank you all.' from public.campaigns where slug = 'reading-circle';
insert into public.campaign_updates (campaign_id, title, body)
select id, 'Carpet arrived', 'Thank you all.' from public.campaigns where slug = 'reading-circle';
insert into public.campaign_updates (campaign_id, title, body)
select id, 'Books on the way', 'Thank you all.' from public.campaigns where slug = 'reading-circle';
set role anon;
select t.ok(exists (select 1 from jsonb_array_elements(
		public.host_public_profile('44444444-4444-4444-4444-444444444444') -> 'badges') b
		where b ->> 'id' = 'keeps_updated'),
	'three updates earn the keeps-updated badge');
select t.ok(exists (select 1 from jsonb_array_elements(public.host_activity('44444444-4444-4444-4444-444444444444')) e
		where e ->> 'kind' = 'update' and e ->> 'detail' = 'Books on the way'),
	'updates show in the activity');
reset role;

-- Following: double opt-in.
set role anon;
select t.throws($$select public.follow_host('55555555-5555-5555-5555-555555555555', 'fan@example.test')$$,
	'host_not_found', 'you cannot follow a host with nothing public');
select t.throws($$select public.follow_host('44444444-4444-4444-4444-444444444444', 'not-an-email')$$,
	'bad_email', 'the email must look like one');
select t.ok(public.follow_host('44444444-4444-4444-4444-444444444444', ' Fan@Example.test ') = 'check_email',
	'following sends a confirmation');
select t.throws($$select * from public.host_follows$$, 'permission denied',
	'anon cannot read the follower list');
reset role;
select t.ok((select count(*) = 1 from private.email_outbox where kind = 'follow_confirm' and to_email = 'fan@example.test'),
	'one confirmation email is queued');
select t.ok((select confirmed_at is null from public.host_follows where email = 'fan@example.test'),
	'not following until confirmed');

set role anon;
select t.ok(public.follow_host('44444444-4444-4444-4444-444444444444', 'fan@example.test') = 'check_email',
	'asking twice gives the same answer');
reset role;
select t.ok((select count(*) = 1 from private.email_outbox where kind = 'follow_confirm' and to_email = 'fan@example.test'),
	'asking twice the same day does not send a second email');

-- Confirm with the token from the email.
select t.put('ftok', substring(cta_url from 't=([A-Za-z0-9_-]+)'))
from private.email_outbox where kind = 'follow_confirm' and to_email = 'fan@example.test';
set role anon;
select t.ok(public.confirm_follow('not-a-real-token-at-all-xxxxxxx') is null, 'a wrong token does nothing');
select t.ok((public.confirm_follow(t.get('ftok')) ->> 'host_id') = '44444444-4444-4444-4444-444444444444',
	'the emailed link confirms the follow');
select t.ok((public.host_public_profile('44444444-4444-4444-4444-444444444444') ->> 'follower_count')::int = 1,
	'the profile counts confirmed followers');
reset role;

-- A new campaign going live emails followers once, with an unfollow link.
insert into public.campaigns (slug, host_id, title, story, goal_cents, host_display_name)
values ('reading-circle-two', '44444444-4444-4444-4444-444444444444', 'Second reading room',
	'A second room for the older readers, with desks and good lights.', 300000, 'Bain Town Reading Circle');
select t.put('c4b', id::text) from public.campaigns where slug = 'reading-circle-two';
insert into public.receiving_accounts (campaign_id, bank_id, account_name, account_number)
values (t.get('c4b')::uuid, 'rbc', 'Reading Circle', '0123 4567');
select private.set_campaign_status(t.get('c4b')::uuid, 'active', 'admin', 'Approved for test');
select t.ok((select count(*) = 1 from private.email_outbox
		where kind = 'host_new_campaign' and to_email = 'fan@example.test'),
	'followers hear when a new campaign goes live');
select t.ok((select data ->> 'unsubscribe_url' like 'https://chipin242.com/follow/stop?t=%'
		from private.email_outbox where kind = 'host_new_campaign' and to_email = 'fan@example.test'),
	'the email carries an unfollow link');
select private.set_campaign_status(t.get('c4b')::uuid, 'paused', 'admin', 'Pause for test');
select private.set_campaign_status(t.get('c4b')::uuid, 'active', 'admin', 'Back on for test');
select t.ok((select count(*) = 1 from private.email_outbox
		where kind = 'host_new_campaign' and to_email = 'fan@example.test'),
	'a campaign coming back from a pause does not email again');

-- Unfollow.
select t.put('utok', unsub_token) from public.host_follows where email = 'fan@example.test';
set role anon;
select t.ok((public.unfollow_host(t.get('utok')) ->> 'host_id') = '44444444-4444-4444-4444-444444444444',
	'the unfollow link works without signing in');
select t.ok(public.unfollow_host(t.get('utok')) is null, 'using it twice is harmless');
select t.ok((public.host_public_profile('44444444-4444-4444-4444-444444444444') ->> 'follower_count')::int = 0,
	'the follower is gone');
reset role;

-- Flood guard: one address, many hosts, capped per day.
insert into public.host_follows (host_id, email, unsub_token)
select '44444444-4444-4444-4444-444444444444', 'victim' || g || '@example.test', 'tok' || g || repeat('x', 30)
from generate_series(1, 1) g;
update public.host_follows set email = 'victim@example.test' where email = 'victim1@example.test';
insert into public.host_follows (host_id, email, unsub_token, created_at)
select h.id, 'victim@example.test', 'vtok' || h.id, now()
from public.hosts h where h.id <> '44444444-4444-4444-4444-444444444444' limit 4;
set role anon;
select t.ok(public.follow_host('44444444-4444-4444-4444-444444444444', 'victim@example.test') = 'too_many',
	'one address cannot be sent endless confirmations');
reset role;
