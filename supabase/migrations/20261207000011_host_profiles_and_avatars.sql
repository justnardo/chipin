-- Host profiles: a face, a short bio, and a public profile page.
--
-- Hosts can add a photo (or keep the initials avatar the app draws for them),
-- say whether they are a person or an organisation, and write two lines about
-- themselves. Donors see this on the campaign page and on /h/<id>.
--
-- Privacy rules:
-- * A host profile is only public once that host has a public campaign. Someone
--   who signed up and never launched anything is not discoverable by id.
-- * Photos live in a public bucket (they are shown to everyone, like the cover
--   image), but a host can only write inside their own folder.
-- * Nothing here touches verification: the gold ring comes from verified_at,
--   which hosts still cannot write.

-- 1. Columns -----------------------------------------------------------------
alter table public.hosts
	add column avatar_path text
		check (avatar_path is null
			or avatar_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9-]{4,64}\.(jpg|png|webp)$'),
	add column bio text not null default '' check (char_length(bio) <= 400),
	add column kind text not null default 'person' check (kind in ('person', 'organisation'));

grant update (avatar_path, bio, kind) on public.hosts to authenticated;

-- Mirrored onto campaigns like host_verified, so a campaign card can draw the
-- host's face from the row it already reads, without a join the anon role
-- could not make (hosts is private).
alter table public.campaigns
	add column host_avatar_path text,
	add column host_kind text not null default 'person' check (host_kind in ('person', 'organisation'));

-- 2. A host can only point at a photo in their own folder ----------------------
-- Security definer only so it may call private.fail; it reads nothing but NEW.
create function private.guard_host_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
	if new.avatar_path is not null and split_part(new.avatar_path, '/', 1) <> new.id::text then
		perform private.fail('avatar_not_yours');
	end if;
	new.bio := btrim(new.bio);
	return new;
end;
$$;

create trigger hosts_guard_profile
	before insert or update of avatar_path, bio on public.hosts
	for each row execute function private.guard_host_profile();

-- 3. Keep campaigns in step with the host ------------------------------------
create function private.sync_host_face() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
	update public.campaigns
	set host_avatar_path = new.avatar_path, host_kind = new.kind
	where host_id = new.id
		and (host_avatar_path is distinct from new.avatar_path or host_kind is distinct from new.kind);
	return null;
end;
$$;

create trigger hosts_sync_face
	after update of avatar_path, kind on public.hosts
	for each row execute function private.sync_host_face();

-- New campaigns inherit the face along with the badge. Same function as before,
-- plus the two new lines; clients cannot set these columns (no insert grant).
create or replace function private.on_campaign_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
	if auth.uid() is not null and not public.is_admin() then
		new.host_id := auth.uid();
	end if;
	new.status := 'draft';
	new.attested_cents := 0;
	new.accounts_version := 1;
	new.published_at := null;
	select coalesce(h.verified_at is not null, false), h.avatar_path, coalesce(h.kind, 'person')
	into new.host_verified, new.host_avatar_path, new.host_kind
	from public.hosts h where h.id = new.host_id;
	new.host_verified := coalesce(new.host_verified, false);
	new.host_kind := coalesce(new.host_kind, 'person');
	return new;
end;
$$;

-- 4. Photo storage -----------------------------------------------------------
-- Public read so <img> can load it directly. 2 MB is generous: the app shrinks
-- photos to 512px WebP before uploading, usually well under 100 KB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
	public = true,
	file_size_limit = excluded.file_size_limit,
	allowed_mime_types = excluded.allowed_mime_types;

create policy avatars_owner_insert on storage.objects for insert to authenticated
	with check (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
create policy avatars_owner_update on storage.objects for update to authenticated
	using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text)
	with check (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
create policy avatars_owner_delete on storage.objects for delete to authenticated
	using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
-- No public select policy: a public bucket serves files by URL without one, and
-- a select policy for everyone would let anyone list the bucket and so collect
-- every host's id. Owners can see (and so delete) their own files.
create policy avatars_owner_read on storage.objects for select to authenticated
	using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);

-- 5. The public profile ------------------------------------------------------
-- Null when the host does not exist or has nothing public yet. Totals count
-- only public campaigns and only what hosts confirmed (attested_cents).
create function public.host_public_profile(p_host uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
	select jsonb_build_object(
		'id', h.id,
		'display_name', h.display_name,
		'bio', h.bio,
		'kind', h.kind,
		'avatar_path', h.avatar_path,
		'verified', h.verified_at is not null,
		'member_since', h.created_at,
		'raised_cents', coalesce(sum(c.attested_cents), 0),
		'campaign_count', count(c.id)
	)
	from public.hosts h
	join public.campaigns c on c.host_id = h.id and public.campaign_is_public(c.status)
	where h.id = p_host
	group by h.id;
$$;

revoke all on function public.host_public_profile(uuid) from public;
grant execute on function public.host_public_profile(uuid) to anon, authenticated;

-- The signed-in host's own profile, for the menu greeting and the settings card.
create function public.my_host_profile()
returns jsonb language sql stable security definer set search_path = '' as $$
	select jsonb_build_object(
		'id', h.id,
		'display_name', h.display_name,
		'bio', h.bio,
		'kind', h.kind,
		'avatar_path', h.avatar_path,
		'verified', h.verified_at is not null,
		'live_campaigns', (select count(*) from public.campaigns c
			where c.host_id = h.id and c.status in ('active', 'goal_met')),
		'unread', (select count(*) from public.notifications n
			where n.user_id = h.id and n.read_at is null),
		-- Gifts donors reported that the host has not yet confirmed or queried.
		'waiting', (select count(*) from public.transfer_reports r
			join public.campaigns c on c.id = r.campaign_id
			where c.host_id = h.id and r.status = 'submitted')
	)
	from public.hosts h
	where h.id = auth.uid();
$$;

revoke all on function public.my_host_profile() from public;
grant execute on function public.my_host_profile() to authenticated;
