begin;

-- Each section is independently private by default. No profile or album RLS
-- policy is loosened. Deleting a profile also deletes its passport.
create table public.profile_passport_sections (
  user_id uuid not null references public.profiles(id) on delete cascade,
  section text not null check(section in ('wishlist','visited','trips','memories','stats')),
  shared boolean not null default false,
  entries text[] not null default '{}',
  primary key(user_id,section),
  check (coalesce(array_ndims(entries),1)=1 and array_position(entries,null) is null),
  check (case section
    when 'wishlist' then cardinality(entries)<=50 and char_length(array_to_string(entries,''))<=5000
    when 'visited' then cardinality(entries)<=250 and array_to_string(entries,',') ~ '^([A-Z]{2}(,[A-Z]{2})*)?$'
    else cardinality(entries)=0 end)
);
alter table public.profile_passport_sections enable row level security;
revoke all on public.profile_passport_sections from public,anon,authenticated;
grant select,insert,update,delete on public.profile_passport_sections to authenticated;
create policy passport_read on public.profile_passport_sections for select to authenticated
  using(user_id=auth.uid() or (shared and gachi_private.is_friend(user_id)));
create policy passport_insert on public.profile_passport_sections for insert to authenticated
  with check(user_id=auth.uid());
create policy passport_update on public.profile_passport_sections for update to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy passport_remove on public.profile_passport_sections for delete to authenticated
  using(user_id=auth.uid());

-- Only expose an opted-in count, never other people's friendship identities.
create function public.passport_friend_count(target uuid) returns integer
language sql stable security definer set search_path=''
as $$
  select case when auth.uid()=target or (
    gachi_private.is_friend(target) and exists(
      select 1 from public.profile_passport_sections p where p.user_id=target and p.section='stats' and p.shared
    )
  ) then (
    select count(*)::integer from public.friendships f where f.status='accepted' and target in (f.requester_id,f.recipient_id)
    and not gachi_private.blocked_pair(f.requester_id,f.recipient_id)
  ) else null end;
$$;
revoke execute on function public.passport_friend_count(uuid) from public,anon;
grant execute on function public.passport_friend_count(uuid) to authenticated;
commit;
