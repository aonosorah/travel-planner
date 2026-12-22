begin;
insert into auth.users(id) values ('cb000000-0000-4000-8000-000000000001'),('cb000000-0000-4000-8000-000000000002'),('cb000000-0000-4000-8000-000000000003');
update public.profiles set username='passport_'||right(id::text,1) where id::text like 'cb000000-0000-4000-8000-00000000000%';
insert into public.friendships(requester_id,recipient_id,status) values ('cb000000-0000-4000-8000-000000000001','cb000000-0000-4000-8000-000000000002','accepted');
set local role authenticated;
select set_config('request.jwt.claim.sub','cb000000-0000-4000-8000-000000000001',true);
insert into public.profile_passport_sections(user_id,section,entries,shared) values
(auth.uid(),'wishlist',array['York'],false),(auth.uid(),'visited',array['BR','GB'],true),(auth.uid(),'stats','{}',true);
do $$ begin
 if (select count(*) from public.profile_passport_sections)<>3 then raise exception 'Owner cannot see all sections';end if;
 if public.passport_friend_count(auth.uid())<>1 then raise exception 'Wrong friend count';end if;
 begin
 insert into public.profile_passport_sections(user_id,section,entries) values ('cb000000-0000-4000-8000-000000000002','wishlist',array['Unauthorized']);
 raise exception 'Cross-user insert allowed'; exception when insufficient_privilege then null;end;
 begin
 insert into public.profile_passport_sections(user_id,section,entries) values (auth.uid(),'trips',array['Unexpected']);
 raise exception 'Invalid entry allowed'; exception when check_violation then null;end;
end $$;
select set_config('request.jwt.claim.sub','cb000000-0000-4000-8000-000000000002',true);
do $$ begin
 if (select count(*) from public.profile_passport_sections)<>2 then raise exception 'Private section visible or shared section missing';end if;
 if public.passport_friend_count('cb000000-0000-4000-8000-000000000001')<>1 then raise exception 'Shared count missing';end if;
 update public.profile_passport_sections set shared=false where user_id='cb000000-0000-4000-8000-000000000001';
 if found then raise exception 'Friend can modify sections';end if;
end $$;
select set_config('request.jwt.claim.sub','cb000000-0000-4000-8000-000000000003',true);
do $$ begin
 if exists(select 1 from public.profile_passport_sections) then raise exception 'Stranger can see passport';end if;
 if public.passport_friend_count('cb000000-0000-4000-8000-000000000001') is not null then raise exception 'Stranger can see count';end if;
end $$;
select set_config('request.jwt.claim.sub','cb000000-0000-4000-8000-000000000001',true);
update public.profile_passport_sections set shared=false where section='visited' and user_id=auth.uid();
select set_config('request.jwt.claim.sub','cb000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from public.profile_passport_sections where section='visited') then raise exception 'Private toggle not enforced';end if;
end $$;
insert into public.user_blocks(blocker_id,blocked_id) values(auth.uid(),'cb000000-0000-4000-8000-000000000001');
do $$ begin
 if exists(select 1 from public.profile_passport_sections) then raise exception 'Blocked account visible';end if;
 if public.passport_friend_count('cb000000-0000-4000-8000-000000000001') is not null then raise exception 'Blocked count visible';end if;
end $$;
rollback;
