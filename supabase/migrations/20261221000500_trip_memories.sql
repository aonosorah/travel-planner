begin;

-- Private storage, JPEG/PNG/WebP only, maximum 3 MiB per object.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('gachi-trip-memories','gachi-trip-memories',false,3145728,array['image/jpeg','image/png','image/webp']);

-- Paths are trip UUID / uploader UUID / generated filename.
create function gachi_private.memory_trip(path text) returns uuid
language sql immutable set search_path = ''
as $$
  select case when path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-z-]+\.(jpg|png|webp)$'
    then split_part(path,'/',1)::uuid else null end
$$;
revoke execute on function gachi_private.memory_trip(text) from public,anon;
grant execute on function gachi_private.memory_trip(text) to authenticated;

grant insert,delete on public.trip_memories to authenticated;
grant update(caption) on public.trip_memories to authenticated;
create policy memories_add on public.trip_memories for insert to authenticated
with check (author_id=auth.uid() and gachi_private.member_of(trip_id)
  and gachi_private.memory_trip(object_path)=trip_id
  and split_part(object_path,'/',2)=auth.uid()::text);
create policy memories_edit on public.trip_memories for update to authenticated
using (gachi_private.member_of(trip_id) and (author_id=auth.uid() or gachi_private.owns_trip(trip_id)))
with check (gachi_private.member_of(trip_id) and (author_id=auth.uid() or gachi_private.owns_trip(trip_id)));
create policy memories_remove on public.trip_memories for delete to authenticated
using (gachi_private.member_of(trip_id) and (author_id=auth.uid() or gachi_private.owns_trip(trip_id)));

create policy gachi_memory_objects_read on storage.objects for select to authenticated
using (bucket_id='gachi-trip-memories' and gachi_private.member_of(gachi_private.memory_trip(name)));
create policy gachi_memory_objects_add on storage.objects for insert to authenticated
with check (bucket_id='gachi-trip-memories' and gachi_private.member_of(gachi_private.memory_trip(name))
  and split_part(name,'/',2)=auth.uid()::text);
create policy gachi_memory_objects_remove on storage.objects for delete to authenticated
using (bucket_id='gachi-trip-memories' and gachi_private.member_of(gachi_private.memory_trip(name))
  and (split_part(name,'/',2)=auth.uid()::text or gachi_private.owns_trip(gachi_private.memory_trip(name))));

commit;
