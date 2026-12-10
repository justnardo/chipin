-- Optional extra photos for a campaign's swipeable gallery.
--
-- Hosts are only required to provide one feature photo (`cover_image`), and
-- may optionally attach up to five more photos so supporters can swipe
-- through the story. Stored as an ordered text array of public URLs.

alter table public.campaigns
	add column if not exists gallery_images text[] not null default '{}';

alter table public.campaigns
	drop constraint if exists campaigns_gallery_images_max;

alter table public.campaigns
	add constraint campaigns_gallery_images_max
	check (cardinality(gallery_images) <= 5);

grant insert (gallery_images) on public.campaigns to authenticated;
grant update (gallery_images) on public.campaigns to authenticated;
