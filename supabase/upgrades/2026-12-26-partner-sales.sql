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
