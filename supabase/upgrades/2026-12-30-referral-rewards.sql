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
