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
