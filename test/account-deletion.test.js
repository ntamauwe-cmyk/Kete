import test from 'node:test';
import assert from 'node:assert/strict';
import account, { signInAge } from '../api/account.js';

const user = '11111111-2222-3333-4444-555555555555';
const env = { SUPABASE_SERVICE_ROLE_KEY: 'service-test' };
const token = (secondsAgo, extra = {}) => 'h.' + Buffer.from(JSON.stringify({
  sub: user, amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) - secondsAgo }], ...extra
})).toString('base64url') + '.s';

function backend(t, { device = 'verified', admins = [], subscription = [] } = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    const method = options.method ?? 'GET';
    calls.push(method + ' ' + url.pathname);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: user, email: 'investor@example.com', email_confirmed_at: '2026-12-01' });
    if (url.pathname === '/rest/v1/rpc/kete_session_device_status') return Response.json({ status: device, device_id: 'd1' });
    if (url.pathname === '/rest/v1/kete_admins') return Response.json(admins);
    if (url.pathname === '/rest/v1/kete_subscriptions') return Response.json(subscription);
    if (url.pathname === '/auth/v1/admin/users/' + user && method === 'DELETE') {
      assert.equal(options.headers.Authorization, 'Bearer service-test');
      return new Response(null, { status: 200 });
    }
    throw new Error('Unexpected ' + method + ' ' + url.pathname);
  });
  return calls;
}
async function call(body, bearer = token(60)) {
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, end(data) { this.body = JSON.parse(data); } };
  await account({ method: 'POST', headers: { authorization: 'Bearer ' + bearer }, body }, res, env);
  return res;
}
const deletes = calls => calls.filter(call => call.startsWith('DELETE'));

test('a verified, recently signed-in investor who types DELETE has the account deleted', async t => {
  const calls = backend(t);
  const res = await call({ action: 'delete', confirm: 'DELETE' });
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { deleted: true });
  assert.deepEqual(deletes(calls), ['DELETE /auth/v1/admin/users/' + user]);
});

test('nothing is deleted without the typed confirmation', async t => {
  const calls = backend(t);
  const res = await call({ action: 'delete', confirm: 'delete' });
  assert.equal(res.code, 400);
  assert.equal(deletes(calls).length, 0);
});

test('an unverified browser cannot delete the account', async t => {
  const calls = backend(t, { device: 'unverified' });
  const res = await call({ action: 'delete', confirm: 'DELETE' });
  assert.equal(res.code, 403);
  assert.match(res.body.error, /Verify this device/);
  assert.equal(deletes(calls).length, 0);
});

test('an old sign-in must sign in again first', async t => {
  const calls = backend(t);
  const res = await call({ action: 'delete', confirm: 'DELETE' }, token(16 * 60));
  assert.equal(res.code, 403);
  assert.equal(res.body.code, 'RECENT_SIGN_IN_REQUIRED');
  assert.equal(deletes(calls).length, 0);
});

test('the only administrator and an active Kete Plus subscriber are stopped', async t => {
  let calls = backend(t, { admins: [{ user_id: user }] });
  let res = await call({ action: 'delete', confirm: 'DELETE' });
  assert.equal(res.body.code, 'LAST_ADMIN');
  assert.equal(deletes(calls).length, 0);
  t.mock.restoreAll();
  calls = backend(t, { admins: [{ user_id: user }, { user_id: 'other' }], subscription: [{ status: 'active' }] });
  res = await call({ action: 'delete', confirm: 'DELETE' });
  assert.equal(res.body.code, 'PLUS_ACTIVE');
  assert.equal(deletes(calls).length, 0);
});

test('a cancelled Kete Plus and one of two administrators can delete', async t => {
  const calls = backend(t, { admins: [{ user_id: user }, { user_id: 'other' }], subscription: [{ status: 'non-renewing' }] });
  const res = await call({ action: 'delete', confirm: 'DELETE' });
  assert.equal(res.code, 200);
  assert.equal(deletes(calls).length, 1);
});

test('sign-in age reads the newest sign-in time and treats a missing one as too old', () => {
  const now = Date.now();
  assert.ok(Math.abs(signInAge(token(30), now) - 30) < 2);
  assert.equal(signInAge('h.' + Buffer.from('{}').toString('base64url') + '.s', now), Infinity);
  assert.equal(signInAge('garbage', now), Infinity);
});
