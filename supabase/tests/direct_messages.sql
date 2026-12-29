begin;
insert into auth.users(id) values ('cd000000-0000-4000-8000-000000000001'),('cd000000-0000-4000-8000-000000000002'),('cd000000-0000-4000-8000-000000000003');
update public.profiles set username='dm_test_'||right(id::text,1) where id::text like 'cd000000-0000-4000-8000-00000000000%';
insert into public.friendships(requester_id,recipient_id,status) values
('cd000000-0000-4000-8000-000000000001','cd000000-0000-4000-8000-000000000002','accepted'),
('cd000000-0000-4000-8000-000000000001','cd000000-0000-4000-8000-000000000003','pending');
set local role authenticated;
select set_config('request.jwt.claim.sub','cd000000-0000-4000-8000-000000000001',true);
insert into public.direct_messages(sender_id,recipient_id,body) values(auth.uid(),'cd000000-0000-4000-8000-000000000002','Hello from A!');
do $$ begin
 if (select count(*) from public.direct_message_inbox())<>1 then raise exception 'Inbox must only list accepted friends';end if;
 if (select count(*) from public.direct_message_history('cd000000-0000-4000-8000-000000000002'))<>1 then raise exception 'Sender history missing';end if;
 perform public.mark_direct_messages_read('cd000000-0000-4000-8000-000000000002',array(select id from public.direct_messages));
 if exists(select 1 from public.direct_messages where read_at is not null) then raise exception 'Sender marked own message read';end if;
 begin
  insert into public.direct_messages(sender_id,recipient_id,body) values(auth.uid(),'cd000000-0000-4000-8000-000000000003','Pending friend');
  raise exception 'Pending friendship allowed';
 exception when insufficient_privilege then null;end;
 begin
  insert into public.direct_messages(sender_id,recipient_id,body) values('cd000000-0000-4000-8000-000000000002',auth.uid(),'Impersonation');
  raise exception 'Sender impersonation allowed';
 exception when insufficient_privilege then null;end;
 begin
  update public.direct_messages set body='tampered';
  raise exception 'Message modification allowed';
 exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','cd000000-0000-4000-8000-000000000003',true);
do $$ begin
 if exists(select 1 from public.direct_messages) or exists(select 1 from public.direct_message_history('cd000000-0000-4000-8000-000000000001')) then raise exception 'Third party accessed messages';end if;
 if exists(select 1 from public.direct_message_inbox()) then raise exception 'Third party inbox includes pending friendship';end if;
end $$;
select set_config('request.jwt.claim.sub','cd000000-0000-4000-8000-000000000002',true);
do $$ begin
 if (select unread_count from public.direct_message_inbox())<>1 then raise exception 'Wrong unread count';end if;
 perform public.mark_direct_messages_read('cd000000-0000-4000-8000-000000000001',array(select id from public.direct_messages));
 if (select unread_count from public.direct_message_inbox())<>0 then raise exception 'Read receipt not applied';end if;
end $$;
insert into public.direct_messages(sender_id,recipient_id,body) values(auth.uid(),'cd000000-0000-4000-8000-000000000001','Hello from B!');
insert into public.user_blocks(blocker_id,blocked_id) values(auth.uid(),'cd000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claim.sub','cd000000-0000-4000-8000-000000000001',true);
do $$ begin
 if exists(select 1 from public.direct_messages) or exists(select 1 from public.direct_message_inbox()) then raise exception 'Blocked messages visible';end if;
 begin
  insert into public.direct_messages(sender_id,recipient_id,body) values(auth.uid(),'cd000000-0000-4000-8000-000000000002','Blocked');
  raise exception 'Blocked message allowed';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
delete from auth.users where id='cd000000-0000-4000-8000-000000000001';
do $$ begin
 if exists(select 1 from public.direct_messages where sender_id='cd000000-0000-4000-8000-000000000001' or recipient_id='cd000000-0000-4000-8000-000000000001') then raise exception 'Account deletion did not remove messages';end if;
end $$;
rollback;
