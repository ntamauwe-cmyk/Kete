-- Database tidy-up from the Supabase performance advisor (13 Dec 2026). No data or permissions change.
-- PENDING OWNER APPROVAL: not applied to the hosted database until the owner approves it in chat.

-- 1. Index the foreign keys the advisor found without one.
create index if not exists kete_fraud_case_reviews_case on public.kete_fraud_case_reviews (case_id);
create index if not exists kete_fraud_case_reviews_reviewer on public.kete_fraud_case_reviews (reviewer);
create index if not exists kete_fraud_cases_reviewed_by on public.kete_fraud_cases (reviewed_by);
create index if not exists provider_onboarding_checks_updated_by on public.provider_onboarding_checks (updated_by);

-- 2. Provider onboarding: same admin-only rules, with the signed-in user read once per query instead of per row.
drop policy "Kete admins add provider onboarding" on public.provider_onboarding_checks;
drop policy "Kete admins read provider onboarding" on public.provider_onboarding_checks;
drop policy "Kete admins update provider onboarding" on public.provider_onboarding_checks;
create policy "Kete admins add provider onboarding" on public.provider_onboarding_checks for insert to authenticated
  with check (updated_by = (select auth.uid()) and exists (select 1 from public.kete_admins a where a.user_id = (select auth.uid())));
create policy "Kete admins read provider onboarding" on public.provider_onboarding_checks for select to authenticated
  using (exists (select 1 from public.kete_admins a where a.user_id = (select auth.uid())));
create policy "Kete admins update provider onboarding" on public.provider_onboarding_checks for update to authenticated
  using (exists (select 1 from public.kete_admins a where a.user_id = (select auth.uid())))
  with check (updated_by = (select auth.uid()) and exists (select 1 from public.kete_admins a where a.user_id = (select auth.uid())));

-- 3. Broker events: one read policy instead of two (investors see their own; administrators see all).
drop policy "Investors read their broker events" on public.kete_broker_events;
drop policy "Administrators read broker events" on public.kete_broker_events;
create policy "Investors and administrators read broker events" on public.kete_broker_events for select to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.kete_admins a where a.user_id = (select auth.uid())));
