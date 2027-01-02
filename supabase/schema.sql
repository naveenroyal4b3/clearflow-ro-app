create extension if not exists pgcrypto;

create type public.app_role as enum ('owner', 'technician', 'shop', 'customer');
create type public.feedback_status as enum ('new', 'in_review', 'in_progress', 'planned', 'resolved', 'closed');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 160),
  gstin text,
  address text not null default '',
  state_code text not null default '' check (state_code ~ '^([0-9]{2})?$'),
  phone text not null default '',
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  role public.app_role not null default 'owner',
  full_name text not null default '',
  login_email text not null default '',
  phone text not null default '',
  business_name text not null default '',
  business_address text not null default '',
  gstin text not null default '',
  customer_id text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id),
  check ((role = 'customer' and customer_id is not null) or role <> 'customer')
);

create table public.customers (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  phone text not null,
  email text,
  address text not null default '',
  customer_type text not null default 'Residential' check (customer_type in ('Residential', 'Commercial', 'Apartment')),
  installed_on date,
  purifier text not null default '',
  notes text not null default '',
  gstin text not null default '',
  state_code text not null default '' check (state_code ~ '^([0-9]{2})?$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id)
);

alter table public.profiles
  add constraint profiles_customer_fk
  foreign key (organization_id, customer_id)
  references public.customers(organization_id, id)
  on delete restrict;

create table public.products (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  category text not null check (category in ('Purifiers', 'Accessories', 'Spare parts')),
  description text not null default '',
  hsn_code text not null default '',
  unit text not null default 'Nos' check (length(unit) between 1 and 10),
  stock integer not null default 0 check (stock >= 0),
  gst_rate numeric(5,2) not null default 18 check (gst_rate between 0 and 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id)
);

create table public.product_prices (
  organization_id uuid not null,
  product_id text not null,
  audience public.app_role not null check (audience in ('customer', 'technician', 'shop')),
  amount numeric(12,2) not null check (amount >= 0),
  updated_at timestamptz not null default now(),
  primary key (organization_id, product_id, audience),
  foreign key (organization_id, product_id)
    references public.products(organization_id, id) on delete cascade
);

create table public.service_jobs (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id text not null,
  job_type text not null,
  scheduled_for date not null,
  technician_id uuid,
  technician_name text not null default '',
  status text not null default 'Scheduled' check (status in ('Scheduled', 'In progress', 'Completed', 'Cancelled')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, customer_id)
    references public.customers(organization_id, id),
  foreign key (organization_id, technician_id)
    references public.profiles(organization_id, user_id) on delete set null (technician_id)
);

create table public.sales_documents (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  document_type text not null check (document_type in ('Quotation', 'Invoice')),
  customer_id text not null,
  document_date date not null,
  due_date date,
  gst_enabled boolean not null default true,
  status text not null default 'Draft' check (status in ('Draft', 'Sent', 'Pending', 'Paid', 'Cancelled')),
  created_by uuid not null default auth.uid() references public.profiles(user_id),
  created_at timestamptz not null default now(),
  -- Seller and buyer details as they were when the document was issued, so later edits to the
  -- business or customer never change an issued GST invoice.
  seller_name text not null default '',
  seller_gstin text not null default '',
  seller_address text not null default '',
  seller_state_code text not null default '',
  seller_phone text not null default '',
  buyer_name text not null default '',
  buyer_gstin text not null default '',
  buyer_address text not null default '',
  buyer_state_code text not null default '',
  primary key (organization_id, id),
  foreign key (organization_id, customer_id)
    references public.customers(organization_id, id)
);

create table public.document_counters (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  financial_year text not null,
  document_type text not null check (document_type in ('Quotation', 'Invoice')),
  last_number bigint not null default 0 check (last_number >= 0),
  primary key (organization_id, financial_year, document_type)
);

create table public.sales_document_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  document_id text not null,
  product_id text not null,
  product_name text not null,
  hsn_code text not null default '',
  unit text not null default 'Nos',
  quantity numeric(10,2) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  -- Rupees taken off this line before tax.
  discount numeric(12,2) not null default 0 check (discount >= 0),
  gst_rate numeric(5,2) not null check (gst_rate between 0 and 100),
  foreign key (organization_id, document_id)
    references public.sales_documents(organization_id, id) on delete cascade,
  foreign key (organization_id, product_id)
    references public.products(organization_id, id)
);

create table public.feedback (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  submitter_user_id uuid not null default auth.uid() references public.profiles(user_id),
  customer_id text,
  submitter_name text not null default '',
  submitter_phone text not null default '',
  submitter_email text not null default '',
  category text not null check (category in ('Customer feedback', 'Issue', 'Bug', 'Feature request')),
  priority text not null default 'Normal' check (priority in ('Normal', 'High', 'Urgent')),
  title text not null check (length(trim(title)) between 1 and 100),
  description text not null check (length(trim(description)) between 1 and 2000),
  reference text not null default '',
  status public.feedback_status not null default 'new',
  created_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, customer_id)
    references public.customers(organization_id, id)
);

create index service_jobs_technician_schedule_idx on public.service_jobs (technician_id, scheduled_for);
create index service_jobs_customer_schedule_idx on public.service_jobs (organization_id, customer_id, scheduled_for desc);
create index sales_documents_customer_date_idx on public.sales_documents (organization_id, customer_id, document_date desc);
create index feedback_submitter_date_idx on public.feedback (submitter_user_id, created_at desc);

