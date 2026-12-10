-- Opt-in authenticator protection (checklist 1.I.1). Applied to the hosted project on 10 December 2026 with the owner's approval.
-- An investor who has a verified authenticator (TOTP) factor can read or change private records only from a session
-- that passed the authenticator code (aal2). Investors without an authenticator are unaffected.
-- Undo: supabase/rollbacks/20261210221918_require_verified_opted_in_sessions.down.sql
-- Locked-out investor: an administrator removes the lost factor in Supabase Auth (Users > the investor > MFA factors).
-- Keep the table list equal to every public table that signed-in users can read or write; a test checks it.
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
    'profiles', 'portfolio_transactions', 'portfolio_positions', 'watchlist_items', 'watchlist_collections',
    'investor_goals', 'investor_risk_assessments', 'investor_risk_limits', 'investor_verification_requests',
    'investor_price_targets', 'kete_admins', 'provider_onboarding_checks',
    'kete_device_sessions', 'kete_security_events', 'kete_fraud_cases', 'kete_fraud_case_reviews'
  ]
  loop
    execute format(
      'create policy "Require verified opted-in sessions" on public.%I as restrictive for all to authenticated using ((select kete_private.investor_session_verified())) with check ((select kete_private.investor_session_verified()))',
      protected_table
    );
  end loop;
end;
$$;
