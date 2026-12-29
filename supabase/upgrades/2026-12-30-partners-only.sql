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
