alter table public.portfolio_transactions
  add column trade_fees numeric(24, 8) not null default 0
  check (trade_fees >= 0);
