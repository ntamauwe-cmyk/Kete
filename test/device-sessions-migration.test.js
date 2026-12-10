// Applies the device, session and activity-log migration to an in-memory Postgres with a minimal
// Supabase auth stub, then exercises every function as signed-in investors, an administrator and anon.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const migration = readFileSync(new URL('../supabase/migrations/20261210120000_device_sessions_activity_log.sql', import.meta.url), 'utf8');

test('device verification, session management and the activity log enforce their database rules', { timeout: 120000 }, async t => {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
      created_at timestamptz default now(), updated_at timestamptz default now(), not_after timestamptz,
      refreshed_at timestamp, user_agent text, ip inet, aal text default 'aal1');
    create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub', '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    grant execute on all functions in schema auth to authenticated, anon;
    create table public.kete_admins (user_id uuid primary key references auth.users(id) on delete cascade);
    alter table public.kete_admins enable row level security;
    grant select on public.kete_admins to authenticated;
    create policy own on public.kete_admins for select to authenticated using (auth.uid() = user_id);
    grant usage on schema public to authenticated, anon;
  `);
  await db.exec(migration);

  const U1 = '11111111-1111-4111-8111-111111111111', U2 = '22222222-2222-4222-8222-222222222222';
  const S = n => `aaaaaaaa-0000-4000-8000-00000000000${n}`;
  const secretA = 'A'.repeat(43), secretB = 'B'.repeat(43);
  const now = Math.floor(Date.now() / 1000);
  await db.exec(`insert into auth.users values ('${U1}', 'one@example.test'), ('${U2}', 'two@example.test');
    insert into auth.sessions (id, user_id, user_agent, ip) values
    ('${S(1)}', '${U1}', 'Chrome on Windows', '203.0.113.77'), ('${S(2)}', '${U1}', 'Safari on iPhone', '2001:db8:1:2::9'),
    ('${S(3)}', '${U2}', 'Firefox', null), ('${S(4)}', '${U1}', 'Chrome on Windows', '203.0.113.77'),
    ('${S(5)}', '${U1}', 'Edge', null), ('${S(6)}', '${U1}', 'Edge', null);`);

  async function as(uid, sid, method, sql, params = [], at = now) {
    const claims = uid ? JSON.stringify({ sub: uid, session_id: sid, role: 'authenticated', amr: [{ method, timestamp: at }] }) : '';
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
    await db.exec(uid ? 'set role authenticated' : 'set role anon');
    try { return (await db.query(sql, params)).rows; }
    finally { await db.exec('reset role'); }
  }
  const rpc = async (...a) => Object.values((await as(...a))[0])[0];
  const fails = async (promise, pattern) => { await assert.rejects(promise, pattern); };
  const results = [];
  const ok = name => results.push('ok ' + name);

  let r = await rpc(U1, S(1), 'password', `select public.kete_register_session($1, 'Chrome on Windows')`, [secretA]);
  assert.equal(r.status, 'unverified'); assert.equal(r.new_device, true); ok('new device starts unverified');
  r = await rpc(U1, S(1), 'password', `select public.kete_register_session($1, 'Chrome on Windows')`, [secretA]);
  assert.equal(r.new_device, false); ok('repeat registration is idempotent');
  assert.equal((await rpc(U1, S(1), 'password', 'select public.kete_session_device_status()')).status, 'unverified'); ok('status unverified');
  assert.equal((await rpc(U1, S(5), 'password', 'select public.kete_session_device_status()')).status, 'unregistered'); ok('unlinked session is unregistered');

  r = await rpc(U1, S(1), 'password', `select public.kete_verify_device($1, 'x')`, [secretA]);
  assert.equal(r.reason, 'no_recent_email_link'); ok('password session cannot verify a device');
  r = await rpc(U1, S(2), 'magiclink', `select public.kete_verify_device($1, 'x')`, [secretA], now - 900);
  assert.equal(r.reason, 'no_recent_email_link'); ok('stale email link is rejected');
  r = await rpc(U1, S(1), 'magiclink', `select public.kete_verify_device($1, 'x')`, [secretB]);
  assert.equal(r.reason, 'session_on_other_device'); ok('session linked to another device cannot be re-bound');
  r = await rpc(U1, S(2), 'otp', `select public.kete_verify_device($1, 'x')`, [secretA]);
  assert.equal(r.status, 'verified'); ok('fresh email-link session verifies the device');
  assert.equal((await rpc(U1, S(1), 'password', 'select public.kete_session_device_status()')).status, 'verified'); ok('earlier session on the same device inherits trust');
  r = await rpc(U1, S(4), 'password', `select public.kete_register_session($1, 'Chrome on Windows')`, [secretA]);
  assert.equal(r.status, 'verified'); ok('a later password sign-in on a remembered device is verified');
  r = await rpc(U1, S(6), 'password', `select public.kete_register_session($1, 'Edge')`, [secretB]);
  assert.equal(r.status, 'unverified'); ok('a password sign-in with another secret is unverified');

  await fails(as(U1, S(1), 'password', `select public.kete_register_session('short', 'x')`), /Invalid device secret/); ok('malformed secret rejected');
  await fails(as(U1, S(3), 'password', `select public.kete_register_session($1, 'x')`, [secretA]), /session has ended/); ok('session of another user rejected');
  await fails(as(null, null, null, 'select public.kete_list_sessions()'), /permission denied/); ok('anon cannot call RPCs');
  await fails(as(U1, S(1), 'password', 'select secret_hash from public.kete_devices'), /permission denied/); ok('secret hashes are not readable');
  await fails(as(U1, S(1), 'password', `insert into public.kete_devices (user_id, secret_hash, label) values ('${U1}', '\\x00', 'x')`), /permission denied/); ok('devices cannot be inserted directly');
  await fails(as(U1, S(1), 'password', `update public.kete_devices set verified_at = now()`), /permission denied/); ok('devices cannot be self-verified');
  await fails(as(U1, S(1), 'password', `select kete_private.log_event('${U1}', 'sign_in', 'client', null, '{}')`), /permission denied/); ok('private logger is not callable');

  assert.equal((await as(U2, S(3), 'password', 'select id from public.kete_devices')).length, 0); ok('other investor sees no devices');
  assert.equal((await as(U2, S(3), 'password', 'select id from public.kete_security_events')).length, 0); ok('other investor sees no events');
  await fails(as(U2, S(3), 'password', `select public.kete_revoke_session('${S(1)}')`), /Session not found/); ok('cannot revoke another investor session');
  const devA = (await as(U1, S(1), 'password', 'select id from public.kete_devices where verified_at is not null'))[0].id;
  await fails(as(U2, S(3), 'password', `select public.kete_revoke_device('${devA}')`), /Device not found/); ok('cannot revoke another investor device');

  let sessions = await as(U1, S(1), 'password', 'select * from public.kete_list_sessions()');
  assert.equal(sessions.length, 5);
  assert.equal(sessions.filter(s => s.is_current).length, 1);
  assert.equal(sessions.find(s => s.session_id === S(1)).ip_prefix, '203.0.113.0/24');
  assert.equal(sessions.find(s => s.session_id === S(2)).ip_prefix, '2001:db8:1::/48');
  assert.equal(sessions.find(s => s.session_id === S(6)).device_verified, false);
  ok('session list is scoped, marks current and masks IPs');

  await as(U1, S(1), 'password', `select public.kete_revoke_session('${S(5)}')`);
  assert.equal((await db.query(`select 1 from auth.sessions where id = '${S(5)}'`)).rows.length, 0); ok('revoke one session');
  assert.equal(await rpc(U1, S(1), 'password', 'select public.kete_revoke_other_sessions()'), 3); ok('sign out other sessions');
  assert.deepEqual((await db.query(`select id from auth.sessions where user_id = '${U1}'`)).rows.map(x => x.id), [S(1)]); ok('only current session remains');
  await db.exec(`insert into auth.sessions (id, user_id) values ('${S(7)}', '${U1}')`);
  assert.equal(await rpc(U1, S(7), 'password', `select public.kete_revoke_device('${devA}')`), 1);
  assert.equal((await rpc(U1, S(1), 'password', 'select public.kete_session_device_status()')).status, 'session_ended'); ok('revoking a device ends its sessions');
  r = await rpc(U1, S(7), 'password', `select public.kete_register_session($1, 'Chrome')`, [secretA]);
  assert.equal(r.status, 'revoked'); ok('revoked secret cannot be reused');
  r = await rpc(U1, S(7), 'magiclink', `select public.kete_verify_device($1, 'x')`, [secretA]);
  assert.equal(r.reason, 'device_revoked'); ok('revoked device cannot be re-verified');

  await as(U1, S(7), 'password', `select public.kete_record_security_event('sign_out', '{"scope":"local"}')`);
  await fails(as(U1, S(7), 'password', `select public.kete_record_security_event('device_verified', '{}')`), /Unsupported activity type/); ok('client cannot forge database events');
  await fails(as(U1, S(7), 'password', `select public.kete_record_security_event('sign_out', '[]')`), /Invalid activity detail/); ok('client detail must be an object');
  const events = await as(U1, S(7), 'password', 'select event_type, source from public.kete_security_events order by id');
  assert.ok(events.some(e => e.event_type === 'device_verification_rejected'));
  assert.equal(events.at(-1).source, 'client'); ok(`activity log recorded ${events.length} events incl. rejections`);

  await fails(db.query(`update public.kete_security_events set detail = '{}'`), /append-only/); ok('owner cannot update events');
  await fails(db.query(`delete from public.kete_security_events`), /append-only/); ok('owner cannot delete events');
  await fails(as(U1, S(7), 'password', 'select * from public.kete_verify_security_log()'), /Administrator access required/); ok('chain check is admin only');
  await db.exec(`insert into public.kete_admins values ('${U2}')`);
  let chain = await as(U2, S(3), 'password', 'select * from public.kete_verify_security_log()');
  assert.equal(chain.find(c => c.user_id === U1).first_break, null); ok('intact chain verifies');
  assert.ok((await as(U2, S(3), 'password', 'select id from public.kete_security_events')).length > 0); ok('admin audit can read all events');
  await db.exec(`alter table public.kete_security_events disable trigger kete_security_events_append_only;
    update public.kete_security_events set detail = '{"label":"tampered"}' where id = (select min(id) + 2 from public.kete_security_events where user_id = '${U1}');
    alter table public.kete_security_events enable trigger kete_security_events_append_only;`);
  chain = await as(U2, S(3), 'password', 'select * from public.kete_verify_security_log()');
  assert.notEqual(chain.find(c => c.user_id === U1).first_break, null); ok('tampering is detected');
  await db.exec(`delete from auth.users where id = '${U2}'`);
  assert.equal((await db.query(`select 1 from public.kete_security_events where user_id = '${U2}'`)).rows.length, 0); ok('account deletion cascades');

  t.diagnostic(`${results.length} migration checks passed`);
  await db.close();
});
