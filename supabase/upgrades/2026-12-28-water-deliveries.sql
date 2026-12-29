-- Water can deliveries for packaged drinking water businesses: the cans delivered to each customer
-- each day and the empty jars collected back, billed once a month; and refundable jar deposits.
-- A customer holds (cans delivered - empties returned) jars. Owners only. Safe to run again.

create table if not exists public.deliveries (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id text not null,
  product_id text not null,
  delivered_on date not null,
  quantity numeric(10,2) not null default 0 check (quantity >= 0),
  empties_returned integer not null default 0 check (empties_returned >= 0),
  note text not null default '' check (length(note) <= 200),
  -- The monthly invoice this delivery was billed on, once billed.
  document_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id),
  foreign key (organization_id, product_id) references public.products(organization_id, id),
  check (quantity > 0 or empties_returned > 0)
);
create index if not exists deliveries_customer_date_idx on public.deliveries (organization_id, customer_id, delivered_on);

create table if not exists public.jar_deposits (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id text not null,
  paid_on date not null,
  -- Positive when a deposit is taken, negative when it is refunded.
  jars integer not null default 0,
  amount numeric(12,2) not null check (amount <> 0),
  method text not null default 'Cash' check (method in ('Cash', 'UPI', 'Card', 'Bank transfer', 'Cheque', 'Other')),
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id)
);

grant select, insert, update, delete on public.deliveries, public.jar_deposits to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['deliveries', 'jar_deposits']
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
