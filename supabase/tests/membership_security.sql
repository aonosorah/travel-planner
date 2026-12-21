-- Test database only. All fixtures and changes roll back.
begin;
insert into auth.users(id) values
('ba000000-0000-4000-8000-000000000001'),
('ba000000-0000-4000-8000-000000000002'),
('ba000000-0000-4000-8000-000000000003');
update public.profiles set username='gachi_test_'||right(id::text,1)
where id in ('ba000000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000002','ba000000-0000-4000-8000-000000000003');
insert into public.friendships(requester_id,recipient_id,status) values
('ba000000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000002','accepted'),
('ba000000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000003','accepted');
insert into public.trips(id,owner_id,destination,visibility,open_to_friends) values
('ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000001','Gachi test','friends',true);
insert into public.itinerary_items(trip_id,author_id,title,status,latitude,longitude)
values('ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000001','Fixture','confirmed',44,26);
insert into public.trip_personal_expenses(trip_id,user_id,title,category,currency,planned_minor)
values('ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000001','Private','other','BRL',100);
insert into public.trip_reservations(trip_id,author_id,scope,kind,title,confirmation_code)
values('ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000001','personal','flight','Private','TEST');
insert into public.trip_checklist_items(trip_id,author_id,scope,title,category)
values('ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000001','personal','Private','other');

set local role authenticated;
select set_config('request.jwt.claim.sub','ba000000-0000-4000-8000-000000000002',true);
do $$ begin
  if (select count(*) from public.trips where id='ba100000-0000-4000-8000-000000000001')<>1 then raise exception 'Friend should see summary'; end if;
  if exists(select 1 from public.itinerary_items where trip_id='ba100000-0000-4000-8000-000000000001') then raise exception 'Friend saw itinerary'; end if;
  begin
    insert into public.trip_members(trip_id,user_id) values('ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000002');
    raise exception 'Self-join allowed';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.trip_join_requests(id,trip_id,requester_id) values
('ba200000-0000-4000-8000-000000000001','ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000002');

select set_config('request.jwt.claim.sub','ba000000-0000-4000-8000-000000000001',true);
insert into public.trip_invitations(id,trip_id,invitee_id) values
('ba300000-0000-4000-8000-000000000001','ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000002');
select public.respond_to_join_request('ba200000-0000-4000-8000-000000000001',true);
do $$ begin
  if exists(select 1 from public.trip_invitations where id='ba300000-0000-4000-8000-000000000001') then raise exception 'Alternate invitation survived'; end if;
  begin
    insert into public.trip_invitations(trip_id,invitee_id) values('ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000002');
    raise exception 'Invited current member';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','ba000000-0000-4000-8000-000000000002',true);
do $$ begin
  if (select count(*) from public.itinerary_items where trip_id='ba100000-0000-4000-8000-000000000001')<>1 then raise exception 'Accepted member cannot see itinerary'; end if;
  if exists(select 1 from public.trip_personal_expenses where trip_id='ba100000-0000-4000-8000-000000000001') then raise exception 'Personal expense leaked'; end if;
  if exists(select 1 from public.trip_reservations where trip_id='ba100000-0000-4000-8000-000000000001') then raise exception 'Personal booking leaked'; end if;
  if exists(select 1 from public.trip_checklist_items where trip_id='ba100000-0000-4000-8000-000000000001') then raise exception 'Personal checklist leaked'; end if;
  if exists(select 1 from public.notifications where recipient_id<>'ba000000-0000-4000-8000-000000000002') then raise exception 'Notification leaked'; end if;
  update public.itinerary_items set latitude=45 where trip_id='ba100000-0000-4000-8000-000000000001';
  if found then raise exception 'Member edited organizer confirmed stop'; end if;
end $$;

select set_config('request.jwt.claim.sub','ba000000-0000-4000-8000-000000000003',true);
do $$ begin
  delete from public.trip_members where trip_id='ba100000-0000-4000-8000-000000000001' and user_id='ba000000-0000-4000-8000-000000000002';
  if found then raise exception 'Nonmember removed a traveler'; end if;
end $$;

select set_config('request.jwt.claim.sub','ba000000-0000-4000-8000-000000000002',true);
do $$ begin
  delete from public.trip_members where trip_id='ba100000-0000-4000-8000-000000000001' and user_id='ba000000-0000-4000-8000-000000000002';
  if not found then raise exception 'Could not leave'; end if;
  if exists(select 1 from public.itinerary_items where trip_id='ba100000-0000-4000-8000-000000000001') then raise exception 'Former member retained access'; end if;
  if exists(select 1 from public.trip_join_requests where id='ba200000-0000-4000-8000-000000000001') then raise exception 'Old request survived'; end if;
  begin
    perform public.respond_to_trip_invitation('ba300000-0000-4000-8000-000000000001',true);
    raise exception 'Old invitation replay worked';
  exception when raise_exception then
    if sqlerrm <> 'Unauthorized or invalid invitation' then raise; end if;
  end;
end $$;
insert into public.trip_join_requests(id,trip_id,requester_id) values
('ba200000-0000-4000-8000-000000000002','ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000002');

select set_config('request.jwt.claim.sub','ba000000-0000-4000-8000-000000000001',true);
select public.respond_to_join_request('ba200000-0000-4000-8000-000000000002',true);
do $$ begin
  delete from public.trip_members where trip_id='ba100000-0000-4000-8000-000000000001' and user_id='ba000000-0000-4000-8000-000000000002';
  if not found then raise exception 'Organizer could not remove member'; end if;
end $$;
insert into public.trip_invitations(id,trip_id,invitee_id) values
('ba300000-0000-4000-8000-000000000002','ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000002');
update public.trips set visibility='private',open_to_friends=false where id='ba100000-0000-4000-8000-000000000001';
do $$ begin
  if exists(select 1 from public.trip_invitations where id='ba300000-0000-4000-8000-000000000002') then raise exception 'Private trip retained invitation'; end if;
  begin
    insert into public.trip_invitations(trip_id,invitee_id) values('ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000002');
    raise exception 'Private invitation allowed';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','ba000000-0000-4000-8000-000000000002',true);
do $$ begin
  if exists(select 1 from public.trips where id='ba100000-0000-4000-8000-000000000001') then raise exception 'Removed friend saw private trip'; end if;
  if exists(select 1 from public.itinerary_items where trip_id='ba100000-0000-4000-8000-000000000001') then raise exception 'Removed traveler retained itinerary'; end if;
end $$;
reset role;
rollback;
select 'PASS: membership, rejoin, privacy, notification isolation' as result;
