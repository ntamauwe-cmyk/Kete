import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import broker from '../api/broker.js';
import webhook from '../api/mystocks-webhook.js';
import { brokerEnvironment, kycAssertion, parseEvent, verifySignature } from '../api/_mystocks-broker.js';
import { clearHealthCache } from '../api/_broker-health.js';

const investor = '12345678-1234-4234-8234-123456789012';
const preview = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets', MYSTOCKS_SANDBOX_API_KEY: 'sk_sandbox_test' };

test('Live needs Production, the switch and a live key; Sandbox stays on the Preview branch', () => {
  assert.equal(brokerEnvironment({ VERCEL_ENV: 'production', MYSTOCKS_SANDBOX_API_KEY: 'sk_sandbox_x' }).mode, 'off');
  assert.equal(brokerEnvironment({ VERCEL_ENV: 'production', MYSTOCKS_LIVE_API_KEY: 'pk_live_x' }).mode, 'off');
  assert.equal(brokerEnvironment({ VERCEL_ENV: 'production', MYSTOCKS_LIVE_ENABLED: 'true', MYSTOCKS_LIVE_API_KEY: 'sk_sandbox_x' }).mode, 'off');
  const live = brokerEnvironment({ VERCEL_ENV: 'production', MYSTOCKS_LIVE_ENABLED: 'true', MYSTOCKS_LIVE_API_KEY: 'pk_live_x' });
  assert.deepEqual([live.mode, live.root], ['live', 'https://mystocks.africa/api/v1/partner']);
  assert.equal(brokerEnvironment(preview).mode, 'sandbox');
  assert.equal(brokerEnvironment({ ...preview, MYSTOCKS_LIVE_ENABLED: 'true', MYSTOCKS_LIVE_API_KEY: 'pk_live_x' }).mode, 'sandbox');
  assert.equal(brokerEnvironment({ ...preview, VERCEL_GIT_COMMIT_REF: 'other' }).mode, 'off');
});

test('a KYC assertion carries only what the identity provider established', () => {
  assert.throws(() => kycAssertion({ status: 'VERIFIED', level: 'BASIC' }), /provider name and its reference/);
  assert.throws(() => kycAssertion({ status: 'VERIFIED', provider: 'prembly', reference: 'ref_1234' }), /needs its level/);
  assert.throws(() => kycAssertion({ status: 'REJECTED', provider: 'prembly', reference: 'ref_1234' }), /reason code/);
  assert.deepEqual(kycAssertion({ status: 'verified', level: 'basic', provider: 'prembly', reference: 'ref_1234',
    idDocumentType: 'NATIONAL_ID', nationality: 'NG', dateOfBirth: '1990-04-17', idNumber: '12345678901', extra: 'x' }),
  { status: 'VERIFIED', level: 'BASIC', provider: 'prembly', reference: 'ref_1234', idDocumentType: 'NATIONAL_ID', dateOfBirth: '1990-04-17', nationality: 'NG' });
  assert.deepEqual(kycAssertion({ status: 'REJECTED', provider: 'prembly', reference: 'ref_1234', reasonCode: 'document_expired', reason: 'Use a current ID.' }),
    { status: 'REJECTED', provider: 'prembly', reference: 'ref_1234', level: 'NONE', reasonCode: 'DOCUMENT_EXPIRED', reason: 'Use a current ID.' });
});

