create table if not exists public.portfolio_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  instrument_id text not null check (char_length(btrim(instrument_id)) between 1 and 64),
  symbol text not null check (char_length(btrim(symbol)) between 1 and 24),
  instrument_name text not null check (char_length(btrim(instrument_name)) between 1 and 160),
  asset_type text not null check (asset_type in ('stock','etf','bond','debenture')),
  side text not null check (side in ('buy','sell')),
  units numeric(24,8) not null check (units > 0),
  unit_price numeric(24,8) not null check (unit_price >= 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  executed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  note text check (note is null or char_length(note) <= 500)
);

create index if not exists portfolio_transactions_user_date_idx
  on public.portfolio_transactions (user_id, executed_at desc);

alter table public.portfolio_transactions enable row level security;

drop policy if exists "portfolio transactions self access" on public.portfolio_transactions;
create policy "portfolio transactions self access"
  on public.portfolio_transactions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
