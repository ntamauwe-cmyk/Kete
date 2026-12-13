-- Undo for 20261213120000_database_tidy.sql: restores the earlier policies and drops the added indexes.
drop policy "Investors and administrators read broker events" on public.kete_broker_events;
create policy "Investors read their broker events" on public.kete_broker_events for select to authenticated using (user_id = (select auth.uid()));
create policy "Administrators read broker events" on public.kete_broker_events for select to authenticated
  using (exists (select 1 from public.kete_admins a where a.user_id = (select auth.uid())));
drop policy "Kete admins add provider onboarding" on public.provider_onboarding_checks;
drop policy "Kete admins read provider onboarding" on public.provider_onboarding_checks;
drop policy "Kete admins update provider onboarding" on public.provider_onboarding_checks;
create policy "Kete admins add provider onboarding" on public.provider_onboarding_checks for insert to authenticated
  with check (updated_by = (select auth.uid()) and (select exists (select 1 from public.kete_admins where kete_admins.user_id = auth.uid())));
create policy "Kete admins read provider onboarding" on public.provider_onboarding_checks for select to authenticated
  using ((select exists (select 1 from public.kete_admins where kete_admins.user_id = auth.uid())));
create policy "Kete admins update provider onboarding" on public.provider_onboarding_checks for update to authenticated
  using ((select exists (select 1 from public.kete_admins where kete_admins.user_id = auth.uid())))
  with check (updated_by = (select auth.uid()) and (select exists (select 1 from public.kete_admins where kete_admins.user_id = auth.uid())));
drop index if exists public.kete_fraud_case_reviews_case;
drop index if exists public.kete_fraud_case_reviews_reviewer;
drop index if exists public.kete_fraud_cases_reviewed_by;
drop index if exists public.provider_onboarding_checks_updated_by;
