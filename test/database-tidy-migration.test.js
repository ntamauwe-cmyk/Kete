// The advisor tidy-up keeps every access rule the same: investors read their own broker events, administrators
// read all, and only administrators read provider onboarding. It also adds the missing foreign-key indexes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { supabaseDatabase } from './support/supabase-pglite.js';

const investor = '11111111-1111-4111-8111-111111111111';
const admin = '22222222-2222-4222-8222-222222222222';
const other = '44444444-4444-4444-8444-444444444444';
const S = n => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('database tidy-up keeps the same access rules and can be undone', { timeout: 120000 }, async () => {
  const { db, as } = await supabaseDatabase([
    '20261208132500_provider_onboarding.sql', '20261210125836_device_sessions_activity_log.sql',
    '20261210155613_fraud_monitoring.sql',
    // The verified-session rule has its own tests; here it is a stand-in so only the tidy-up is measured.
    { sql: `create schema if not exists kete_private; create or replace function kete_private.investor_session_verified() returns boolean language sql stable as $$ select true $$;
      grant usage on schema kete_private to authenticated; grant execute on function kete_private.investor_session_verified() to authenticated;` },
    '20261211000702_broker_events.sql', '20261213222425_database_tidy.sql'
  ]);
  await db.exec(`insert into auth.users values ('${investor}', 'i@example.test'), ('${admin}', 'a@example.test'), ('${other}', 'o@example.test');
    insert into public.kete_admins values ('${admin}');
    insert into auth.sessions (id, user_id, ip) values ('${S(1)}', '${investor}', null), ('${S(2)}', '${investor}', null),
      ('${S(3)}', '${admin}', null), ('${S(4)}', '${admin}', null), ('${S(5)}', '${other}', null), ('${S(6)}', '${other}', null);
    insert into public.kete_broker_events (digest, environment, event, occurred_at, user_id, payload)
      values (repeat('a', 64), 'sandbox', 'trade.settled', now(), '${investor}', '{}'), (repeat('b', 64), 'sandbox', 'trade.settled', now(), '${other}', '{}');`);
  const count = async (uid, sid, table) => (await as(uid, sid, 'password', `select count(*)::int as n from public.${table}`))[0].n;
  const rows = (await db.query(`select count(*)::int as n from public.provider_onboarding_checks`)).rows[0].n;
  if (!rows) await db.exec(`insert into public.provider_onboarding_checks (provider, check_key, status, updated_by) values ('mystocks', 'kyc', 'pending', '${admin}')`);
  const check = async () => {
    assert.equal(await count(investor, S(1), 'kete_broker_events'), 1, 'an investor reads only their own events');
    assert.equal(await count(other, S(5), 'kete_broker_events'), 1);
    assert.equal(await count(admin, S(3), 'kete_broker_events'), 2, 'an administrator reads all events');
    assert.equal(await count(investor, S(1), 'provider_onboarding_checks'), 0, 'investors cannot read provider onboarding');
    assert.ok(await count(admin, S(3), 'provider_onboarding_checks') >= 1, 'administrators can');
  };
  await check();
  const policies = (await db.query(`select policyname from pg_policies where tablename = 'kete_broker_events' and permissive = 'PERMISSIVE'`)).rows;
  assert.equal(policies.length, 1, 'one read policy instead of two');
  const indexes = (await db.query(`select indexname from pg_indexes where indexname in ('kete_fraud_case_reviews_case',
    'kete_fraud_case_reviews_reviewer', 'kete_fraud_cases_reviewed_by', 'provider_onboarding_checks_updated_by')`)).rows;
  assert.equal(indexes.length, 4);
  // The separate restrictive "verified session" rule still applies after the merge: an unverified session reads nothing.
  await db.exec(`create or replace function kete_private.investor_session_verified() returns boolean language sql stable as $$ select false $$`);
  assert.equal(await count(investor, S(1), 'kete_broker_events'), 0, 'an unverified investor session reads no events');
  assert.equal(await count(admin, S(3), 'kete_broker_events'), 0, 'nor does an unverified administrator session');
  await db.exec(`create or replace function kete_private.investor_session_verified() returns boolean language sql stable as $$ select true $$`);
  await db.exec(readFileSync(new URL('../supabase/rollbacks/20261213222425_database_tidy.down.sql', import.meta.url), 'utf8'));
  await check();
  assert.equal((await db.query(`select count(*)::int as n from pg_policies where tablename = 'kete_broker_events' and permissive = 'PERMISSIVE'`)).rows[0].n, 2);
});
