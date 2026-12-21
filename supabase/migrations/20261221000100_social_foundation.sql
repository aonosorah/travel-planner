begin;

-- No public user emails or private auth metadata are copied into profiles.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) <= 80),
  bio text check (char_length(bio) <= 300),
  created_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme text not null default 'soft' check (theme in ('editorial','soft','night'))
);

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  check (requester_id <> recipient_id)
);
create unique index friendships_unique_pair on public.friendships
  (least(requester_id, recipient_id), greatest(requester_id, recipient_id));
create index friendships_recipient on public.friendships(recipient_id);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  destination text not null check (char_length(trim(destination)) between 1 and 100),
  travel_window text check (char_length(travel_window) <= 60),
  starts_on date,
  ends_on date,
  visibility text not null default 'private' check (visibility in ('private','friends','invite_only')),
  open_to_friends boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index trips_owner on public.trips(owner_id);

create table public.trip_members (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index trip_members_user on public.trip_members(user_id);

create table public.trip_join_requests (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz default now() not null,
  unique(trip_id, requester_id)
);
create index trip_requests_user on public.trip_join_requests(requester_id);

create table public.trip_invitations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  invitee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  unique(trip_id, invitee_id)
);
create index trip_invitations_invitee on public.trip_invitations(invitee_id);

-- Metadata only. Private object storage and upload UI are a later migration.
create table public.trip_memories (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  object_path text not null check (char_length(object_path) between 1 and 500),
  caption text check (char_length(caption) <= 500),
  created_at timestamptz not null default now(),
  unique(trip_id, object_path)
);

create schema if not exists gachi_private;
revoke all on schema gachi_private from public;
grant usage on schema gachi_private to authenticated;