function brokerFake(t, { kycStatus = 'NONE' } = {}) {
  clearHealthCache();
  const state = { account: null, calls: [], kycStatus };
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    const method = options.method ?? 'GET';
    if (url.pathname === '/auth/v1/user') return Response.json({ id: investor, email: 'investor@example.com', email_confirmed_at: '2026-12-01' });
    if (url.pathname === '/rest/v1/rpc/kete_session_device_status') return Response.json({ status: 'verified', device_id: 'device-one' });
    assert.ok(url.origin === 'https://mystocks.africa' && url.pathname.startsWith('/api/sandbox/'), 'investors on Preview use the Sandbox');
    const route = url.pathname.replace('/api/sandbox/v1/partner', '');
    state.calls.push(method + ' ' + route);
    if (route === '/users' && method === 'GET') {
      assert.equal(url.searchParams.get('externalId'), 'kete-' + investor);
      return Response.json({ users: state.account ? [state.account] : [] });
    }
    if (route === '/users' && method === 'POST') {
      const body = JSON.parse(options.body);
      assert.equal(options.headers['Idempotency-Key'], 'kete-open-' + investor);
      assert.deepEqual(body, { externalId: 'kete-' + investor, email: 'investor@example.com' });
      state.account = { subAccountId: 'usr_one', externalId: body.externalId, status: 'active', kycStatus: state.kycStatus };
      return Response.json(state.account, { status: 201 });
    }
    if (route === '/users/usr_one/buying-power') return Response.json({ cashBalanceUsd: 0, buyingPowerUsd: 0 });
    if (route === '/users/usr_one/portfolio') return Response.json({ holdings: [], summary: {} });
    if (route === '/users/usr_one/orders') return Response.json({ orders: [], hasMore: false });
    if (route.startsWith('/users/usr_one/portfolio/performance')) return Response.json(null, { status: 404 });
    if (route === '/quote/SCOM.KE') return Response.json({ quoteId: 'qt_one', symbol: 'SCOM.KE', quoteExpiresAt: new Date(Date.now() + 60000).toISOString(), sufficientFunds: true, totalCost: 10 });
    if (route === '/users/usr_one/trade') {
      const body = JSON.parse(options.body);
      return Response.json({ orderId: 'ord_one', clientOrderId: body.clientOrderId, symbol: body.symbol, type: body.type, status: 'FILLED', quantity: body.quantity });
    }
    if (route === '/users/usr_one/orders/ord_one' && method === 'GET') return Response.json({ orderId: 'ord_one', cancelable: true, status: 'WORKING' });
    if (route === '/users/usr_one/orders/ord_one' && method === 'DELETE') {
      assert.equal(options.headers['Idempotency-Key'], 'kete-cancel-ord_one');
      return Response.json({ orderId: 'ord_one', status: 'CANCELLED' });
    }
    throw new Error('Unexpected request ' + method + ' ' + route);
  });
  return state;
}

async function call(body, env = preview) {
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, end(data) { this.body = JSON.parse(data); } };
  await broker({ method: 'POST', headers: { authorization: 'Bearer test-token' }, body }, res, env);
  return res;
}

test('an investor opens their own account, and trading waits for identity verification', async t => {
  const state = brokerFake(t);
  const status = (await call({ action: 'status' })).body;
  assert.deepEqual([status.mode, status.account, status.service.paused, status.brokers.map(item => item.id)], ['sandbox', null, false, ['mystocks', 'alpaca']]);
  const opened = await call({ action: 'open' });
  assert.equal(opened.code, 200);
  assert.equal(opened.body.account.kyc, 'NONE');
  const blocked = await call({ action: 'quote', symbol: 'SCOM.KE', side: 'BUY', units: 1 });
  assert.deepEqual([blocked.code, blocked.body.code], [403, 'KYC_REQUIRED']);
  assert.ok(!state.calls.some(entry => entry.includes('/quote/')), 'no quote is requested before verification');
  assert.equal((await call({ action: 'open' })).code, 200);
  assert.equal(state.calls.filter(entry => entry === 'POST /users').length, 1, 'opening twice creates one account');
});

test('a verified investor quotes, submits once and cancels a working order', async t => {
  const state = brokerFake(t, { kycStatus: 'VERIFIED' });
  await call({ action: 'open' });
  const quote = await call({ action: 'quote', symbol: 'SCOM.KE', side: 'BUY', units: 1 });
  assert.equal(quote.code, 200);
  const placed = await call({ action: 'submit', confirmation: quote.body.confirmation });
  assert.deepEqual([placed.code, placed.body.order.id, placed.body.order.execution], [200, 'ord_one', 'FILLED']);
  const tampered = await call({ action: 'submit', confirmation: quote.body.confirmation.slice(0, -2) + 'xx' });
  assert.equal(tampered.code, 400);
  const cancelled = await call({ action: 'cancel', orderId: 'ord_one' });
  assert.deepEqual([cancelled.code, cancelled.body.order.execution], [200, 'CANCELLED']);
  assert.equal(state.calls.filter(entry => entry.endsWith('/trade')).length, 1);
});

test('nothing reaches MyStocks when the connection is off', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('should not call'); });
  const off = await call({ action: 'status' }, { VERCEL_ENV: 'production', MYSTOCKS_LIVE_API_KEY: 'pk_live_x' });
  assert.deepEqual([off.code, off.body.mode], [503, 'off']);
  assert.equal(fetch.mock.callCount(), 0);
});

