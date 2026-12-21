begin;

-- Store money in integer minor units: cents for two-decimal currencies,
-- whole won/yen for KRW and JPY. Never sum different currencies.
create table public.trip_personal_expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 100),
  category text not null check (category in ('transport','accommodation','food','activities','shopping','other')),
  currency text not null check (currency in ('BRL','USD','EUR','KRW','JPY','GBP','CAD','AUD','CHF')),
  planned_minor bigint not null default 0 check (planned_minor between 0 and 10000000000),
  actual_minor bigint not null default 0 check (actual_minor between 0 and 10000000000),
  created_at timestamptz not null default now(),
  check (planned_minor > 0 or actual_minor > 0)
);
create index personal_expenses_trip_user on public.trip_personal_expenses(trip_id,user_id);

create table public.trip_shared_expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  paid_by uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 100),
  category text not null check (category in ('transport','accommodation','food','activities','shopping','other')),
  currency text not null check (currency in ('BRL','USD','EUR','KRW','JPY','GBP','CAD','AUD','CHF')),
  planned_minor bigint not null default 0 check (planned_minor between 0 and 10000000000),
  actual_minor bigint not null default 0 check (actual_minor between 0 and 10000000000),
  created_at timestamptz not null default now(),
  unique (id, trip_id),
  check (planned_minor > 0 or actual_minor > 0)
);
create index shared_expenses_trip on public.trip_shared_expenses(trip_id);

-- Snapshot each chosen participant and their exact allocated amount.
create table public.trip_expense_shares (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null,
  trip_id uuid not null,
  user_id uuid references public.profiles(id) on delete set null,
  planned_minor bigint not null check (planned_minor >= 0),
  actual_minor bigint not null check (actual_minor >= 0),
  unique (expense_id,user_id),
  foreign key (expense_id,trip_id) references public.trip_shared_expenses(id,trip_id) on delete cascade
);
create index expense_shares_trip on public.trip_expense_shares(trip_id);

alter table public.trip_personal_expenses enable row level security;
alter table public.trip_shared_expenses enable row level security;
alter table public.trip_expense_shares enable row level security;
revoke all on public.trip_personal_expenses, public.trip_shared_expenses, public.trip_expense_shares from public, anon, authenticated;
grant select, insert, delete on public.trip_personal_expenses to authenticated;
grant update(title,category,currency,planned_minor,actual_minor) on public.trip_personal_expenses to authenticated;
grant select, delete on public.trip_shared_expenses to authenticated;
grant select on public.trip_expense_shares to authenticated;

-- Even the trip organizer cannot see another participant's personal budget.
create policy personal_expenses_read on public.trip_personal_expenses for select to authenticated
  using (user_id = auth.uid() and gachi_private.member_of(trip_id));
create policy personal_expenses_add on public.trip_personal_expenses for insert to authenticated
  with check (user_id = auth.uid() and gachi_private.member_of(trip_id));
create policy personal_expenses_edit on public.trip_personal_expenses for update to authenticated
  using (user_id = auth.uid() and gachi_private.member_of(trip_id))
  with check (user_id = auth.uid() and gachi_private.member_of(trip_id));
create policy personal_expenses_remove on public.trip_personal_expenses for delete to authenticated
  using (user_id = auth.uid() and gachi_private.member_of(trip_id));

create policy shared_expenses_read on public.trip_shared_expenses for select to authenticated
  using (gachi_private.member_of(trip_id));
create policy shared_expenses_remove on public.trip_shared_expenses for delete to authenticated
  using (gachi_private.member_of(trip_id) and (created_by = auth.uid() or gachi_private.owns_trip(trip_id)));
create policy shares_read on public.trip_expense_shares for select to authenticated
  using (gachi_private.member_of(trip_id));

-- Shared records and their shares are created/edited atomically. The client
-- cannot directly forge a share or introduce an unrelated account.
create function public.save_shared_expense(
  p_trip_id uuid, p_title text, p_category text, p_currency text,
  p_planned_minor bigint, p_actual_minor bigint, p_paid_by uuid,
  p_participant_ids uuid[], p_expense_id uuid default null
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  result_id uuid;
  previous public.trip_shared_expenses%rowtype;
  participant_count integer;
  distinct_count integer;
  trip_owner uuid;
begin
  if auth.uid() is null or not gachi_private.member_of(p_trip_id) then
    raise exception 'You must be an accepted participant';
  end if;
  select owner_id into trip_owner from public.trips where id = p_trip_id;
  participant_count := coalesce(cardinality(p_participant_ids), 0);
  select count(distinct x) into distinct_count from unnest(p_participant_ids) as u(x);
  if participant_count < 1 or participant_count > 100 or distinct_count <> participant_count then
    raise exception 'Select 1–100 distinct participants';
  end if;
  if exists (
    select 1 from unnest(p_participant_ids) as u(x)
    where x <> trip_owner and not exists (select 1 from public.trip_members m where m.trip_id = p_trip_id and m.user_id = x)
  ) then raise exception 'All selected participants must belong to this trip'; end if;
  if p_paid_by is not null and p_paid_by <> trip_owner and not exists (
    select 1 from public.trip_members m where m.trip_id = p_trip_id and m.user_id = p_paid_by
  ) then raise exception 'Payer must belong to this trip'; end if;
  if p_planned_minor is null or p_actual_minor is null or
     p_planned_minor < 0 or p_actual_minor < 0 or
     p_planned_minor > 10000000000 or p_actual_minor > 10000000000 or
     (p_planned_minor = 0 and p_actual_minor = 0) then
    raise exception 'Enter a valid planned or actual amount';
  end if;
  if p_actual_minor > 0 and p_paid_by is null then raise exception 'Select who paid the actual expense'; end if;
  if p_expense_id is null then
    insert into public.trip_shared_expenses(trip_id,created_by,paid_by,title,category,currency,planned_minor,actual_minor)
    values(p_trip_id,auth.uid(),p_paid_by,trim(p_title),p_category,p_currency,p_planned_minor,p_actual_minor)
    returning id into result_id;
  else
    select * into previous from public.trip_shared_expenses where id = p_expense_id and trip_id = p_trip_id for update;
    if not found or (previous.created_by is distinct from auth.uid() and trip_owner <> auth.uid()) then
      raise exception 'Only the organizer or creator may edit this expense';
    end if;
    update public.trip_shared_expenses set
      paid_by = p_paid_by, title = trim(p_title), category = p_category, currency = p_currency,
      planned_minor = p_planned_minor, actual_minor = p_actual_minor where id = p_expense_id;
    result_id := p_expense_id;
    delete from public.trip_expense_shares where expense_id = result_id;
  end if;
  -- Divide equally in integer units, giving one extra unit to the first
  -- participants in UUID order. Sum of the shares always equals the exact total.
  insert into public.trip_expense_shares(expense_id,trip_id,user_id,planned_minor,actual_minor)
  select result_id,p_trip_id,x,
    p_planned_minor / participant_count + case when row_number() over(order by x) <= p_planned_minor % participant_count then 1 else 0 end,
    p_actual_minor / participant_count + case when row_number() over(order by x) <= p_actual_minor % participant_count then 1 else 0 end
    from unnest(p_participant_ids) as u(x);
  return result_id;
end;
$$;
revoke execute on function public.save_shared_expense(uuid,text,text,text,bigint,bigint,uuid,uuid[],uuid) from public, anon;
grant execute on function public.save_shared_expense(uuid,text,text,text,bigint,bigint,uuid,uuid[],uuid) to authenticated;

commit;
