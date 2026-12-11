-- MyStocks webhook deliveries, recorded once each (keyed by the SHA-256 of the signed body).
-- Applied to the hosted database on 11 December 2026 with the owner's approval (hosted version 20261211000702).
-- Written only by the webhook endpoint with the service-role key; investors read their own events, administrators all.
create table public.kete_broker_events (
  id bigint generated always as identity primary key,
  digest text not null unique check (digest ~ '^[a-f0-9]{64}$'),
  environment text not null check (environment in ('sandbox', 'live')),
  event text not null check (event ~ '^[a-z]+\.[a-z_]+$'),
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  sub_account_id text check (sub_account_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  external_id text check (char_length(external_id) <= 120),
  user_id uuid references auth.users(id) on delete set null,
  order_id text check (order_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 65536)
);
create index kete_broker_events_user on public.kete_broker_events (user_id, occurred_at desc) where user_id is not null;
create index kete_broker_events_order on public.kete_broker_events (order_id) where order_id is not null;

alter table public.kete_broker_events enable row level security;
revoke all on public.kete_broker_events from public, anon, authenticated;
grant select on public.kete_broker_events to authenticated;
create policy "Investors read their broker events" on public.kete_broker_events
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Administrators read broker events" on public.kete_broker_events
  for select to authenticated using (exists (select 1 from public.kete_admins a where a.user_id = (select auth.uid())));
-- Same rule as the other private tables: an investor who turned on an authenticator needs that second step.
create policy "Require verified opted-in sessions" on public.kete_broker_events
  as restrictive for all to authenticated using (kete_private.investor_session_verified())
  with check (kete_private.investor_session_verified());
