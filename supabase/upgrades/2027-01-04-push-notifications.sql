-- Push notifications on the Android app. Each signed-in phone saves its Firebase (FCM) token in
-- push_tokens. The database decides who to notify and hands the tokens to the send-push Edge
-- Function through pg_net; the function sends them through Firebase Cloud Messaging.
--   * Job assigned: the technician gets a push when a service job is assigned to them.
--   * Payment received: the owner gets a push when someone else records a payment.
--   * Plan ending: owners get a push 3 days and 1 day before their trial or plan ends.
--   * Service due: owners get a push on the morning customers are due for their regular service.
--   * Announcements: the TiruFix team sends a message to every business owner or to one business.
-- The daily pushes go at 10:05 IST by pg_cron. The database and the function share a random secret
-- (push_secret in Vault), created here. Without pg_net, Vault or the function nothing is sent and
-- nothing else breaks. Safe to run more than once.

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
  if exists (select 1 from pg_namespace where nspname = 'vault') then
    if not exists (select 1 from vault.secrets where name = 'push_secret') then
      perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'push_secret');
    end if;
  end if;
end;
$$;

-- One row per phone. A phone that changes hands moves to the new user.
create table if not exists public.push_tokens (
  token text primary key check (length(token) between 10 and 4096),
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;

create or replace function public.save_push_token(device_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first';
  end if;
  if device_token is null or length(device_token) not between 10 and 4096 then
    raise exception 'Invalid device token';
  end if;
  insert into public.push_tokens (token, user_id) values (device_token, (select auth.uid()))
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
end;
$$;
revoke all on function public.save_push_token(text) from public, anon;
grant execute on function public.save_push_token(text) to authenticated;

-- On sign-out, so the next person on the phone does not get this user's pushes.
create or replace function public.forget_push_token(device_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_tokens where token = device_token and user_id = (select auth.uid());
$$;
revoke all on function public.forget_push_token(text) from public, anon;
grant execute on function public.forget_push_token(text) to authenticated;

-- The send-push function checks each request's secret against this (it calls with the service role).
create or replace function public.push_secret()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  secret text;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_secret' limit 1;
  return secret;
exception when others then
  return null;
end;
$$;
revoke all on function public.push_secret() from public, anon, authenticated;
grant execute on function public.push_secret() to service_role;

-- Sends one notification to every phone of these users. Returns the number of phones. Never raises:
-- a push problem must not stop a job or payment from being saved.
create or replace function public.send_push(recipients uuid[], title text, body text, link text default '')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  tokens text[];
  secret text;
begin
  select array_agg(t.token) into tokens from public.push_tokens t where t.user_id = any(recipients);
  if tokens is null then
    return 0;
  end if;
  secret := public.push_secret();
  if secret is null then
    return 0;
  end if;
  perform net.http_post(
    url := 'https://ogeclneejexsnrhlczwd.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
    body := jsonb_build_object('tokens', to_jsonb(tokens), 'title', left(title, 100), 'body', left(body, 400), 'link', coalesce(link, '')),
    timeout_milliseconds := 20000
  );
  return array_length(tokens, 1);
exception when others then
  return 0;
end;
$$;
revoke all on function public.send_push(uuid[], text, text, text) from public, anon, authenticated;

create or replace function public.push_amount(amount numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select '₹' || case when amount = trunc(amount) then trunc(amount)::bigint::text else round(amount, 2)::text end;
$$;

create or replace function public.active_owners(org uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.user_id), '{}') from public.profiles p
  where p.organization_id = org and p.role = 'owner' and p.active;
$$;
revoke all on function public.active_owners(uuid) from public, anon, authenticated;

-- A technician gets a push when a job is assigned to them by someone else.
create or replace function public.push_job_assigned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer_name text;
begin
  if new.technician_id is null
    or new.technician_id is not distinct from (select auth.uid())
    or new.status in ('Completed', 'Cancelled')
    or (tg_op = 'UPDATE' and old.technician_id is not distinct from new.technician_id) then
    return new;
  end if;
  select c.name into customer_name from public.customers c where c.organization_id = new.organization_id and c.id = new.customer_id;
  perform public.send_push(
    array[new.technician_id],
    'New job: ' || new.job_type,
    concat_ws(' · ', customer_name, to_char(new.scheduled_for, 'DD Mon YYYY')),
    '/jobs/edit?id=' || new.id
  );
  return new;
exception when others then
  return new;
end;
$$;
revoke all on function public.push_job_assigned() from public, anon, authenticated;
drop trigger if exists push_job_assigned on public.service_jobs;
create trigger push_job_assigned after insert or update of technician_id on public.service_jobs
  for each row execute function public.push_job_assigned();

-- The owner gets a push when someone else (a technician or shop counter) records a payment.
create or replace function public.push_payment_received()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owners uuid[];
  customer_name text;
begin
  select array_agg(u.id) into owners from unnest(public.active_owners(new.organization_id)) as u(id) where u.id is distinct from new.created_by;
  if owners is null then
    return new;
  end if;
  select c.name into customer_name
  from public.sales_documents d join public.customers c on c.organization_id = d.organization_id and c.id = d.customer_id
  where d.organization_id = new.organization_id and d.id = new.document_id;
  perform public.send_push(
    owners,
    'Payment received: ' || public.push_amount(new.amount),
    concat_ws(' · ', customer_name, new.method, nullif(new.note, '')),
    '/sales/' || new.document_id
  );
  return new;
exception when others then
  return new;
end;
$$;
revoke all on function public.push_payment_received() from public, anon, authenticated;
drop trigger if exists push_payment_received on public.document_payments;
create trigger push_payment_received after insert on public.document_payments
  for each row execute function public.push_payment_received();

-- Which daily pushes have gone, so none is sent twice. for_date is the plan's end date (so a
-- renewed plan gets its own reminders) or the service day.
create table if not exists public.push_reminders (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('plan-3-days', 'plan-1-day', 'service-due')),
  for_date date not null,
  sent_at timestamptz not null default now(),
  primary key (organization_id, kind, for_date)
);
alter table public.push_reminders enable row level security;
revoke all on public.push_reminders from anon, authenticated;

create or replace function public.send_daily_pushes()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  item record;
  sent integer := 0;
begin
  -- Trial or plan ending in 3 days, or tomorrow.
  for item in
    select o.id, greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) as ends_at,
           case when greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) <= now() + interval '1 day' then 'plan-1-day' else 'plan-3-days' end as kind
    from public.organizations o
    where greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) > now()
      and (greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) <= now() + interval '1 day'
        or greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) > now() + interval '2 days'
           and greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) <= now() + interval '3 days')
  loop
    insert into public.push_reminders (organization_id, kind, for_date)
    values (item.id, item.kind, (item.ends_at at time zone 'Asia/Kolkata')::date)
    on conflict do nothing;
    if found then
      perform public.send_push(
        public.active_owners(item.id),
        case when item.kind = 'plan-1-day' then 'Your TiruFix plan ends tomorrow' else 'Your TiruFix plan ends in 3 days' end,
        'It ends on ' || to_char(item.ends_at at time zone 'Asia/Kolkata', 'DD Mon YYYY') || '. Renew to keep making bills and jobs without a break.',
        '/more/account'
      );
      sent := sent + 1;
    end if;
  end loop;

  -- Customers due for their regular service today.
  for item in
    select c.organization_id as id, count(*) as due, string_agg(c.name, ', ' order by c.name) as names
    from public.customers c
    join public.organizations o on o.id = c.organization_id
    where c.next_service_on = today
      and greatest(o.trial_ends_at, coalesce(o.paid_until, '-infinity'::timestamptz)) > now()
    group by c.organization_id
  loop
    insert into public.push_reminders (organization_id, kind, for_date) values (item.id, 'service-due', today) on conflict do nothing;
    if found then
      perform public.send_push(
        public.active_owners(item.id),
        case when item.due = 1 then '1 customer is due for service today' else item.due || ' customers are due for service today' end,
        left(item.names, 300),
        '/customers'
      );
      sent := sent + 1;
    end if;
  end loop;
  return sent;
