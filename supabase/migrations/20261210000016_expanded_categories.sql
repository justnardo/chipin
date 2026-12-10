-- Expand fundraiser categories to the full set people know from global
-- platforms (Medical, Memorial, Emergency, Nonprofit, Education, Animal,
-- Environment, Business, Community, Competition, Creative, Event, Faith,
-- Family, Sports, Travel, Volunteer, Wishes).
--
-- Existing values stay as they are: 'Funeral' is labelled "Memorial" in the
-- app and 'Other' is "Something else", so no saved campaign changes meaning.
-- Values are only added, never renamed or removed.

alter type public.campaign_category add value if not exists 'Nonprofit';
alter type public.campaign_category add value if not exists 'Animal';
alter type public.campaign_category add value if not exists 'Environment';
alter type public.campaign_category add value if not exists 'Business';
alter type public.campaign_category add value if not exists 'Competition';
alter type public.campaign_category add value if not exists 'Creative';
alter type public.campaign_category add value if not exists 'Event';
alter type public.campaign_category add value if not exists 'Faith';
alter type public.campaign_category add value if not exists 'Family';
alter type public.campaign_category add value if not exists 'Sports';
alter type public.campaign_category add value if not exists 'Travel';
alter type public.campaign_category add value if not exists 'Volunteer';
alter type public.campaign_category add value if not exists 'Wishes';
