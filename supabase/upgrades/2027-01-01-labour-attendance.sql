-- Labour attendance for builders, interior, exterior and painting contractors: the workers (mason,
-- helper, carpenter…) with their daily wage, who worked each day and at which site (a customer),
-- and the advances and wages paid to them. A worker is owed (days worked x the day's wage) minus
-- what has been paid. Owners only. Safe to run again.

create table if not exists public.workers (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  phone text not null default '',
  skill text not null default '' check (length(skill) <= 60),
  daily_wage numeric(10,2) not null default 0 check (daily_wage >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id)
);

create table if not exists public.attendance (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  worker_id text not null,
  worked_on date not null,
  status text not null check (status in ('Present', 'Half day', 'Absent')),
  -- The day's wage, kept so a later change of wage does not change what was earned.
  wage numeric(10,2) not null default 0 check (wage >= 0),
  -- The site (a customer) the worker was at, if any.
  customer_id text,
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id),
  unique (organization_id, worker_id, worked_on),
  foreign key (organization_id, worker_id) references public.workers(organization_id, id) on delete cascade,
  foreign key (organization_id, customer_id) references public.customers(organization_id, id)
);
create index if not exists attendance_date_idx on public.attendance (organization_id, worked_on);

create table if not exists public.worker_payments (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  worker_id text not null,
  paid_on date not null,
  amount numeric(12,2) not null check (amount > 0),
  kind text not null default 'Wages' check (kind in ('Wages', 'Advance')),
  method text not null default 'Cash' check (method in ('Cash', 'UPI', 'Card', 'Bank transfer', 'Cheque', 'Other')),
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, worker_id) references public.workers(organization_id, id) on delete cascade
);

grant select, insert, update, delete on public.workers, public.attendance, public.worker_payments to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['workers', 'attendance', 'worker_payments']
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists "Owners manage %s" on public.%I', table_name, table_name);
    execute format('create policy "Owners manage %s" on public.%I for all to authenticated using (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = ''owner'') with check (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = ''owner'')', table_name, table_name);
    execute format('drop trigger if exists require_active_plan on public.%I', table_name);
    execute format('create trigger require_active_plan before insert or update on public.%I for each row execute function public.require_active_plan()', table_name);
    execute format('drop trigger if exists audit_%s on public.%I', table_name, table_name);
    execute format('create trigger audit_%s after insert or update or delete on public.%I for each row execute function public.record_audit_event()', table_name, table_name);
  end loop;
end;
$$;
