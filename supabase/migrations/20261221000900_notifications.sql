begin;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  trip_id uuid references public.trips(id) on delete cascade,
  event_type text not null check(event_type in (
    'friend_request','friend_accepted','trip_invitation','join_request',
    'join_accepted','join_declined','invitation_accepted','invitation_declined',
    'trip_changed','itinerary_proposed','itinerary_confirmed','itinerary_changed','checklist_assigned'
  )),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_recipient_recent on public.notifications(recipient_id,created_at desc);
create index notifications_recipient_unread on public.notifications(recipient_id) where not is_read;
alter table public.notifications enable row level security;
revoke all on public.notifications from public,anon,authenticated;
grant select on public.notifications to authenticated;
grant update(is_read) on public.notifications to authenticated;
create policy notifications_read on public.notifications for select to authenticated using(recipient_id=auth.uid());
create policy notifications_mark on public.notifications for update to authenticated using(recipient_id=auth.uid()) with check(recipient_id=auth.uid());

-- Only database triggers can emit notices. No arbitrary user-supplied text or
-- private budget, document, booking, or personal checklist content is copied.
create function gachi_private.notify_user(recipient uuid, actor uuid, trip uuid, event text)
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications(recipient_id,actor_id,trip_id,event_type)
  select recipient,actor,trip,event where recipient is not null and recipient is distinct from actor
$$;
revoke execute on function gachi_private.notify_user(uuid,uuid,uuid,text) from public,anon,authenticated;

create function gachi_private.notify_trip_members(target_trip uuid,actor uuid,event text)
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications(recipient_id,actor_id,trip_id,event_type)
  select participant,actor,target_trip,event from (
    select owner_id participant from public.trips where id=target_trip
    union
    select user_id participant from public.trip_members where trip_id=target_trip
  ) p where participant is distinct from actor
$$;
revoke execute on function gachi_private.notify_trip_members(uuid,uuid,text) from public,anon,authenticated;

create function gachi_private.emit_notification() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare organizer uuid;
begin
  if tg_table_name='friendships' then
    if tg_op='INSERT' and new.status='pending' then
      perform gachi_private.notify_user(new.recipient_id,new.requester_id,null,'friend_request');
    elsif tg_op='UPDATE' and old.status='pending' and new.status='accepted' then
      perform gachi_private.notify_user(new.requester_id,new.recipient_id,null,'friend_accepted');
    end if;
  elsif tg_table_name='trip_join_requests' then
    select owner_id into organizer from public.trips where id=new.trip_id;
    if tg_op='INSERT' and new.status='pending' then
      perform gachi_private.notify_user(organizer,new.requester_id,new.trip_id,'join_request');
    elsif tg_op='UPDATE' and old.status='pending' and new.status in ('accepted','declined') then
      perform gachi_private.notify_user(new.requester_id,organizer,new.trip_id,case when new.status='accepted' then 'join_accepted' else 'join_declined' end);
    end if;
  elsif tg_table_name='trip_invitations' then
    select owner_id into organizer from public.trips where id=new.trip_id;
    if tg_op='INSERT' and new.status='pending' then
      perform gachi_private.notify_user(new.invitee_id,organizer,new.trip_id,'trip_invitation');
    elsif tg_op='UPDATE' and old.status='pending' and new.status in ('accepted','declined') then
      perform gachi_private.notify_user(organizer,new.invitee_id,new.trip_id,case when new.status='accepted' then 'invitation_accepted' else 'invitation_declined' end);
    end if;
  elsif tg_table_name='trips' then
    if row(old.destination,old.travel_window,old.starts_on,old.ends_on) is distinct from row(new.destination,new.travel_window,new.starts_on,new.ends_on) then
      perform gachi_private.notify_trip_members(new.id,new.owner_id,'trip_changed');
    end if;
  elsif tg_table_name='itinerary_items' then
    select owner_id into organizer from public.trips where id=new.trip_id;
    if tg_op='INSERT' then
      if new.status='proposed' then
        perform gachi_private.notify_user(organizer,new.author_id,new.trip_id,'itinerary_proposed');
      else
        perform gachi_private.notify_trip_members(new.trip_id,new.author_id,'itinerary_changed');
      end if;
    elsif old.status='proposed' and new.status='confirmed' then
      if exists(select 1 from public.trip_members m where m.trip_id=new.trip_id and m.user_id=new.author_id) then
        perform gachi_private.notify_user(new.author_id,organizer,new.trip_id,'itinerary_confirmed');
      end if;
      -- Other participants also need to know the itinerary was updated.
      insert into public.notifications(recipient_id,actor_id,trip_id,event_type)
      select m.user_id,organizer,new.trip_id,'itinerary_changed' from public.trip_members m
      where m.trip_id=new.trip_id and m.user_id<>new.author_id and m.user_id<>organizer;
    elsif new.status='confirmed' and row(old.title,old.activity_date,old.activity_time,old.place,old.notes) is distinct from row(new.title,new.activity_date,new.activity_time,new.place,new.notes) then
      perform gachi_private.notify_trip_members(new.trip_id,organizer,'itinerary_changed');
    end if;
  elsif tg_table_name='trip_checklist_items' then
    if new.scope='shared' and new.assigned_to is not null then
      if tg_op='INSERT' or (tg_op='UPDATE' and old.assigned_to is distinct from new.assigned_to) then
        perform gachi_private.notify_user(new.assigned_to,coalesce(auth.uid(),new.author_id),new.trip_id,'checklist_assigned');
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function gachi_private.emit_notification() from public,anon,authenticated;

create trigger notify_friendships after insert or update of status on public.friendships for each row execute function gachi_private.emit_notification();
create trigger notify_join_requests after insert or update of status on public.trip_join_requests for each row execute function gachi_private.emit_notification();
create trigger notify_invitations after insert or update of status on public.trip_invitations for each row execute function gachi_private.emit_notification();
create trigger notify_trip_updates after update of destination,travel_window,starts_on,ends_on on public.trips for each row execute function gachi_private.emit_notification();
create trigger notify_itinerary after insert or update on public.itinerary_items for each row execute function gachi_private.emit_notification();
create trigger notify_checklist after insert or update of assigned_to on public.trip_checklist_items for each row execute function gachi_private.emit_notification();

-- Preserve existing pending requests when enabling the inbox.
insert into public.notifications(recipient_id,actor_id,event_type,created_at)
select recipient_id,requester_id,'friend_request',created_at from public.friendships where status='pending';
insert into public.notifications(recipient_id,actor_id,trip_id,event_type,created_at)
select t.owner_id,r.requester_id,r.trip_id,'join_request',r.created_at from public.trip_join_requests r join public.trips t on t.id=r.trip_id where r.status='pending';
insert into public.notifications(recipient_id,actor_id,trip_id,event_type,created_at)
select i.invitee_id,t.owner_id,i.trip_id,'trip_invitation',i.created_at from public.trip_invitations i join public.trips t on t.id=i.trip_id where i.status='pending';

commit;
