-- Project stages for builders and contractors: each site (a customer) has stages such as
-- Foundation, Structure and Plastering, with planned start and end dates, a status (not started,
-- running, done) and the amount the client pays at that stage. Stage names match BOQ sections, so
-- a stage can be billed from the quotation's section. Owners only. Safe to run again.

create table if not exists public.project_stages (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id text not null,
  name text not null check (length(trim(name)) between 1 and 80),
  starts_on date,
  ends_on date,
  status text not null default 'Not started' check (status in ('Not started', 'Running', 'Done')),
  done_on date,
  -- What the client pays at this stage (0 when not agreed per stage).
  amount numeric(12,2) not null default 0 check (amount >= 0),
  sort_order integer not null default 0,
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade,
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index if not exists project_stages_customer_idx on public.project_stages (organization_id, customer_id, sort_order);

grant select, insert, update, delete on public.project_stages to authenticated;

alter table public.project_stages enable row level security;
drop policy if exists "Owners manage project_stages" on public.project_stages;
create policy "Owners manage project_stages" on public.project_stages for all to authenticated
  using (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner')
  with check (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner');
drop trigger if exists require_active_plan on public.project_stages;
create trigger require_active_plan before insert or update on public.project_stages for each row execute function public.require_active_plan();
drop trigger if exists audit_project_stages on public.project_stages;
create trigger audit_project_stages after insert or update or delete on public.project_stages for each row execute function public.record_audit_event();
