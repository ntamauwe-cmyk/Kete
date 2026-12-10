# Authenticator (MFA) rollout — owner approval required

**Change:** `supabase/migrations/20261210221918_require_verified_opted_in_sessions.sql` (applied to the hosted project on 10 December 2026 after the owner's approval; 16 rules confirmed).
**Undo:** `supabase/rollbacks/20261210221918_require_verified_opted_in_sessions.down.sql`.
**Tests:** `test/mfa-migration.test.js`.

## What it does
- **Investors with an authenticator:** an investor who has turned on an authenticator app can read or change private records only after entering the app's 6-digit code in that sign-in.
  - The 16 protected tables are profiles, trades, positions, watchlists, goals, risk answers and limits, verification requests, price targets, devices and sessions, the security log, fraud cases, and the admin and provider-check tables.
  - A test keeps this list equal to every private table on the hosted database.
- **Everyone else:** investors without an authenticator, or with an unfinished setup, are not affected.
- **Records:** no data is changed or deleted.

## Risks
- **Lost phone:** an investor who loses the authenticator app is locked out of their records until an administrator removes the lost authenticator.
  - Recovery: Supabase dashboard → Authentication → Users → the investor → remove the authenticator (MFA) factor.
- **Admins:** if an administrator turns on an authenticator, the same applies to them. Keep a second administrator able to do this.

## Rollout steps
1. **Owner approval in chat**, worded exactly: `I approve applying 20261210221918 to the hosted Kete database`.
2. **Apply** the migration to the hosted project. Then confirm that 16 policies exist and that investors without an authenticator can still use the app.
3. **Turn the app feature on:** set `VITE_KETE_AUTHENTICATOR_ENABLED=true` for Preview only and redeploy.
4. **Test account check on Preview** (not the owner's real account):
   - enrol an authenticator;
   - sign out, then sign in: the code is asked for, a wrong code is refused, and the right code opens the portfolio;
   - a password-only session sees no records;
   - remove the factor as an administrator and confirm access returns (recovery);
   - run the undo in a test transaction and confirm access without a code.
5. **Production:** if every step passes, set the variable for Production and redeploy. Record the evidence against checklist 1.I.1.

## Rollback
Run the undo file in the Supabase SQL editor. It removes the 16 policies and the helper function; records and factors are untouched. Then set `VITE_KETE_AUTHENTICATOR_ENABLED` back to false and redeploy.
