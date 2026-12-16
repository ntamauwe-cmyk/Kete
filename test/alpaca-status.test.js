import assert from 'node:assert/strict';
import { test } from 'node:test';
import handler from '../api/alpaca-status.js';

const owner = '1a011000-0000-4000-8000-000000000001';
const env = {
  ALPACA_PAPER_OWNER_USER_ID: owner,
  ALPACA_PAPER_KEY_ID: 'test-key',
  ALPACA_PAPER_SECRET_KEY: 'test-secret',
  VERCEL_ENV: 'preview',
  VERCEL_GIT_COMMIT_REF: 'kete-brand-assets'
};

function setup(t, overrides = {}) {
  const saved = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env, overrides.env);
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const alpaca = [];
  t.mock.method(globalThis, 'fetch', async url => {
    const target = new URL(url);
    if (target.pathname === '/auth/v1/user') return Response.json({ id: overrides.user ?? owner, email_confirmed_at: '2026-01-01' });
    if (target.pathname === '/rest/v1/kete_admins') return Response.json(overrides.admin === false ? [] : [{ user_id: overrides.user ?? owner }]);
    if (target.hostname === 'paper-api.alpaca.markets') {
      alpaca.push(target.pathname);
      return Response.json({ status: 'ACTIVE', currency: 'USD', cash: '100000', account_number: 'PA-SECRET' });
    }
    throw new Error('unexpected fetch ' + url);
  });
  return { alpaca };
}

function call(headers = {}, method = 'GET') {
  return new Promise(resolve => {
    const res = {
      statusCode: 200, headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      status(code) { this.statusCode = code; return this; },
      json(body) { resolve({ status: this.statusCode, body, headers: this.headers }); }
    };
    handler({ method, headers }, res);
  });
}

const signedIn = { authorization: 'Bearer header.payload.signature' };

test('anyone without a sign-in is refused and Alpaca is never called', async t => {
  const { alpaca } = setup(t);
  const r = await call();
  assert.equal(r.status, 401);
  assert.equal(r.body.connected, undefined);
  assert.deepEqual(alpaca, []);
});

test('a signed-in user who is not the paper account owner is refused', async t => {
  const { alpaca } = setup(t, { user: '2b022000-0000-4000-8000-000000000002' });
  const r = await call(signedIn);
  assert.equal(r.status, 403);
  assert.deepEqual(alpaca, []);
});

test('the owner sees the connection state and nothing more', async t => {
  const { alpaca } = setup(t);
  const r = await call(signedIn);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { connected: true, environment: 'paper', accountStatus: 'ACTIVE', currency: 'USD' });
  assert.deepEqual(alpaca, ['/v2/account']);
  assert.equal(r.headers['cache-control'], 'private, no-store');
});

test('it is switched off outside the configured Preview branch, including production', async t => {
  const { alpaca } = setup(t, { env: { VERCEL_ENV: 'production' } });
  const r = await call(signedIn);
  assert.equal(r.status, 503);
  assert.deepEqual(alpaca, []);
});

test('only GET is accepted', async t => {
  setup(t);
  const r = await call(signedIn, 'POST');
  assert.equal(r.status, 405);
  assert.equal(r.headers.allow, 'GET');
});
