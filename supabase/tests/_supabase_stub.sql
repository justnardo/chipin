-- TEST ONLY. A minimal stand-in for the parts of a Supabase database the ChipIn
-- migrations depend on (roles, auth.uid(), storage.buckets/objects, the
-- extensions schema), so migrations and RLS can be exercised against plain
-- Postgres. Never apply this to a real Supabase project.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema extensions;
create schema auth;
create schema storage;
create schema vault;
create table vault.decrypted_secrets (name text primary key, decrypted_secret text);

grant usage on schema public, auth, storage, extensions to anon, authenticated, service_role;

create table auth.users (
	id uuid primary key default gen_random_uuid(),
	email text unique,
	created_at timestamptz not null default now(),
	last_sign_in_at timestamptz
);

create function auth.uid() returns uuid language sql stable as $$
	select nullif(coalesce(
		current_setting('request.jwt.claim.sub', true),
		(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
	), '')::uuid;
$$;

create function auth.jwt() returns jsonb language sql stable as $$
	select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
$$;

create table storage.buckets (
	id text primary key,
	name text not null,
	public boolean default false,
	file_size_limit bigint,
	allowed_mime_types text[]
);

create table storage.objects (
	id uuid primary key default gen_random_uuid(),
	bucket_id text references storage.buckets (id),
	name text not null,
	owner uuid,
	created_at timestamptz default now(),
	metadata jsonb,
	unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;

-- Supabase's default: client roles get everything on new public objects, which
-- is exactly what the security migration has to undo.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
