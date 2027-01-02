-- More types of business: restaurants and cafes ('food'), salons ('salon'), stationery, internet and
-- cyber cafes ('cyber'), mobiles, computers and electronics ('electronics'), and hardware stores.
-- Widens the list of keys organizations.business_types accepts (see src/trades.js). Safe to run more than once.
alter table public.organizations drop constraint if exists organizations_business_types_check;
alter table public.organizations add constraint organizations_business_types_check check (
  business_types <@ array['appliances', 'ac', 'paints', 'electrical', 'plumbing', 'security', 'solar', 'interiors', 'exteriors', 'construction', 'homeservices', 'water', 'grocery', 'stays', 'travel', 'food', 'salon', 'stationery', 'cyber', 'electronics', 'hardware']::text[]
);
