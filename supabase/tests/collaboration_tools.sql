-- Disposable fixtures only; roll back.
begin;
insert into auth.users(id) values
('da000000-0000-4000-8000-000000000001'),
('da000000-0000-4000-8000-000000000002'),
('da000000-0000-4000-8000-000000000003');
update public.profiles set username='gachi_collab_'||right(id::text,1) where id::text like 'da000000-0000-4000-8000-00000000000%';
insert into public.trips(id,owner_id,destination,visibility) values
('da100000-0000-4000-8000-000000000001','da000000-0000-4000-8000-000000000001','Fixture trip','invite_only');
insert into public.itinerary_items(id,trip_id,author_id,title,status) values
('da200000-0000-4000-8000-000000000001','da100000-0000-4000-8000-000000000001','da000000-0000-4000-8000-000000000001','Fixture activity','confirmed');
set local role authenticated;
select set_config('request.jwt.claim.sub','da000000-0000-4000-8000-000000000001',true);
select set_config('gachi.test.link',public.rotate_trip_link('da100000-0000-4000-8000-000000000001')::text,true);
select public.cast_itinerary_vote('da200000-0000-4000-8000-000000000001','yes');
select public.register_push_device('ExpoPushToken[fixture-owner-token]');
select set_config('request.jwt.claim.sub','da000000-0000-4000-8000-000000000002',true);
do $$ begin
  if exists(select 1 from public.trip_share_links) then raise exception 'Link visible to nonowner'; end if;
  if public.request_trip_by_link(current_setting('gachi.test.link')::uuid)<>'pending' then raise exception 'Link did not request approval'; end if;
  if exists(select 1 from public.itinerary_items where trip_id='da100000-0000-4000-8000-000000000001') then raise exception 'Link gave itinerary access'; end if;
  if exists(select 1 from public.itinerary_votes) then raise exception 'Votes leaked'; end if;
  begin
    perform public.cast_itinerary_vote('da200000-0000-4000-8000-000000000001','no');
    raise exception 'Nonmember voted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.rotate_trip_link('da100000-0000-4000-8000-000000000001');
    raise exception 'Nonowner rotated link';
  exception when raise_exception then if sqlerrm<>'Trip link unavailable' then raise; end if; end;
  if exists(select 1 from public.push_devices) then raise exception 'Push token leaked'; end if;
end $$;
select set_config('request.jwt.claim.sub','da000000-0000-4000-8000-000000000001',true);
select public.respond_to_join_request((select id from public.trip_join_requests where trip_id='da100000-0000-4000-8000-000000000001' and requester_id='da000000-0000-4000-8000-000000000002'),true);
select set_config('request.jwt.claim.sub','da000000-0000-4000-8000-000000000002',true);
select public.cast_itinerary_vote('da200000-0000-4000-8000-000000000001','maybe');
select public.cast_itinerary_vote('da200000-0000-4000-8000-000000000001','no');
do $$ begin
  if (select count(*) from public.itinerary_votes where item_id='da200000-0000-4000-8000-000000000001')<>2 then raise exception 'Votes duplicate or unavailable';end if;
  if (select vote from public.itinerary_votes where user_id=auth.uid())<>'no' then raise exception 'Vote change failed';end if;
end $$;
select public.cast_itinerary_vote('da200000-0000-4000-8000-000000000001',null);
select public.cast_itinerary_vote('da200000-0000-4000-8000-000000000001','yes');
select set_config('request.jwt.claim.sub','da000000-0000-4000-8000-000000000001',true);
delete from public.trip_members where trip_id='da100000-0000-4000-8000-000000000001' and user_id='da000000-0000-4000-8000-000000000002';
do $$ begin
  if exists(select 1 from public.itinerary_votes where user_id='da000000-0000-4000-8000-000000000002') then raise exception 'Former member vote retained';end if;
end $$;
select set_config('gachi.test.replacement',public.rotate_trip_link('da100000-0000-4000-8000-000000000001')::text,true);
select set_config('request.jwt.claim.sub','da000000-0000-4000-8000-000000000003',true);
do $$ begin
  begin
    perform public.request_trip_by_link(current_setting('gachi.test.link')::uuid);
    raise exception 'Old link still works';
  exception when raise_exception then if sqlerrm<>'Trip link unavailable or expired' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','da000000-0000-4000-8000-000000000001',true);
insert into public.user_blocks(blocker_id,blocked_id) values(auth.uid(),'da000000-0000-4000-8000-000000000003');
select set_config('request.jwt.claim.sub','da000000-0000-4000-8000-000000000003',true);
do $$ begin
  begin
    perform public.request_trip_by_link(current_setting('gachi.test.replacement')::uuid);
    raise exception 'Blocked traveler redeemed link';
  exception when raise_exception then if sqlerrm<>'Trip link unavailable or expired' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','da000000-0000-4000-8000-000000000001',true);
update public.trips set visibility='private' where id='da100000-0000-4000-8000-000000000001';
do $$ begin
  if exists(select 1 from public.trip_share_links where trip_id='da100000-0000-4000-8000-000000000001') then raise exception 'Private trip retained link';end if;
end $$;
reset role;
do $$ begin
  if not exists(select 1 from public.push_outbox where token='ExpoPushToken[fixture-owner-token]') then raise exception 'Push outbox missing';end if;
end $$;
rollback;
select 'PASS: invitation approval, votes, push isolation' as result;
