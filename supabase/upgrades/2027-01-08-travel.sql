-- Travels, tours and cabs: vehicles (with the dates their insurance, permit, fitness and pollution
-- papers run out), drivers (licence and daily bata), tour packages and trips. A trip holds a
-- vehicle and driver from its start day to its end day, and is billed per km (with a minimum km a
-- day), per day, as a fixed fare or per person for a tour package. Owners only. Safe to run again.

create table if not exists public.vehicles (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  reg_number text not null default '' check (length(reg_number) <= 20),
  kind text not null default 'Sedan' check (length(kind) <= 30),
  seats smallint not null default 4 check (seats between 1 and 80),
  product_id text not null,
  rate numeric(12,2) not null default 0 check (rate >= 0),
  status text not null default 'Available' check (status in ('Available', 'Maintenance')),
  insurance_until date,
  permit_until date,
  fitness_until date,
  pollution_until date,
  note text not null default '' check (length(note) <= 200),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, product_id) references public.products(organization_id, id)
);

create table if not exists public.drivers (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  phone text not null default '' check (length(phone) <= 20),
  licence_number text not null default '' check (length(licence_number) <= 30),
  licence_until date,
  bata numeric(12,2) not null default 0 check (bata >= 0),
  active boolean not null default true,
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id)
);

create table if not exists public.tour_packages (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  product_id text not null,
  price numeric(12,2) not null default 0 check (price >= 0),
  days smallint not null default 1 check (days between 1 and 60),
  places text not null default '' check (length(places) <= 500),
  includes text not null default '' check (length(includes) <= 500),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, product_id) references public.products(organization_id, id)
);

create table if not exists public.trips (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id text not null,
  billing text not null default 'Per km' check (billing in ('Per km', 'Per day', 'Fixed fare', 'Per person')),
  product_id text not null,
  vehicle_id text,
  driver_id text,
  package_id text,
  starts_on date not null,
  ends_on date not null,
  pickup text not null default '' check (length(pickup) <= 200),
  destination text not null default '' check (length(destination) <= 200),
  passengers smallint not null default 1 check (passengers between 1 and 500),
  status text not null default 'Booked' check (status in ('Booked', 'On trip', 'Completed', 'Cancelled')),
  rate numeric(12,2) not null default 0 check (rate >= 0),
  min_km integer not null default 0 check (min_km between 0 and 2000),
  start_km integer check (start_km >= 0),
  end_km integer check (end_km >= 0),
  tolls numeric(12,2) not null default 0 check (tolls >= 0),
  advance numeric(12,2) not null default 0 check (advance >= 0),
  started_at timestamptz,
  ended_at timestamptz,
  invoice_id text,
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade,
  foreign key (organization_id, product_id) references public.products(organization_id, id),
  foreign key (organization_id, vehicle_id) references public.vehicles(organization_id, id),
  foreign key (organization_id, driver_id) references public.drivers(organization_id, id),
  foreign key (organization_id, package_id) references public.tour_packages(organization_id, id),
  check (ends_on >= starts_on),
  check (end_km is null or start_km is null or end_km >= start_km)
);
create index if not exists trips_dates_idx on public.trips (organization_id, starts_on, ends_on);

grant select, insert, update, delete on public.vehicles, public.drivers, public.tour_packages, public.trips to authenticated;

do $$
declare
  name text;
begin
  foreach name in array array['vehicles', 'drivers', 'tour_packages', 'trips'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('drop policy if exists "Owners manage %s" on public.%I', name, name);
    execute format('create policy "Owners manage %s" on public.%I for all to authenticated
      using (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = ''owner'')
      with check (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = ''owner'')', name, name);
    execute format('drop trigger if exists require_active_plan on public.%I', name);
    execute format('create trigger require_active_plan before insert or update on public.%I for each row execute function public.require_active_plan()', name);
    execute format('drop trigger if exists audit_%s on public.%I', name, name);
    execute format('create trigger audit_%s after insert or update or delete on public.%I for each row execute function public.record_audit_event()', name, name);
  end loop;
end;
$$;
