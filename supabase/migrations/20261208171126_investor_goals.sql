create table public.investor_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('retirement', 'home', 'education', 'emergency', 'relocation')),
  title text not null check (char_length(title) between 1 and 80 and title ~ '[^[:space:]]'),
  currency text not null check (currency in ('NGN', 'USD', 'GHS', 'KES', 'ZAR')),
  target_amount numeric(15, 2) not null check (target_amount > 0 and target_amount <= 1000000000000),
  saved_amount numeric(15, 2) not null default 0 check (saved_amount between 0 and 1000000000000),
  target_date date not null check (target_date between date '0001-01-01' and date '9999-12-31')
);

create index investor_goals_owner_date_idx on public.investor_goals (user_id, target_date, id);

alter table public.investor_goals enable row level security;
revoke all on public.investor_goals from public, anon, authenticated;
grant select, delete on public.investor_goals to authenticated;
grant insert (kind, title, currency, target_amount, saved_amount, target_date)
  on public.investor_goals to authenticated;
grant update (kind, title, currency, target_amount, saved_amount, target_date)
  on public.investor_goals to authenticated;

create policy "Investors can manage their own goals"
  on public.investor_goals for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
