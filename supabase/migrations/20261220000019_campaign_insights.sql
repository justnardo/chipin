-- Privacy-safe campaign engagement counters for host insights.
--
-- Tracks aggregate page views and share clicks on public campaigns without
-- storing visitor identifiers, IP addresses, or cookies. Increments happen
-- strictly through `record_campaign_signal` (security definer) so hosts and
-- visitors cannot write arbitrary counts directly.

alter table public.campaigns
	add column if not exists view_count integer not null default 0
		check (view_count >= 0),
	add column if not exists share_count integer not null default 0
		check (share_count >= 0);

create or replace function public.record_campaign_signal(
	p_slug text,
	p_kind text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
	if p_slug is null or length(trim(p_slug)) = 0 then
		return;
	end if;

	if p_kind = 'view' then
		update public.campaigns
		set view_count = view_count + 1
		where slug = trim(p_slug)
		  and status in ('active', 'paused', 'goal_met', 'expired', 'closed');
	elsif p_kind = 'share' then
		update public.campaigns
		set share_count = share_count + 1
		where slug = trim(p_slug)
		  and status in ('active', 'paused', 'goal_met', 'expired', 'closed');
	end if;
end;
$$;

revoke all on function public.record_campaign_signal(text, text) from public;
grant execute on function public.record_campaign_signal(text, text) to anon, authenticated;
