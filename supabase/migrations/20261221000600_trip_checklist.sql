begin;

create table public.trip_checklist_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  scope text not null check (scope in ('personal','shared')),
  title text not null check (char_length(trim(title)) between 1 and 150),
  category text not null check (category in ('documents','packing','transport','accommodation','essentials','other')),
  assigned_to uuid references public.profiles(id) on delete set null,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  check (scope='shared' or assigned_to is null)
);
create index checklist_trip_scope on public.trip_checklist_items(trip_id,scope);
alter table public.trip_checklist_items enable row level security;
revoke all on public.trip_checklist_items from public,anon,authenticated;
grant select,delete on public.trip_checklist_items to authenticated;
grant insert(trip_id,author_id,scope,title,category,assigned_to) on public.trip_checklist_items to authenticated;
grant update(title,category,assigned_to) on public.trip_checklist_items to authenticated;

create policy checklist_read on public.trip_checklist_items for select to authenticated
using (gachi_private.member_of(trip_id) and (scope='shared' or author_id=auth.uid()));
create policy checklist_add on public.trip_checklist_items for insert to authenticated
with check (gachi_private.member_of(trip_id) and author_id=auth.uid());
create policy checklist_edit on public.trip_checklist_items for update to authenticated
using (gachi_private.member_of(trip_id) and (author_id=auth.uid() or (scope='shared' and gachi_private.owns_trip(trip_id))))
with check (gachi_private.member_of(trip_id) and (author_id=auth.uid() or (scope='shared' and gachi_private.owns_trip(trip_id))));
create policy checklist_remove on public.trip_checklist_items for delete to authenticated
using (gachi_private.member_of(trip_id) and (author_id=auth.uid() or (scope='shared' and gachi_private.owns_trip(trip_id))));

-- Assigned users must be actual participants, not simply friends or invitees.
create function gachi_private.validate_checklist_assignee() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.assigned_to is not null and not exists (
    select 1 from public.trips t where t.id=new.trip_id and
      (t.owner_id=new.assigned_to or exists (
        select 1 from public.trip_members m where m.trip_id=t.id and m.user_id=new.assigned_to
      ))
  ) then raise exception 'Assignee must be an accepted trip participant'; end if;
  return new;
end;
$$;
revoke execute on function gachi_private.validate_checklist_assignee() from public,anon,authenticated;
create trigger validate_checklist_assignee before insert or update of assigned_to on public.trip_checklist_items
for each row execute function gachi_private.validate_checklist_assignee();

-- Completion is independent of editing task details. Personal tasks remain
-- private; shared unassigned tasks can be checked by any accepted member.
create function public.set_checklist_completed(p_id uuid,p_completed boolean)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare item public.trip_checklist_items%rowtype;
begin
  select * into item from public.trip_checklist_items where id=p_id for update;
  if not found or auth.uid() is null or p_completed is null or not gachi_private.member_of(item.trip_id) or not (
    item.author_id=auth.uid() or (item.scope='shared' and
      (item.assigned_to is null or item.assigned_to=auth.uid() or gachi_private.owns_trip(item.trip_id)))
  ) then raise exception 'Task unavailable or permission denied'; end if;
  update public.trip_checklist_items set completed=p_completed where id=p_id;
  return p_id;
end;
$$;
revoke execute on function public.set_checklist_completed(uuid,boolean) from public,anon;
grant execute on function public.set_checklist_completed(uuid,boolean) to authenticated;

commit;
