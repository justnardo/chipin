-- The hourly purge removes rate-limit codes older than a day and keeps fresh ones.
begin;
insert into private.reveal_attempts (ip_hash, slug, created_at) values
	(repeat('a', 64), 'x', now() - interval '25 hours'),
	(repeat('b', 64), 'x', now() - interval '2 hours');
select t.ok(private.purge_reveal_attempts() = 1, 'purge removes codes older than a day');
select t.ok((select count(*) from private.reveal_attempts where ip_hash = repeat('b', 64)) = 1,
	'purge keeps codes from the last day');
select t.ok((select count(*) from private.reveal_attempts where ip_hash = repeat('a', 64)) = 0,
	'the old code is gone');
rollback;
