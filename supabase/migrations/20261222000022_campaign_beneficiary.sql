-- Optional Beneficiary tag for campaigns run on someone else's behalf
-- (e.g. medical, memorial, church building fund, youth team).

alter table public.campaigns
	add column if not exists beneficiary_name text,
	add column if not exists beneficiary_relation text;

do $$
begin
	if not exists (
		select 1 from pg_constraint where conname = 'campaigns_beneficiary_name_len'
	) then
		alter table public.campaigns
			add constraint campaigns_beneficiary_name_len
			check (beneficiary_name is null or char_length(trim(beneficiary_name)) <= 120);
	end if;

	if not exists (
		select 1 from pg_constraint where conname = 'campaigns_beneficiary_relation_len'
	) then
		alter table public.campaigns
			add constraint campaigns_beneficiary_relation_len
			check (beneficiary_relation is null or char_length(trim(beneficiary_relation)) <= 80);
	end if;
end $$;

grant insert (beneficiary_name, beneficiary_relation) on public.campaigns to authenticated;
grant update (beneficiary_name, beneficiary_relation) on public.campaigns to authenticated;
