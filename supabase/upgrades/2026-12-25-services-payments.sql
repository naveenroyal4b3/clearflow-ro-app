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
