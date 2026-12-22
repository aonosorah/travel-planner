begin;
-- One rotating, expiring invitation link per trip. Redemption requests approval;
-- it does not grant access to any shared data or create a membership.
create table public.trip_share_links (
  trip_id uuid primary key references public.trips(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null default (now()+interval '7 days')
);
alter table public.trip_share_links enable row level security;
revoke all on public.trip_share_links from public,anon,authenticated;
grant select,delete on public.trip_share_links to authenticated;
create policy share_owner_read on public.trip_share_links for select to authenticated using(gachi_private.owns_trip(trip_id));
create policy share_owner_delete on public.trip_share_links for delete to authenticated using(gachi_private.owns_trip(trip_id));

create function public.rotate_trip_link(target uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if not exists(select 1 from public.trips where id=target and owner_id=auth.uid() and visibility<>'private') then raise exception 'Trip link unavailable'; end if;
  insert into public.trip_share_links(trip_id) values(target)
  on conflict(trip_id) do update set token=gen_random_uuid(),expires_at=now()+interval '7 days'
  returning token into result;
  return result;
end; $$;
create function public.request_trip_by_link(link_token uuid) returns text
language plpgsql security definer set search_path='' as $$
declare target uuid; owner uuid; state text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select t.id,t.owner_id into target,owner from public.trip_share_links l join public.trips t on t.id=l.trip_id
  where l.token=link_token and l.expires_at>now() and t.visibility<>'private' for share of l,t;
  if target is null or gachi_private.blocked_pair(owner,auth.uid()) then raise exception 'Trip link unavailable or expired'; end if;
  if gachi_private.member_of(target) then return 'member'; end if;
  insert into public.trip_join_requests(trip_id,requester_id,status) values(target,auth.uid(),'pending')
  on conflict(trip_id,requester_id) do nothing;
  select status into state from public.trip_join_requests where trip_id=target and requester_id=auth.uid();
  return coalesce(state,'pending');
end; $$;
revoke execute on function public.rotate_trip_link(uuid), public.request_trip_by_link(uuid) from public,anon;
grant execute on function public.rotate_trip_link(uuid), public.request_trip_by_link(uuid) to authenticated;
create function gachi_private.revoke_private_link() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.visibility='private' then
    delete from public.trip_share_links where trip_id=new.id;
    delete from public.trip_join_requests where trip_id=new.id and status='pending';
  end if;
  return new;
end; $$;
revoke execute on function gachi_private.revoke_private_link() from public,anon,authenticated;
create trigger revoke_private_link after update of visibility on public.trips for each row execute function gachi_private.revoke_private_link();

create table public.itinerary_votes (
  item_id uuid not null references public.itinerary_items(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  vote text not null check(vote in ('yes','maybe','no')),
  primary key(item_id,user_id)
);
alter table public.itinerary_votes enable row level security;
revoke all on public.itinerary_votes from public,anon,authenticated;
grant select,insert,delete on public.itinerary_votes to authenticated;
grant update(vote) on public.itinerary_votes to authenticated;
create function gachi_private.can_vote_item(target uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.itinerary_items i where i.id=target and gachi_private.member_of(i.trip_id));
$$;
revoke execute on function gachi_private.can_vote_item(uuid) from public,anon;
grant execute on function gachi_private.can_vote_item(uuid) to authenticated;
create policy votes_read on public.itinerary_votes for select to authenticated using(gachi_private.can_vote_item(item_id));
create policy votes_insert on public.itinerary_votes for insert to authenticated with check(user_id=auth.uid() and gachi_private.can_vote_item(item_id));
create policy votes_update on public.itinerary_votes for update to authenticated using(user_id=auth.uid() and gachi_private.can_vote_item(item_id)) with check(user_id=auth.uid() and gachi_private.can_vote_item(item_id));
create policy votes_delete on public.itinerary_votes for delete to authenticated using(user_id=auth.uid() and gachi_private.can_vote_item(item_id));
create function public.cast_itinerary_vote(item uuid,choice text) returns void
language plpgsql security invoker set search_path='' as $$
begin
  if choice is null then
    delete from public.itinerary_votes where item_id=item and user_id=auth.uid();
  else
    insert into public.itinerary_votes(item_id,user_id,vote) values(item,auth.uid(),choice)
    on conflict(item_id,user_id) do update set vote=excluded.vote;
  end if;
end; $$;
revoke execute on function public.cast_itinerary_vote(uuid,text) from public,anon;
grant execute on function public.cast_itinerary_vote(uuid,text) to authenticated;
create function gachi_private.remove_member_votes() returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from public.itinerary_votes v using public.itinerary_items i where v.item_id=i.id and i.trip_id=old.trip_id and v.user_id=old.user_id;
  return old;
end; $$;
revoke execute on function gachi_private.remove_member_votes() from public,anon,authenticated;
create trigger remove_member_votes after delete on public.trip_members for each row execute function gachi_private.remove_member_votes();

-- Optional push delivery. Only enabled devices get a generic notification.
create table public.push_devices (
  token text primary key check(char_length(token) between 20 and 200 and token ~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$'),
  user_id uuid not null references public.profiles(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index push_devices_user on public.push_devices(user_id);
create table public.push_outbox (
  id uuid primary key default gen_random_uuid(),
  token text not null references public.push_devices(token) on delete cascade,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  queued_at timestamptz not null default now(),
  leased_until timestamptz,
  attempts integer not null default 0,
  unique(token,notification_id)
);
alter table public.push_devices enable row level security;
alter table public.push_outbox enable row level security;
revoke all on public.push_devices,public.push_outbox from public,anon,authenticated;
grant all on public.push_devices,public.push_outbox to service_role;
grant select,delete on public.push_devices to authenticated;
create policy push_own_read on public.push_devices for select to authenticated using(user_id=auth.uid());
create policy push_own_remove on public.push_devices for delete to authenticated using(user_id=auth.uid());
create function public.register_push_device(device_token text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  -- Remove any previously queued notices if a device changes accounts.
  delete from public.push_outbox where token=device_token;
  insert into public.push_devices(token,user_id) values(device_token,auth.uid())
  on conflict(token) do update set user_id=auth.uid(),updated_at=now();
end; $$;
revoke execute on function public.register_push_device(text) from public,anon;
grant execute on function public.register_push_device(text) to authenticated;
create function gachi_private.enqueue_push() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.push_outbox(token,notification_id)
  select token,new.id from public.push_devices where user_id=new.recipient_id
  on conflict do nothing;
  return new;
end; $$;
revoke execute on function gachi_private.enqueue_push() from public,anon,authenticated;
create trigger enqueue_push after insert on public.notifications for each row execute function gachi_private.enqueue_push();
create function public.claim_push_batch() returns table(id uuid,token text)
language plpgsql security definer set search_path='' as $$
begin
  delete from public.push_outbox where queued_at<now()-interval '1 day' or attempts>=5;
  return query
  update public.push_outbox o set leased_until=now()+interval '5 minutes', attempts=o.attempts+1
  where o.id in(select q.id from public.push_outbox q where q.leased_until is null or q.leased_until<now() order by q.queued_at limit 100 for update skip locked)
  returning o.id,o.token;
end; $$;
revoke execute on function public.claim_push_batch() from public,anon,authenticated;
grant execute on function public.claim_push_batch() to service_role;
commit;
