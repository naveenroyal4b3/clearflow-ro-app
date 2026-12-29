-- Emails each business owner whose free trial is ending: 2 days before it ends and on the day it
-- ends, with a link to renew on the website (the Android app may not link to the website's
-- payment, but an email may). Sent through Brevo's email API with pg_net, once a day at 10:00 IST
-- by pg_cron. Each email goes once per business (trial_reminders). A business that has paid gets none.
-- Needs, run once in the SQL editor with your own values:
--   select vault.create_secret('xkeysib-your-brevo-api-key', 'brevo_api_key');
-- The sender is the first platform admin's email, which must be a verified sender in Brevo.
-- Without the key no email is sent. Not part of schema.sql: needs Supabase's pg_net, pg_cron and
-- Vault. Safe to run more than once.

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
end;
$$;

-- Which reminders have gone to which business, so none is sent twice.
create table if not exists public.trial_reminders (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('ending', 'ended')),
  sent_at timestamptz not null default now(),
  primary key (organization_id, kind)
);
alter table public.trial_reminders enable row level security;
revoke all on public.trial_reminders from anon, authenticated;

create or replace function public.send_trial_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  api_key text;
  sender text;
  item record;
  sent integer := 0;
  subject text;
  lead text;
begin
  select decrypted_secret into api_key from vault.decrypted_secrets where name = 'brevo_api_key' limit 1;
  select u.email into sender from public.platform_admins a join auth.users u on u.id = a.user_id where u.email is not null order by u.created_at limit 1;
  if api_key is null or sender is null then
    return 0;
  end if;

  for item in
    select o.id, o.name, o.trial_ends_at, u.email, coalesce(nullif(p.full_name, ''), 'there') as owner_name,
           case when o.trial_ends_at > now() then 'ending' else 'ended' end as kind
    from public.organizations o
    join public.profiles p on p.organization_id = o.id and p.role = 'owner' and p.active
    join auth.users u on u.id = p.user_id
    where u.email is not null
      and (o.paid_until is null or o.paid_until < now())
      and (
        o.trial_ends_at > now() + interval '1 day' and o.trial_ends_at <= now() + interval '2 days'
        or o.trial_ends_at > now() - interval '1 day' and o.trial_ends_at <= now()
      )
      and not exists (
        select 1 from public.trial_reminders r
        where r.organization_id = o.id and r.kind = case when o.trial_ends_at > now() then 'ending' else 'ended' end
      )
  loop
    if item.kind = 'ending' then
      subject := 'Your TiruFix free trial ends on ' || to_char(item.trial_ends_at at time zone 'Asia/Kolkata', 'DD Mon');
      lead := 'Your free trial of TiruFix for ' || item.name || ' ends on ' || to_char(item.trial_ends_at at time zone 'Asia/Kolkata', 'DD Mon YYYY') || '.';
    else
      subject := 'Your TiruFix free trial has ended';
      lead := 'Your free trial of TiruFix for ' || item.name || ' has ended. Your records are safe and you can still view them, but you cannot add new bills or jobs until you renew.';
    end if;
    perform net.http_post(
      url := 'https://api.brevo.com/v3/smtp/email',
      headers := jsonb_build_object('api-key', api_key, 'Content-Type', 'application/json', 'Accept', 'application/json'),
      body := jsonb_build_object(
        'sender', jsonb_build_object('name', 'TiruFix', 'email', sender),
        'replyTo', jsonb_build_object('email', sender),
        'to', jsonb_build_array(jsonb_build_object('email', item.email, 'name', item.owner_name)),
        'subject', subject,
        'htmlContent', '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1c2927;max-width:520px">'
          || '<p>Hello ' || replace(replace(item.owner_name, '<', ''), '>', '') || ',</p>'
          || '<p>' || replace(replace(lead, '<', ''), '>', '') || '</p>'
          || '<p>Keep making GST bills, quotations and service jobs for ₹199 a month, or ₹1,999 a year (about two months free).</p>'
          || '<p><a href="https://clearflowro.in/" style="display:inline-block;background:#197c70;color:#fff;text-decoration:none;padding:11px 18px;border-radius:6px;font-weight:bold">Renew on the TiruFix website</a></p>'
          || '<p style="color:#5f6d68;font-size:13px">Sign in at clearflowro.in, open My account and choose a plan. Pay by UPI, card or net banking. Your Android app unlocks as soon as you pay.</p>'
          || '<p style="color:#5f6d68;font-size:13px">Questions? Reply to this email or WhatsApp us on +91 95501 31427.</p>'
          || '<p>— TiruFix</p></div>'
      )
    );
    insert into public.trial_reminders (organization_id, kind) values (item.id, item.kind) on conflict do nothing;
    sent := sent + 1;
  end loop;
  return sent;
exception when others then
  -- An email problem must never break anything else; the next day's run tries again.
  return sent;
end;
$$;
revoke all on function public.send_trial_reminders() from public, anon, authenticated;

-- Every day at 04:30 UTC (10:00 IST).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'trial-reminders';
    perform cron.schedule('trial-reminders', '30 4 * * *', 'select public.send_trial_reminders()');
  end if;
end;
$$;
