begin;

create table public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender_id <> recipient_id)
);
create index direct_messages_pair on public.direct_messages(sender_id,recipient_id,created_at desc,id desc);
create index direct_messages_unread on public.direct_messages(recipient_id,sender_id) where read_at is null;
alter table public.direct_messages enable row level security;
revoke all on public.direct_messages from public,anon,authenticated;
grant select on public.direct_messages to authenticated;
grant insert(sender_id,recipient_id,body) on public.direct_messages to authenticated;
create policy dm_participant_read on public.direct_messages for select to authenticated
using (
  (sender_id=auth.uid() or recipient_id=auth.uid()) and
  gachi_private.is_friend(case when sender_id=auth.uid() then recipient_id else sender_id end)
);
create policy dm_friend_send on public.direct_messages for insert to authenticated
with check (sender_id=auth.uid() and gachi_private.is_friend(recipient_id));

-- Serialize sends with the existing block-pair lock; no new sends after a block.
create function gachi_private.lock_dm_pair() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(new.sender_id,new.recipient_id)::text||greatest(new.sender_id,new.recipient_id)::text,0));
  if new.sender_id is distinct from auth.uid() or not gachi_private.is_friend(new.recipient_id) then
    raise exception 'Messaging requires an accepted friendship' using errcode='42501';
  end if;
  return new;
end; $$;
revoke execute on function gachi_private.lock_dm_pair() from public,anon,authenticated;
create trigger lock_dm_pair before insert on public.direct_messages for each row execute function gachi_private.lock_dm_pair();

-- RLS still applies to every message read by this invoker function.
create function public.direct_message_inbox(peer uuid default null)
returns table(friend_id uuid,username text,display_name text,avatar_path text,last_body text,last_at timestamptz,last_sender uuid,unread_count bigint)
language sql stable security invoker set search_path='' as $$
  select p.id,p.username::text,p.display_name::text,p.avatar_path::text,m.body,m.created_at,m.sender_id,
    (select count(*) from public.direct_messages d where d.sender_id=p.id and d.recipient_id=auth.uid() and d.read_at is null)
  from public.friendships f
  join public.profiles p on p.id=case when f.requester_id=auth.uid() then f.recipient_id else f.requester_id end
  left join lateral (
    select d.body,d.created_at,d.sender_id from public.direct_messages d
    where (d.sender_id=p.id and d.recipient_id=auth.uid()) or (d.sender_id=auth.uid() and d.recipient_id=p.id)
    order by d.created_at desc,d.id desc limit 1
  ) m on true
  where f.status='accepted' and (f.requester_id=auth.uid() or f.recipient_id=auth.uid())
    and gachi_private.is_friend(p.id) and (peer is null or p.id=peer)
  order by m.created_at desc nulls last,p.display_name,p.id;
$$;
revoke execute on function public.direct_message_inbox(uuid) from public,anon;
grant execute on function public.direct_message_inbox(uuid) to authenticated;

create function public.direct_message_history(peer uuid,before_at timestamptz default null,before_id uuid default null)
returns setof public.direct_messages language sql stable security invoker set search_path='' as $$
  select d.* from public.direct_messages d
  where gachi_private.is_friend(peer)
    and ((d.sender_id=auth.uid() and d.recipient_id=peer) or (d.recipient_id=auth.uid() and d.sender_id=peer))
    and (before_at is null or (d.created_at,d.id)<(before_at,before_id))
  order by d.created_at desc,d.id desc limit 50;
$$;
revoke execute on function public.direct_message_history(uuid,timestamptz,uuid) from public,anon;
grant execute on function public.direct_message_history(uuid,timestamptz,uuid) to authenticated;

-- Only the recipient can mark the messages they actually loaded as read.
create function public.mark_direct_messages_read(peer uuid,message_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not gachi_private.is_friend(peer) then return; end if;
  update public.direct_messages set read_at=now()
  where recipient_id=auth.uid() and sender_id=peer and read_at is null and id=any(message_ids);
end; $$;
revoke execute on function public.mark_direct_messages_read(uuid,uuid[]) from public,anon;
grant execute on function public.mark_direct_messages_read(uuid,uuid[]) to authenticated;
commit;
