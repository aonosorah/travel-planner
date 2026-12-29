begin;

-- Collaborative votes and availability. Each option is voted independently:
-- "yes / maybe / no" works for destinations AND dates.
create table public.trip_polls (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check(kind in ('destination','hotel','activity','dates')),
  question text not null check(char_length(trim(question)) between 1 and 120),
  options text[] not null check(array_ndims(options)=1 and cardinality(options) between 2 and 10 and array_position(options,null) is null and char_length(array_to_string(options,''))<=1200),
  closed boolean not null default false,
  created_at timestamptz not null default now()
);
create index trip_polls_trip on public.trip_polls(trip_id,created_at desc);
create table public.trip_poll_votes (
  poll_id uuid not null references public.trip_polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index integer not null check(option_index between 0 and 9),
  vote text not null check(vote in ('yes','maybe','no')),
  primary key(poll_id,user_id,option_index)
);
alter table public.trip_polls enable row level security;
alter table public.trip_poll_votes enable row level security;
revoke all on public.trip_polls,public.trip_poll_votes from public,anon,authenticated;
grant select,delete on public.trip_polls to authenticated;
grant insert(trip_id,author_id,kind,question,options) on public.trip_polls to authenticated;
grant update(closed) on public.trip_polls to authenticated;
grant select,delete on public.trip_poll_votes to authenticated;
grant insert(poll_id,user_id,option_index,vote),update(vote) on public.trip_poll_votes to authenticated;
create policy polls_read on public.trip_polls for select to authenticated using(gachi_private.member_of(trip_id));
create policy polls_create on public.trip_polls for insert to authenticated with check(author_id=auth.uid() and gachi_private.member_of(trip_id));
create policy polls_close on public.trip_polls for update to authenticated using(gachi_private.member_of(trip_id) and (author_id=auth.uid() or gachi_private.owns_trip(trip_id))) with check(gachi_private.member_of(trip_id) and (author_id=auth.uid() or gachi_private.owns_trip(trip_id)));
create policy polls_delete on public.trip_polls for delete to authenticated using(gachi_private.member_of(trip_id) and (author_id=auth.uid() or gachi_private.owns_trip(trip_id)));
create policy poll_votes_read on public.trip_poll_votes for select to authenticated using(exists(select 1 from public.trip_polls p where p.id=poll_id));
create policy poll_votes_add on public.trip_poll_votes for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.trip_polls p where p.id=poll_id and not p.closed and option_index<cardinality(p.options)));
create policy poll_votes_change on public.trip_poll_votes for update to authenticated using(user_id=auth.uid() and exists(select 1 from public.trip_polls p where p.id=poll_id and not p.closed)) with check(user_id=auth.uid() and exists(select 1 from public.trip_polls p where p.id=poll_id and not p.closed and option_index<cardinality(p.options)));
create policy poll_votes_remove on public.trip_poll_votes for delete to authenticated using(user_id=auth.uid() and exists(select 1 from public.trip_polls p where p.id=poll_id and not p.closed));

-- Trip messages use the same membership/block model as the rest of the trip.
create table public.trip_chat_messages (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 2000 and body ~ '[^[:space:]]'),
  image_path text,
  reply_to uuid references public.trip_chat_messages(id) on delete set null,
  created_at timestamptz not null default now()
);
create index trip_chat_history on public.trip_chat_messages(trip_id,created_at desc,id desc);
alter table public.direct_messages add column image_path text,add column reply_to uuid references public.direct_messages(id) on delete set null;
grant insert(image_path,reply_to) on public.direct_messages to authenticated;
alter table public.trip_chat_messages enable row level security;
revoke all on public.trip_chat_messages from public,anon,authenticated;
grant select on public.trip_chat_messages to authenticated;
grant insert(trip_id,sender_id,body,image_path,reply_to) on public.trip_chat_messages to authenticated;
create policy group_chat_read on public.trip_chat_messages for select to authenticated using(gachi_private.member_of(trip_id) and gachi_private.not_blocked(sender_id));
create policy group_chat_send on public.trip_chat_messages for insert to authenticated with check(sender_id=auth.uid() and gachi_private.member_of(trip_id));

