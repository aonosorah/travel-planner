begin;

create table public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  activity_date date,
  activity_time time,
  place text check (char_length(place) <= 180),
  notes text check (char_length(notes) <= 1000),
  status text not null default 'proposed' check (status in ('proposed','confirmed')),
  created_at timestamptz not null default now()
);
create index itinerary_trip_order on public.itinerary_items(trip_id, activity_date, activity_time, created_at);
create index itinerary_author on public.itinerary_items(author_id);

alter table public.itinerary_items enable row level security;
revoke all on public.itinerary_items from public, anon, authenticated;
grant select, insert, delete on public.itinerary_items to authenticated;
grant update(title, activity_date, activity_time, place, notes, status) on public.itinerary_items to authenticated;

-- Joining the trip must be accepted first. Neither friends who can see the
-- trip nor pending join requests / invitations grant access to its itinerary.
create policy itinerary_read on public.itinerary_items for select to authenticated
  using (gachi_private.member_of(trip_id));
create policy itinerary_create on public.itinerary_items for insert to authenticated
  with check (
    author_id = auth.uid()
    and gachi_private.member_of(trip_id)
    and (status = 'proposed' or gachi_private.owns_trip(trip_id))
  );
-- Organizers can manage every activity; participants can edit/delete only their
-- own proposals. Only the organizer may confirm activities.
create policy itinerary_edit on public.itinerary_items for update to authenticated
  using (gachi_private.owns_trip(trip_id) or
    (gachi_private.member_of(trip_id) and author_id = auth.uid() and status = 'proposed'))
  with check (gachi_private.owns_trip(trip_id) or
    (gachi_private.member_of(trip_id) and author_id = auth.uid() and status = 'proposed'));
create policy itinerary_remove on public.itinerary_items for delete to authenticated
  using (gachi_private.owns_trip(trip_id) or
    (gachi_private.member_of(trip_id) and author_id = auth.uid() and status = 'proposed'));

commit;
