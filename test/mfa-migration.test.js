// Pending authenticator migration: who it blocks, who it leaves alone, and that the undo restores access.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const read = path => readFileSync(new URL(`../supabase/${path}`, import.meta.url), 'utf8');
const up = read('migrations/20261210221918_require_verified_opted_in_sessions.sql');
const down = read('rollbacks/20261210221918_require_verified_opted_in_sessions.down.sql');
const tableList = sql => [...sql.match(/array\[([\s\S]*?)\]/)[1].matchAll(/'([a-z_]+)'/g)].map(match => match[1]);

// Public tables that signed-in users can read or write on the hosted project (10 December 2026).
const hostedPrivateTables = [
  'investor_goals', 'investor_price_targets', 'investor_risk_assessments', 'investor_risk_limits', 'investor_verification_requests',
  'kete_admins', 'kete_device_sessions', 'kete_fraud_case_reviews', 'kete_fraud_cases', 'kete_security_events',
  'portfolio_positions', 'portfolio_transactions', 'profiles', 'provider_onboarding_checks', 'watchlist_collections', 'watchlist_items'
];

test('the migration and its undo cover the same tables, matching the hosted private tables', () => {
  assert.deepEqual([...tableList(up)].sort(), hostedPrivateTables);
  assert.deepEqual(tableList(down), tableList(up));
});

test('an opted-in investor needs an authenticator session; others are unaffected; the undo restores access', { timeout: 120000 }, async () => {
  const db = new PGlite();
  const tables = tableList(up);
  await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
    -- As on the hosted project, signed-in users get no access to kete_private.
    create schema kete_private; revoke all on schema kete_private from public;
    create table auth.mfa_factors (id uuid primary key, user_id uuid, factor_type text, status text);
    create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub', '')::uuid $$;
    grant usage on schema auth, public to authenticated; grant execute on all functions in schema auth to authenticated;
    ${tables.map(name => `create table public.${name} (user_id uuid); alter table public.${name} enable row level security;
      grant select, insert on public.${name} to authenticated;
      create policy own on public.${name} for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());`).join('\n')}`);
  const optedIn = '11111111-1111-4111-8111-111111111111';
  const plain = '22222222-2222-4222-8222-222222222222';
  const pending = '33333333-3333-4333-8333-333333333333';
  await db.exec(`insert into auth.mfa_factors values
    ('aaaaaaaa-0000-4000-8000-000000000001', '${optedIn}', 'totp', 'verified'),
    ('aaaaaaaa-0000-4000-8000-000000000002', '${pending}', 'totp', 'unverified');
    ${tables.map(name => `insert into public.${name} values ('${optedIn}'), ('${plain}'), ('${pending}');`).join('\n')}`);
  const as = async (uid, aal, sql) => {
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: uid, role: 'authenticated', aal })]);
    await db.exec('set role authenticated');
    try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); }
  };
  const visible = async (uid, aal) => {
    const counts = [];
    for (const name of tables) counts.push(Number((await as(uid, aal, `select count(*)::int n from public.${name}`))[0].n));
    return counts;
  };
  const insert = (uid, aal) => as(uid, aal, `insert into public.profiles values ('${uid}')`);
  const all = n => tables.map(() => n);

  await db.exec(up);
  assert.deepEqual(await visible(optedIn, 'aal1'), all(0), 'password-only session of an opted-in investor sees nothing');
  await assert.rejects(insert(optedIn, 'aal1'), /row-level security/, 'and cannot write');
  assert.deepEqual(await visible(optedIn, 'aal2'), all(1), 'after the authenticator code it sees its own rows');
  await insert(optedIn, 'aal2');
  assert.deepEqual(await visible(plain, 'aal1'), all(1), 'investors without an authenticator are unaffected');
  assert.deepEqual(await visible(pending, 'aal1'), all(1), 'an unfinished authenticator setup does not lock the investor out');

  // Recovery: an administrator removes the lost factor, and the password session works again.
  await db.exec(`delete from auth.mfa_factors where user_id = '${optedIn}'`);
  assert.deepEqual((await visible(optedIn, 'aal1')).slice(1), all(1).slice(1));
  await db.exec(`insert into auth.mfa_factors values ('aaaaaaaa-0000-4000-8000-000000000003', '${optedIn}', 'totp', 'verified')`);

  await db.exec(down);
  assert.deepEqual((await visible(optedIn, 'aal1')).slice(1), all(1).slice(1), 'the undo restores access without an authenticator session');
  assert.equal((await db.query(`select count(*)::int n from pg_policies where policyname = 'Require verified opted-in sessions'`)).rows[0].n, 0);
  assert.equal((await db.query(`select count(*)::int n from pg_proc where proname = 'investor_session_verified'`)).rows[0].n, 0);
  await db.exec(up);
  assert.equal((await db.query(`select count(*)::int n from pg_policies where policyname = 'Require verified opted-in sessions'`)).rows[0].n, tables.length, 'it can be applied again after an undo');
});
