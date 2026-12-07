-- ChipIn core schema
--
-- Ground rules (docs/stage-0/STATE-MACHINES.md):
--   * ChipIn never holds money. Every amount here is either what a donor SAYS they
--     sent or what a host SAYS arrived. Public totals count host attestations only.
--   * Money is integer cents, BSD only.
--   * History is append-only. report_events and transfer_matches are never edited
--     or deleted; corrections append compensating rows.
--   * Report status is a projection of the ledger, maintained by functions in the
--     next migration, never set directly by a client.
--   * A payment screenshot is a matching aid. Nothing derived from it is ever
--     "verified": the checks it feeds are pass / warn / unknown flags for the host.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.campaign_category as enum
	('Community', 'Medical', 'Education', 'Funeral', 'Emergency', 'Other');

create type public.campaign_island as enum
	('np', 'gb', 'abaco', 'eleuthera', 'exuma', 'other');

create type public.campaign_status as enum (
	'draft', 'submitted', 'under_review', 'active', 'rejected',
	'paused', 'withdrawn', 'goal_met', 'expired', 'closed'
);

create type public.report_status as enum (
	'submitted', 'clarification_requested', 'marked_received', 'partially_matched',
	'marked_not_found', 'closed_unresolved', 'confirmation_voided'
);

create type public.report_source as enum ('manual', 'screenshot');

-- chipin_code is listed so the enum never needs a breaking change, but nothing may
-- create one until the bank/channel evidence matrix supports ChipIn references.
create type public.matching_method as enum
	('chipin_code', 'bank_reference', 'amount_date', 'manual_audit');

create type public.match_status as enum ('active', 'voided');

create type public.actor_kind as enum ('donor', 'host', 'admin', 'system');

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------

-- A host is a signed-in Supabase user (email one-time code). Donors never have
-- accounts; they hold a private status link instead.
create table public.hosts (
	id uuid primary key references auth.users (id) on delete cascade,
	display_name text not null check (char_length(display_name) between 2 and 80),
	phone text check (phone is null or char_length(phone) <= 30),
	created_at timestamptz not null default now()
);

