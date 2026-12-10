create table public.provider_onboarding_checks (
  provider text not null check (provider = 'mystocks'),
  check_key text not null check (check_key in (
    'hosted_live', 'market_data', 'custody_funding', 'kyc',
    'acceptance', 'reconciliation', 'operations', 'pilot'
  )),
  status text not null check (status in ('pending', 'in_progress', 'complete')),
  evidence text not null default '' check (char_length(evidence) <= 1000),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (provider, check_key),
  check (status <> 'complete' or length(btrim(evidence)) > 0)
);

alter table public.provider_onboarding_checks enable row level security;
revoke all on public.provider_onboarding_checks from public, anon, authenticated;
grant select, insert, update on public.provider_onboarding_checks to authenticated;

create policy "Kete admins read provider onboarding"
  on public.provider_onboarding_checks for select to authenticated
  using ((select exists (select 1 from public.kete_admins where user_id = auth.uid())));

create policy "Kete admins add provider onboarding"
  on public.provider_onboarding_checks for insert to authenticated
  with check (updated_by = (select auth.uid()) and
    (select exists (select 1 from public.kete_admins where user_id = auth.uid())));

create policy "Kete admins update provider onboarding"
  on public.provider_onboarding_checks for update to authenticated
  using ((select exists (select 1 from public.kete_admins where user_id = auth.uid())))
  with check (updated_by = (select auth.uid()) and
    (select exists (select 1 from public.kete_admins where user_id = auth.uid())));
