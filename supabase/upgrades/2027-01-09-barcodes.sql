-- Barcodes on products, for counter billing: scan a product's barcode (EAN/UPC on the pack, or a
-- shop's own label) to add it to the bill. A barcode belongs to one product in a business.
-- Safe to run again.

alter table public.products add column if not exists barcode text check (barcode is null or length(barcode) between 1 and 64);
create unique index if not exists products_barcode_idx on public.products (organization_id, barcode) where barcode is not null;
