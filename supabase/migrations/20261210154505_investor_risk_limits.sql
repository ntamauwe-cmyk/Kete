-- Personal risk limits (checklist 4.6). One row per investor; only the owner can read or change it.
create table public.investor_risk_limits (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  max_holding_pct numeric(5,2) not null check (max_holding_pct between 5 and 100),
  max_growth_pct numeric(5,2) not null check (max_growth_pct between 0 and 100),
  min_holdings smallint not null check (min_holdings between 1 and 50),
  alerts_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.investor_risk_limits enable row level security;
revoke all on public.investor_risk_limits from public, anon, authenticated;
grant select (user_id, max_holding_pct, max_growth_pct, min_holdings, alerts_enabled, updated_at),
  insert (max_holding_pct, max_growth_pct, min_holdings, alerts_enabled),
  update (max_holding_pct, max_growth_pct, min_holdings, alerts_enabled),
  delete
  on public.investor_risk_limits to authenticated;

create policy "Investors read their risk limits" on public.investor_risk_limits
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Investors create their risk limits" on public.investor_risk_limits
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Investors change their risk limits" on public.investor_risk_limits
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Investors remove their risk limits" on public.investor_risk_limits
  for delete to authenticated using (user_id = (select auth.uid()));

create function kete_private.touch_risk_limits() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function kete_private.touch_risk_limits() from public, anon, authenticated;

create trigger investor_risk_limits_touch before update on public.investor_risk_limits
  for each row execute function kete_private.touch_risk_limits();