-- A reply must belong to the same conversation and must be visible under RLS.
-- A photo path must belong to exactly this sender/conversation.
create function gachi_private.validate_chat_content() returns trigger language plpgsql security invoker set search_path='' as $$
declare expected text;
begin
  if TG_TABLE_NAME='direct_messages' then
    expected:='dm/'||new.sender_id||'/'||new.recipient_id||'/';
    if new.reply_to is not null and not exists(select 1 from public.direct_messages m where m.id=new.reply_to and ((m.sender_id=new.sender_id and m.recipient_id=new.recipient_id) or (m.sender_id=new.recipient_id and m.recipient_id=new.sender_id))) then raise exception 'Invalid reply'; end if;
  else
    expected:='group/'||new.sender_id||'/'||new.trip_id||'/';
    if new.reply_to is not null and not exists(select 1 from public.trip_chat_messages m where m.id=new.reply_to and m.trip_id=new.trip_id) then raise exception 'Invalid reply'; end if;
  end if;
  if new.image_path is not null and (left(new.image_path,length(expected))<>expected or substring(new.image_path from length(expected)+1) !~ '^[0-9a-z-]+\.(jpg|png|webp)$') then raise exception 'Invalid attachment'; end if;
  return new;
end; $$;
revoke execute on function gachi_private.validate_chat_content() from public,anon,authenticated;
create trigger validate_dm_content before insert on public.direct_messages for each row execute function gachi_private.validate_chat_content();
create trigger validate_group_content before insert on public.trip_chat_messages for each row execute function gachi_private.validate_chat_content();

-- Attachments: private bucket, 3 MB limit, no SVG/HTML; only the participants
-- can read files. Both DM directions are restricted by accepted friendship.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('gachi-chat-photos','gachi-chat-photos',false,3145728,array['image/jpeg','image/png','image/webp']);
create function gachi_private.chat_photo_access(path text,writing boolean) returns boolean
language plpgsql stable security invoker set search_path='' as $$
declare sender uuid; target uuid; kind text;
begin
  if path !~ '^(dm|group)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-z-]+\.(jpg|png|webp)$' then return false; end if;
  kind:=split_part(path,'/',1);sender:=split_part(path,'/',2)::uuid;target:=split_part(path,'/',3)::uuid;
  if writing and sender<>auth.uid() then return false; end if;
  if kind='dm' then return (auth.uid()=sender and gachi_private.is_friend(target)) or (auth.uid()=target and gachi_private.is_friend(sender)); end if;
  return gachi_private.member_of(target) and gachi_private.not_blocked(sender);
end; $$;
revoke execute on function gachi_private.chat_photo_access(text,boolean) from public,anon;
grant execute on function gachi_private.chat_photo_access(text,boolean) to authenticated;
create policy chat_photos_read on storage.objects for select to authenticated using(bucket_id='gachi-chat-photos' and gachi_private.chat_photo_access(name,false));
create policy chat_photos_add on storage.objects for insert to authenticated with check(bucket_id='gachi-chat-photos' and gachi_private.chat_photo_access(name,true));
-- Allow cleanup of failed uploads, but not removal of a sent message's photo.
create policy chat_photos_cleanup on storage.objects for delete to authenticated using(bucket_id='gachi-chat-photos' and gachi_private.chat_photo_access(name,true) and not exists(select 1 from public.direct_messages m where m.image_path=name) and not exists(select 1 from public.trip_chat_messages m where m.image_path=name));

create table public.dm_reactions (
  message_id uuid not null references public.direct_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check(emoji in ('❤️','👍','😂','✈️','😍')),
  primary key(message_id,user_id,emoji)
);
alter table public.dm_reactions enable row level security;
revoke all on public.dm_reactions from public,anon,authenticated;
grant select,insert,delete on public.dm_reactions to authenticated;
create policy dm_reactions_read on public.dm_reactions for select to authenticated using(gachi_private.not_blocked(user_id) and exists(select 1 from public.direct_messages m where m.id=message_id));
create policy dm_reactions_add on public.dm_reactions for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.direct_messages m where m.id=message_id));
create policy dm_reactions_remove on public.dm_reactions for delete to authenticated using(user_id=auth.uid() and exists(select 1 from public.direct_messages m where m.id=message_id));
create table public.group_reactions (
  message_id uuid not null references public.trip_chat_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check(emoji in ('❤️','👍','😂','✈️','😍')),
  primary key(message_id,user_id,emoji)
);
alter table public.group_reactions enable row level security;
revoke all on public.group_reactions from public,anon,authenticated;
grant select,insert,delete on public.group_reactions to authenticated;
create policy group_reactions_read on public.group_reactions for select to authenticated using(gachi_private.not_blocked(user_id) and exists(select 1 from public.trip_chat_messages m where m.id=message_id));
create policy group_reactions_add on public.group_reactions for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.trip_chat_messages m where m.id=message_id));
create policy group_reactions_remove on public.group_reactions for delete to authenticated using(user_id=auth.uid() and exists(select 1 from public.trip_chat_messages m where m.id=message_id));

