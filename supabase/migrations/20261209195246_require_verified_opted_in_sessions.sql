create function kete_private.investor_session_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt()->>'aal' = 'aal2', false) or not exists (
    select 1 from auth.mfa_factors
    where user_id = (select auth.uid()) and factor_type = 'totp' and status = 'verified'
  );
$$;

revoke all on function kete_private.investor_session_verified() from public, anon, authenticated;
grant execute on function kete_private.investor_session_verified() to authenticated;

do $$
declare
  protected_table text;
begin
  foreach protected_table in array array[
    'profiles', 'portfolio_transactions', 'watchlist_items', 'watchlist_collections',
    'investor_goals', 'investor_risk_assessments', 'investor_verification_requests',
    'investor_price_targets', 'kete_admins', 'provider_onboarding_checks'
  ]
  loop
    execute format(
      'create policy "Require verified opted-in sessions" on public.%I as restrictive for all to authenticated using ((select kete_private.investor_session_verified())) with check ((select kete_private.investor_session_verified()))',
      protected_table
    );
  end loop;
end;
$$;
