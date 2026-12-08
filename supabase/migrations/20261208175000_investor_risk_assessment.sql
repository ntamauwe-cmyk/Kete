create table public.investor_risk_assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  questionnaire_version smallint not null default 1 check (questionnaire_version = 1),
  horizon smallint not null check (horizon between 0 and 2),
  liquidity smallint not null check (liquidity between 0 and 2),
  reserves smallint not null check (reserves between 0 and 2),
  experience smallint not null check (experience between 0 and 2),
  volatility smallint not null check (volatility between 0 and 2),
  risk_band text generated always as (
    case
      when horizon + liquidity + reserves <= 2 or horizon + liquidity + reserves + experience + volatility <= 3 then 'conservative'
      when horizon + liquidity + reserves >= 5 and experience + volatility >= 3 then 'growth'
      else 'balanced'
    end
  ) stored
);

create index investor_risk_assessments_owner_date_idx
  on public.investor_risk_assessments (user_id, created_at desc);

alter table public.investor_risk_assessments enable row level security;
revoke all on public.investor_risk_assessments from public, anon, authenticated;
grant select on public.investor_risk_assessments to authenticated;
grant insert (horizon, liquidity, reserves, experience, volatility)
  on public.investor_risk_assessments to authenticated;

create policy "Investors can read their own risk answers"
  on public.investor_risk_assessments for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Investors can save their own risk answers"
  on public.investor_risk_assessments for insert to authenticated
  with check ((select auth.uid()) = user_id);