-- Pilot reviewers / moderators. Kept as a table, not a JWT claim, so access can be
-- revoked instantly without waiting for a token to expire.
create table public.admins (
	user_id uuid primary key references auth.users (id) on delete cascade,
	created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------

-- Mirrors src/lib/prototype/banks.ts. A table rather than an enum so a new
-- channel is an insert, not a migration that rewrites a type.
create table public.bank_channels (
	id text primary key check (id ~ '^[a-z0-9_-]{2,24}$'),
	name text not null,
	kind text not null check (kind in ('bank', 'wallet', 'credit-union')),
	active boolean not null default true
);

insert into public.bank_channels (id, name, kind) values
	('rbc', 'RBC Royal Bank (Bahamas)', 'bank'),
	('cibc', 'CIBC Caribbean', 'bank'),
	('scotia', 'Scotiabank (Bahamas)', 'bank'),
	('fidelity', 'Fidelity Bank (Bahamas)', 'bank'),
	('bob', 'Bank of The Bahamas', 'bank'),
	('commonwealth', 'Commonwealth Bank', 'bank'),
	('tscu', 'Teachers & Salaried Workers Co-op Credit Union', 'credit-union'),
	('sanddollar', 'Sand Dollar', 'wallet'),
	('kanoo', 'Kanoo', 'wallet'),
	('omni', 'Omni Financial', 'wallet'),
	('other', 'Another bank or wallet', 'bank');

-- Business-day timers skip weekends and these dates. Fill each year before it starts.
create table public.public_holidays (
	day date primary key,
	name text not null
);

-- ---------------------------------------------------------------------------
-- Campaigns
-- ---------------------------------------------------------------------------

create table public.campaigns (
	id uuid primary key default gen_random_uuid(),
	slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$'),
	host_id uuid not null references public.hosts (id) on delete restrict,
	title text not null check (char_length(title) between 4 and 120),
	story text not null check (char_length(story) between 20 and 8000),
	goal_cents bigint not null check (goal_cents between 1000 and 100000000),
	category public.campaign_category not null default 'Community',
	island public.campaign_island not null default 'other',
	location text not null default '' check (char_length(location) <= 120),
	host_display_name text not null check (char_length(host_display_name) between 2 and 80),
	cover_image text not null default '' check (char_length(cover_image) <= 300),
	cover_image_wide text not null default '' check (char_length(cover_image_wide) <= 300),
	cover_alt text not null default '' check (char_length(cover_alt) <= 300),
	status public.campaign_status not null default 'draft',
	-- Maintained by trigger from transfer_matches. Never written by a client.
	attested_cents bigint not null default 0 check (attested_cents >= 0),
	-- Bumped whenever receiving accounts change, so a report can record which
	-- version of the instructions the donor was looking at.
	accounts_version integer not null default 1,
	published_at timestamptz,
	expires_at timestamptz,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create index campaigns_host_idx on public.campaigns (host_id);
create index campaigns_public_idx on public.campaigns (status, published_at desc);

-- Status changes, append-only, so "who paused this and why" always has an answer.
create table public.campaign_events (
	id bigint generated always as identity primary key,
	campaign_id uuid not null references public.campaigns (id) on delete cascade,
	actor_kind public.actor_kind not null,
	actor_id uuid,
	from_status public.campaign_status,
	to_status public.campaign_status not null,
	reason text not null default '' check (char_length(reason) <= 2000),
	created_at timestamptz not null default now()
);

create index campaign_events_campaign_idx on public.campaign_events (campaign_id, created_at);

-- Where the host asks donors to send money. Details are never edited in place:
-- a change retires the row and adds a new one, which pauses an active campaign
-- for re-review (threat model: receiving-account change forces pause).
create table public.receiving_accounts (
	id uuid primary key default gen_random_uuid(),
	campaign_id uuid not null references public.campaigns (id) on delete cascade,
	position smallint not null default 0,
	bank_id text not null references public.bank_channels (id),
	account_name text not null check (char_length(account_name) between 2 and 120),
	account_number text not null default '' check (char_length(account_number) <= 40),
	branch text not null default '' check (char_length(branch) <= 80),
	handle text not null default '' check (char_length(handle) <= 80),
	-- Last 4 of whatever money is sent to. Lets a screenshot be checked against the
	-- host's accounts without the full number travelling anywhere it need not.
	tail text generated always as (
		right(regexp_replace(
			case when btrim(account_number) <> '' then account_number else handle end,
			'\s', '', 'g'), 4)
	) stored,
	retired_at timestamptz,
	created_at timestamptz not null default now(),
	check (btrim(account_number) <> '' or btrim(handle) <> '')
);

create index receiving_accounts_campaign_idx
	on public.receiving_accounts (campaign_id) where retired_at is null;

-- ---------------------------------------------------------------------------
-- Transfer reports (donor says "I sent it")
-- ---------------------------------------------------------------------------

create table public.transfer_reports (
	id uuid primary key default gen_random_uuid(),
	campaign_id uuid not null references public.campaigns (id) on delete restrict,

	-- The donor's private status link. Only a SHA-256 hash is stored; the plain
	-- token is returned once, at submission, and never again.
	status_token_hash bytea not null unique,
	token_expires_at timestamptz not null,
	revoked_at timestamptz,
	-- Client-generated per form submission, so a double-tap cannot file two reports.
	submit_key text not null unique check (char_length(submit_key) between 8 and 80),

	pledge_cents bigint not null check (pledge_cents > 0 and pledge_cents <= 100000000),
	reported_cents bigint not null check (reported_cents > 0 and reported_cents <= 100000000),
	transfer_date date not null,
	bank_reference text not null default '' check (char_length(bank_reference) <= 80),
	-- Upper-cased, whitespace/punctuation stripped; what duplicate detection compares.
	bank_reference_norm text generated always as (
		upper(regexp_replace(bank_reference, '[^A-Za-z0-9]', '', 'g'))
	) stored,
	note text not null default '' check (char_length(note) <= 1000),
	-- Optional, host-only. How the host can reach the donor to sort out a transfer.
	contact text not null default '' check (char_length(contact) <= 120),
	donor_display_name text not null default '' check (char_length(donor_display_name) <= 80),

	sender_bank_id text not null references public.bank_channels (id),
	recipient_account_id uuid references public.receiving_accounts (id),
	recipient_tail text not null default '' check (char_length(recipient_tail) <= 8),
	accounts_version integer not null,

	-- What the screenshot reader pulled out, BEFORE the donor touched it:
	-- { amount_cents, transfer_date, reference, bank_id, recipient_tail, confidence }.
	-- Feeds the host's checks. Never shown as proof of anything.
	source public.report_source not null default 'manual',
	extracted jsonb not null default '{}'::jsonb check (jsonb_typeof(extracted) = 'object'),
	edited_fields text[] not null default '{}',

	status public.report_status not null default 'submitted',
	clarification_question text not null default '' check (char_length(clarification_question) <= 1000),
	clarification_reply text not null default '' check (char_length(clarification_reply) <= 1000),
	not_found_reason text not null default '' check (char_length(not_found_reason) <= 1000),

	-- Timers (PROPOSED values in STATE-MACHINES.md; stored per report so policy can
	-- change without rewriting history).
	next_action_at timestamptz,
	moderation_eligible_at timestamptz,
	close_after timestamptz,
	-- First time the host reached a decision (received / partial / not found).
	-- Starts the 30-day screenshot purge clock.
	decided_at timestamptz,

	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create index transfer_reports_campaign_idx on public.transfer_reports (campaign_id, created_at desc);
create index transfer_reports_ref_idx on public.transfer_reports (bank_reference_norm)
	where bank_reference_norm <> '';

-- Every command against a report, in order. The system of record.
create table public.report_events (
	id bigint generated always as identity primary key,
	report_id uuid not null references public.transfer_reports (id) on delete restrict,
	actor_kind public.actor_kind not null,
	actor_id uuid,
	event_type text not null check (event_type ~ '^[a-z_]{3,40}$'),
	from_status public.report_status,
	to_status public.report_status,
	reason text not null default '' check (char_length(reason) <= 2000),
	payload jsonb not null default '{}'::jsonb,
	-- Retrying a command with the same key returns the first result instead of
	-- doing it twice (a double-tap on "Mark received" must not double-count).
	idempotency_key text not null check (char_length(idempotency_key) between 8 and 80),
	created_at timestamptz not null default now(),
	unique (report_id, idempotency_key)
);

create index report_events_report_idx on public.report_events (report_id, id);

-- Host-attested allocations (the `transfer_matches` relation). Public totals are
-- the sum of active rows. pledge_id is intentionally absent until pledges become
-- their own record; see STATE-MACHINES.md "Prototype coverage".
create table public.transfer_matches (
	id uuid primary key default gen_random_uuid(),
	report_id uuid not null references public.transfer_reports (id) on delete restrict,
	campaign_id uuid not null references public.campaigns (id) on delete restrict,
	amount_cents bigint not null check (amount_cents > 0),
	status public.match_status not null default 'active',
	method public.matching_method not null,
	note text not null default '' check (char_length(note) <= 500),
	correction_of uuid references public.transfer_matches (id),
	matcher_actor_kind public.actor_kind not null,
	matcher_id uuid not null,
	created_event_id bigint not null references public.report_events (id),
	voided_event_id bigint references public.report_events (id),
	void_reason text not null default '' check (char_length(void_reason) <= 1000),
	created_at timestamptz not null default now(),
	voided_at timestamptz,
	check (method <> 'chipin_code'),
	check ((status = 'voided') = (voided_at is not null)),
	check (status = 'active' or char_length(void_reason) >= 3)
);

create index transfer_matches_report_idx on public.transfer_matches (report_id);
create index transfer_matches_campaign_active_idx
	on public.transfer_matches (campaign_id) where status = 'active';

-- ---------------------------------------------------------------------------
-- Payment screenshots
-- ---------------------------------------------------------------------------

-- One row per upload slot. submit_report creates the slot; the donor's browser
-- uploads into exactly that path; the finalize-proof Edge Function checks the
-- file, strips metadata, and fills in sha256/mime/size. Files are deleted 30 days
-- after the host's decision (purge-proofs Edge Function); the row stays, emptied,
-- so the report still shows that a screenshot existed.
create table public.report_proofs (
	id uuid primary key default gen_random_uuid(),
	report_id uuid not null references public.transfer_reports (id) on delete restrict,
	storage_path text not null unique,
	slot_expires_at timestamptz not null,
	uploaded_at timestamptz,
	mime_type text check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
	size_bytes integer check (size_bytes between 1 and 8388608),
	sha256 text check (sha256 ~ '^[0-9a-f]{64}$'),
	rejected_reason text,
	purge_after timestamptz,
	purged_at timestamptz,
	created_at timestamptz not null default now()
);

create index report_proofs_report_idx on public.report_proofs (report_id);
create index report_proofs_sha_idx on public.report_proofs (sha256) where sha256 is not null;
create index report_proofs_purge_idx on public.report_proofs (purge_after)
	where purged_at is null and purge_after is not null;

-- ---------------------------------------------------------------------------
-- Campaign page content
-- ---------------------------------------------------------------------------

create table public.campaign_updates (
	id uuid primary key default gen_random_uuid(),
	campaign_id uuid not null references public.campaigns (id) on delete cascade,
	title text not null check (char_length(title) between 2 and 120),
	body text not null check (char_length(body) between 2 and 5000),
	created_at timestamptz not null default now()
);

create index campaign_updates_campaign_idx on public.campaign_updates (campaign_id, created_at desc);

-- Words of support. Deliberately carries NO amount: amounts live in the attested
-- total and nowhere else (see src/lib/prototype/support.ts).
create table public.support_messages (
	id uuid primary key default gen_random_uuid(),
	campaign_id uuid not null references public.campaigns (id) on delete cascade,
	name text not null check (char_length(name) between 1 and 60),
	message text not null check (char_length(message) between 2 and 600),
	hidden_at timestamptz,
	host_reply text check (host_reply is null or char_length(host_reply) between 1 and 600),
	host_replied_at timestamptz,
	created_at timestamptz not null default now()
);

create index support_messages_campaign_idx on public.support_messages (campaign_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Append-only guarantees
-- ---------------------------------------------------------------------------

create function public.forbid_mutation() returns trigger
language plpgsql as $$
begin
	raise exception '% is append-only', tg_table_name using errcode = '42501';
end;
$$;

create trigger report_events_append_only
	before update or delete on public.report_events
	for each row execute function public.forbid_mutation();

create trigger campaign_events_append_only
	before update or delete on public.campaign_events
	for each row execute function public.forbid_mutation();

-- A match may change exactly once: active -> voided, filling only the void fields.
create function public.guard_match_update() returns trigger
language plpgsql as $$
begin
	if tg_op = 'DELETE' then
		raise exception 'transfer_matches rows are never deleted; void them' using errcode = '42501';
	end if;
	if old.status <> 'active' or new.status <> 'voided'
		or new.amount_cents <> old.amount_cents
		or new.report_id <> old.report_id
		or new.campaign_id <> old.campaign_id
		or new.method <> old.method
		or new.note <> old.note
		or new.correction_of is distinct from old.correction_of
		or new.matcher_id <> old.matcher_id
		or new.created_event_id <> old.created_event_id
		or new.created_at <> old.created_at then
		raise exception 'a match can only be voided, not edited' using errcode = '42501';
	end if;
	return new;
end;
$$;

create trigger transfer_matches_guard
	before update or delete on public.transfer_matches
	for each row execute function public.guard_match_update();

-- Receiving accounts: details are immutable; the only change is retiring the row.
create function public.guard_receiving_account_update() returns trigger
language plpgsql as $$
begin
	if tg_op = 'DELETE' then
		raise exception 'receiving accounts are retired, not deleted' using errcode = '42501';
	end if;
	if old.retired_at is not null
		or new.bank_id <> old.bank_id
		or new.account_name <> old.account_name
		or new.account_number <> old.account_number
		or new.branch <> old.branch
		or new.handle <> old.handle
		or new.campaign_id <> old.campaign_id then
		raise exception 'retire this account and add a new one instead of editing it'
			using errcode = '42501';
	end if;
	return new;
end;
$$;

create trigger receiving_accounts_guard
	before update or delete on public.receiving_accounts
	for each row execute function public.guard_receiving_account_update();

-- ---------------------------------------------------------------------------
-- Derived values
-- ---------------------------------------------------------------------------

-- Keep campaigns.attested_cents equal to the sum of active matches.
--
-- Applied as a delta, never recomputed with sum(): two hosts' commands on
-- different reports of the same campaign can run at once, and a sum taken in
-- one transaction cannot see the other's uncommitted row, so a recompute can
-- overwrite the total with a short figure. `attested_cents = attested_cents + x`
-- re-reads the row after waiting for its lock, so concurrent deltas all land.
-- Matches only ever insert as active or flip active -> voided (guarded above),
-- so these two cases are the whole story.
create function public.apply_attested_delta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
	if tg_op = 'INSERT' and new.status = 'active' then
		update public.campaigns
		set attested_cents = attested_cents + new.amount_cents
		where id = new.campaign_id;
	elsif tg_op = 'UPDATE' and old.status = 'active' and new.status = 'voided' then
		update public.campaigns
		set attested_cents = attested_cents - old.amount_cents
		where id = old.campaign_id;
	end if;
	return null;
end;
$$;

create trigger transfer_matches_total
	after insert or update on public.transfer_matches
	for each row execute function public.apply_attested_delta();

create function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
	new.updated_at := now();
	return new;
end;
$$;

create trigger campaigns_touch before update on public.campaigns
	for each row execute function public.touch_updated_at();
create trigger transfer_reports_touch before update on public.transfer_reports
	for each row execute function public.touch_updated_at();
