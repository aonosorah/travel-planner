begin;
alter table public.itinerary_items
  add column latitude double precision,
  add column longitude double precision,
  add constraint itinerary_coordinate_pair check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null and latitude between -85.05112878 and 85.05112878 and longitude between -180 and 180)
  );
grant update(latitude,longitude) on public.itinerary_items to authenticated;
-- Existing itinerary RLS controls pin editing: organizer, or author of an
-- unconfirmed proposal. Only accepted trip participants can read the pins.
commit;
