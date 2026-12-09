alter table public.watchlist_items
  add column instrument_currency text check (instrument_currency ~ '^[A-Z]{3}$');

create table public.investor_price_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  instrument_id text not null check (char_length(instrument_id) between 1 and 128),
  symbol text not null check (symbol ~ '^[A-Z0-9][A-Z0-9._:-]{0,31}$'),
  exchange text not null check (char_length(exchange) between 1 and 40),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  direction text not null check (direction in ('at_or_above', 'at_or_below')),
  target_price numeric not null check (target_price between 0.000001 and 1000000000 and scale(target_price) <= 6),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, instrument_id, direction, target_price)
);

alter table public.investor_price_targets enable row level security;
revoke all on public.investor_price_targets from public, anon, authenticated;
grant select, delete on public.investor_price_targets to authenticated;
grant insert (instrument_id, symbol, exchange, currency, direction, target_price),
  update (active) on public.investor_price_targets to authenticated;

create policy "Investors read their own targets" on public.investor_price_targets
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Investors create targets for saved listings" on public.investor_price_targets
  for insert to authenticated with check (
    (select auth.uid()) = user_id and exists (
      select 1 from public.watchlist_items saved
      where saved.user_id = (select auth.uid())
        and saved.instrument_id = investor_price_targets.instrument_id
        and saved.instrument_symbol = investor_price_targets.symbol
        and saved.instrument_exchange = investor_price_targets.exchange
        and saved.instrument_currency = investor_price_targets.currency
    )
  );

create policy "Investors update their own targets" on public.investor_price_targets
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Investors remove their own targets" on public.investor_price_targets
  for delete to authenticated using ((select auth.uid()) = user_id);
