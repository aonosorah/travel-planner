begin;
insert into auth.users(id) values ('ce000000-0000-4000-8000-000000000001'),('ce000000-0000-4000-8000-000000000002'),('ce000000-0000-4000-8000-000000000003');
update public.profiles set username='together_'||right(id::text,1) where id::text like 'ce000000-0000-4000-8000-00000000000%';
insert into public.trips(id,owner_id,destination) values('ce100000-0000-4000-8000-000000000001','ce000000-0000-4000-8000-000000000001','Fixture');
insert into public.trip_members(trip_id,user_id) values('ce100000-0000-4000-8000-000000000001','ce000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','ce000000-0000-4000-8000-000000000001',true);
insert into public.trip_polls(trip_id,author_id,kind,question,options) values('ce100000-0000-4000-8000-000000000001',auth.uid(),'dates','Dates',array['2028-01-01','2028-01-02']);
insert into public.trip_chat_messages(trip_id,sender_id,body) values('ce100000-0000-4000-8000-000000000001',auth.uid(),'Hello group');
select set_config('request.jwt.claim.sub','ce000000-0000-4000-8000-000000000002',true);
insert into public.trip_poll_votes(poll_id,user_id,option_index,vote) select id,auth.uid(),0,'yes' from public.trip_polls;
insert into public.group_reactions(message_id,user_id,emoji) select id,auth.uid(),'👍' from public.trip_chat_messages;
do $$ begin
 if public.unread_group_chat_count()<>1 then raise exception 'Wrong group unread count';end if;
 begin
  insert into public.trip_poll_votes(poll_id,user_id,option_index,vote) select id,auth.uid(),9,'yes' from public.trip_polls;
  raise exception 'Invalid option accepted';
 exception when insufficient_privilege then null;end;
end $$;
insert into public.trip_chat_reads(message_id,user_id) select id,auth.uid() from public.trip_chat_messages;
do $$ begin if public.unread_group_chat_count()<>0 then raise exception 'Group receipt failed';end if; end $$;
select set_config('request.jwt.claim.sub','ce000000-0000-4000-8000-000000000003',true);
do $$ begin
 if exists(select 1 from public.trip_polls) or exists(select 1 from public.trip_chat_messages) or exists(select 1 from public.trip_poll_votes) then raise exception 'Private group data exposed';end if;
 begin
  insert into public.trip_chat_messages(trip_id,sender_id,body) values('ce100000-0000-4000-8000-000000000001',auth.uid(),'Outsider');
  raise exception 'Outsider sent a message';
 exception when insufficient_privilege then null;end;
end $$;
rollback;
