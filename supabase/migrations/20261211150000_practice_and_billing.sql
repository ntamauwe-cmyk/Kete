-- Practice trading (practice money only) and Kete Plus subscriptions billed by Paystack.
-- PENDING OWNER APPROVAL: not applied to the hosted database until the owner approves it in chat.
-- All writes go through the server with the service-role key; investors read only their own rows.

create table public.practice_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  starting_usd numeric(18,2) not null check (starting_usd > 0 and starting_usd <= 1000000),
  cash_usd numeric(18,6) not null check (cash_usd >= 0),
  started_at timestamptz not null default now(),
  reset_at timestamptz,
  resets integer not null default 0 check (resets >= 0)
);

create table public.practice_trades (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.practice_accounts(user_id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Z0-9][A-Z0-9._:-]{0,31}$'),
  name text check (char_length(name) <= 160),
  exchange text check (char_length(exchange) <= 16),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  side text not null check (side in ('BUY', 'SELL')),
  units numeric(18,6) not null check (units > 0),
  local_price numeric(20,8) not null check (local_price > 0),
  usd_price numeric(20,10) not null check (usd_price > 0),
  fee_usd numeric(18,6) not null check (fee_usd >= 0),
  total_usd numeric(18,6) not null check (total_usd >= 0),
  price_observed_at timestamptz not null,
  market_status text check (market_status in ('OPEN', 'CLOSED')),
  source text not null default 'MyStocks Africa delayed market data',
  executed_at timestamptz not null default now()
);
create index practice_trades_user on public.practice_trades (user_id, executed_at desc);

create table public.kete_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null check (provider = 'paystack'),
  environment text not null check (environment in ('test', 'live')),
  plan_code text not null check (plan_code ~ '^PLN_[A-Za-z0-9]{4,40}$'),
  status text not null check (status in ('pending', 'active', 'non-renewing', 'attention', 'cancelled', 'completed')),
  customer_code text check (customer_code ~ '^CUS_[A-Za-z0-9]{4,40}$'),
  subscription_code text check (subscription_code ~ '^SUB_[A-Za-z0-9]{4,40}$'),
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

create table public.kete_billing_events (
  id bigint generated always as identity primary key,
  digest text not null unique check (digest ~ '^[a-f0-9]{64}$'),
  environment text not null check (environment in ('test', 'live')),
  event text not null check (char_length(event) <= 60),
  user_id uuid references auth.users(id) on delete set null,
  received_at timestamptz not null default now(),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 65536)
);

alter table public.practice_accounts enable row level security;
alter table public.practice_trades enable row level security;
alter table public.kete_subscriptions enable row level security;
alter table public.kete_billing_events enable row level security;
revoke all on public.practice_accounts, public.practice_trades, public.kete_subscriptions, public.kete_billing_events from public, anon, authenticated;
grant select on public.practice_accounts, public.practice_trades, public.kete_subscriptions to authenticated;
grant select on public.kete_billing_events to authenticated;

create policy "Investors read their practice account" on public.practice_accounts for select to authenticated using (user_id = (select auth.uid()));
create policy "Investors read their practice trades" on public.practice_trades for select to authenticated using (user_id = (select auth.uid()));
create policy "Investors read their subscription" on public.kete_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "Administrators read billing events" on public.kete_billing_events for select to authenticated
  using (exists (select 1 from public.kete_admins a where a.user_id = (select auth.uid())));
create policy "Require verified opted-in sessions" on public.practice_accounts as restrictive for all to authenticated
  using (kete_private.investor_session_verified()) with check (kete_private.investor_session_verified());
create policy "Require verified opted-in sessions" on public.practice_trades as restrictive for all to authenticated
  using (kete_private.investor_session_verified()) with check (kete_private.investor_session_verified());
create policy "Require verified opted-in sessions" on public.kete_subscriptions as restrictive for all to authenticated
  using (kete_private.investor_session_verified()) with check (kete_private.investor_session_verified());
create policy "Require verified opted-in sessions" on public.kete_billing_events as restrictive for all to authenticated
  using (kete_private.investor_session_verified()) with check (kete_private.investor_session_verified());

-- Fills one practice order atomically at a server-observed price. Callable only with the service-role key.
create function public.kete_practice_fill(
  p_user uuid, p_symbol text, p_name text, p_exchange text, p_currency text, p_side text, p_units numeric,
  p_local_price numeric, p_usd_price numeric, p_fee_usd numeric, p_observed_at timestamptz, p_market_status text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  account public.practice_accounts;
  gross numeric := round(p_units * p_usd_price, 6);
  held numeric;
  trade public.practice_trades;
begin
  select * into account from public.practice_accounts where user_id = p_user for update;
  if not found then raise exception 'PRACTICE_ACCOUNT_MISSING' using errcode = 'P0002'; end if;
  if p_side = 'BUY' then
    if account.cash_usd < gross + p_fee_usd then raise exception 'PRACTICE_INSUFFICIENT_CASH' using errcode = 'P0001'; end if;
    update public.practice_accounts set cash_usd = cash_usd - gross - p_fee_usd where user_id = p_user;
  elsif p_side = 'SELL' then
    select coalesce(sum(case when side = 'BUY' then units else -units end), 0) into held
      from public.practice_trades where user_id = p_user and symbol = p_symbol and executed_at >= coalesce(account.reset_at, account.started_at);
    if held < p_units then raise exception 'PRACTICE_INSUFFICIENT_UNITS' using errcode = 'P0001'; end if;
    update public.practice_accounts set cash_usd = cash_usd + greatest(gross - p_fee_usd, 0) where user_id = p_user;
  else
    raise exception 'PRACTICE_BAD_SIDE' using errcode = '22023';
  end if;
  insert into public.practice_trades (user_id, symbol, name, exchange, currency, side, units, local_price, usd_price,
    fee_usd, total_usd, price_observed_at, market_status)
  values (p_user, p_symbol, p_name, p_exchange, p_currency, p_side, p_units, p_local_price, p_usd_price, p_fee_usd,
    case when p_side = 'BUY' then gross + p_fee_usd else greatest(gross - p_fee_usd, 0) end, p_observed_at, p_market_status)
  returning * into trade;
  return jsonb_build_object('id', trade.id, 'total_usd', trade.total_usd,
    'cash_usd', (select cash_usd from public.practice_accounts where user_id = p_user));
end;
$$;
revoke all on function public.kete_practice_fill(uuid, text, text, text, text, text, numeric, numeric, numeric, numeric, timestamptz, text) from public, anon, authenticated;
grant execute on function public.kete_practice_fill(uuid, text, text, text, text, text, numeric, numeric, numeric, numeric, timestamptz, text) to service_role;