-- These small helpers bypass recursive RLS checks, but only use the caller identity.
-- Keep this schema out of the exposed Data API schemas.
create function gachi_private.is_friend(other_user uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$
    select exists (
      select 1 from public.friendships f
      where f.status = 'accepted' and (
        (f.requester_id = auth.uid() and f.recipient_id = other_user) or
        (f.recipient_id = auth.uid() and f.requester_id = other_user)
      )
    );
  $$;
create function gachi_private.owns_trip(target uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists(select 1 from public.trips t where t.id = target and t.owner_id = auth.uid()); $$;
create function gachi_private.member_of(target uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$
    select gachi_private.owns_trip(target) or exists (
      select 1 from public.trip_members m where m.trip_id = target and m.user_id = auth.uid()
    );
  $$;
create function gachi_private.can_view_trip(target uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$
    select gachi_private.member_of(target) or exists (
      select 1 from public.trips t where t.id = target and (
        (t.visibility = 'friends' and gachi_private.is_friend(t.owner_id)) or
        exists (select 1 from public.trip_invitations i
              where i.trip_id = target and i.invitee_id = auth.uid() and i.status = 'pending')
      )
    );
  $$;
create function gachi_private.can_request(target uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$
    select not gachi_private.member_of(target) and exists (
      select 1 from public.trips t where t.id = target and t.open_to_friends
        and t.visibility = 'friends' and gachi_private.is_friend(t.owner_id)
    );
  $$;
revoke execute on all functions in schema gachi_private from public, anon;
grant execute on all functions in schema gachi_private to authenticated;

create function gachi_private.create_profile() returns trigger
  language plpgsql security definer set search_path = ''
  as $$ begin
    insert into public.profiles(id) values (new.id) on conflict (id) do nothing;
    insert into public.user_preferences(user_id) values (new.id) on conflict (user_id) do nothing;
    return new;
  end; $$;
revoke execute on function gachi_private.create_profile() from public, anon, authenticated;
create trigger gachi_create_profile after insert on auth.users
  for each row execute function gachi_private.create_profile();
insert into public.profiles(id) select id from auth.users on conflict (id) do nothing;
insert into public.user_preferences(user_id) select id from public.profiles on conflict (user_id) do nothing;

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.friendships enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.trip_join_requests enable row level security;
alter table public.trip_invitations enable row level security;
alter table public.trip_memories enable row level security;

-- Explicit grants: never depend on project-wide default grants.
revoke all on public.profiles, public.user_preferences, public.friendships, public.trips,
  public.trip_members, public.trip_join_requests, public.trip_invitations, public.trip_memories
  from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update(username, display_name, bio) on public.profiles to authenticated;
grant select on public.user_preferences to authenticated;
grant update(theme) on public.user_preferences to authenticated;
grant select, insert, delete on public.friendships to authenticated;
grant update(status) on public.friendships to authenticated;
grant select, insert, delete on public.trips to authenticated;
grant update(destination, travel_window, starts_on, ends_on, visibility, open_to_friends) on public.trips to authenticated;
grant select, delete on public.trip_members to authenticated;
grant select, insert, delete on public.trip_join_requests, public.trip_invitations to authenticated;
-- Memories can be read by actual participants only; uploads are disabled until private storage exists.
grant select on public.trip_memories to authenticated;

create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or username is not null);
create policy profiles_edit on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy preferences_read on public.user_preferences for select to authenticated
  using (user_id = auth.uid());
create policy preferences_edit on public.user_preferences for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy friends_read on public.friendships for select to authenticated
  using (auth.uid() in (requester_id, recipient_id));
create policy friends_request on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending' and
    exists (select 1 from public.profiles p where p.id = recipient_id and p.username is not null));
create policy friends_accept on public.friendships for update to authenticated
  using (recipient_id = auth.uid() and status = 'pending')
  with check (recipient_id = auth.uid() and status = 'accepted');
create policy friends_remove on public.friendships for delete to authenticated
  using (auth.uid() in (requester_id, recipient_id));

create policy trips_read on public.trips for select to authenticated
  using (gachi_private.can_view_trip(id));
create policy trips_create on public.trips for insert to authenticated
  with check (owner_id = auth.uid());
create policy trips_edit on public.trips for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy trips_remove on public.trips for delete to authenticated
  using (owner_id = auth.uid());

create policy members_read on public.trip_members for select to authenticated
  using (gachi_private.member_of(trip_id));
create policy members_leave on public.trip_members for delete to authenticated
  using (user_id = auth.uid() or gachi_private.owns_trip(trip_id));

create policy requests_read on public.trip_join_requests for select to authenticated
  using (requester_id = auth.uid() or gachi_private.owns_trip(trip_id));
create policy requests_create on public.trip_join_requests for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending' and gachi_private.can_request(trip_id));
create policy requests_withdraw on public.trip_join_requests for delete to authenticated
  using (requester_id = auth.uid() and status <> 'accepted');

create policy invitations_read on public.trip_invitations for select to authenticated
  using (invitee_id = auth.uid() or gachi_private.owns_trip(trip_id));
create policy invitations_create on public.trip_invitations for insert to authenticated
  with check (gachi_private.owns_trip(trip_id) and status = 'pending' and gachi_private.is_friend(invitee_id));
create policy invitations_cancel on public.trip_invitations for delete to authenticated
  using (gachi_private.owns_trip(trip_id) and status <> 'accepted');

create policy memories_read on public.trip_memories for select to authenticated
  using (gachi_private.member_of(trip_id));

-- Membership can only be granted by authorized responses to a request or an invitation.
-- Updating status and granting membership occur in one transaction.
create function public.respond_to_join_request(request_id uuid, accept boolean) returns void
  language plpgsql security definer set search_path = ''
  as $$
  declare req public.trip_join_requests%rowtype;
  begin
    select * into req from public.trip_join_requests where id = request_id for update;
    if not found or not gachi_private.owns_trip(req.trip_id) or req.status <> 'pending' or accept is null then
      raise exception 'Unauthorized or invalid request';
    end if;
    update public.trip_join_requests set status = case when accept then 'accepted' else 'declined' end where id = request_id;
    if accept then insert into public.trip_members(trip_id,user_id) values(req.trip_id,req.requester_id) on conflict do nothing; end if;
  end; $$;
create function public.respond_to_trip_invitation(invitation_id uuid, accept boolean) returns void
  language plpgsql security definer set search_path = ''
  as $$
  declare inv public.trip_invitations%rowtype;
  begin
    select * into inv from public.trip_invitations where id = invitation_id for update;
    if not found or auth.uid() is null or inv.invitee_id <> auth.uid() or inv.status <> 'pending' or accept is null then
      raise exception 'Unauthorized or invalid invitation';
    end if;
    update public.trip_invitations set status = case when accept then 'accepted' else 'declined' end where id = invitation_id;
    if accept then insert into public.trip_members(trip_id,user_id) values(inv.trip_id,inv.invitee_id) on conflict do nothing; end if;
  end; $$;
revoke execute on function public.respond_to_join_request(uuid,boolean), public.respond_to_trip_invitation(uuid,boolean) from public, anon;
grant execute on function public.respond_to_join_request(uuid,boolean), public.respond_to_trip_invitation(uuid,boolean) to authenticated;

commit;
