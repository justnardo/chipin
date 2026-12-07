-- Host profiles and avatars. Runs after safety_test.sql (reuses t.* helpers).

\set ON_ERROR_STOP 1
\set QUIET 1

insert into auth.users (id, email) values
	('44444444-4444-4444-4444-444444444444', 'host4@example.test'),
	('55555555-5555-5555-5555-555555555555', 'host5@example.test');
insert into public.hosts (id, display_name) values
	('44444444-4444-4444-4444-444444444444', 'Keisha Moss'),
	('55555555-5555-5555-5555-555555555555', 'Never Launched');

-- A host edits their own profile.
set role authenticated;
select t.login('44444444-4444-4444-4444-444444444444');
update public.hosts set bio = '  We run the reading circle.  ', kind = 'organisation',
	avatar_path = '44444444-4444-4444-4444-444444444444/face-1.webp'
	where id = '44444444-4444-4444-4444-444444444444';
select t.ok((select bio from public.hosts where id = auth.uid()) = 'We run the reading circle.',
	'the bio is trimmed');
select t.throws($$update public.hosts set avatar_path = '55555555-5555-5555-5555-555555555555/face-1.webp'
	where id = auth.uid()$$, 'avatar_not_yours', 'a host cannot point at another host''s photo');
select t.throws($$update public.hosts set avatar_path = '44444444-4444-4444-4444-444444444444/../x.svg' where id = auth.uid()$$,
	'check constraint', 'odd paths are refused');
select t.throws($$update public.hosts set verified_at = now() where id = auth.uid()$$,
	'permission denied', 'a host still cannot verify themselves');
update public.hosts set bio = 'x' where id = '55555555-5555-5555-5555-555555555555';
reset role;
select t.ok((select bio from public.hosts where id = '55555555-5555-5555-5555-555555555555') = '',
	'a host cannot edit someone else''s profile');

-- Storage: own folder only.
set role authenticated;
select t.login('44444444-4444-4444-4444-444444444444');
insert into storage.objects (bucket_id, name) values ('avatars', '44444444-4444-4444-4444-444444444444/face-1.webp');
select t.throws($$insert into storage.objects (bucket_id, name)
	values ('avatars', '55555555-5555-5555-5555-555555555555/face-1.webp')$$, 'row-level security',
	'a host cannot upload into another host''s folder');
reset role;

-- A new campaign inherits the face; later changes follow it.
insert into public.campaigns (slug, host_id, title, story, goal_cents, host_display_name)
values ('reading-circle', '44444444-4444-4444-4444-444444444444', 'Reading circle',
	'Shelves, a carpet and three hundred books for our Saturday readers.', 600000, 'Bain Town Reading Circle');
select t.put('c4', id::text) from public.campaigns where slug = 'reading-circle';
select t.ok((select host_avatar_path = '44444444-4444-4444-4444-444444444444/face-1.webp' and host_kind = 'organisation'
	from public.campaigns where id = t.get('c4')::uuid), 'a new campaign carries the host''s face');

-- Not public until a campaign is.
set role anon;
select t.ok(public.host_public_profile('44444444-4444-4444-4444-444444444444') is null,
	'a host with only a draft has no public profile');
select t.ok(public.host_public_profile('55555555-5555-5555-5555-555555555555') is null,
	'a host who never launched is not discoverable');
reset role;

insert into public.receiving_accounts (campaign_id, bank_id, account_name, account_number)
values (t.get('c4')::uuid, 'rbc', 'Reading Circle', '0123 4567');
select private.set_campaign_status(t.get('c4')::uuid, 'active', 'admin', 'Approved for test');

set role anon;
select t.ok((public.host_public_profile('44444444-4444-4444-4444-444444444444') ->> 'bio') = 'We run the reading circle.',
	'once live, anyone can read the profile');
select t.ok((public.host_public_profile('44444444-4444-4444-4444-444444444444') ->> 'campaign_count')::int = 1,
	'the profile counts public campaigns');
select t.ok((public.host_public_profile('44444444-4444-4444-4444-444444444444') ->> 'verified')::boolean = false,
	'the profile says when a host is not verified');
select t.ok(not (public.host_public_profile('44444444-4444-4444-4444-444444444444') ? 'phone'),
	'the profile never includes the phone number');
select t.throws($$select public.my_host_profile()$$, 'permission denied', 'anon has no own profile');
reset role;

set role authenticated;
select t.login('44444444-4444-4444-4444-444444444444');
update public.hosts set avatar_path = null, kind = 'person' where id = auth.uid();
select t.ok((public.my_host_profile() ->> 'live_campaigns')::int = 1, 'my profile counts live campaigns');
select t.ok((public.my_host_profile() ->> 'waiting')::int = 0, 'nothing is waiting yet');
reset role;
select t.ok((select host_avatar_path is null and host_kind = 'person'
	from public.campaigns where id = t.get('c4')::uuid), 'removing a photo clears it from campaigns');

select t.ok(true, 'ALL PROFILE TESTS PASSED');
