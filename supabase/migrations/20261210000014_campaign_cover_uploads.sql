-- Campaign cover photo storage.
--
-- Hosts upload their own cover photograph when creating a fundraiser rather
-- than picking from preset site imagery. Photos live in a public bucket so
-- campaign cards and pages can render them directly, while write/delete access
-- is scoped strictly to the signed-in host's own folder (`<user_id>/...`).
-- No public select policy: a public bucket serves files by URL without one,
-- and omitting broad select prevents bucket enumeration.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
	public = true,
	file_size_limit = excluded.file_size_limit,
	allowed_mime_types = excluded.allowed_mime_types;

create policy covers_owner_insert on storage.objects for insert to authenticated
	with check (bucket_id = 'covers' and split_part(name, '/', 1) = auth.uid()::text);
create policy covers_owner_update on storage.objects for update to authenticated
	using (bucket_id = 'covers' and split_part(name, '/', 1) = auth.uid()::text)
	with check (bucket_id = 'covers' and split_part(name, '/', 1) = auth.uid()::text);
create policy covers_owner_delete on storage.objects for delete to authenticated
	using (bucket_id = 'covers' and split_part(name, '/', 1) = auth.uid()::text);
create policy covers_owner_read on storage.objects for select to authenticated
	using (bucket_id = 'covers' and split_part(name, '/', 1) = auth.uid()::text);
