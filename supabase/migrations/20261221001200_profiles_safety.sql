begin;

alter table public.profiles
  add column avatar_path text check (avatar_path is null or avatar_path ~ ('^' || id::text || '/[a-z0-9-]+\.(jpg|png|webp)$')),
  add column home_base text check (char_length(home_base)<=80),
  add column dream_destination text check (char_length(dream_destination)<=100),
  add column travel_style text check (travel_style in ('Culture','Nature','Food','Adventure','Relaxation','City breaks'));
grant update(avatar_path,home_base,dream_destination,travel_style) on public.profiles to authenticated;

create table public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(blocker_id,blocked_id), check(blocker_id<>blocked_id)
);
create index user_blocks_target on public.user_blocks(blocked_id);
create table public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check(reason in ('Harassment','Spam','Impersonation','Inappropriate content','Other')),
  details text check(char_length(details)<=1000),
  status text not null default 'pending' check(status in ('pending','reviewed','dismissed')),
  created_at timestamptz not null default now(),
  check(reporter_id<>reported_id)
);
create unique index user_reports_pending_pair on public.user_reports(reporter_id,reported_id) where status='pending';
create index user_reports_queue on public.user_reports(status,created_at);
alter table public.user_blocks enable row level security;
alter table public.user_reports enable row level security;
revoke all on public.user_blocks,public.user_reports from public,anon,authenticated;
grant select,delete on public.user_blocks to authenticated;
grant insert(blocker_id,blocked_id) on public.user_blocks to authenticated;
grant insert(reporter_id,reported_id,reason,details) on public.user_reports to authenticated;
create policy blocks_read on public.user_blocks for select to authenticated using(blocker_id=auth.uid());
create policy blocks_add on public.user_blocks for insert to authenticated with check(blocker_id=auth.uid());
create policy blocks_remove on public.user_blocks for delete to authenticated using(blocker_id=auth.uid());
create policy reports_add on public.user_reports for insert to authenticated with check(reporter_id=auth.uid());

create function gachi_private.blocked_pair(a uuid,b uuid) returns boolean
language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.user_blocks where (blocker_id=a and blocked_id=b) or (blocker_id=b and blocked_id=a)); $$;
revoke execute on function gachi_private.blocked_pair(uuid,uuid) from public,anon,authenticated;
create function gachi_private.not_blocked(other_user uuid) returns boolean
language sql stable security definer set search_path=''
as $$ select auth.uid() is not null and not gachi_private.blocked_pair(auth.uid(),other_user); $$;
revoke execute on function gachi_private.not_blocked(uuid) from public,anon;
grant execute on function gachi_private.not_blocked(uuid) to authenticated;
drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
using(id=auth.uid() or (username is not null and gachi_private.not_blocked(id)));
create policy friends_no_blocks on public.friendships as restrictive for all to authenticated
using(gachi_private.not_blocked(case when requester_id=auth.uid() then recipient_id else requester_id end))
with check(gachi_private.not_blocked(case when requester_id=auth.uid() then recipient_id else requester_id end));

create or replace function gachi_private.is_friend(other_user uuid) returns boolean
language sql stable security definer set search_path=''
as $$ select gachi_private.not_blocked(other_user) and exists(
  select 1 from public.friendships f where f.status='accepted' and
  ((f.requester_id=auth.uid() and f.recipient_id=other_user) or (f.recipient_id=auth.uid() and f.requester_id=other_user))
); $$;
create or replace function gachi_private.member_of(target uuid) returns boolean
language sql stable security definer set search_path=''
as $$ select gachi_private.owns_trip(target) or exists(
  select 1 from public.trip_members m join public.trips t on t.id=m.trip_id
  where m.trip_id=target and m.user_id=auth.uid() and gachi_private.not_blocked(t.owner_id)
); $$;
create or replace function gachi_private.can_view_trip(target uuid) returns boolean
language sql stable security definer set search_path=''
as $$ select gachi_private.member_of(target) or exists(
  select 1 from public.trips t where t.id=target and gachi_private.not_blocked(t.owner_id) and (
    (t.visibility='friends' and gachi_private.is_friend(t.owner_id)) or
    (t.visibility<>'private' and exists(select 1 from public.trip_invitations i where i.trip_id=target and i.invitee_id=auth.uid() and i.status='pending'))
  )
); $$;

-- Block cancels both directions of friendship, requests, invitations and
-- owner/member relationships. Third-party shared trips remain shared.
create function gachi_private.lock_block_pair() returns trigger
language plpgsql security definer set search_path=''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(new.blocker_id,new.blocked_id)::text||greatest(new.blocker_id,new.blocked_id)::text,0));
  return new;
end; $$;
revoke execute on function gachi_private.lock_block_pair() from public,anon,authenticated;
create trigger lock_block_pair before insert on public.user_blocks for each row execute function gachi_private.lock_block_pair();

