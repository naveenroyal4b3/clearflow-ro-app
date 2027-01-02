-- Homestays, hotels and lodges: rooms and room bookings (stays), with the guest register details
-- the police ask lodges to keep (ID proof, nationality, where from and going to, purpose). A room
-- bills its nights with one of the business's products (its room tariff) at the room's rate, and
-- has a housekeeping status. Owners only: ID numbers are private. Safe to run again.

create table if not exists public.rooms (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  product_id text not null,
  rate numeric(12,2) not null default 0 check (rate >= 0),
  beds smallint not null default 2 check (beds between 1 and 50),
  status text not null default 'Clean' check (status in ('Clean', 'Dirty', 'Maintenance')),
  note text not null default '' check (length(note) <= 200),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, product_id) references public.products(organization_id, id)
);

create table if not exists public.room_bookings (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  room_id text not null,
  customer_id text not null,
  check_in date not null,
  check_out date not null,
  adults smallint not null default 1 check (adults between 1 and 50),
  children smallint not null default 0 check (children between 0 and 50),
  status text not null default 'Booked' check (status in ('Booked', 'Checked in', 'Checked out', 'Cancelled')),
  advance numeric(12,2) not null default 0 check (advance >= 0),
  id_type text not null default '' check (length(id_type) <= 30),
  id_number text not null default '' check (length(id_number) <= 40),
  nationality text not null default 'Indian' check (nationality in ('Indian', 'Foreign')),
  coming_from text not null default '' check (length(coming_from) <= 80),
  going_to text not null default '' check (length(going_to) <= 80),
  purpose text not null default '' check (length(purpose) <= 80),
  note text not null default '' check (length(note) <= 200),
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  invoice_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, room_id) references public.rooms(organization_id, id) on delete cascade,
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade,
  check (check_out > check_in)
);
create index if not exists room_bookings_dates_idx on public.room_bookings (organization_id, check_in, check_out);

grant select, insert, update, delete on public.rooms, public.room_bookings to authenticated;

do $$
declare
  name text;
begin
  foreach name in array array['rooms', 'room_bookings'] loop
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
