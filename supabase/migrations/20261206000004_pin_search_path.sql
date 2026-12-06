-- Pin search_path on the remaining helper and trigger functions (Supabase
-- security advisor: function_search_path_mutable). None of them look anything
-- up by an unqualified name, so an empty path changes no behaviour; it just
-- stops a caller's search_path from ever influencing them.

alter function public.forbid_mutation() set search_path = '';
alter function public.guard_match_update() set search_path = '';
alter function public.guard_receiving_account_update() set search_path = '';
alter function public.touch_updated_at() set search_path = '';
alter function public.campaign_is_public(public.campaign_status) set search_path = '';
alter function private.fmt_bsd(bigint) set search_path = '';
alter function private.check_key(text) set search_path = '';
alter function private.status_for_matched(bigint, bigint) set search_path = '';
alter function private.fail(text, text) set search_path = '';
alter function private.nassau_today() set search_path = '';
alter function private.safe_date(text) set search_path = '';
alter function private.chk(text, text, text, text) set search_path = '';
