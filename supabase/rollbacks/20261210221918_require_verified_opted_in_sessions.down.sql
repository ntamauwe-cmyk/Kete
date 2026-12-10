-- Undo for 20261210221918_require_verified_opted_in_sessions.sql: removes the authenticator requirement from every
-- protected table and drops the helper. Existing records and authenticator factors are not touched.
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
    execute format('drop policy if exists "Require verified opted-in sessions" on public.%I', protected_table);
  end loop;
end;
$$;

drop function if exists kete_private.investor_session_verified();