end;
$$;
revoke all on function public.send_daily_pushes() from public, anon, authenticated;

-- Messages from the TiruFix team to business owners.
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  title text not null check (length(trim(title)) between 1 and 80),
  body text not null check (length(trim(body)) between 1 and 300),
  organization_id uuid references public.organizations(id) on delete set null,
  sent_by uuid default auth.uid() references auth.users(id) on delete set null,
  devices integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;

-- Sends to the owners of every business, or of one. Returns the number of phones. Admins only.
create or replace function public.send_announcement(title text, body text, business uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipients uuid[];
  devices integer;
begin
  if not public.is_platform_admin() then
    raise exception 'Only the TiruFix team can send announcements';
  end if;
  title := trim(coalesce(title, ''));
  body := trim(coalesce(body, ''));
  if length(title) not between 1 and 80 or length(body) not between 1 and 300 then
    raise exception 'Write a title (up to 80 letters) and a message (up to 300 letters)';
  end if;
  select array_agg(p.user_id) into recipients from public.profiles p
  where p.role = 'owner' and p.active and p.organization_id is not null and (business is null or p.organization_id = business);
  devices := public.send_push(coalesce(recipients, '{}'), title, body, '');
  insert into public.announcements (title, body, organization_id, devices) values (title, body, business, devices);
  return devices;
end;
$$;
revoke all on function public.send_announcement(text, text, uuid) from public, anon;
grant execute on function public.send_announcement(text, text, uuid) to authenticated;

create or replace function public.platform_announcements()
returns table (id bigint, title text, body text, business text, devices integer, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.title, a.body, coalesce(o.name, case when a.organization_id is null then 'All businesses' else '' end), a.devices, a.created_at
  from public.announcements a left join public.organizations o on o.id = a.organization_id
  where public.is_platform_admin()
  order by a.created_at desc
  limit 50;
$$;
revoke all on function public.platform_announcements() from public, anon;
grant execute on function public.platform_announcements() to authenticated;

-- Every day at 04:35 UTC (10:05 IST).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'daily-pushes';
    perform cron.schedule('daily-pushes', '35 4 * * *', 'select public.send_daily_pushes()');
  end if;
end;
$$;
