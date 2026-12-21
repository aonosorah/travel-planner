begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('gachi-trip-documents','gachi-trip-documents',false,5242880,array['application/pdf','image/jpeg','image/png']);

-- Path: account UUID / trip UUID / generated filename. No personal names.
create function gachi_private.document_path_valid(path text) returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-z-]+\.(pdf|jpg|png)$',false)
$$;
create function gachi_private.document_trip(path text) returns uuid
language sql immutable set search_path = ''
as $$ select case when gachi_private.document_path_valid(path) then split_part(path,'/',2)::uuid else null end $$;
revoke execute on function gachi_private.document_path_valid(text),gachi_private.document_trip(text) from public,anon;
grant execute on function gachi_private.document_path_valid(text),gachi_private.document_trip(text) to authenticated;

create table public.trip_documents (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check(char_length(trim(title)) between 1 and 150),
  category text not null check(category in ('ticket','voucher','insurance','receipt','other')),
  object_path text not null unique,
  mime_type text not null check(mime_type in ('application/pdf','image/jpeg','image/png')),
  size_bytes integer not null check(size_bytes between 1 and 5242880),
  created_at timestamptz not null default now(),
  check (gachi_private.document_path_valid(object_path) and split_part(object_path,'/',1)=user_id::text and gachi_private.document_trip(object_path)=trip_id),
  check ((mime_type='application/pdf' and object_path like '%.pdf') or (mime_type='image/jpeg' and object_path like '%.jpg') or (mime_type='image/png' and object_path like '%.png'))
);
create index trip_documents_user_trip on public.trip_documents(user_id,trip_id);
alter table public.trip_documents enable row level security;
revoke all on public.trip_documents from public,anon,authenticated;
grant select,delete on public.trip_documents to authenticated;
grant insert(trip_id,user_id,title,category,object_path,mime_type,size_bytes) on public.trip_documents to authenticated;
grant update(title,category) on public.trip_documents to authenticated;

-- Only the uploader can read/edit/delete, not even the trip owner.
create policy private_documents_read on public.trip_documents for select to authenticated using(user_id=auth.uid());
create policy private_documents_add on public.trip_documents for insert to authenticated with check (
  user_id=auth.uid() and gachi_private.member_of(trip_id) and exists (
    select 1 from storage.objects o where o.bucket_id='gachi-trip-documents' and o.name=object_path
  )
);
create policy private_documents_edit on public.trip_documents for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy private_documents_delete on public.trip_documents for delete to authenticated using(user_id=auth.uid());

-- Own files remain removable even after leaving the trip.
create policy gachi_documents_read on storage.objects for select to authenticated
using(bucket_id='gachi-trip-documents' and gachi_private.document_path_valid(name) and split_part(name,'/',1)=auth.uid()::text);
create policy gachi_documents_add on storage.objects for insert to authenticated
with check(bucket_id='gachi-trip-documents' and gachi_private.document_path_valid(name) and split_part(name,'/',1)=auth.uid()::text and gachi_private.member_of(gachi_private.document_trip(name)));
create policy gachi_documents_delete on storage.objects for delete to authenticated
using(bucket_id='gachi-trip-documents' and gachi_private.document_path_valid(name) and split_part(name,'/',1)=auth.uid()::text);

commit;