create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invited_role public.app_role;
begin
  invited_role := coalesce((new.raw_app_meta_data ->> 'role')::public.app_role, 'owner'::public.app_role);
  insert into public.profiles (user_id, organization_id, role, full_name, login_email, phone, customer_id)
  values (
    new.id,
    nullif(new.raw_app_meta_data ->> 'organization_id', '')::uuid,
    invited_role,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    nullif(new.raw_app_meta_data ->> 'customer_id', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create function public.current_organization_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.organization_id
  from public.profiles p
  where p.user_id = (select auth.uid()) and p.active;
$$;

create function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.user_id = (select auth.uid()) and p.active;
$$;

create function public.current_customer_id()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.customer_id
  from public.profiles p
  where p.user_id = (select auth.uid()) and p.active and p.role = 'customer';
$$;

-- One device per login: true when this account has a session other than the caller's, so the app
-- can refuse a second sign-in until the first device signs out (or the password is reset).
create function public.signed_in_elsewhere()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    where s.user_id = (select auth.uid())
      and s.id is distinct from nullif((select auth.jwt()) ->> 'session_id', '')::uuid
  );
$$;

create function public.create_organization(organization_name text, organization_gstin text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_organization_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in is required';
  end if;

  if exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.organization_id is not null) then
    raise exception 'This account already belongs to an organization';
  end if;

  insert into public.organizations (name, gstin, created_by)
  values (trim(organization_name), nullif(trim(organization_gstin), ''), auth.uid())
  returning id into new_organization_id;

  update public.profiles
  set organization_id = new_organization_id, role = 'owner'
  where user_id = auth.uid();

  return new_organization_id;
end;
$$;

create function public.set_feedback_status(feedback_id text, next_status public.feedback_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.current_app_role() is distinct from 'owner' then
    raise exception 'Only an owner can update feedback status';
  end if;

  update public.feedback
  set status = next_status
  where organization_id = public.current_organization_id() and id = feedback_id;
end;
$$;

create function public.set_service_job_status(job_id text, next_status text, job_notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role public.app_role := public.current_app_role();
begin
  if actor_role is distinct from 'owner' and actor_role is distinct from 'technician' then
    raise exception 'This account cannot update service jobs';
  end if;
  if actor_role = 'technician' and next_status not in ('In progress', 'Completed') then
    raise exception 'Technicians may only start or complete assigned jobs';
  end if;

  update public.service_jobs
  set status = next_status,
      notes = coalesce(job_notes, notes),
      updated_at = now()
  where organization_id = public.current_organization_id()
    and id = job_id
    and (actor_role = 'owner' or technician_id = auth.uid());

  if not found then raise exception 'Service job not found or not assigned to this technician'; end if;
end;
$$;

create function public.create_sales_document(
  p_document_type text,
  p_customer_id text,
  p_document_date date,
  p_due_date date,
  p_gst_enabled boolean,
  p_line_items jsonb
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
  document_year text;
  sequence_number bigint;
  document_id text;
  item jsonb;
  product_row public.products%rowtype;
  item_quantity numeric(10,2);
  item_price numeric(12,2);
  item_discount numeric(12,2);
  gst_invoice boolean := p_document_type = 'Invoice' and coalesce(p_gst_enabled, false);
begin
  if public.current_app_role() is distinct from 'owner' then raise exception 'Only an owner can create sales documents'; end if;
  if p_document_type not in ('Quotation', 'Invoice') then raise exception 'Invalid document type'; end if;
  if jsonb_typeof(p_line_items) <> 'array' or jsonb_array_length(p_line_items) = 0 then raise exception 'At least one line item is required'; end if;
  if not exists (select 1 from public.customers c where c.organization_id = org_id and c.id = p_customer_id) then
    raise exception 'Customer does not belong to this organization';
  end if;
  -- Only a GST-registered business may charge GST, and a tax invoice must show each item's HSN code.
  if gst_invoice and not exists (select 1 from public.organizations o where o.id = org_id and coalesce(trim(o.gstin), '') <> '') then
    raise exception 'Add your GSTIN in Business details before issuing a GST invoice, or issue it without GST';
  end if;

  document_year := case
    when extract(month from p_document_date) >= 4 then
      to_char(p_document_date, 'YY') || '-' || to_char(p_document_date + interval '1 year', 'YY')
    else
      to_char(p_document_date - interval '1 year', 'YY') || '-' || to_char(p_document_date, 'YY')
  end;

  insert into public.document_counters as counter (organization_id, financial_year, document_type, last_number)
  values (org_id, document_year, p_document_type, 1)
  on conflict (organization_id, financial_year, document_type)
  do update set last_number = counter.last_number + 1
  returning last_number into sequence_number;

  document_id := case when p_document_type = 'Invoice' then 'INV-' else 'QT-' end
    || document_year || '-' || lpad(sequence_number::text, 4, '0');

  insert into public.sales_documents (
    id, organization_id, document_type, customer_id, document_date, due_date, gst_enabled, status, created_by,
    seller_name, seller_gstin, seller_address, seller_state_code, seller_phone,
    buyer_name, buyer_gstin, buyer_address, buyer_state_code
  )
  select
    document_id, org_id, p_document_type, p_customer_id, p_document_date, p_due_date, coalesce(p_gst_enabled, false),
    case when p_document_type = 'Invoice' then 'Pending' else 'Draft' end, auth.uid(),
    o.name, coalesce(o.gstin, ''), o.address, o.state_code, o.phone,
    c.name, c.gstin, c.address, c.state_code
  from public.organizations o
  join public.customers c on c.organization_id = o.id and c.id = p_customer_id
  where o.id = org_id;

  for item in select value from jsonb_array_elements(p_line_items)
  loop
    item_quantity := (item ->> 'quantity')::numeric;
    item_price := (item ->> 'unit_price')::numeric;
    if item_quantity is null or item_price is null or item_quantity <= 0 or item_price < 0 then raise exception 'Invalid line item quantity or price'; end if;
    if p_document_type = 'Invoice' and item_quantity <> trunc(item_quantity) then raise exception 'Invoice stock quantities must be whole units'; end if;
    item_discount := coalesce((item ->> 'discount')::numeric, 0);
    if item_discount < 0 or item_discount > item_quantity * item_price then raise exception 'A discount cannot be more than the line amount'; end if;

    select * into product_row
    from public.products p
    where p.organization_id = org_id and p.id = item ->> 'product_id' and p.active;
    if not found then raise exception 'Product does not belong to this organization or is inactive'; end if;
    if gst_invoice and trim(product_row.hsn_code) = '' then
      raise exception 'Add an HSN code to % in the catalogue before issuing a GST invoice', product_row.name;
    end if;

    if p_document_type = 'Invoice' then
      update public.products
      set stock = stock - item_quantity::integer, updated_at = now()
      where organization_id = org_id and id = product_row.id and stock >= item_quantity::integer;
      if not found then raise exception 'Insufficient stock for %', product_row.name; end if;
    end if;

    insert into public.sales_document_items (
      organization_id, document_id, product_id, product_name, hsn_code, unit, quantity, unit_price, discount, gst_rate
    ) values (
      org_id, document_id, product_row.id, product_row.name, product_row.hsn_code, product_row.unit, item_quantity, item_price, item_discount, product_row.gst_rate
    );
  end loop;

  return document_id;
end;
$$;

-- Invoices move between Pending and Paid; quotations between Draft and Sent. Either can be
-- cancelled, which is final and keeps the document number. Cancelling an invoice returns its
-- items to stock.
create function public.set_sales_document_status(p_document_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
  doc public.sales_documents%rowtype;
begin
  if public.current_app_role() is distinct from 'owner' then raise exception 'Only an owner can change a document''s status'; end if;

  select * into doc
  from public.sales_documents d
  where d.organization_id = org_id and d.id = p_document_id
  for update;
  if not found then raise exception 'Document not found'; end if;
  if doc.status = p_status then return; end if;
  if doc.status = 'Cancelled' then raise exception 'A cancelled document cannot be changed'; end if;
  if not (
    doc.document_type = 'Invoice' and p_status in ('Pending', 'Paid', 'Cancelled')
    or doc.document_type = 'Quotation' and p_status in ('Draft', 'Sent', 'Cancelled')
  ) then
    raise exception 'A % cannot be marked %', lower(doc.document_type), p_status;
  end if;

  if doc.document_type = 'Invoice' and p_status = 'Cancelled' then
    update public.products p
    set stock = p.stock + returned.quantity, updated_at = now()
    from (
      select i.product_id, sum(i.quantity)::integer as quantity
      from public.sales_document_items i
      where i.organization_id = org_id and i.document_id = doc.id
      group by i.product_id
    ) returned
    where p.organization_id = org_id and p.id = returned.product_id;
  end if;

  update public.sales_documents
  set status = p_status
  where organization_id = org_id and id = doc.id;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.current_organization_id() from public, anon;
revoke all on function public.current_app_role() from public, anon;
revoke all on function public.current_customer_id() from public, anon;
revoke all on function public.signed_in_elsewhere() from public, anon;
revoke all on function public.create_organization(text, text) from public, anon;
revoke all on function public.set_feedback_status(text, public.feedback_status) from public, anon;
revoke all on function public.set_service_job_status(text, text, text) from public, anon;
revoke all on function public.create_sales_document(text, text, date, date, boolean, jsonb) from public, anon;
revoke all on function public.set_sales_document_status(text, text) from public, anon;
grant execute on function public.current_organization_id() to authenticated;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.current_customer_id() to authenticated;
grant execute on function public.signed_in_elsewhere() to authenticated;
grant execute on function public.create_organization(text, text) to authenticated;
grant execute on function public.set_feedback_status(text, public.feedback_status) to authenticated;
grant execute on function public.set_service_job_status(text, text, text) to authenticated;
grant execute on function public.create_sales_document(text, text, date, date, boolean, jsonb) to authenticated;
grant execute on function public.set_sales_document_status(text, text) to authenticated;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.product_prices enable row level security;
alter table public.service_jobs enable row level security;
alter table public.sales_documents enable row level security;
alter table public.document_counters enable row level security;
alter table public.sales_document_items enable row level security;
alter table public.feedback enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.organizations to authenticated;
revoke insert, update, delete on public.organizations from authenticated;
grant update (name, gstin, address, state_code, phone) on public.organizations to authenticated;
grant select on public.profiles to authenticated;
revoke insert, update, delete on public.profiles from authenticated;
grant update (role, full_name, phone, business_name, business_address, gstin, customer_id, active) on public.profiles to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.product_prices to authenticated;
grant select, insert, update, delete on public.service_jobs to authenticated;
grant select, insert, update, delete on public.sales_documents to authenticated;
grant select, insert, update, delete on public.sales_document_items to authenticated;
grant select, insert, update, delete on public.feedback to authenticated;

create policy "Members can read their organization"
  on public.organizations for select to authenticated
  using (id = (select public.current_organization_id()));

create policy "Owners can update their organization"
  on public.organizations for update to authenticated
  using (id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner')
  with check (id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner');

create policy "Users can read their own profile and owners can read team profiles"
  on public.profiles for select to authenticated
  using (
    user_id = (select auth.uid())
    or (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner')
  );

create policy "Owners can update team profiles"
  on public.profiles for update to authenticated
  using (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner')
  with check (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner');

create policy "Staff and linked customers can read customers"
  on public.customers for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and (
      (select public.current_app_role()) = 'owner'
      or (select public.current_app_role()) = 'technician' and exists (
        select 1 from public.service_jobs job
        where job.organization_id = customers.organization_id
          and job.customer_id = customers.id
          and job.technician_id = (select auth.uid())
      )
      or id = (select public.current_customer_id())
    )
  );

create policy "Owners can manage customers"
  on public.customers for all to authenticated
  using (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner')
  with check (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner');

create policy "Organization members can read products"
  on public.products for select to authenticated
  using (organization_id = (select public.current_organization_id()));

create policy "Owners can manage products"
  on public.products for all to authenticated
  using (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner')
  with check (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner');

create policy "Users can read only their own price tier"
  on public.product_prices for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and ((select public.current_app_role()) = 'owner' or audience = (select public.current_app_role()))
  );

create policy "Owners can manage product prices"
  on public.product_prices for all to authenticated
  using (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner')
  with check (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner');

create policy "Users can read assigned service jobs"
  on public.service_jobs for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and (
      (select public.current_app_role()) = 'owner'
      or (select public.current_app_role()) = 'technician' and technician_id = (select auth.uid())
      or (select public.current_app_role()) = 'customer' and customer_id = (select public.current_customer_id())
    )
  );

create policy "Owners can manage service jobs"
  on public.service_jobs for all to authenticated
  using (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner')
  with check (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner');

create policy "Owners and linked customers can read sales documents"
  on public.sales_documents for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and ((select public.current_app_role()) = 'owner' or customer_id = (select public.current_customer_id()))
  );

create policy "Users can read visible sales document items"
  on public.sales_document_items for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and exists (
      select 1 from public.sales_documents d
      where d.organization_id = sales_document_items.organization_id
        and d.id = sales_document_items.document_id
    )
  );

create policy "Users can read their feedback and staff can triage"
  on public.feedback for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and (
      submitter_user_id = (select auth.uid())
      or (select public.current_app_role()) in ('owner', 'technician')
    )
  );

create policy "Organization members can submit feedback"
  on public.feedback for insert to authenticated
  with check (
    organization_id = (select public.current_organization_id())
    and submitter_user_id = (select auth.uid())
    and ((select public.current_app_role()) <> 'customer' or customer_id = (select public.current_customer_id()))
  );

create policy "Owners can update feedback"
  on public.feedback for update to authenticated
  using (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner')
  with check (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner');

revoke all on public.document_counters from anon, authenticated;
-- Audit trail: who changed which business record, and what it looked like before and after.
create table public.audit_log (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  table_name text not null,
  record_id text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  changed_by uuid default auth.uid(),
  changed_at timestamptz not null default now(),
  old_data jsonb,
  new_data jsonb
);

create index audit_log_organization_date_idx on public.audit_log (organization_id, changed_at desc);

create function public.record_audit_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_data jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_log (organization_id, table_name, record_id, action, changed_by, old_data, new_data)
  values (
    case when tg_table_name = 'organizations' then (row_data ->> 'id')::uuid else (row_data ->> 'organization_id')::uuid end,
    tg_table_name,
    case tg_table_name
      when 'profiles' then row_data ->> 'user_id'
      when 'product_prices' then (row_data ->> 'product_id') || ':' || (row_data ->> 'audience')
      else row_data ->> 'id'
    end,
    lower(tg_op),
    auth.uid(),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

revoke all on function public.record_audit_event() from public, anon, authenticated;

create trigger audit_customers after insert or update or delete on public.customers
  for each row execute function public.record_audit_event();
create trigger audit_products after insert or update or delete on public.products
  for each row execute function public.record_audit_event();
create trigger audit_product_prices after insert or update or delete on public.product_prices
  for each row execute function public.record_audit_event();
create trigger audit_service_jobs after insert or update or delete on public.service_jobs
  for each row execute function public.record_audit_event();
create trigger audit_sales_documents after insert or update or delete on public.sales_documents
  for each row execute function public.record_audit_event();
-- Profiles without an organization (a new owner before workspace setup) have nothing to audit.
create trigger audit_profiles_insert after insert on public.profiles
  for each row when (new.organization_id is not null) execute function public.record_audit_event();
create trigger audit_profiles_update after update on public.profiles
  for each row when (coalesce(new.organization_id, old.organization_id) is not null) execute function public.record_audit_event();
create trigger audit_profiles_delete after delete on public.profiles
  for each row when (old.organization_id is not null) execute function public.record_audit_event();
-- Deleting the organization removes its audit log, so only updates are recorded.
create trigger audit_organizations after update on public.organizations
  for each row execute function public.record_audit_event();

-- When an account is deleted, its name and contact details are removed from the activity log,
-- which keeps only which account changed what, and when.
create function public.redact_deleted_profile_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  personal_fields text[] := array['full_name', 'login_email', 'phone', 'business_name', 'business_address', 'gstin'];
begin
  update public.audit_log
  set old_data = old_data - personal_fields, new_data = new_data - personal_fields
  where table_name = 'profiles' and record_id = old.user_id::text;
  return old;
end;
$$;

revoke all on function public.redact_deleted_profile_audit() from public, anon, authenticated;

-- Fires after audit_profiles_delete (triggers run in name order), so the deletion entry is redacted too.
create trigger redact_profile_audit_on_delete after delete on public.profiles
  for each row execute function public.redact_deleted_profile_audit();

-- Deletes a business and all its records in one transaction, for the delete-account Edge Function.
-- Children go before parents because some foreign keys between these tables do not cascade.
create function public.delete_organization(p_organization_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.feedback where organization_id = p_organization_id;
  delete from public.sales_document_items where organization_id = p_organization_id;
  delete from public.sales_documents where organization_id = p_organization_id;
  delete from public.document_counters where organization_id = p_organization_id;
  delete from public.service_jobs where organization_id = p_organization_id;
  delete from public.product_prices where organization_id = p_organization_id;
  delete from public.products where organization_id = p_organization_id;
  delete from public.profiles where organization_id = p_organization_id;
  delete from public.customers where organization_id = p_organization_id;
  delete from public.organizations where id = p_organization_id;
end;
$$;

revoke all on function public.delete_organization(uuid) from public, anon, authenticated;
grant execute on function public.delete_organization(uuid) to service_role;

alter table public.audit_log enable row level security;
grant select on public.audit_log to authenticated;

create policy "Owners can read their organization's audit log"
  on public.audit_log for select to authenticated
  using (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = 'owner');

-- Errors reported by the app, so problems on users' phones are visible to the developer.
-- Readable only with the service key (Supabase dashboard); users can only add rows.
create table public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  message text not null check (length(message) <= 2000),
  stack text not null default '' check (length(stack) <= 8000),
  page text not null default '' check (length(page) <= 500),
  user_agent text not null default '' check (length(user_agent) <= 500),
  app_version text not null default '' check (length(app_version) <= 40)
);

alter table public.client_errors enable row level security;
grant insert (message, stack, page, user_agent, app_version) on public.client_errors to anon, authenticated;

create policy "Anyone can report an app error as themselves"
  on public.client_errors for insert to anon, authenticated
  with check (user_id is not distinct from auth.uid());

-- Reports can be sent before sign-in, so cap how many are kept per hour: 300 from signed-out
-- visitors in total and 50 per signed-in account. Extra reports are dropped silently.
create index client_errors_user_date_idx on public.client_errors (user_id, created_at desc);

create function public.limit_client_errors()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  hourly_limit integer;
begin
  -- Set apart from the IF: PL/pgSQL would end the IF condition at the THEN inside a CASE.
  hourly_limit := case when new.user_id is null then 300 else 50 end;
  if (
    select count(*) from public.client_errors e
    where e.user_id is not distinct from new.user_id and e.created_at > now() - interval '1 hour'
  ) >= hourly_limit then
    return null;
  end if;
  return new;
end;
$$;

revoke all on function public.limit_client_errors() from public, anon, authenticated;

create trigger limit_client_errors before insert on public.client_errors
  for each row execute function public.limit_client_errors();

-- Plans: every business gets a free trial, then needs a paid plan (bought on the website through
-- Razorpay) to add or change records. Without an active plan the workspace stays readable, so
-- invoices can still be viewed and exported. Only the Razorpay webhook (service key) sets
-- paid_until; owners cannot change these columns.
alter table public.organizations
  add column if not exists trial_ends_at timestamptz not null default (now() + interval '7 days'),
  add column if not exists paid_until timestamptz,
  add column if not exists plan_interval text check (plan_interval in ('monthly', 'yearly')),
  add column if not exists razorpay_subscription_id text;

create or replace function public.organization_plan_active(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organizations o
    where o.id = org_id and greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) > now()
  );
$$;

-- Blocks signed-in users from adding or changing business records once the plan has ended. It is a
-- trigger, not a policy, so it also covers the security-definer functions (invoices, job status).
-- Deletes stay allowed so an owner can still delete their account. The service key (no auth.uid())
-- is not limited.
create or replace function public.require_active_plan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.organization_plan_active(new.organization_id) then
    raise exception 'This business''s plan has ended. Renew it to add or change records.'
      using errcode = 'P0001', hint = 'plan_ended';
  end if;
  return new;
end;
$$;

revoke all on function public.organization_plan_active(uuid) from public, anon;
grant execute on function public.organization_plan_active(uuid) to authenticated;
revoke all on function public.require_active_plan() from public, anon, authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['customers', 'products', 'product_prices', 'service_jobs', 'sales_documents', 'sales_document_items']
  loop
    execute format('drop trigger if exists require_active_plan on public.%I', table_name);
    execute format('create trigger require_active_plan before insert or update on public.%I for each row execute function public.require_active_plan()', table_name);
  end loop;
end;
$$;

-- Product photos: an optional picture per product, stored in a private Storage bucket under
-- <organization id>/<file>. Members of the business can view them; only the owner can change them.
-- (Also in upgrades/2026-11-16-product-images.sql for existing databases.)

alter table public.products add column if not exists image_path text;
alter table public.products drop constraint if exists products_image_path_check;
alter table public.products add constraint products_image_path_check
  check (image_path is null or (length(image_path) <= 200 and image_path like organization_id::text || '/%'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Organization members can view product images" on storage.objects;
create policy "Organization members can view product images"
  on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select public.current_organization_id())::text);

drop policy if exists "Owners can add product images" on storage.objects;
create policy "Owners can add product images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select public.current_organization_id())::text and (select public.current_app_role()) = 'owner');

drop policy if exists "Owners can replace product images" on storage.objects;
create policy "Owners can replace product images"
  on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select public.current_organization_id())::text and (select public.current_app_role()) = 'owner');

drop policy if exists "Owners can delete product images" on storage.objects;
create policy "Owners can delete product images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select public.current_organization_id())::text and (select public.current_app_role()) = 'owner');

-- Catalogue photos: one shared photo per catalogue product (keyed by its catalogue name) or per
-- product type (keyed 'type:<kind>'), shown to every business for products without their own photo.
-- Only platform admins can change them. (Also in upgrades/2026-11-17-catalog-photos.sql.)
-- To make yourself an admin: insert into public.platform_admins (user_id) select id from auth.users where email = 'you@example.com';

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

create table if not exists public.catalog_photos (
  key text primary key check (length(key) between 1 and 200),
  path text not null check (length(path) <= 300 and path !~ '^/' and path !~ '\.\.'),
  updated_at timestamptz not null default now()
);
alter table public.catalog_photos enable row level security;
revoke all on public.catalog_photos from anon;
grant select, insert, update, delete on public.catalog_photos to authenticated;

drop policy if exists "Signed-in users can view catalogue photos" on public.catalog_photos;
create policy "Signed-in users can view catalogue photos"
  on public.catalog_photos for select to authenticated using (true);

drop policy if exists "Platform admins can add catalogue photos" on public.catalog_photos;
create policy "Platform admins can add catalogue photos"
  on public.catalog_photos for insert to authenticated with check ((select public.is_platform_admin()));

drop policy if exists "Platform admins can change catalogue photos" on public.catalog_photos;
create policy "Platform admins can change catalogue photos"
  on public.catalog_photos for update to authenticated
  using ((select public.is_platform_admin())) with check ((select public.is_platform_admin()));

drop policy if exists "Platform admins can remove catalogue photos" on public.catalog_photos;
create policy "Platform admins can remove catalogue photos"
  on public.catalog_photos for delete to authenticated using ((select public.is_platform_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalog-photos', 'catalog-photos', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Anyone can view the files through their public links; only admins can list or change them.
drop policy if exists "Platform admins can list catalogue photos" on storage.objects;
create policy "Platform admins can list catalogue photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'catalog-photos' and (select public.is_platform_admin()));

drop policy if exists "Platform admins can add catalogue photo files" on storage.objects;
create policy "Platform admins can add catalogue photo files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'catalog-photos' and (select public.is_platform_admin()));

drop policy if exists "Platform admins can delete catalogue photo files" on storage.objects;
create policy "Platform admins can delete catalogue photo files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'catalog-photos' and (select public.is_platform_admin()));

-- App feedback: suggestions and problems about the app itself, sent from any page by anyone signed
-- in, and read only by platform admins (the app's operator). Separate from public.feedback, which
-- a business's customers and staff send to that business.
-- Who sent it, their business and role are filled in by the database, so they cannot be faked.
-- (Also in upgrades/2026-11-17-feedback-to-clearflow.sql.)

create table if not exists public.app_feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete set null,
  business text not null default '',
  role text not null default '',
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  kind text not null check (kind in ('Suggestion', 'Problem')),
  page text not null default '' check (length(page) <= 60),
  message text not null check (length(trim(message)) between 1 and 2000),
  platform text not null check (platform in ('web', 'android', 'ios')),
  app_version text not null default '' check (length(app_version) <= 40)
);
create index if not exists app_feedback_created_idx on public.app_feedback (created_at desc);
create index if not exists app_feedback_user_created_idx on public.app_feedback (user_id, created_at desc);

create or replace function public.fill_app_feedback()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  sender public.profiles%rowtype;
begin
  new.user_id := (select auth.uid());
  new.created_at := now();
  if (select count(*) from public.app_feedback where user_id = new.user_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too much feedback sent in the last hour. Try again later.';
  end if;
  select * into sender from public.profiles where user_id = new.user_id;
  new.organization_id := sender.organization_id;
  new.role := coalesce(sender.role::text, '');
  new.name := coalesce(sender.full_name, '');
  new.email := coalesce(nullif(sender.login_email, ''), (select email from auth.users where id = new.user_id), '');
  new.phone := coalesce(sender.phone, '');
  new.business := coalesce((select name from public.organizations where id = sender.organization_id), '');
  return new;
end;
$$;
revoke all on function public.fill_app_feedback() from public, anon, authenticated;

drop trigger if exists fill_app_feedback on public.app_feedback;
create trigger fill_app_feedback before insert on public.app_feedback
  for each row execute function public.fill_app_feedback();

alter table public.app_feedback enable row level security;
revoke all on public.app_feedback from anon, authenticated;
grant insert (kind, page, message, platform, app_version) on public.app_feedback to authenticated;
grant select, delete on public.app_feedback to authenticated;

drop policy if exists "Signed-in users can send app feedback" on public.app_feedback;
create policy "Signed-in users can send app feedback"
  on public.app_feedback for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "Platform admins can read app feedback" on public.app_feedback;
create policy "Platform admins can read app feedback"
  on public.app_feedback for select to authenticated using ((select public.is_platform_admin()));

drop policy if exists "Platform admins can remove app feedback" on public.app_feedback;
create policy "Platform admins can remove app feedback"
  on public.app_feedback for delete to authenticated using ((select public.is_platform_admin()));

-- Referrals: every business has a short code to share. A new business can enter a code during its
-- first 14 days (once). When it pays for the first time, it and the business that referred it each
-- get 30 extra days. Owners cannot change these columns directly (only name, gstin, address,
-- state_code and phone are granted), and the reward is applied by the database when paid_until is
-- first set, whether by the Razorpay webhook or by hand in the SQL editor.
-- (Also in upgrades/2026-11-17-referrals.sql.)

alter table public.organizations
  add column if not exists referral_code text unique check (referral_code ~ '^[A-Z0-9]{6}$'),
  add column if not exists referred_by uuid references public.organizations (id) on delete set null,
  add column if not exists referral_rewarded_at timestamptz;

create or replace function public.set_referral_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.referral_code is null then
    loop
      new.referral_code := upper(substr(md5(gen_random_uuid()::text), 1, 6));
      exit when not exists (select 1 from public.organizations where referral_code = new.referral_code);
    end loop;
  end if;
  return new;
end;
$$;
revoke all on function public.set_referral_code() from public, anon, authenticated;

drop trigger if exists set_referral_code on public.organizations;
create trigger set_referral_code before insert on public.organizations
  for each row execute function public.set_referral_code();

-- Codes for businesses created before this upgrade.
do $$
declare
  org record;
  code text;
begin
  for org in select id from public.organizations where referral_code is null loop
    loop
      code := upper(substr(md5(gen_random_uuid()::text), 1, 6));
      exit when not exists (select 1 from public.organizations where referral_code = code);
    end loop;
    update public.organizations set referral_code = code where id = org.id;
  end loop;
end;
$$;

-- An owner enters the code of the business that told them about TiruFix.
create or replace function public.apply_referral(code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  own public.organizations%rowtype;
  referrer uuid;
begin
  if public.current_app_role() is distinct from 'owner' then
    raise exception 'Only the business owner can enter a referral code';
  end if;
  select * into own from public.organizations where id = public.current_organization_id();
  if own.referred_by is not null then
    raise exception 'A referral code has already been entered for this business';
  end if;
  if own.created_at < now() - interval '14 days' or own.paid_until is not null then
    raise exception 'A referral code can only be entered in the first 14 days, before paying';
  end if;
  select id into referrer from public.organizations where referral_code = upper(trim(code)) and id <> own.id;
  if referrer is null then
    raise exception 'This referral code is not valid';
  end if;
  update public.organizations set referred_by = referrer where id = own.id;
end;
$$;
revoke all on function public.apply_referral(text) from public, anon;
grant execute on function public.apply_referral(text) to authenticated;

-- The first payment of a referred business: 30 extra days for it and for the business that
-- referred it. Only at the first trigger level, so the referrer's own update does not cascade.
create or replace function public.reward_referral()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_trigger_depth() = 1 and old.paid_until is null and new.paid_until is not null
     and new.referred_by is not null and new.referral_rewarded_at is null then
    new.paid_until := new.paid_until + interval '30 days';
    new.referral_rewarded_at := now();
    update public.organizations
      set paid_until = greatest(coalesce(paid_until, '-infinity'::timestamptz), trial_ends_at, now()) + interval '30 days'
      where id = new.referred_by;
  end if;
  return new;
end;
$$;
revoke all on function public.reward_referral() from public, anon, authenticated;

drop trigger if exists reward_referral on public.organizations;
create trigger reward_referral before update of paid_until on public.organizations
  for each row execute function public.reward_referral();

-- A business's phone must be a real mobile number. Without a + it must be an Indian mobile, saved
-- as 10 digits (spaces, dashes and a 91 or 0 in front are dropped). Other countries are written with
-- + (or 00) and the country code, 8 to 15 digits, saved as +digits. Fillers such as 9999999999 are
-- refused. Checked whenever the phone is changed, so older app versions cannot save a fake number
-- either. A new business starts with no phone (create_organization) and the apps ask for it in the
-- same setup step. Safe to run more than once.

create or replace function public.check_organization_phone()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  raw text := trim(coalesce(new.phone, ''));
  digits text := regexp_replace(raw, '\D', '', 'g');
  international boolean := left(raw, 1) = '+' or left(raw, 2) = '00';
begin
  if left(raw, 2) = '00' then
    digits := substr(digits, 3);
  end if;
  if digits ~ '^(\d)\1+$' then
    raise exception 'Enter a valid mobile number. Outside India, start with + and the country code.';
  end if;
  if international and left(digits, 2) <> '91' then
    if digits !~ '^[1-9][0-9]{7,14}$' then
      raise exception 'Enter a valid mobile number. Outside India, start with + and the country code.';
    end if;
    new.phone := '+' || digits;
    return new;
  end if;
  if length(digits) = 12 and left(digits, 2) = '91' then
    digits := right(digits, 10);
  elsif length(digits) = 11 and left(digits, 1) = '0' then
    digits := right(digits, 10);
  end if;
  if digits !~ '^[6-9][0-9]{9}$' or digits = '9876543210' then
    raise exception 'Enter a valid mobile number. Outside India, start with + and the country code.';
  end if;
  new.phone := digits;
  return new;
end;
$$;
revoke all on function public.check_organization_phone() from public, anon, authenticated;

drop trigger if exists check_organization_phone on public.organizations;
create trigger check_organization_phone before update of phone on public.organizations
  for each row when (new.phone is distinct from old.phone)
  execute function public.check_organization_phone();

-- Every business with its plan and usage, for the TiruFix team's Businesses screen. Returns rows
-- only to platform admins; anyone else gets an empty list. Also in upgrades/2026-11-23-platform-businesses.sql.
create or replace function public.platform_businesses()
returns table (
  id uuid, name text, phone text, owner_name text, owner_email text, signed_up timestamptz,
  trial_ends_at timestamptz, paid_until timestamptz, plan_interval text,
  last_sign_in timestamptz, last_activity timestamptz,
  customers bigint, products bigint, jobs bigint, invoices bigint, invoices_30d bigint, team bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.name, o.phone, owner.full_name, u.email, o.created_at,
         o.trial_ends_at, o.paid_until, o.plan_interval,
         (select max(au.last_sign_in_at) from public.profiles p join auth.users au on au.id = p.user_id where p.organization_id = o.id),
         (select max(a.changed_at) from public.audit_log a where a.organization_id = o.id and a.changed_by is not null),
         (select count(*) from public.customers c where c.organization_id = o.id),
         (select count(*) from public.products p where p.organization_id = o.id),
         (select count(*) from public.service_jobs j where j.organization_id = o.id),
         (select count(*) from public.sales_documents d where d.organization_id = o.id and d.document_type = 'Invoice' and d.status <> 'Cancelled'),
         (select count(*) from public.sales_documents d where d.organization_id = o.id and d.document_type = 'Invoice' and d.status <> 'Cancelled' and d.created_at > now() - interval '30 days'),
         (select count(*) from public.profiles p where p.organization_id = o.id)
  from public.organizations o
  left join auth.users u on u.id = o.created_by
  left join public.profiles owner on owner.user_id = o.created_by
  where public.is_platform_admin()
  order by o.created_at desc;
$$;
revoke all on function public.platform_businesses() from public, anon;
grant execute on function public.platform_businesses() to authenticated;

-- Service-due reminders: each customer can have a regular service interval (in months) and a next
-- service date. When a service job for that customer is completed, the next service date moves on
-- by the interval, counted from the day it was completed. Also in upgrades/2026-11-24-service-reminders.sql.
alter table public.customers
  add column if not exists service_every_months smallint check (service_every_months between 1 and 60),
  add column if not exists next_service_on date;

-- Runs as the table owner so a technician completing a job also moves the customer's date on (they
-- cannot edit customers themselves).
create or replace function public.advance_next_service()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'Completed' and (tg_op = 'INSERT' or old.status is distinct from 'Completed') then
    update public.customers c
    set next_service_on = (current_date + make_interval(months => c.service_every_months))::date,
        updated_at = now()
    where c.organization_id = new.organization_id
      and c.id = new.customer_id
      and c.service_every_months is not null;
  end if;
  return new;
end;
$$;
revoke all on function public.advance_next_service() from public, anon, authenticated;

drop trigger if exists advance_next_service on public.service_jobs;
create trigger advance_next_service after insert or update of status on public.service_jobs
  for each row execute function public.advance_next_service();

-- The business's UPI ID (for example name@okhdfcbank). Unpaid invoices then carry a scan-to-pay
-- UPI QR code for the bill amount. Owners can set it in Business details. Also in upgrades/2026-11-25-upi-id.sql.
alter table public.organizations
  add column if not exists upi_id text not null default '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'organizations_upi_id_check') then
    alter table public.organizations add constraint organizations_upi_id_check
      check (upi_id = '' or upi_id ~ '^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$');
  end if;
end;
$$;

grant update (upi_id) on public.organizations to authenticated;

-- AMC contracts (yearly maintenance contracts with included visits and a renewal date), suppliers
-- and purchase bills. Saving a purchase bill adds its quantities to stock; deleting it takes them
-- off again. Owners only. Also in upgrades/2026-11-25-amc-purchases.sql.

create table if not exists public.amc_contracts (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id text not null,
  appliance text not null default '',
  starts_on date not null,
  ends_on date not null,
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  visits_included smallint not null default 0 check (visits_included between 0 and 52),
  visits_used smallint not null default 0 check (visits_used between 0 and 52),
  notes text not null default '',
  status text not null default 'Active' check (status in ('Active', 'Cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id),
  check (ends_on >= starts_on)
);

create table if not exists public.suppliers (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  phone text not null default '',
  gstin text not null default '',
  state_code text not null default '' check (state_code ~ '^([0-9]{2})?$'),
  address text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, id)
);

create table if not exists public.purchase_bills (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_id text not null,
  bill_number text not null default '',
  bill_date date not null,
  gst_enabled boolean not null default true,
  notes text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, supplier_id) references public.suppliers(organization_id, id)
);

create table if not exists public.purchase_bill_items (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  bill_id text not null,
  line_no smallint not null,
  product_id text not null,
  quantity integer not null check (quantity > 0),
  rate numeric(12, 2) not null check (rate >= 0),
  gst_rate numeric(5, 2) not null default 0 check (gst_rate between 0 and 100),
  primary key (organization_id, bill_id, line_no),
  foreign key (organization_id, bill_id) references public.purchase_bills(organization_id, id) on delete cascade,
  foreign key (organization_id, product_id) references public.products(organization_id, id)
);

grant select, insert, update, delete on public.amc_contracts, public.suppliers, public.purchase_bills, public.purchase_bill_items to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['amc_contracts', 'suppliers', 'purchase_bills', 'purchase_bill_items']
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists "Owners manage %s" on public.%I', table_name, table_name);
    execute format('create policy "Owners manage %s" on public.%I for all to authenticated using (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = ''owner'') with check (organization_id = (select public.current_organization_id()) and (select public.current_app_role()) = ''owner'')', table_name, table_name);
    -- Like the other business tables, nothing can be added or changed once the plan has ended.
    execute format('drop trigger if exists require_active_plan on public.%I', table_name);
    execute format('create trigger require_active_plan before insert or update on public.%I for each row execute function public.require_active_plan()', table_name);
  end loop;
  foreach table_name in array array['amc_contracts', 'suppliers', 'purchase_bills']
  loop
    execute format('drop trigger if exists audit_%s on public.%I', table_name, table_name);
    execute format('create trigger audit_%s after insert or update or delete on public.%I for each row execute function public.record_audit_event()', table_name, table_name);
  end loop;
end;
$$;

-- Saves a purchase bill with its lines and adds the quantities to stock, all or nothing.
-- p_items: [{ "productId": "P-1", "qty": 2, "rate": 450, "gst": 18 }, ...]
create or replace function public.create_purchase_bill(p_id text, p_supplier_id text, p_bill_number text, p_bill_date date, p_gst_enabled boolean, p_items jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
begin
  if public.current_app_role() is distinct from 'owner' then
    raise exception 'Only the business owner can add purchase bills';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one item';
  end if;
  insert into public.purchase_bills (id, organization_id, supplier_id, bill_number, bill_date, gst_enabled)
  values (p_id, org_id, p_supplier_id, coalesce(trim(p_bill_number), ''), p_bill_date, coalesce(p_gst_enabled, true));
  insert into public.purchase_bill_items (organization_id, bill_id, line_no, product_id, quantity, rate, gst_rate)
  select org_id, p_id, item.position, item.value ->> 'productId', (item.value ->> 'qty')::integer, (item.value ->> 'rate')::numeric, coalesce((item.value ->> 'gst')::numeric, 0)
  from jsonb_array_elements(p_items) with ordinality as item(value, position);
  update public.products p
  set stock = coalesce(p.stock, 0) + added.quantity, updated_at = now()
  from (
    select product_id, sum(quantity)::integer as quantity
    from public.purchase_bill_items
    where organization_id = org_id and bill_id = p_id
    group by product_id
  ) added
  where p.organization_id = org_id and p.id = added.product_id;
  return p_id;
end;
$$;

-- Deletes a purchase bill and takes its quantities off stock again (never below zero).
create or replace function public.delete_purchase_bill(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
begin
  if public.current_app_role() is distinct from 'owner' then
    raise exception 'Only the business owner can delete purchase bills';
  end if;
  update public.products p
  set stock = greatest(coalesce(p.stock, 0) - removed.quantity, 0), updated_at = now()
  from (
    select product_id, sum(quantity)::integer as quantity
    from public.purchase_bill_items
    where organization_id = org_id and bill_id = p_id
    group by product_id
  ) removed
  where p.organization_id = org_id and p.id = removed.product_id;
  delete from public.purchase_bills where organization_id = org_id and id = p_id;
  if not found then raise exception 'Purchase bill not found'; end if;
end;
$$;

revoke all on function public.create_purchase_bill(text, text, text, date, boolean, jsonb) from public, anon;
revoke all on function public.delete_purchase_bill(text) from public, anon;
grant execute on function public.create_purchase_bill(text, text, text, date, boolean, jsonb) to authenticated;
grant execute on function public.delete_purchase_bill(text) to authenticated;

-- (Also in upgrades/2026-12-25-services-payments.sql.)
-- Service items, part quantities and part payments, so the app also suits painting, electrical,
-- plumbing and other businesses that sell materials and charge for work:
--  * Two new product categories: Materials (paints, wires, pipes, hardware) and Services (labour,
--    a visit, painting per sq ft). Services keep no stock, so invoices never run out of them.
--  * Quantities may have decimals (2.5 litres, 1,250 sq ft). Stock follows them.
--  * An invoice can be paid in parts (an advance, then the rest). Each payment is recorded; the
--    invoice is marked Paid when the payments cover it.
-- Safe to run again. Run in the Supabase SQL Editor.

-- 1. Materials and Services categories, and decimal stock.
alter table public.products drop constraint if exists products_category_check;
alter table public.products add constraint products_category_check
  check (category in ('Purifiers', 'Accessories', 'Spare parts', 'Materials', 'Services'));
alter table public.products alter column stock type numeric(12,3);
alter table public.purchase_bill_items alter column quantity type numeric(12,3);

create or replace function public.create_sales_document(
  p_document_type text,
  p_customer_id text,
  p_document_date date,
  p_due_date date,
  p_gst_enabled boolean,
  p_line_items jsonb
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
  document_year text;
  sequence_number bigint;
  document_id text;
  item jsonb;
  product_row public.products%rowtype;
  item_quantity numeric(10,2);
  item_price numeric(12,2);
  item_discount numeric(12,2);
  gst_invoice boolean := p_document_type = 'Invoice' and coalesce(p_gst_enabled, false);
begin
  if public.current_app_role() is distinct from 'owner' then raise exception 'Only an owner can create sales documents'; end if;
  if p_document_type not in ('Quotation', 'Invoice') then raise exception 'Invalid document type'; end if;
  if jsonb_typeof(p_line_items) <> 'array' or jsonb_array_length(p_line_items) = 0 then raise exception 'At least one line item is required'; end if;
  if not exists (select 1 from public.customers c where c.organization_id = org_id and c.id = p_customer_id) then
    raise exception 'Customer does not belong to this organization';
  end if;
  -- Only a GST-registered business may charge GST, and a tax invoice must show each item's HSN code.
  if gst_invoice and not exists (select 1 from public.organizations o where o.id = org_id and coalesce(trim(o.gstin), '') <> '') then
    raise exception 'Add your GSTIN in Business details before issuing a GST invoice, or issue it without GST';
  end if;

  document_year := case
    when extract(month from p_document_date) >= 4 then
      to_char(p_document_date, 'YY') || '-' || to_char(p_document_date + interval '1 year', 'YY')
    else
      to_char(p_document_date - interval '1 year', 'YY') || '-' || to_char(p_document_date, 'YY')
  end;

  insert into public.document_counters as counter (organization_id, financial_year, document_type, last_number)
  values (org_id, document_year, p_document_type, 1)
  on conflict (organization_id, financial_year, document_type)
  do update set last_number = counter.last_number + 1
  returning last_number into sequence_number;

  document_id := case when p_document_type = 'Invoice' then 'INV-' else 'QT-' end
    || document_year || '-' || lpad(sequence_number::text, 4, '0');

  insert into public.sales_documents (
    id, organization_id, document_type, customer_id, document_date, due_date, gst_enabled, status, created_by,
    seller_name, seller_gstin, seller_address, seller_state_code, seller_phone,
    buyer_name, buyer_gstin, buyer_address, buyer_state_code
  )
  select
    document_id, org_id, p_document_type, p_customer_id, p_document_date, p_due_date, coalesce(p_gst_enabled, false),
    case when p_document_type = 'Invoice' then 'Pending' else 'Draft' end, auth.uid(),
    o.name, coalesce(o.gstin, ''), o.address, o.state_code, o.phone,
    c.name, c.gstin, c.address, c.state_code
  from public.organizations o
  join public.customers c on c.organization_id = o.id and c.id = p_customer_id
  where o.id = org_id;

  for item in select value from jsonb_array_elements(p_line_items)
  loop
    item_quantity := (item ->> 'quantity')::numeric;
    item_price := (item ->> 'unit_price')::numeric;
    if item_quantity is null or item_price is null or item_quantity <= 0 or item_price < 0 then raise exception 'Invalid line item quantity or price'; end if;
    item_discount := coalesce((item ->> 'discount')::numeric, 0);
    if item_discount < 0 or item_discount > item_quantity * item_price then raise exception 'A discount cannot be more than the line amount'; end if;

    select * into product_row
    from public.products p
    where p.organization_id = org_id and p.id = item ->> 'product_id' and p.active;
    if not found then raise exception 'Product does not belong to this organization or is inactive'; end if;
    if gst_invoice and trim(product_row.hsn_code) = '' then
      raise exception 'Add an HSN or SAC code to % in the catalogue before issuing a GST invoice', product_row.name;
    end if;

    -- Goods leave stock; services keep none.
    if p_document_type = 'Invoice' and product_row.category <> 'Services' then
      update public.products
      set stock = stock - item_quantity, updated_at = now()
      where organization_id = org_id and id = product_row.id and stock >= item_quantity;
      if not found then raise exception 'Insufficient stock for %', product_row.name; end if;
    end if;

    insert into public.sales_document_items (
      organization_id, document_id, product_id, product_name, hsn_code, unit, quantity, unit_price, discount, gst_rate
    ) values (
      org_id, document_id, product_row.id, product_row.name, product_row.hsn_code, product_row.unit, item_quantity, item_price, item_discount, product_row.gst_rate
    );
  end loop;

  return document_id;
end;
$$;

-- Invoices move between Pending and Paid; quotations between Draft and Sent. Either can be
-- cancelled, which is final and keeps the document number. Cancelling an invoice returns its
-- goods to stock.
create or replace function public.set_sales_document_status(p_document_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
  doc public.sales_documents%rowtype;
begin
  if public.current_app_role() is distinct from 'owner' then raise exception 'Only an owner can change a document''s status'; end if;

  select * into doc
  from public.sales_documents d
  where d.organization_id = org_id and d.id = p_document_id
  for update;
  if not found then raise exception 'Document not found'; end if;
  if doc.status = p_status then return; end if;
  if doc.status = 'Cancelled' then raise exception 'A cancelled document cannot be changed'; end if;
  if not (
    doc.document_type = 'Invoice' and p_status in ('Pending', 'Paid', 'Cancelled')
    or doc.document_type = 'Quotation' and p_status in ('Draft', 'Sent', 'Cancelled')
  ) then
    raise exception 'A % cannot be marked %', lower(doc.document_type), p_status;
  end if;

  if doc.document_type = 'Invoice' and p_status = 'Cancelled' then
    update public.products p
    set stock = p.stock + returned.quantity, updated_at = now()
    from (
      select i.product_id, sum(i.quantity) as quantity
      from public.sales_document_items i
      where i.organization_id = org_id and i.document_id = doc.id
      group by i.product_id
    ) returned
    where p.organization_id = org_id and p.id = returned.product_id and p.category <> 'Services';
  end if;

  update public.sales_documents
  set status = p_status
  where organization_id = org_id and id = doc.id;
end;
$$;

-- Purchase bills: decimal quantities, and services bought (such as a subcontractor's work) add no stock.
create or replace function public.create_purchase_bill(p_id text, p_supplier_id text, p_bill_number text, p_bill_date date, p_gst_enabled boolean, p_items jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
begin
  if public.current_app_role() is distinct from 'owner' then
    raise exception 'Only the business owner can add purchase bills';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one item';
  end if;
  insert into public.purchase_bills (id, organization_id, supplier_id, bill_number, bill_date, gst_enabled)
  values (p_id, org_id, p_supplier_id, coalesce(trim(p_bill_number), ''), p_bill_date, coalesce(p_gst_enabled, true));
  insert into public.purchase_bill_items (organization_id, bill_id, line_no, product_id, quantity, rate, gst_rate)
  select org_id, p_id, item.position, item.value ->> 'productId', (item.value ->> 'qty')::numeric, (item.value ->> 'rate')::numeric, coalesce((item.value ->> 'gst')::numeric, 0)
  from jsonb_array_elements(p_items) with ordinality as item(value, position);
  update public.products p
  set stock = coalesce(p.stock, 0) + added.quantity, updated_at = now()
  from (
    select product_id, sum(quantity) as quantity
    from public.purchase_bill_items
    where organization_id = org_id and bill_id = p_id
    group by product_id
  ) added
  where p.organization_id = org_id and p.id = added.product_id and p.category <> 'Services';
  return p_id;
end;
$$;

create or replace function public.delete_purchase_bill(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
begin
  if public.current_app_role() is distinct from 'owner' then
    raise exception 'Only the business owner can delete purchase bills';
  end if;
  update public.products p
  set stock = greatest(coalesce(p.stock, 0) - removed.quantity, 0), updated_at = now()
  from (
    select product_id, sum(quantity) as quantity
    from public.purchase_bill_items
    where organization_id = org_id and bill_id = p_id
    group by product_id
  ) removed
  where p.organization_id = org_id and p.id = removed.product_id and p.category <> 'Services';
  delete from public.purchase_bills where organization_id = org_id and id = p_id;
  if not found then raise exception 'Purchase bill not found'; end if;
end;
$$;

-- 2. Payments against invoices: an advance, part payments, or the whole amount at once.
create table if not exists public.document_payments (
  id text not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  document_id text not null,
  paid_on date not null,
  amount numeric(12,2) not null check (amount > 0),
  method text not null default 'Cash' check (method in ('Cash', 'UPI', 'Card', 'Bank transfer', 'Cheque', 'Other')),
  note text not null default '' check (length(note) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (organization_id, id),
  foreign key (organization_id, document_id) references public.sales_documents(organization_id, id) on delete cascade
);
create index if not exists document_payments_document_idx on public.document_payments (organization_id, document_id);

grant select on public.document_payments to authenticated;
alter table public.document_payments enable row level security;
drop policy if exists "Owners and linked customers can read payments" on public.document_payments;
create policy "Owners and linked customers can read payments"
  on public.document_payments for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and exists (
      select 1 from public.sales_documents d
      where d.organization_id = document_payments.organization_id and d.id = document_payments.document_id
    )
  );
drop trigger if exists require_active_plan on public.document_payments;
create trigger require_active_plan before insert or update on public.document_payments
  for each row execute function public.require_active_plan();
drop trigger if exists audit_document_payments on public.document_payments;
create trigger audit_document_payments after insert or update or delete on public.document_payments
  for each row execute function public.record_audit_event();

-- Records a payment. p_settles marks the invoice Paid (the app sends it when the payments now
-- cover the total).
create or replace function public.record_payment(p_id text, p_document_id text, p_amount numeric, p_paid_on date, p_method text, p_note text, p_settles boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
  doc public.sales_documents%rowtype;
begin
  if public.current_app_role() is distinct from 'owner' then raise exception 'Only the business owner can record payments'; end if;
  select * into doc from public.sales_documents d where d.organization_id = org_id and d.id = p_document_id for update;
  if not found then raise exception 'Invoice not found'; end if;
  if doc.document_type <> 'Invoice' then raise exception 'Payments are recorded against invoices'; end if;
  if doc.status = 'Cancelled' then raise exception 'A cancelled invoice cannot take payments'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter an amount above zero'; end if;
  insert into public.document_payments (id, organization_id, document_id, paid_on, amount, method, note)
  values (p_id, org_id, p_document_id, coalesce(p_paid_on, current_date), p_amount, coalesce(nullif(p_method, ''), 'Cash'), coalesce(trim(p_note), ''));
  if coalesce(p_settles, false) then
    update public.sales_documents set status = 'Paid' where organization_id = org_id and id = p_document_id;
  end if;
end;
$$;

-- Deletes a payment recorded by mistake; a Paid invoice goes back to Pending.
create or replace function public.delete_payment(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
  doc_id text;
begin
  if public.current_app_role() is distinct from 'owner' then raise exception 'Only the business owner can delete payments'; end if;
  delete from public.document_payments where organization_id = org_id and id = p_id returning document_id into doc_id;
  if doc_id is null then raise exception 'Payment not found'; end if;
  update public.sales_documents set status = 'Pending' where organization_id = org_id and id = doc_id and status = 'Paid';
end;
$$;

revoke all on function public.record_payment(text, text, numeric, date, text, text, boolean) from public, anon;
revoke all on function public.delete_payment(text) from public, anon;
grant execute on function public.record_payment(text, text, numeric, date, text, text, boolean) to authenticated;
grant execute on function public.delete_payment(text) to authenticated;

-- (Also in upgrades/2026-12-26-partner-sales.sql.)
-- Partner sales: each subscription payment is kept (written by the razorpay-webhook function), so
-- the TiruFix team can work out commission for the partners who bring businesses in with their
-- referral codes. Only platform admins can read any of it. Safe to run again.

create table if not exists public.plan_payments (
  -- Razorpay's payment id, so a payment delivered twice is kept once.
  id text primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  amount numeric(12,2) not null check (amount >= 0),
  paid_at timestamptz not null,
  plan_interval text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists plan_payments_organization_idx on public.plan_payments (organization_id, paid_at);
-- No policies: businesses cannot read or write it. The webhook writes with the service role and
-- platform_partner_sales() reads it for platform admins.
alter table public.plan_payments enable row level security;
revoke all on public.plan_payments from anon, authenticated;

-- Every business that signed up with another business's referral code: the partner (the referring
-- business), the business, its plan and its subscription payments, oldest first. Platform admins only.
create or replace function public.platform_partner_sales()
returns table (
  partner_id uuid, partner_name text, partner_code text, partner_phone text,
  business_id uuid, business_name text, business_phone text, signed_up timestamptz,
  trial_ends_at timestamptz, paid_until timestamptz, plan_interval text,
  first_paid_at timestamptz, payments jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, p.referral_code, p.phone,
         o.id, o.name, o.phone, o.created_at,
         o.trial_ends_at, o.paid_until, o.plan_interval,
         -- The first payment: the earliest kept, or when the plan was first paid (before payments were kept).
         least((select min(pp.paid_at) from public.plan_payments pp where pp.organization_id = o.id), o.referral_rewarded_at),
         coalesce((select jsonb_agg(jsonb_build_object('id', pp.id, 'amount', pp.amount, 'paid_at', pp.paid_at) order by pp.paid_at)
                   from public.plan_payments pp where pp.organization_id = o.id), '[]'::jsonb)
  from public.organizations o
  join public.organizations p on p.id = o.referred_by
  where public.is_platform_admin()
  order by p.name, o.created_at desc;
$$;
revoke all on function public.platform_partner_sales() from public, anon;
grant execute on function public.platform_partner_sales() to authenticated;

-- (Also in upgrades/2026-12-26-business-types.sql.)
-- The types of business an organisation has (paints, electrical, construction and so on), chosen by
-- its owner. The app uses them to show the right ready-made products, job types and sample data.
-- The keys are those of src/trades.js. Safe to run again.

alter table public.organizations add column if not exists business_types text[] not null default '{}';
alter table public.organizations drop constraint if exists organizations_business_types_check;
alter table public.organizations add constraint organizations_business_types_check check (
  business_types <@ array['appliances', 'ac', 'paints', 'electrical', 'plumbing', 'security', 'solar', 'interiors', 'exteriors', 'construction', 'homeservices', 'water', 'grocery']::text[]
);
grant update (business_types) on public.organizations to authenticated;

-- Groceries and daily needs for general and provisional stores.
alter table public.products drop constraint if exists products_category_check;
alter table public.products add constraint products_category_check
  check (category in ('Purifiers', 'Accessories', 'Spare parts', 'Materials', 'Services', 'Groceries'));

-- (Also in upgrades/2026-12-28-water-deliveries.sql.)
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

-- Credit notes: goods returned against an invoice (unused cases back from an event, a faulty
-- part). A credit note is its own GST document (CN-26-27-0001), linked to the invoice, at the
-- invoice's own prices and tax rates. It puts the goods back in stock and lowers what the customer
-- owes. No more than was billed can be returned. Owners only. Safe to run again.

alter table public.sales_documents drop constraint if exists sales_documents_document_type_check;
alter table public.sales_documents add constraint sales_documents_document_type_check
  check (document_type in ('Quotation', 'Invoice', 'Credit note'));
alter table public.sales_documents drop constraint if exists sales_documents_status_check;
alter table public.sales_documents add constraint sales_documents_status_check
  check (status in ('Draft', 'Sent', 'Pending', 'Paid', 'Issued', 'Cancelled'));
alter table public.document_counters drop constraint if exists document_counters_document_type_check;
alter table public.document_counters add constraint document_counters_document_type_check
  check (document_type in ('Quotation', 'Invoice', 'Credit note'));
alter table public.sales_documents add column if not exists original_document_id text;
alter table public.sales_documents add column if not exists reason text not null default '';

-- p_items: [{ "product_id": "P-1", "quantity": 3 }, ...]
create or replace function public.create_credit_note(p_invoice_id text, p_date date, p_reason text, p_items jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
  invoice public.sales_documents%rowtype;
  document_year text;
  sequence_number bigint;
  note_id text;
  item jsonb;
  billed record;
  wanted numeric(10,2);
  already numeric(10,2);
begin
  if public.current_app_role() is distinct from 'owner' then raise exception 'Only the business owner can issue credit notes'; end if;
  select * into invoice from public.sales_documents d where d.organization_id = org_id and d.id = p_invoice_id for update;
  if not found or invoice.document_type <> 'Invoice' then raise exception 'Invoice not found'; end if;
  if invoice.status = 'Cancelled' then raise exception 'A cancelled invoice cannot take returns'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Choose at least one item to return'; end if;
  if p_date < invoice.document_date then raise exception 'A credit note cannot be dated before its invoice'; end if;

  document_year := case
    when extract(month from p_date) >= 4 then to_char(p_date, 'YY') || '-' || to_char(p_date + interval '1 year', 'YY')
    else to_char(p_date - interval '1 year', 'YY') || '-' || to_char(p_date, 'YY')
  end;
  insert into public.document_counters as counter (organization_id, financial_year, document_type, last_number)
  values (org_id, document_year, 'Credit note', 1)
  on conflict (organization_id, financial_year, document_type) do update set last_number = counter.last_number + 1
  returning last_number into sequence_number;
  note_id := 'CN-' || document_year || '-' || lpad(sequence_number::text, 4, '0');

  insert into public.sales_documents (
    id, organization_id, document_type, customer_id, document_date, due_date, gst_enabled, status, created_by,
    seller_name, seller_gstin, seller_address, seller_state_code, seller_phone,
    buyer_name, buyer_gstin, buyer_address, buyer_state_code, original_document_id, reason
  ) values (
    note_id, org_id, 'Credit note', invoice.customer_id, p_date, null, invoice.gst_enabled, 'Issued', auth.uid(),
    invoice.seller_name, invoice.seller_gstin, invoice.seller_address, invoice.seller_state_code, invoice.seller_phone,
    invoice.buyer_name, invoice.buyer_gstin, invoice.buyer_address, invoice.buyer_state_code, invoice.id, coalesce(trim(p_reason), '')
  );

  for item in select value from jsonb_array_elements(p_items)
  loop
    wanted := (item ->> 'quantity')::numeric;
    if wanted is null or wanted <= 0 then raise exception 'Enter a quantity above zero for each item returned'; end if;
    -- What the invoice billed of this product, at its price, discount and tax.
    select i.product_id, max(i.product_name) as product_name, max(i.hsn_code) as hsn_code, max(i.unit) as unit,
           sum(i.quantity) as quantity, sum(i.quantity * i.unit_price) / sum(i.quantity) as unit_price,
           sum(i.discount) as discount, max(i.gst_rate) as gst_rate
      into billed
      from public.sales_document_items i
      where i.organization_id = org_id and i.document_id = invoice.id and i.product_id = item ->> 'product_id'
      group by i.product_id;
    if not found then raise exception 'That item is not on invoice %', invoice.id; end if;
    select coalesce(sum(ci.quantity), 0) into already
      from public.sales_document_items ci
      join public.sales_documents cn on cn.organization_id = ci.organization_id and cn.id = ci.document_id
      where ci.organization_id = org_id and cn.original_document_id = invoice.id and cn.document_type = 'Credit note'
        and cn.status <> 'Cancelled' and ci.product_id = billed.product_id;
    if wanted > billed.quantity - already then
      raise exception 'Only % of % can still be returned', billed.quantity - already, billed.product_name;
    end if;
    insert into public.sales_document_items (organization_id, document_id, product_id, product_name, hsn_code, unit, quantity, unit_price, discount, gst_rate)
    values (org_id, note_id, billed.product_id, billed.product_name, billed.hsn_code, billed.unit, wanted, round(billed.unit_price, 2),
            round(billed.discount * wanted / billed.quantity, 2), billed.gst_rate);
    -- Returned goods go back in stock; services keep none.
    update public.products p set stock = p.stock + wanted, updated_at = now()
      where p.organization_id = org_id and p.id = billed.product_id and p.category <> 'Services';
  end loop;
  return note_id;
end;
$$;
revoke all on function public.create_credit_note(text, date, text, jsonb) from public, anon;
grant execute on function public.create_credit_note(text, date, text, jsonb) to authenticated;

-- Status changes: credit notes can be cancelled (their goods leave stock again); an invoice with
-- credit notes against it cannot be cancelled until they are.
create or replace function public.set_sales_document_status(p_document_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
  doc public.sales_documents%rowtype;
begin
  if public.current_app_role() is distinct from 'owner' then raise exception 'Only an owner can change a document''s status'; end if;

  select * into doc
  from public.sales_documents d
  where d.organization_id = org_id and d.id = p_document_id
  for update;
  if not found then raise exception 'Document not found'; end if;
  if doc.status = p_status then return; end if;
  if doc.status = 'Cancelled' then raise exception 'A cancelled document cannot be changed'; end if;
  if not (
    doc.document_type = 'Invoice' and p_status in ('Pending', 'Paid', 'Cancelled')
    or doc.document_type = 'Quotation' and p_status in ('Draft', 'Sent', 'Cancelled')
    or doc.document_type = 'Credit note' and p_status = 'Cancelled'
  ) then
    raise exception 'A % cannot be marked %', lower(doc.document_type), p_status;
  end if;

  if doc.document_type = 'Invoice' and p_status = 'Cancelled' then
    if exists (select 1 from public.sales_documents cn where cn.organization_id = org_id and cn.original_document_id = doc.id and cn.document_type = 'Credit note' and cn.status <> 'Cancelled') then
      raise exception 'Cancel the credit notes against % first', doc.id;
    end if;
    update public.products p
    set stock = p.stock + returned.quantity, updated_at = now()
    from (
      select i.product_id, sum(i.quantity) as quantity
      from public.sales_document_items i
      where i.organization_id = org_id and i.document_id = doc.id
      group by i.product_id
    ) returned
    where p.organization_id = org_id and p.id = returned.product_id and p.category <> 'Services';
  end if;

  if doc.document_type = 'Credit note' and p_status = 'Cancelled' then
    update public.products p
    set stock = greatest(p.stock - returned.quantity, 0), updated_at = now()
    from (
      select i.product_id, sum(i.quantity) as quantity
      from public.sales_document_items i
      where i.organization_id = org_id and i.document_id = doc.id
      group by i.product_id
    ) returned
    where p.organization_id = org_id and p.id = returned.product_id and p.category <> 'Services';
  end if;

  update public.sales_documents
  set status = p_status
  where organization_id = org_id and id = doc.id;
end;
$$;

-- Referral rewards, new rule: for every 10 businesses that sign up with an owner's referral code
-- and pay for a plan, that owner gets 1 month free (120 paying businesses = 12 months = 1 year).
-- The new business itself gets nothing extra. Business Development Partners (is_partner) earn their
-- commission instead and get no free months. Replaces the earlier rule (1 month free for both sides
-- on every referral). Safe to run again.

alter table public.organizations
  -- Set by the TiruFix team for commission partners:
  --   update public.organizations set is_partner = true where referral_code = 'ABC123';
  add column if not exists is_partner boolean not null default false,
  -- Free months already given for referrals, so each block of 10 is rewarded once.
  add column if not exists referral_months_given integer not null default 0 check (referral_months_given >= 0);

-- Paying referrals before this upgrade count towards the next 10, but do not pay out on their own:
-- the old rule already rewarded each of them.
update public.organizations o
  set referral_months_given = greatest(o.referral_months_given, (
    select count(*) / 10 from public.organizations r where r.referred_by = o.id and r.referral_rewarded_at is not null
  )::integer)
  where exists (select 1 from public.organizations r where r.referred_by = o.id and r.referral_rewarded_at is not null);

-- The first payment of a referred business marks it as a paying referral. When that makes another
-- full 10 for the business that referred it (and that business is not a partner), it gets 1 more
-- month. Only at the first trigger level, so the referrer's own update does not cascade.
create or replace function public.reward_referral()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  referrer public.organizations%rowtype;
  paying integer;
  earned integer;
begin
  if pg_trigger_depth() = 1 and old.paid_until is null and new.paid_until is not null
     and new.referred_by is not null and new.referral_rewarded_at is null then
    new.referral_rewarded_at := now();
    select * into referrer from public.organizations where id = new.referred_by for update;
    if found and not referrer.is_partner then
      -- This business is not saved yet, so it is counted on top of the others.
      select count(*) + 1 into paying from public.organizations
        where referred_by = referrer.id and referral_rewarded_at is not null and id <> new.id;
      earned := paying / 10;
      if earned > referrer.referral_months_given then
        update public.organizations
          set paid_until = greatest(coalesce(paid_until, '-infinity'::timestamptz), trial_ends_at, now())
                           + make_interval(months => earned - referrer.referral_months_given),
              referral_months_given = earned
          where id = referrer.id;
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.reward_referral() from public, anon, authenticated;

drop trigger if exists reward_referral on public.organizations;
create trigger reward_referral before update of paid_until on public.organizations
  for each row execute function public.reward_referral();

-- For the owner's Refer screen: how many businesses signed up with their code, how many of those
-- pay, and how many free months they have been given.
create or replace function public.my_referrals()
returns table (signed_up integer, paying integer, months_given integer, is_partner boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from public.organizations r where r.referred_by = o.id)::integer,
         (select count(*) from public.organizations r where r.referred_by = o.id and r.referral_rewarded_at is not null)::integer,
         o.referral_months_given,
         o.is_partner
  from public.organizations o
  where o.id = public.current_organization_id();
$$;
revoke all on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated;

-- The Partners screen lists only real Business Development Partners (is_partner = true), not every
-- owner who referred a business: owners earn free months, partners earn commission. Mark a partner:
--   update public.organizations set is_partner = true where referral_code = 'ABC123';
-- Safe to run again.

create or replace function public.platform_partner_sales()
returns table (
  partner_id uuid, partner_name text, partner_code text, partner_phone text,
  business_id uuid, business_name text, business_phone text, signed_up timestamptz,
  trial_ends_at timestamptz, paid_until timestamptz, plan_interval text,
  first_paid_at timestamptz, payments jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, p.referral_code, p.phone,
         o.id, o.name, o.phone, o.created_at,
         o.trial_ends_at, o.paid_until, o.plan_interval,
         -- The first payment: the earliest kept, or when the plan was first paid (before payments were kept).
         least((select min(pp.paid_at) from public.plan_payments pp where pp.organization_id = o.id), o.referral_rewarded_at),
         coalesce((select jsonb_agg(jsonb_build_object('id', pp.id, 'amount', pp.amount, 'paid_at', pp.paid_at) order by pp.paid_at)
                   from public.plan_payments pp where pp.organization_id = o.id), '[]'::jsonb)
  from public.organizations o
  join public.organizations p on p.id = o.referred_by
  where public.is_platform_admin() and p.is_partner
  order by p.name, o.created_at desc;
$$;
revoke all on function public.platform_partner_sales() from public, anon;
grant execute on function public.platform_partner_sales() to authenticated;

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

-- Bill of quantities (BOQ): a quotation or invoice can group its items into sections (Foundation,
-- Structure, Plastering, Electrical…), printed with a subtotal for each, and an invoice can bill a
-- quotation one section (stage) at a time. Safe to run again.

alter table public.sales_document_items
  add column if not exists section text not null default '' check (length(section) <= 80);

-- As before, and each line item may carry its section.
create or replace function public.create_sales_document(
  p_document_type text,
  p_customer_id text,
  p_document_date date,
  p_due_date date,
  p_gst_enabled boolean,
  p_line_items jsonb
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid := public.current_organization_id();
  document_year text;
  sequence_number bigint;
  document_id text;
  item jsonb;
  product_row public.products%rowtype;
  item_quantity numeric(10,2);
  item_price numeric(12,2);
  item_discount numeric(12,2);
  gst_invoice boolean := p_document_type = 'Invoice' and coalesce(p_gst_enabled, false);
begin
  if public.current_app_role() is distinct from 'owner' then raise exception 'Only an owner can create sales documents'; end if;
  if p_document_type not in ('Quotation', 'Invoice') then raise exception 'Invalid document type'; end if;
  if jsonb_typeof(p_line_items) <> 'array' or jsonb_array_length(p_line_items) = 0 then raise exception 'At least one line item is required'; end if;
  if not exists (select 1 from public.customers c where c.organization_id = org_id and c.id = p_customer_id) then
    raise exception 'Customer does not belong to this organization';
  end if;
  -- Only a GST-registered business may charge GST, and a tax invoice must show each item's HSN code.
  if gst_invoice and not exists (select 1 from public.organizations o where o.id = org_id and coalesce(trim(o.gstin), '') <> '') then
    raise exception 'Add your GSTIN in Business details before issuing a GST invoice, or issue it without GST';
  end if;

  document_year := case
    when extract(month from p_document_date) >= 4 then
      to_char(p_document_date, 'YY') || '-' || to_char(p_document_date + interval '1 year', 'YY')
    else
      to_char(p_document_date - interval '1 year', 'YY') || '-' || to_char(p_document_date, 'YY')
  end;

  insert into public.document_counters as counter (organization_id, financial_year, document_type, last_number)
  values (org_id, document_year, p_document_type, 1)
  on conflict (organization_id, financial_year, document_type)
  do update set last_number = counter.last_number + 1
  returning last_number into sequence_number;

  document_id := case when p_document_type = 'Invoice' then 'INV-' else 'QT-' end
    || document_year || '-' || lpad(sequence_number::text, 4, '0');

  insert into public.sales_documents (
    id, organization_id, document_type, customer_id, document_date, due_date, gst_enabled, status, created_by,
    seller_name, seller_gstin, seller_address, seller_state_code, seller_phone,
    buyer_name, buyer_gstin, buyer_address, buyer_state_code
  )
  select
    document_id, org_id, p_document_type, p_customer_id, p_document_date, p_due_date, coalesce(p_gst_enabled, false),
    case when p_document_type = 'Invoice' then 'Pending' else 'Draft' end, auth.uid(),
    o.name, coalesce(o.gstin, ''), o.address, o.state_code, o.phone,
    c.name, c.gstin, c.address, c.state_code
  from public.organizations o
  join public.customers c on c.organization_id = o.id and c.id = p_customer_id
  where o.id = org_id;

  for item in select value from jsonb_array_elements(p_line_items)
  loop
    item_quantity := (item ->> 'quantity')::numeric;
    item_price := (item ->> 'unit_price')::numeric;
    if item_quantity is null or item_price is null or item_quantity <= 0 or item_price < 0 then raise exception 'Invalid line item quantity or price'; end if;
    item_discount := coalesce((item ->> 'discount')::numeric, 0);
    if item_discount < 0 or item_discount > item_quantity * item_price then raise exception 'A discount cannot be more than the line amount'; end if;

    select * into product_row
    from public.products p
    where p.organization_id = org_id and p.id = item ->> 'product_id' and p.active;
    if not found then raise exception 'Product does not belong to this organization or is inactive'; end if;
    if gst_invoice and trim(product_row.hsn_code) = '' then
      raise exception 'Add an HSN or SAC code to % in the catalogue before issuing a GST invoice', product_row.name;
    end if;

    -- Goods leave stock; services keep none.
    if p_document_type = 'Invoice' and product_row.category <> 'Services' then
      update public.products
      set stock = stock - item_quantity, updated_at = now()
      where organization_id = org_id and id = product_row.id and stock >= item_quantity;
      if not found then raise exception 'Insufficient stock for %', product_row.name; end if;
    end if;

    insert into public.sales_document_items (
      organization_id, document_id, product_id, product_name, hsn_code, unit, quantity, unit_price, discount, gst_rate, section
    ) values (
      org_id, document_id, product_row.id, product_row.name, product_row.hsn_code, product_row.unit, item_quantity, item_price, item_discount, product_row.gst_rate,
      left(trim(coalesce(item ->> 'section', '')), 80)
    );
  end loop;

  return document_id;
end;
$$;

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

-- Push notifications. Also in upgrades/2027-01-04-push-notifications.sql.
-- Push notifications on the Android app. Each signed-in phone saves its Firebase (FCM) token in
-- push_tokens. The database decides who to notify and hands the tokens to the send-push Edge
-- Function through pg_net; the function sends them through Firebase Cloud Messaging.
--   * Job assigned: the technician gets a push when a service job is assigned to them.
--   * Payment received: the owner gets a push when someone else records a payment.
--   * Plan ending: owners get a push 3 days and 1 day before their trial or plan ends.
--   * Service due: owners get a push on the morning customers are due for their regular service.
--   * Announcements: the TiruFix team sends a message to every business owner or to one business.
-- The daily pushes go at 10:05 IST by pg_cron. The database and the function share a random secret
-- (push_secret in Vault), created here. Without pg_net, Vault or the function nothing is sent and
-- nothing else breaks. Safe to run more than once.

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
  if exists (select 1 from pg_namespace where nspname = 'vault') then
    if not exists (select 1 from vault.secrets where name = 'push_secret') then
      perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'push_secret');
    end if;
  end if;
end;
$$;

-- One row per phone. A phone that changes hands moves to the new user.
create table if not exists public.push_tokens (
  token text primary key check (length(token) between 10 and 4096),
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;

create or replace function public.save_push_token(device_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first';
  end if;
  if device_token is null or length(device_token) not between 10 and 4096 then
    raise exception 'Invalid device token';
  end if;
  insert into public.push_tokens (token, user_id) values (device_token, (select auth.uid()))
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
end;
$$;
revoke all on function public.save_push_token(text) from public, anon;
grant execute on function public.save_push_token(text) to authenticated;

-- On sign-out, so the next person on the phone does not get this user's pushes.
create or replace function public.forget_push_token(device_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_tokens where token = device_token and user_id = (select auth.uid());
$$;
revoke all on function public.forget_push_token(text) from public, anon;
grant execute on function public.forget_push_token(text) to authenticated;

-- The send-push function checks each request's secret against this (it calls with the service role).
create or replace function public.push_secret()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  secret text;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_secret' limit 1;
  return secret;
exception when others then
  return null;
end;
$$;
revoke all on function public.push_secret() from public, anon, authenticated;
grant execute on function public.push_secret() to service_role;

-- Sends one notification to every phone of these users. Returns the number of phones. Never raises:
-- a push problem must not stop a job or payment from being saved.
create or replace function public.send_push(recipients uuid[], title text, body text, link text default '')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  tokens text[];
  secret text;
begin
  select array_agg(t.token) into tokens from public.push_tokens t where t.user_id = any(recipients);
  if tokens is null then
    return 0;
  end if;
  secret := public.push_secret();
  if secret is null then
    return 0;
  end if;
  perform net.http_post(
    url := 'https://ogeclneejexsnrhlczwd.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
    body := jsonb_build_object('tokens', to_jsonb(tokens), 'title', left(title, 100), 'body', left(body, 400), 'link', coalesce(link, '')),
    timeout_milliseconds := 20000
  );
  return array_length(tokens, 1);
exception when others then
  return 0;
end;
$$;
revoke all on function public.send_push(uuid[], text, text, text) from public, anon, authenticated;

create or replace function public.push_amount(amount numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select '₹' || case when amount = trunc(amount) then trunc(amount)::bigint::text else round(amount, 2)::text end;
$$;

create or replace function public.active_owners(org uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.user_id), '{}') from public.profiles p
  where p.organization_id = org and p.role = 'owner' and p.active;
$$;
revoke all on function public.active_owners(uuid) from public, anon, authenticated;

-- A technician gets a push when a job is assigned to them by someone else.
create or replace function public.push_job_assigned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer_name text;
begin
  if new.technician_id is null
    or new.technician_id is not distinct from (select auth.uid())
    or new.status in ('Completed', 'Cancelled')
    or (tg_op = 'UPDATE' and old.technician_id is not distinct from new.technician_id) then
    return new;
  end if;
  select c.name into customer_name from public.customers c where c.organization_id = new.organization_id and c.id = new.customer_id;
  perform public.send_push(
    array[new.technician_id],
    'New job: ' || new.job_type,
    concat_ws(' · ', customer_name, to_char(new.scheduled_for, 'DD Mon YYYY')),
    '/jobs/edit?id=' || new.id
  );
  return new;
exception when others then
  return new;
end;
$$;
revoke all on function public.push_job_assigned() from public, anon, authenticated;
drop trigger if exists push_job_assigned on public.service_jobs;
create trigger push_job_assigned after insert or update of technician_id on public.service_jobs
  for each row execute function public.push_job_assigned();

-- The owner gets a push when someone else (a technician or shop counter) records a payment.
create or replace function public.push_payment_received()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owners uuid[];
  customer_name text;
begin
  select array_agg(u.id) into owners from unnest(public.active_owners(new.organization_id)) as u(id) where u.id is distinct from new.created_by;
  if owners is null then
    return new;
  end if;
  select c.name into customer_name
  from public.sales_documents d join public.customers c on c.organization_id = d.organization_id and c.id = d.customer_id
  where d.organization_id = new.organization_id and d.id = new.document_id;
  perform public.send_push(
    owners,
    'Payment received: ' || public.push_amount(new.amount),
    concat_ws(' · ', customer_name, new.method, nullif(new.note, '')),
    '/sales/' || new.document_id
  );
  return new;
exception when others then
  return new;
end;
$$;
revoke all on function public.push_payment_received() from public, anon, authenticated;
drop trigger if exists push_payment_received on public.document_payments;
create trigger push_payment_received after insert on public.document_payments
  for each row execute function public.push_payment_received();

-- Which daily pushes have gone, so none is sent twice. for_date is the plan's end date (so a
-- renewed plan gets its own reminders) or the service day.
create table if not exists public.push_reminders (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('plan-3-days', 'plan-1-day', 'service-due')),
  for_date date not null,
  sent_at timestamptz not null default now(),
  primary key (organization_id, kind, for_date)
);
alter table public.push_reminders enable row level security;
revoke all on public.push_reminders from anon, authenticated;

create or replace function public.send_daily_pushes()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  item record;
  sent integer := 0;
begin
  -- Trial or plan ending in 3 days, or tomorrow.
  for item in
    select o.id, greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) as ends_at,
           case when greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) <= now() + interval '1 day' then 'plan-1-day' else 'plan-3-days' end as kind
    from public.organizations o
    where greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) > now()
      and (greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) <= now() + interval '1 day'
        or greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) > now() + interval '2 days'
           and greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) <= now() + interval '3 days')
  loop
    insert into public.push_reminders (organization_id, kind, for_date)
    values (item.id, item.kind, (item.ends_at at time zone 'Asia/Kolkata')::date)
    on conflict do nothing;
    if found then
      perform public.send_push(
        public.active_owners(item.id),
        case when item.kind = 'plan-1-day' then 'Your TiruFix plan ends tomorrow' else 'Your TiruFix plan ends in 3 days' end,
        'It ends on ' || to_char(item.ends_at at time zone 'Asia/Kolkata', 'DD Mon YYYY') || '. Renew to keep making bills and jobs without a break.',
        '/more/account'
      );
      sent := sent + 1;
    end if;
  end loop;

  -- Customers due for their regular service today.
  for item in
    select c.organization_id as id, count(*) as due, string_agg(c.name, ', ' order by c.name) as names
    from public.customers c
    join public.organizations o on o.id = c.organization_id
    where c.next_service_on = today
      and greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) > now()
    group by c.organization_id
  loop
    insert into public.push_reminders (organization_id, kind, for_date) values (item.id, 'service-due', today) on conflict do nothing;
    if found then
      perform public.send_push(
        public.active_owners(item.id),
        case when item.due = 1 then '1 customer is due for service today' else item.due || ' customers are due for service today' end,
        left(item.names, 300),
        '/customers'
      );
      sent := sent + 1;
    end if;
  end loop;
  return sent;
end;
$$;
revoke all on function public.send_daily_pushes() from public, anon, authenticated;

-- Messages from the TiruFix team to business owners.
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  title text not null check (length(trim(title)) between 1 and 80),
  body text not null check (length(trim(body)) between 1 and 300),
  organization_id uuid references public.organizations(id) on delete set null,
  sent_by uuid default auth.uid() references auth.users(id) on delete set null,
  devices integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;

-- Sends to the owners of every business, or of one. Returns the number of phones. Admins only.
create or replace function public.send_announcement(title text, body text, business uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipients uuid[];
  devices integer;
begin
  if not public.is_platform_admin() then
    raise exception 'Only the TiruFix team can send announcements';
  end if;
  title := trim(coalesce(title, ''));
  body := trim(coalesce(body, ''));
  if length(title) not between 1 and 80 or length(body) not between 1 and 300 then
    raise exception 'Write a title (up to 80 letters) and a message (up to 300 letters)';
  end if;
  select array_agg(p.user_id) into recipients from public.profiles p
  where p.role = 'owner' and p.active and p.organization_id is not null and (business is null or p.organization_id = business);
  devices := public.send_push(coalesce(recipients, '{}'), title, body, '');
  insert into public.announcements (title, body, organization_id, devices) values (title, body, business, devices);
  return devices;
end;
$$;
revoke all on function public.send_announcement(text, text, uuid) from public, anon;
grant execute on function public.send_announcement(text, text, uuid) to authenticated;

create or replace function public.platform_announcements()
returns table (id bigint, title text, body text, business text, devices integer, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.title, a.body, coalesce(o.name, case when a.organization_id is null then 'All businesses' else '' end), a.devices, a.created_at
  from public.announcements a left join public.organizations o on o.id = a.organization_id
  where public.is_platform_admin()
  order by a.created_at desc
  limit 50;
$$;
revoke all on function public.platform_announcements() from public, anon;
grant execute on function public.platform_announcements() to authenticated;

-- Every day at 04:35 UTC (10:05 IST).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'daily-pushes';
    perform cron.schedule('daily-pushes', '35 4 * * *', 'select public.send_daily_pushes()');
  end if;
end;
$$;

-- Stays and travel business types. Also in upgrades/2027-01-05-stays-travel-types.sql.
-- Two more types of business: homestays, hotels and lodges ('stays'), and travels, tours and cabs
-- ('travel'). Widens the list of keys organizations.business_types accepts (see src/trades.js).
-- Safe to run more than once.
alter table public.organizations drop constraint if exists organizations_business_types_check;
alter table public.organizations add constraint organizations_business_types_check check (
  business_types <@ array['appliances', 'ac', 'paints', 'electrical', 'plumbing', 'security', 'solar', 'interiors', 'exteriors', 'construction', 'homeservices', 'water', 'grocery', 'stays', 'travel']::text[]
);

-- Food, salon, stationery, cyber, electronics and hardware business types. Also in upgrades/2027-01-06-more-business-types.sql.
-- More types of business: restaurants and cafes ('food'), salons ('salon'), stationery, internet and
-- cyber cafes ('cyber'), mobiles, computers and electronics ('electronics'), and hardware stores.
-- Widens the list of keys organizations.business_types accepts (see src/trades.js). Safe to run more than once.
alter table public.organizations drop constraint if exists organizations_business_types_check;
alter table public.organizations add constraint organizations_business_types_check check (
  business_types <@ array['appliances', 'ac', 'paints', 'electrical', 'plumbing', 'security', 'solar', 'interiors', 'exteriors', 'construction', 'homeservices', 'water', 'grocery', 'stays', 'travel', 'food', 'salon', 'stationery', 'cyber', 'electronics', 'hardware']::text[]
);

-- Rooms and room bookings (homestays, hotels and lodges). Also in upgrades/2027-01-07-stays.sql.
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

-- Vehicles, drivers, tour packages and trips (travels, tours and cabs). Also in upgrades/2027-01-08-travel.sql.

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

-- Product barcodes for counter billing. Also in upgrades/2027-01-09-barcodes.sql.

alter table public.products add column if not exists barcode text check (barcode is null or length(barcode) between 1 and 64);
create unique index if not exists products_barcode_idx on public.products (organization_id, barcode) where barcode is not null;
