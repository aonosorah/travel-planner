begin;

-- Membership is the only authority to access shared trip content. A former
-- member must go through a new approval/invitation, never reuse an old one.
create function gachi_private.reset_membership_requests() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- A simultaneous request and invitation must not leave a second pending
    -- path to membership. Keep the accepted response for current members.
    delete from public.trip_join_requests where trip_id=new.trip_id and requester_id=new.user_id and status='pending';
    delete from public.trip_invitations where trip_id=new.trip_id and invitee_id=new.user_id and status='pending';
    return new;
  end if;
  delete from public.trip_join_requests where trip_id=old.trip_id and requester_id=old.user_id;
  delete from public.trip_invitations where trip_id=old.trip_id and invitee_id=old.user_id;
  return old;
end;
$$;
revoke execute on function gachi_private.reset_membership_requests() from public,anon,authenticated;
create trigger membership_request_cleanup after insert or delete on public.trip_members
for each row execute function gachi_private.reset_membership_requests();

-- Repair old accepted records without membership, including alternate pending
-- invitations/requests for those same former members.
create temporary table stale_memberships on commit drop as
select trip_id,requester_id as user_id from public.trip_join_requests where status='accepted'
  and not exists (select 1 from public.trip_members m where m.trip_id=trip_join_requests.trip_id and m.user_id=trip_join_requests.requester_id)
union
select trip_id,invitee_id as user_id from public.trip_invitations where status='accepted'
  and not exists (select 1 from public.trip_members m where m.trip_id=trip_invitations.trip_id and m.user_id=trip_invitations.invitee_id);
delete from public.trip_join_requests r using stale_memberships s where r.trip_id=s.trip_id and r.requester_id=s.user_id;
delete from public.trip_invitations i using stale_memberships s where i.trip_id=s.trip_id and i.invitee_id=s.user_id;
delete from public.trip_join_requests r using public.trip_members m where r.trip_id=m.trip_id and r.requester_id=m.user_id and r.status='pending';
delete from public.trip_invitations i using public.trip_members m where i.trip_id=m.trip_id and i.invitee_id=m.user_id and i.status='pending';

-- Don't permit new invites for current members or private trips, including
-- direct Data API calls that bypass the UI.
drop policy invitations_create on public.trip_invitations;
create policy invitations_create on public.trip_invitations for insert to authenticated
with check (
  gachi_private.owns_trip(trip_id) and status='pending' and gachi_private.is_friend(invitee_id)
  and exists (select 1 from public.trips t where t.id=trip_id and t.visibility<>'private')
  and not exists (select 1 from public.trip_members m where m.trip_id=trip_invitations.trip_id and m.user_id=invitee_id)
);

create function gachi_private.cancel_private_invites() returns trigger
language plpgsql security definer set search_path=''
as $$
begin
  if new.visibility='private' and old.visibility is distinct from new.visibility then
    delete from public.trip_invitations where trip_id=new.id and status='pending';
  end if;
  return new;
end;
$$;
revoke execute on function gachi_private.cancel_private_invites() from public,anon,authenticated;
create trigger cancel_private_invites after update of visibility on public.trips
for each row execute function gachi_private.cancel_private_invites();
delete from public.trip_invitations i using public.trips t where t.id=i.trip_id and t.visibility='private' and i.status='pending';

create or replace function gachi_private.can_view_trip(target uuid) returns boolean
language sql stable security definer set search_path=''
as $$
  select gachi_private.member_of(target) or exists (
    select 1 from public.trips t where t.id=target and (
      (t.visibility='friends' and gachi_private.is_friend(t.owner_id))
      or (t.visibility<>'private' and exists (
        select 1 from public.trip_invitations i where i.trip_id=target and i.invitee_id=auth.uid() and i.status='pending'
      ))
    )
  );
$$;

create or replace function public.respond_to_trip_invitation(invitation_id uuid, accept boolean) returns void
language plpgsql security definer set search_path=''
as $$
declare inv public.trip_invitations%rowtype;
begin
  select * into inv from public.trip_invitations where id=invitation_id for update;
  if not found or auth.uid() is null or inv.invitee_id<>auth.uid() or inv.status<>'pending' or accept is null
    or not exists (select 1 from public.trips t where t.id=inv.trip_id and t.visibility<>'private') then
    raise exception 'Unauthorized or invalid invitation';
  end if;
  update public.trip_invitations set status=case when accept then 'accepted' else 'declined' end where id=invitation_id;
  if accept then
    insert into public.trip_members(trip_id,user_id) values(inv.trip_id,inv.invitee_id) on conflict do nothing;
  end if;
end;
$$;
commit;
