begin;

create table public.trip_stays (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 120),
  booking_url text not null check (char_length(booking_url) <= 2048 and booking_url ~ '^https://[A-Za-z0-9.-]+([/:?]|$)'),
  area text not null default '' check (char_length(area)<=120),
  notes text not null default '' check (char_length(notes)<=1000),
  currency text not null check (currency in ('BRL','USD','EUR','KRW','JPY','GBP','CAD','AUD','CHF')),
  total_minor bigint check (total_minor between 1 and 10000000000),
  guests integer not null check (guests between 1 and 100),
  created_at timestamptz not null default now(),
  unique (id,trip_id)
);
create index trip_stays_trip on public.trip_stays(trip_id);

create table public.trip_stay_votes (
  stay_id uuid not null,
  trip_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (stay_id,user_id),
  foreign key (stay_id,trip_id) references public.trip_stays(id,trip_id) on delete cascade
);
create index trip_stay_votes_trip on public.trip_stay_votes(trip_id);

alter table public.trip_stays enable row level security;
alter table public.trip_stay_votes enable row level security;
revoke all on public.trip_stays,public.trip_stay_votes from public,anon,authenticated;
grant select,insert,delete on public.trip_stays to authenticated;
grant update(name,booking_url,area,notes,currency,total_minor,guests) on public.trip_stays to authenticated;
grant select,insert,delete on public.trip_stay_votes to authenticated;

create policy stays_read on public.trip_stays for select to authenticated using (gachi_private.member_of(trip_id));
create policy stays_add on public.trip_stays for insert to authenticated with check (author_id=auth.uid() and gachi_private.member_of(trip_id));
create policy stays_edit on public.trip_stays for update to authenticated
  using (gachi_private.member_of(trip_id) and (author_id=auth.uid() or gachi_private.owns_trip(trip_id)))
  with check (gachi_private.member_of(trip_id) and (author_id=auth.uid() or gachi_private.owns_trip(trip_id)));
create policy stays_delete on public.trip_stays for delete to authenticated using (gachi_private.member_of(trip_id) and (author_id=auth.uid() or gachi_private.owns_trip(trip_id)));
create policy votes_read on public.trip_stay_votes for select to authenticated using (gachi_private.member_of(trip_id));
create policy votes_add on public.trip_stay_votes for insert to authenticated with check (user_id=auth.uid() and gachi_private.member_of(trip_id));
create policy votes_remove on public.trip_stay_votes for delete to authenticated using (user_id=auth.uid() and gachi_private.member_of(trip_id));

commit;
