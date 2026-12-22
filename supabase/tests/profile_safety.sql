-- Disposable database only. All test fixtures roll back.
begin;
insert into auth.users(id) values
('ca000000-0000-4000-8000-000000000001'),
('ca000000-0000-4000-8000-000000000002'),
('ca000000-0000-4000-8000-000000000003');
update public.profiles set username='gachi_safety_'||right(id::text,1)
where id::text like 'ca000000-0000-4000-8000-00000000000%';
insert into public.friendships(requester_id,recipient_id,status) values
('ca000000-0000-4000-8000-000000000001','ca000000-0000-4000-8000-000000000002','accepted');
insert into public.trips(id,owner_id,destination,visibility) values
('ca100000-0000-4000-8000-000000000001','ca000000-0000-4000-8000-000000000001','Test','friends');
insert into public.trip_members(trip_id,user_id) values
('ca100000-0000-4000-8000-000000000001','ca000000-0000-4000-8000-000000000002');
insert into storage.objects(bucket_id,name) values
('gachi-avatars','ca000000-0000-4000-8000-000000000001/test.jpg'),
('gachi-avatars','ca000000-0000-4000-8000-000000000002/test.jpg'),
('gachi-trip-memories','ca100000-0000-4000-8000-000000000001/ca000000-0000-4000-8000-000000000002/test.jpg'),
('gachi-trip-documents','ca000000-0000-4000-8000-000000000002/ca100000-0000-4000-8000-000000000001/test.pdf');
set local role authenticated;
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000001',true);
update public.profiles set bio='Test bio',avatar_path='ca000000-0000-4000-8000-000000000001/test.jpg' where id=auth.uid();
do $$ begin
  update public.profiles set bio='Unauthorized' where id='ca000000-0000-4000-8000-000000000002';
  if found then raise exception 'Edited another profile'; end if;
  begin
    update public.profiles set avatar_path='ca000000-0000-4000-8000-000000000002/test.jpg' where id=auth.uid();
    raise exception 'Cross-account avatar accepted';
  exception when check_violation then null; end;
end $$;
insert into public.user_reports(reporter_id,reported_id,reason) values
(auth.uid(),'ca000000-0000-4000-8000-000000000002','Spam');
do $$ begin
  begin
    perform * from public.user_reports;
    raise exception 'Private report readable';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.account_storage_paths(auth.uid());
    raise exception 'Storage enumeration available to client';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.user_blocks(blocker_id,blocked_id) values
(auth.uid(),'ca000000-0000-4000-8000-000000000002');
do $$ begin
  if exists(select 1 from public.profiles where id='ca000000-0000-4000-8000-000000000002') then raise exception 'Blocked profile visible'; end if;
  if exists(select 1 from public.friendships) then raise exception 'Friendship survived'; end if;
  if not exists(select 1 from public.my_blocked_users() where id='ca000000-0000-4000-8000-000000000002') then raise exception 'Cannot manage own block'; end if;
end $$;
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000002',true);
do $$ begin
  if exists(select 1 from public.profiles where id='ca000000-0000-4000-8000-000000000001') then raise exception 'Blocker profile visible'; end if;
  if exists(select 1 from public.trips where id='ca100000-0000-4000-8000-000000000001') then raise exception 'Trip access survived block'; end if;
  if exists(select 1 from storage.objects where bucket_id='gachi-avatars' and name like 'ca000000-0000-4000-8000-000000000001/%') then raise exception 'Blocked avatar accessible'; end if;
  if exists(select 1 from public.my_blocked_users()) then raise exception 'Exposed incoming blocks'; end if;
  begin
    insert into public.friendships(requester_id,recipient_id) values(auth.uid(),'ca000000-0000-4000-8000-000000000001');
    raise exception 'Blocked friend request allowed';
  exception when insufficient_privilege then null; when raise_exception then if sqlerrm<>'Connection unavailable' then raise;end if; end;
end $$;
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000001',true);
delete from public.user_blocks where blocked_id='ca000000-0000-4000-8000-000000000002';
do $$ begin
  if not exists(select 1 from public.profiles where id='ca000000-0000-4000-8000-000000000002') then raise exception 'Unblocking failed'; end if;
  if exists(select 1 from public.friendships) or exists(select 1 from public.trip_members where trip_id='ca100000-0000-4000-8000-000000000001') then raise exception 'Unblock restored relationship'; end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.account_storage_paths('ca000000-0000-4000-8000-000000000001'))<>3 then raise exception 'Wrong account storage cleanup scope'; end if;
end $$;
-- Only row-cascade test. Production removes actual files through the Storage API.
delete from auth.users where id='ca000000-0000-4000-8000-000000000001';
do $$ begin
  if exists(select 1 from public.profiles where id='ca000000-0000-4000-8000-000000000001') or exists(select 1 from public.trips where id='ca100000-0000-4000-8000-000000000001') then raise exception 'Account cascade incomplete'; end if;
  if not exists(select 1 from public.profiles where id='ca000000-0000-4000-8000-000000000002') then raise exception 'Another account deleted'; end if;
end $$;
rollback;
select 'PASS: profile safety, block and report isolation' as result;