-- Typing is an expiring presence signal, not message content.
create table public.chat_typing (
  kind text not null check(kind in ('dm','group')),
  user_id uuid not null references public.profiles(id) on delete cascade,
  target uuid not null,
  updated_at timestamptz not null default now(),
  primary key(kind,user_id,target)
);
alter table public.chat_typing enable row level security;
revoke all on public.chat_typing from public,anon,authenticated;
grant select,delete on public.chat_typing to authenticated;
grant insert(kind,user_id,target),update(updated_at) on public.chat_typing to authenticated;
create function gachi_private.touch_chat_typing() returns trigger language plpgsql set search_path='' as $$begin new.updated_at:=now(); return new; end;$$;
revoke execute on function gachi_private.touch_chat_typing() from public,anon,authenticated;
create trigger touch_chat_typing before insert or update on public.chat_typing for each row execute function gachi_private.touch_chat_typing();
create policy typing_read on public.chat_typing for select to authenticated using(
  (kind='dm' and ((user_id=auth.uid() and gachi_private.is_friend(target)) or (target=auth.uid() and gachi_private.is_friend(user_id))))
  or (kind='group' and gachi_private.member_of(target) and gachi_private.not_blocked(user_id)));
create policy typing_write on public.chat_typing for insert to authenticated with check(user_id=auth.uid() and ((kind='dm' and gachi_private.is_friend(target)) or (kind='group' and gachi_private.member_of(target))));
create policy typing_refresh on public.chat_typing for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and ((kind='dm' and gachi_private.is_friend(target)) or (kind='group' and gachi_private.member_of(target))));
create policy typing_remove on public.chat_typing for delete to authenticated using(user_id=auth.uid());

-- Existing account-deletion edge function automatically handles new photos.
create or replace function public.account_storage_paths(target uuid) returns table(bucket_id text,name text)
language sql stable security definer set search_path='' as $$
  select o.bucket_id,o.name from storage.objects o where
    (o.bucket_id='gachi-avatars' and split_part(o.name,'/',1)=target::text)
    or (o.bucket_id='gachi-trip-memories' and (split_part(o.name,'/',2)=target::text or exists(select 1 from public.trips t where t.owner_id=target and t.id::text=split_part(o.name,'/',1))))
    or (o.bucket_id='gachi-trip-documents' and (split_part(o.name,'/',1)=target::text or exists(select 1 from public.trips t where t.owner_id=target and t.id::text=split_part(o.name,'/',2))))
    or (o.bucket_id='gachi-chat-photos' and (split_part(o.name,'/',2)=target::text or (split_part(o.name,'/',1)='dm' and split_part(o.name,'/',3)=target::text) or (split_part(o.name,'/',1)='group' and exists(select 1 from public.trips t where t.owner_id=target and t.id::text=split_part(o.name,'/',3)))))
  order by o.bucket_id,o.name;
$$;
-- Read receipts are private to each traveler, and the unread counter only
-- sees messages that still pass the group membership and block policies.
create table public.trip_chat_reads (
  message_id uuid not null references public.trip_chat_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key(message_id,user_id)
);
alter table public.trip_chat_reads enable row level security;
revoke all on public.trip_chat_reads from public,anon,authenticated;
grant select,insert on public.trip_chat_reads to authenticated;
create policy group_reads_own on public.trip_chat_reads for select to authenticated using(user_id=auth.uid());
create policy group_reads_add on public.trip_chat_reads for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.trip_chat_messages m where m.id=message_id and m.sender_id<>auth.uid()));
create function public.unread_group_chat_count() returns bigint language sql stable security invoker set search_path='' as $$
  select count(*) from public.trip_chat_messages m where m.sender_id<>auth.uid() and not exists(select 1 from public.trip_chat_reads r where r.message_id=m.id and r.user_id=auth.uid());
$$;
revoke execute on function public.unread_group_chat_count() from public,anon;
grant execute on function public.unread_group_chat_count() to authenticated;
commit;
