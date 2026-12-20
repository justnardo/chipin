-- Privacy-safe campaign engagement counters for host insights.
--
-- Stored in a dedicated table so public views and shares never mutate
-- `public.campaigns` or bump `campaigns.updated_at` (which orders the
-- reviewer queue). No visitor identifiers, IP addresses, or cookies are
-- stored; increments happen strictly through `record_campaign_signal`.

create table if not exists public.campaign_insights (
	campaign_id uuid primary key references public.campaigns(id) on delete cascade,
	view_count integer not null default 0 check (view_count >= 0),
	share_count integer not null default 0 check (share_count >= 0)
);

alter table public.campaign_insights enable row level security;

drop policy if exists "campaign_insights_team_read" on public.campaign_insights;
create policy "campaign_insights_team_read"
	on public.campaign_insights
	for select
	to authenticated
	using (public.is_campaign_team(campaign_id) or public.is_admin());

revoke all on table public.campaign_insights from public, anon, authenticated;
grant select on table public.campaign_insights to authenticated;

create or replace function public.record_campaign_signal(
	p_slug text,
	p_kind text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_campaign_id uuid;
begin
	if p_slug is null or length(trim(p_slug)) = 0 then
		return;
	end if;

	if p_kind not in ('view', 'share') then
		return;
	end if;

	select id into v_campaign_id
	from public.campaigns
	where slug = trim(p_slug)
	  and status in ('active', 'paused', 'goal_met', 'expired', 'closed')
	limit 1;

	if v_campaign_id is null then
		return;
	end if;

	if p_kind = 'view' then
		insert into public.campaign_insights (campaign_id, view_count, share_count)
		values (v_campaign_id, 1, 0)
		on conflict (campaign_id)
		do update set view_count = public.campaign_insights.view_count + 1;
	elsif p_kind = 'share' then
		insert into public.campaign_insights (campaign_id, view_count, share_count)
		values (v_campaign_id, 0, 1)
		on conflict (campaign_id)
		do update set share_count = public.campaign_insights.share_count + 1;
	end if;
end;
$$;

revoke all on function public.record_campaign_signal(text, text) from public;
grant execute on function public.record_campaign_signal(text, text) to anon, authenticated;
