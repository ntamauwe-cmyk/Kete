alter table public.portfolio_transactions
  add column if not exists exchange text not null default 'Unknown'
  check (char_length(btrim(exchange)) between 1 and 80);
