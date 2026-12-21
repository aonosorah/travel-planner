begin;

create table public.trip_reservations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  scope text not null default 'personal' check (scope in ('personal','shared')),
  kind text not null check (kind in ('flight','train','bus','stay','car','activity','other')),
  title text not null check (char_length(trim(title)) between 1 and 150),
  provider text check (char_length(provider)<=120),
  origin text check (char_length(origin)<=180),
  destination text check (char_length(destination)<=180),
  starts_on date,
  starts_at time without time zone,
  ends_on date,
  ends_at time without time zone,
  status text not null default 'planned' check (status in ('planned','confirmed','cancelled')),
  confirmation_code text check (char_length(confirmation_code)<=100),
  notes text check (char_length(notes)<=1000),
  created_at timestamptz not null default now(),
  check (starts_at is null or starts_on is not null),
  check (ends_at is null or ends_on is not null),
  -- Booking references can expose travel records; never put them in shared rows.
  check (scope='personal' or confirmation_code is null)
);
create index trip_reservations_trip_scope_dates on public.trip_reservations(trip_id,scope,starts_on);
alter table public.trip_reservations enable row level security;
revoke all on public.trip_reservations from public,anon,authenticated;
grant select,delete on public.trip_reservations to authenticated;
grant insert(trip_id,author_id,scope,kind,title,provider,origin,destination,starts_on,starts_at,ends_on,ends_at,status,confirmation_code,notes) on public.trip_reservations to authenticated;
grant update(kind,title,provider,origin,destination,starts_on,starts_at,ends_on,ends_at,status,confirmation_code,notes) on public.trip_reservations to authenticated;

create policy reservations_read on public.trip_reservations for select to authenticated
using (gachi_private.member_of(trip_id) and (scope='shared' or author_id=auth.uid()));
create policy reservations_add on public.trip_reservations for insert to authenticated
with check (gachi_private.member_of(trip_id) and author_id=auth.uid());
create policy reservations_edit on public.trip_reservations for update to authenticated
using (gachi_private.member_of(trip_id) and (author_id=auth.uid() or (scope='shared' and gachi_private.owns_trip(trip_id))))
with check (gachi_private.member_of(trip_id) and (author_id=auth.uid() or (scope='shared' and gachi_private.owns_trip(trip_id))));
create policy reservations_remove on public.trip_reservations for delete to authenticated
using (gachi_private.member_of(trip_id) and (author_id=auth.uid() or (scope='shared' and gachi_private.owns_trip(trip_id))));

commit;
