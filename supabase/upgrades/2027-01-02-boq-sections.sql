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
