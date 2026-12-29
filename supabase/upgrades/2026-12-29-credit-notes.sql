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