create function gachi_private.cleanup_block() returns trigger
language plpgsql security definer set search_path=''
as $$
begin
  delete from public.friendships where (requester_id=new.blocker_id and recipient_id=new.blocked_id) or (requester_id=new.blocked_id and recipient_id=new.blocker_id);
  delete from public.trip_members m using public.trips t where m.trip_id=t.id
    and ((t.owner_id=new.blocker_id and m.user_id=new.blocked_id) or (t.owner_id=new.blocked_id and m.user_id=new.blocker_id));
  delete from public.trip_join_requests r using public.trips t where r.trip_id=t.id
    and ((t.owner_id=new.blocker_id and r.requester_id=new.blocked_id) or (t.owner_id=new.blocked_id and r.requester_id=new.blocker_id));
  delete from public.trip_invitations i using public.trips t where i.trip_id=t.id
    and ((t.owner_id=new.blocker_id and i.invitee_id=new.blocked_id) or (t.owner_id=new.blocked_id and i.invitee_id=new.blocker_id));
  delete from public.notifications where (recipient_id=new.blocker_id and actor_id=new.blocked_id) or (recipient_id=new.blocked_id and actor_id=new.blocker_id);
  return new;
end; $$;
revoke execute on function gachi_private.cleanup_block() from public,anon,authenticated;
create trigger cleanup_block after insert on public.user_blocks for each row execute function gachi_private.cleanup_block();

-- Guard even security-definer membership responses against blocked pairs.
create function gachi_private.guard_social_pair() returns trigger
language plpgsql security definer set search_path=''
as $$
declare a uuid; b uuid;
begin
  if tg_table_name='friendships' then a:=new.requester_id; b:=new.recipient_id;
  else
    select owner_id into a from public.trips where id=new.trip_id;
    if tg_table_name='trip_members' then b:=new.user_id;
    elsif tg_table_name='trip_join_requests' then b:=new.requester_id;
    else b:=new.invitee_id; end if;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(a,b)::text||greatest(a,b)::text,0));
  if gachi_private.blocked_pair(a,b) then raise exception 'Connection unavailable'; end if;
  return new;
end; $$;
revoke execute on function gachi_private.guard_social_pair() from public,anon,authenticated;
create trigger guard_friend before insert or update on public.friendships for each row execute function gachi_private.guard_social_pair();
create trigger guard_member before insert on public.trip_members for each row execute function gachi_private.guard_social_pair();
create trigger guard_request before insert or update on public.trip_join_requests for each row execute function gachi_private.guard_social_pair();
create trigger guard_invitation before insert or update on public.trip_invitations for each row execute function gachi_private.guard_social_pair();

-- Suppress direct notifications between blocked accounts, including on third-party trips.
create function gachi_private.suppress_blocked_notification() returns trigger
language plpgsql security definer set search_path=''
as $$
begin
  if new.actor_id is not null and gachi_private.blocked_pair(new.actor_id,new.recipient_id) then return null; end if;
  return new;
end; $$;
revoke execute on function gachi_private.suppress_blocked_notification() from public,anon,authenticated;
create trigger suppress_blocked_notification before insert on public.notifications for each row execute function gachi_private.suppress_blocked_notification();

create function public.my_blocked_users() returns table(id uuid,username text,display_name text)
language sql stable security definer set search_path=''
as $$ select p.id,p.username,p.display_name from public.user_blocks b join public.profiles p on p.id=b.blocked_id where b.blocker_id=auth.uid() order by b.created_at desc; $$;
revoke execute on function public.my_blocked_users() from public,anon;
grant execute on function public.my_blocked_users() to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('gachi-avatars','gachi-avatars',false,3145728,array['image/jpeg','image/png','image/webp']);
create policy avatar_read on storage.objects for select to authenticated using(bucket_id='gachi-avatars' and (
  split_part(name,'/',1)=auth.uid()::text or exists(select 1 from public.profiles p where p.avatar_path=name)
));
create policy avatar_add on storage.objects for insert to authenticated with check(bucket_id='gachi-avatars'
  and name ~ ('^'||auth.uid()::text||'/[a-z0-9-]+\.(jpg|png|webp)$')
  and exists(select 1 from public.profiles p where p.id=auth.uid()));
create policy avatar_remove on storage.objects for delete to authenticated using(bucket_id='gachi-avatars' and split_part(name,'/',1)=auth.uid()::text);

-- Only the trusted account deletion function may enumerate storage paths.
-- Storage data is removed using the Storage API, never direct SQL deletes.
create function public.account_storage_paths(target uuid) returns table(bucket_id text,name text)
language sql stable security definer set search_path=''
as $$
  select o.bucket_id,o.name from storage.objects o where
    (o.bucket_id='gachi-avatars' and split_part(o.name,'/',1)=target::text)
    or (o.bucket_id='gachi-trip-memories' and (split_part(o.name,'/',2)=target::text or exists(select 1 from public.trips t where t.owner_id=target and t.id::text=split_part(o.name,'/',1))))
    or (o.bucket_id='gachi-trip-documents' and (split_part(o.name,'/',1)=target::text or exists(select 1 from public.trips t where t.owner_id=target and t.id::text=split_part(o.name,'/',2))))
  order by o.bucket_id,o.name;
$$;
revoke execute on function public.account_storage_paths(uuid) from public,anon,authenticated;
grant execute on function public.account_storage_paths(uuid) to service_role;
commit;