const secret = 'whsec_test_secret_0123456789';
const hookEnv = { ...preview, MYSTOCKS_WEBHOOK_SECRET: secret, SUPABASE_SERVICE_ROLE_KEY: 'service-test' };
const delivery = Buffer.from(JSON.stringify({ event: 'trade.settled', timestamp: '2026-12-11T10:45:00.000Z',
  data: { subAccountId: 'usr_one', externalId: 'kete-' + investor, orderId: 'ord_one', quantity: 1 } }));
const sign = raw => 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex');

async function deliver(raw, signature, env = hookEnv, store = async () => new Response(null, { status: 201 })) {
  const req = Readable.from([raw]);
  Object.assign(req, { method: 'POST', headers: { 'x-mystocks-signature': signature } });
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, end(data) { this.body = JSON.parse(data); } };
  await webhook(req, res, env, store);
  return res;
}

test('webhooks are accepted only with a valid signature over the exact bytes, and recorded once', async () => {
  assert.equal(verifySignature(delivery, sign(delivery), secret), true);
  assert.equal(verifySignature(Buffer.concat([delivery, Buffer.from(' ')]), sign(delivery), secret), false);
  const writes = [];
  const store = async (url, options) => { writes.push({ url, options }); return new Response(null, { status: 201 }); };
  assert.equal((await deliver(delivery, sign(Buffer.from('other')), hookEnv, store)).code, 401);
  assert.equal((await deliver(delivery, 'sha256=bad', hookEnv, store)).code, 401);
  assert.equal(writes.length, 0);
  const ok = await deliver(delivery, sign(delivery), hookEnv, store);
  assert.deepEqual([ok.code, ok.body], [200, { received: true }]);
  const row = JSON.parse(writes[0].options.body);
  assert.match(writes[0].url, /kete_broker_events\?on_conflict=digest$/);
  assert.match(writes[0].options.headers.Prefer, /resolution=ignore-duplicates/);
  assert.deepEqual([row.environment, row.event, row.user_id, row.order_id, row.digest], ['sandbox', 'trade.settled', investor, 'ord_one', parseEvent(delivery).digest]);
  assert.equal((await deliver(delivery, sign(delivery), hookEnv, async () => new Response(null, { status: 500 }))).code, 503, 'a failed write asks MyStocks to retry');
  assert.equal((await deliver(delivery, sign(delivery), { ...hookEnv, SUPABASE_SERVICE_ROLE_KEY: '' })).code, 503, 'off until configured');
});

test('broker events: investors see only their own, administrators all, nobody writes directly; the undo removes it', { timeout: 120000 }, async () => {
  const read = path => readFileSync(new URL(`../supabase/${path}`, import.meta.url), 'utf8');
  const db = new PGlite();
  const other = '22222222-2222-4222-8222-222222222222';
  const admin = '33333333-3333-4333-8333-333333333333';
  await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth; create schema kete_private;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${investor}'), ('${other}'), ('${admin}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub', '')::uuid $$;
    create function kete_private.investor_session_verified() returns boolean language sql stable as $$ select true $$;
    create table public.kete_admins (user_id uuid primary key); insert into public.kete_admins values ('${admin}');
    grant usage on schema auth, public, kete_private to authenticated; grant select on public.kete_admins to authenticated;
    grant execute on all functions in schema auth, kete_private to authenticated;`);
  await db.exec(read('migrations/20261211000702_broker_events.sql'));
  const row = (user, digit) => `('${digit.repeat(64)}', 'sandbox', 'trade.settled', now(), '${user}', '{}')`;
  await db.exec(`insert into public.kete_broker_events (digest, environment, event, occurred_at, user_id, payload) values ${row(investor, 'a')}, ${row(other, 'b')}`);
  await assert.rejects(db.exec(`insert into public.kete_broker_events (digest, environment, event, occurred_at, payload) values ('${'a'.repeat(64)}', 'sandbox', 'trade.settled', now(), '{}')`), /duplicate key/);
  const as = async (uid, sql) => {
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: uid })]);
    await db.exec('set role authenticated');
    try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); }
  };
  assert.deepEqual((await as(investor, 'select user_id from public.kete_broker_events')).map(r => r.user_id), [investor]);
  assert.equal((await as(admin, 'select count(*)::int n from public.kete_broker_events'))[0].n, 2);
  await assert.rejects(as(investor, `insert into public.kete_broker_events (digest, environment, event, occurred_at, payload) values ('${'c'.repeat(64)}', 'sandbox', 'x.y', now(), '{}')`), /permission denied/);
  await db.exec(read('rollbacks/20261211000702_broker_events.down.sql'));
  assert.equal((await db.query(`select to_regclass('public.kete_broker_events') t`)).rows[0].t, null);
});
